package it.riabilapp.groups;

import java.math.BigDecimal;
import java.time.*;
import java.util.HashSet;
import java.util.List;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import static it.riabilapp.groups.GroupCommands.*;

@Service
class GroupSchedules {
    record WeeklySlot(int weekday, LocalTime starts) {}
    record Create(String name, UUID therapistId, UUID roomId, BigDecimal durationMinutes, BigDecimal capacity, List<WeeklySlot> slots) {}
    record Period(YearMonth month) {}
    private record Materialization(UUID scheduleId, YearMonth month) {}
    private record Resource(LocalTime opensAt, LocalTime closesAt, Integer capacity) {}
    private final JdbcClient jdbc;
    private final GroupCommands commands;

    GroupSchedules(JdbcClient jdbc, GroupCommands commands) { this.jdbc = jdbc; this.commands = commands; }

    Result create(String actor, UUID key, Create input) {
        return commands.run(actor,key,"schedule",input,org -> {
            if (input.name() == null || input.name().isBlank() || input.name().strip().length() > 100)
                throw invalid("Inserisci un nome per il gruppo, al massimo 100 caratteri.");
            var room = resource(input.roomId(),"ROOM");
            var therapist = resource(input.therapistId(),"THERAPIST");
            int capacity = positive(input.capacity(),room.capacity() == null ? 0 : room.capacity(),"La capienza deve rientrare nei posti della stanza.");
            int minutes = positive(input.durationMinutes(),1440,"Indica una durata intera valida in minuti.");
            var slots = input.slots();
            if (slots == null || slots.isEmpty()) throw invalid("Aggiungi almeno un orario settimanale.");
            var seen = new HashSet<WeeklySlot>();
            for (var slot : slots) {
                if (slot == null || slot.weekday() < 1 || slot.weekday() > 7 || slot.starts() == null
                        || slot.starts().getSecond() != 0 || slot.starts().getNano() != 0 || !seen.add(slot))
                    throw invalid("Verifica giorni e orari delle ricorrenze.");
                var end = slot.starts().plusMinutes(minutes);
                if (!end.isAfter(slot.starts()) || slot.starts().isBefore(room.opensAt()) || end.isAfter(room.closesAt())
                        || slot.starts().isBefore(therapist.opensAt()) || end.isAfter(therapist.closesAt()))
                    throw conflict("Una ricorrenza è fuori dalla disponibilità della stanza o del terapista.");
                for (var previous : seen) {
                    if (!previous.equals(slot) && previous.weekday()==slot.weekday() && previous.starts().isBefore(end)
                            && slot.starts().isBefore(previous.starts().plusMinutes(minutes)))
                        throw invalid("Due ricorrenze del gruppo si sovrappongono.");
                }
            }
            var service = jdbc.sql("SELECT id FROM service_definition WHERE org_id=current_org() AND mode='GROUP'")
                    .query(UUID.class).optional().orElseThrow(GroupCommands::unavailable);
            var id = UUID.randomUUID();
            int inserted = jdbc.sql("""
                    INSERT INTO group_schedule(org_id,id,name,service_id,therapist_id,room_id,duration_minutes,capacity)
                    VALUES (current_org(),?,?,?,?,?,?,?) ON CONFLICT (org_id,name) DO NOTHING
                    """).params(id,input.name().strip(),service,input.therapistId(),input.roomId(),minutes,capacity).update();
            if (inserted == 0) throw conflict("Esiste già un gruppo con questo nome.");
            for (var slot : slots)
                jdbc.sql("INSERT INTO group_slot VALUES (current_org(),?,?,?)").params(id,slot.weekday(),slot.starts()).update();
            return new Result(id,slots.size());
        });
    }

    Result generate(String actor, UUID key, UUID id, Period period) {
        var month = period.month();
        if (month == null || month.getYear()<1 || month.getYear()>9999) throw invalid("Indica il mese da generare.");
        return commands.run(actor,key,"materialize",new Materialization(id,month),org -> {
            var schedule = jdbc.sql("SELECT id,name,therapist_id,room_id,duration_minutes,capacity FROM group_schedule WHERE org_id=current_org() AND id=?")
                    .param(id).query(GroupCalendar.Schedule.class).optional().orElseThrow(GroupCommands::unavailable);
            var slots = jdbc.sql("SELECT weekday,starts FROM group_slot WHERE org_id=current_org() AND schedule_id=? ORDER BY weekday,starts")
                    .param(id).query(WeeklySlot.class).list();
            var zone = ZoneId.of(org.timezone());
            int created = 0;
            for (var slot : slots) {
                var first = month.atDay(1).with(java.time.temporal.TemporalAdjusters.nextOrSame(DayOfWeek.of(slot.weekday())));
                for (var date = first; !date.isAfter(month.atEndOfMonth()); date = date.plusWeeks(1)) {
                    var local = date.atTime(slot.starts());
                    var offsets = zone.getRules().getValidOffsets(local);
                    if (offsets.size()!=1) throw invalid("La ricorrenza ha un orario ambiguo o inesistente il " + date + ".");
                    var start = local.atOffset(offsets.getFirst());
                    var end = start.plusMinutes(schedule.durationMinutes());
                    var session = UUID.randomUUID();
                    int inserted = jdbc.sql("""
                            INSERT INTO group_session(org_id,id,schedule_id,session_date,slot_start,starts_at,ends_at,capacity,policy_id)
                            SELECT current_org(),:session,:schedule,:day,:slot,:start,:end,least(:capacity,pol.capacity_limit),pol.id
                            FROM (SELECT 1) seed LEFT JOIN LATERAL (
                                SELECT id,capacity_limit FROM recovery_policy WHERE org_id=current_org() AND published_at IS NOT NULL
                                AND effective_from<=:day ORDER BY effective_from DESC LIMIT 1
                            ) pol ON true ON CONFLICT (org_id,schedule_id,session_date,slot_start) DO NOTHING
                            """).param("session",session).param("schedule",id).param("day",date).param("slot",slot.starts())
                            .param("start",start).param("end",end).param("capacity",schedule.capacity()).update();
                    if (inserted == 0) continue;
                    if (!jdbc.sql("SELECT group_resources_available(s) FROM group_session s WHERE org_id=current_org() AND id=?")
                            .param(session).query(Boolean.class).single())
                        throw conflict("Stanza, capienza o terapista indisponibili il " + date + ".");
                    jdbc.sql("""
                            INSERT INTO resource_allocation(org_id,session_id,resource_id,occupied,active)
                            SELECT current_org(),?,id,tstzrange(?,?,'[)'),true FROM schedule_resource
                            WHERE org_id=current_org() AND id IN (?,?)
                            """).params(session,start,end,schedule.therapistId(),schedule.roomId()).update();
                    created++;
                }
            }
            return new Result(id,created);
        });
    }

    private Resource resource(UUID id, String kind) {
        if (id == null) throw invalid("Seleziona stanza e terapista.");
        return jdbc.sql("SELECT opens_at,closes_at,group_capacity AS capacity FROM schedule_resource WHERE org_id=current_org() AND active AND kind=? AND id=?")
                .params(kind,id).query(Resource.class).optional().orElseThrow(GroupCommands::unavailable);
    }

    private static int positive(BigDecimal number, int max, String message) {
        if (number == null || number.signum() <= 0 || number.stripTrailingZeros().scale() > 0
                || number.compareTo(BigDecimal.valueOf(max))>0) throw invalid(message);
        return number.intValueExact();
    }
}
