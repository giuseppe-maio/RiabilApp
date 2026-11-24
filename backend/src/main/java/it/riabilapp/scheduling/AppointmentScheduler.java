package it.riabilapp.scheduling;

import it.riabilapp.identity.OrganizationContext;
import java.time.LocalDateTime;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import tools.jackson.databind.ObjectMapper;

@Service
class AppointmentScheduler {
    record Booking(UUID patientId, UUID serviceId, UUID therapistId, UUID roomId, UUID machineId,
                   LocalDateTime start, String reason) {}
    record Receipt(UUID id, int version, String status) {}
    record Existing(UUID patientId, UUID serviceId, int version, String status) {}
    record Command(String operation, UUID target, Integer expectedVersion, Booking booking, String reason) {}
    record Visit(OffsetDateTime startsAt, OffsetDateTime endsAt, String place) {}
    record SavedCommand(String hash, UUID id, int version, String status) {}

    private final JdbcClient jdbc;
    private final OrganizationContext organizations;
    private final ObjectMapper json;
    private final TravelTimePort travel;

    AppointmentScheduler(JdbcClient jdbc, OrganizationContext organizations, ObjectMapper json, TravelTimePort travel) {
        this.jdbc = jdbc;
        this.organizations = organizations;
        this.json = json;
        this.travel = travel;
    }

    @Transactional
    public Receipt execute(String actor, UUID key, Command command) {
        var org = organizations.open(actor);
        // Serializza i comandi di agenda per organizzazione fino al commit, anche se il giorno è vuoto.
        jdbc.sql("SELECT pg_advisory_xact_lock(hashtextextended(CAST(? AS text),0))")
                .param(org.id()).query((rs, row) -> true).single();
        var hash = jdbc.sql("SELECT encode(sha256(convert_to(?, 'UTF8')), 'hex')")
                .param(json.writeValueAsString(command)).query(String.class).single();
        var saved = jdbc.sql("""
                SELECT encode(payload_hash,'hex') AS hash, appointment_id AS id, version, status FROM agenda_command
                WHERE org_id=current_org() AND actor=? AND operation=? AND request_key=?
                """).params(actor, command.operation(), key).query(SavedCommand.class).optional();
        if (saved.isPresent()) {
            var old = saved.get();
            if (!old.hash().equals(hash)) throw conflict("Chiave di ripetizione già usata per un altro comando.");
            return new Receipt(old.id(), old.version(), old.status());
        }

        var id = command.target() == null ? UUID.randomUUID() : command.target();
        int version = command.target() == null ? 1 : nextVersion(command);
        boolean cancel = command.operation().equals("cancel");
        if (cancel) {
            jdbc.sql("UPDATE appointment SET status='CANCELLED', version=? WHERE org_id=current_org() AND id=?").params(version,id).update();
            jdbc.sql("UPDATE resource_allocation SET active=false WHERE org_id=current_org() AND appointment_id=?").param(id).update();
        } else {
            book(id, version, command.booking(), ZoneId.of(org.timezone()));
        }
        var result = new Receipt(id, version, cancel ? "CANCELLED" : "BOOKED");
        jdbc.sql("""
                INSERT INTO agenda_command(org_id,actor,operation,request_key,payload_hash,appointment_id,version,status,reason)
                VALUES (current_org(),:actor,:operation,:key,decode(:hash,'hex'),:id,:version,:status,:reason)
                """).param("actor", actor).param("operation", command.operation()).param("key", key)
                .param("hash",hash).param("id",id).param("version",version).param("status",result.status())
                .param("reason",command.reason()).update();
        return result;
    }

    private int nextVersion(Command command) {
        var old = jdbc.sql("SELECT patient_id,service_id,version,status FROM appointment WHERE org_id=current_org() AND id=?")
                .param(command.target()).query(Existing.class).optional().orElseThrow(AppointmentScheduler::unavailable);
        if (command.expectedVersion() != old.version()) {
            throw new ResponseStatusException(HttpStatus.PRECONDITION_FAILED, "Appuntamento aggiornato. Ricarica l’agenda.");
        }
        if (!old.status().equals("BOOKED")) throw conflict("Appuntamento già annullato.");
        if (command.reason() == null || command.reason().isBlank() || command.reason().length() > 250) {
            throw invalid("Inserisci una motivazione da 1 a 250 caratteri.");
        }
        var booking = command.booking();
        if (booking != null && (!old.patientId().equals(booking.patientId()) || !old.serviceId().equals(booking.serviceId()))) {
            throw invalid("Lo spostamento conserva paziente e prestazione.");
        }
        return old.version() + 1;
    }

    private void book(UUID id, int version, Booking b, ZoneId zone) {
        if (b == null || b.start() == null || b.patientId() == null || b.serviceId() == null || b.therapistId() == null)
            throw invalid("Seleziona paziente, prestazione, terapista e orario.");
        var offsets = zone.getRules().getValidOffsets(b.start());
        if (offsets.size() != 1 || b.start().getSecond() != 0 || b.start().getNano() != 0)
            throw invalid("Indica un orario locale valido con precisione al minuto.");
        var plan = jdbc.sql(AgendaReader.PLANS + " AND s.id=?").param(b.serviceId())
                .query(AgendaReader.ServicePlan.class).optional().orElseThrow(AppointmentScheduler::unavailable);
        var patient = jdbc.sql("SELECT id,name,home_location FROM patient WHERE org_id=current_org() AND id=?")
                .param(b.patientId()).query(AgendaReader.Patient.class).optional().orElseThrow(AppointmentScheduler::unavailable);
        if (plan.needsRoom() != (b.roomId() != null) || plan.needsMachine() != (b.machineId() != null))
            throw invalid("Le risorse selezionate devono corrispondere alla prestazione.");
        var start = b.start().atOffset(offsets.getFirst());
        var end = start.plusMinutes(plan.durationMinutes());
        var resources = new ArrayList<AgendaReader.Resource>();
        resources.add(resource(b.therapistId(), "THERAPIST"));
        String place = patient.homeLocation();
        if (plan.needsRoom()) {
            var room = resource(b.roomId(), "ROOM");
            resources.add(room);
            place = room.name();
        }
        if (plan.needsMachine()) resources.add(resource(b.machineId(), "MACHINE"));
        if (place == null || place.isBlank()) throw invalid("Luogo della visita da verificare.");
        var localEnd = end.atZoneSameInstant(zone);
        for (var resource : resources) {
            if (!b.start().toLocalDate().equals(localEnd.toLocalDate()) || b.start().toLocalTime().isBefore(resource.opensAt())
                    || localEnd.toLocalTime().isAfter(resource.closesAt())) {
                throw conflict("Risorsa fuori disponibilità: " + resource.name());
            }
        }
        if (plan.locationKind().equals("HOME")) checkTravel(id, b.therapistId(), start, end, place);
        if (version == 1) {
            jdbc.sql("""
                    INSERT INTO appointment(org_id,id,patient_id,service_id,starts_at,ends_at,place,status,version)
                    VALUES (current_org(),?,?,?,?,?,?,'BOOKED',1)
                    """).params(id,b.patientId(),b.serviceId(),start,end,place).update();
        } else {
            jdbc.sql("UPDATE appointment SET starts_at=?,ends_at=?,place=?,version=? WHERE org_id=current_org() AND id=?")
                    .params(start,end,place,version,id).update();
            jdbc.sql("DELETE FROM resource_allocation WHERE org_id=current_org() AND appointment_id=?").param(id).update();
        }
        for (var r : resources) {
            jdbc.sql("""
                    INSERT INTO resource_allocation(org_id,appointment_id,resource_id,occupied,active)
                    VALUES (current_org(),?,?,tstzrange(?,?,'[)'),true)
                    """)
                    .params(id,r.id(),start,end).update();
        }
    }

    private AgendaReader.Resource resource(UUID id, String kind) {
        return jdbc.sql("SELECT id,name,kind,opens_at,closes_at FROM schedule_resource WHERE org_id=current_org() AND id=? AND kind=?")
                .params(id,kind).query(AgendaReader.Resource.class).optional().orElseThrow(AppointmentScheduler::unavailable);
    }

    private void checkTravel(UUID id, UUID therapist, OffsetDateTime start, OffsetDateTime end, String place) {
        String visits = """
                SELECT a.starts_at,a.ends_at,a.place FROM appointment a JOIN resource_allocation x
                ON x.org_id=a.org_id AND x.appointment_id=a.id
                WHERE a.org_id=current_org() AND x.active AND x.resource_id=? AND a.id<>?
                """;
        var previous = jdbc.sql(visits + " AND a.ends_at<=? ORDER BY a.ends_at DESC LIMIT 1")
                .params(therapist,id,start).query(Visit.class).optional();
        if (previous.isPresent() && previous.get().endsAt().plus(travel.between(previous.get().place(),place)).isAfter(start))
            throw conflict("Tempo insufficiente per arrivare dalla visita precedente.");
        var next = jdbc.sql(visits + " AND a.starts_at>=? ORDER BY a.starts_at LIMIT 1")
                .params(therapist,id,end).query(Visit.class).optional();
        if (next.isPresent() && end.plus(travel.between(place,next.get().place())).isAfter(next.get().startsAt()))
            throw conflict("Tempo insufficiente per raggiungere la visita successiva.");
    }

    private static ResponseStatusException unavailable() {
        return new ResponseStatusException(HttpStatus.NOT_FOUND, "Elemento non disponibile nell’agenda.");
    }

    static ResponseStatusException invalid(String message) { return new ResponseStatusException(HttpStatus.BAD_REQUEST, message); }
    static ResponseStatusException conflict(String message) { return new ResponseStatusException(HttpStatus.CONFLICT, message); }
}
