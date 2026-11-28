package it.riabilapp.groups;

import java.time.*;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import static it.riabilapp.groups.GroupCommands.*;

@Service
class GroupMemberships {
    record Subscribe(UUID scheduleId, UUID patientId, LocalDate registeredOn) {}
    record Enroll(UUID subscriptionId) {}
    record Attendance(String status) {}
    private record Mark(UUID participantId, String status) {}
    private record Subscription(UUID patientId, UUID scheduleId, LocalDate monthStart) {}
    private record CurrentAttendance(String status, OffsetDateTime endsAt) {}
    private final JdbcClient jdbc;
    private final GroupCommands commands;

    GroupMemberships(JdbcClient jdbc, GroupCommands commands) { this.jdbc = jdbc; this.commands = commands; }

    Result subscribe(String actor, UUID key, Subscribe input) {
        return commands.run(actor,key,"subscribe",input,org -> {
            if (input.patientId()==null || input.scheduleId()==null || input.registeredOn()==null)
                throw invalid("Seleziona paziente, gruppo e data di sottoscrizione.");
            var date = input.registeredOn();
            if (date.getYear()<1 || date.isAfter(LocalDate.now(ZoneId.of(org.timezone())))) throw invalid("Verifica la data di sottoscrizione.");
            var month = YearMonth.from(date).plusMonths(1).atDay(1);
            var id = UUID.randomUUID();
            var valid = jdbc.sql("""
                    SELECT EXISTS (SELECT FROM patient WHERE org_id=current_org() AND active AND id=?) AND
                           EXISTS (SELECT FROM group_schedule WHERE org_id=current_org() AND id=?)
                    """).params(input.patientId(),input.scheduleId()).query(Boolean.class).single();
            if (!valid) throw unavailable();
            int added = jdbc.sql("""
                    INSERT INTO monthly_subscription(org_id,id,patient_id,schedule_id,registered_on,month_start)
                    VALUES (current_org(),?,?,?,?,?) ON CONFLICT (org_id,patient_id,schedule_id,month_start) DO NOTHING
                    """).params(id,input.patientId(),input.scheduleId(),date,month).update();
            if (added==0) throw conflict("Il paziente ha già questo abbonamento per il mese.");
            return new Result(id,1);
        });
    }

    Result enroll(String actor, UUID key, Enroll input) {
        return commands.run(actor,key,"enroll",input,org -> {
            var id = input.subscriptionId();
            if (id==null) throw invalid("Seleziona un abbonamento.");
            var sub = jdbc.sql("SELECT patient_id,schedule_id,month_start FROM monthly_subscription WHERE org_id=current_org() AND id=?")
                    .param(id).query(Subscription.class).optional().orElseThrow(GroupCommands::unavailable);
            int inserted = jdbc.sql("INSERT INTO group_enrollment VALUES (current_org(),?,?) ON CONFLICT DO NOTHING")
                    .params(id,sub.patientId()).update();
            if (inserted==0) return new Result(id,0);
            var until = sub.monthStart().plusMonths(1);
            int expected = jdbc.sql("""
                    SELECT count(*) FROM group_session WHERE org_id=current_org() AND NOT cancelled AND schedule_id=? AND session_date>=? AND session_date<?
                    """).params(sub.scheduleId(),sub.monthStart(),until).query(Integer.class).single();
            if (expected==0) throw conflict("Nessuna seduta attiva nel mese. Verifica il calendario del gruppo.");
            boolean unavailable = jdbc.sql("""
                    SELECT EXISTS(SELECT FROM group_session s JOIN patient p ON p.org_id=s.org_id AND p.id=?
                        WHERE s.org_id=current_org() AND NOT s.cancelled AND s.schedule_id=? AND s.session_date>=? AND s.session_date<?
                          AND (NOT group_resources_available(s) OR NOT patient_available(p,s.session_date)))
                    """).params(sub.patientId(),sub.scheduleId(),sub.monthStart(),until).query(Boolean.class).single();
            if (unavailable) throw conflict("Verifica la disponibilità del paziente e delle risorse per tutte le sedute.");
            boolean collision = jdbc.sql("""
                    SELECT EXISTS (SELECT FROM group_session s JOIN appointment a ON a.org_id=s.org_id AND a.patient_id=?
                        AND a.status <> 'CANCELLED' AND a.starts_at<s.ends_at AND s.starts_at<a.ends_at
                        WHERE s.org_id=current_org() AND NOT s.cancelled AND s.schedule_id=? AND s.session_date>=? AND s.session_date<?)
                    """).params(sub.patientId(),sub.scheduleId(),sub.monthStart(),until).query(Boolean.class).single();
            if (collision) throw conflict("Il paziente ha una visita individuale durante una seduta del mese.");
            boolean duplicate = jdbc.sql("""
                    SELECT EXISTS (SELECT FROM group_participation p JOIN group_session s ON (s.org_id,s.id)=(p.org_id,p.session_id)
                    WHERE p.org_id=current_org() AND p.patient_id=? AND p.status<>'RELEASED' AND NOT s.cancelled AND s.schedule_id=?
                    AND s.session_date >= ? AND s.session_date < ?)
                    """).params(sub.patientId(),sub.scheduleId(),sub.monthStart(),until).query(Boolean.class).single();
            if (duplicate) throw conflict("Il paziente ha già una partecipazione per una seduta del mese.");
            int booked = jdbc.sql("""
                    INSERT INTO group_participation(org_id,id,session_id,subscription_id,patient_id,capacity,seat_no,occupied,status)
                    SELECT s.org_id,gen_random_uuid(),s.id,?,?,s.capacity,free.seat_no,tstzrange(s.starts_at,s.ends_at,'[)'),'EXPECTED'
                    FROM group_session s CROSS JOIN LATERAL (
                        SELECT n AS seat_no FROM generate_series(1,s.capacity) n WHERE NOT EXISTS (
                            SELECT FROM group_participation p WHERE p.org_id=s.org_id AND p.session_id=s.id
                            AND p.seat_no=n AND p.status NOT IN ('ABSENT','RELEASED')) ORDER BY n LIMIT 1
                    ) free WHERE s.org_id=current_org() AND NOT s.cancelled AND s.schedule_id=? AND s.session_date>=? AND s.session_date<?
                    """).params(id,sub.patientId(),sub.scheduleId(),sub.monthStart(),until).update();
            if (booked != expected) throw conflict("Posti esauriti in almeno una seduta. Iscrizione mensile non confermata.");
            return new Result(id,booked);
        });
    }

    Result mark(String actor, UUID key, UUID id, Attendance input) {
        return commands.run(actor,key,"attendance",new Mark(id,input.status()),org -> {
            if (!"PRESENT".equals(input.status()) && !"ABSENT".equals(input.status())) throw invalid("Seleziona presente o assente.");
            var row = jdbc.sql("""
                    SELECT p.status,s.ends_at FROM group_participation p
                    JOIN group_session s ON (p.org_id,p.session_id)=(s.org_id,s.id) WHERE p.org_id=current_org() AND NOT s.cancelled AND p.id=? AND p.recovery_offer_id IS NULL
                    """).param(id).query(CurrentAttendance.class).optional().orElseThrow(GroupCommands::unavailable);
            if (row.status().equals(input.status())) return new Result(id,0);
            if (!row.status().equals("EXPECTED")) throw conflict("È già stato registrato un esito diverso.");
            if (row.endsAt().toInstant().isAfter(Instant.now())) throw conflict("Registra le presenze a seduta terminata.");
            jdbc.sql("UPDATE group_participation SET status=? WHERE org_id=current_org() AND id=?").params(input.status(),id).update();
            return new Result(id,1);
        });
    }
}
