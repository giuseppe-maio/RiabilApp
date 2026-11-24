package it.riabilapp.scheduling;

import it.riabilapp.identity.OrganizationContext;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.util.List;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
class AgendaReader {
    record Patient(UUID id, String name, String homeLocation) {}
    record Resource(UUID id, String name, String kind, LocalTime opensAt, LocalTime closesAt) {}
    record ServicePlan(UUID id, String name, String locationKind, int durationMinutes, boolean needsRoom, boolean needsMachine) {}
    record Entry(UUID id, UUID patientId, UUID serviceId, UUID therapistId, UUID roomId, UUID machineId,
                 OffsetDateTime startsAt, OffsetDateTime endsAt, String place, String status, int version) {}
    record Day(LocalDate date, String timezone, List<Patient> patients, List<Resource> resources,
               List<ServicePlan> services, List<Entry> appointments) {}

    static final String PLANS = """
            SELECT s.id, s.name, s.location_kind, p.duration_minutes, p.needs_room, p.needs_machine
            FROM individual_service_plan p JOIN service_definition s ON s.org_id=p.org_id AND s.id=p.service_id
            WHERE p.org_id=current_org() AND s.mode='INDIVIDUAL'
            """;
    private final JdbcClient jdbc;
    private final OrganizationContext organizations;

    AgendaReader(JdbcClient jdbc, OrganizationContext organizations) {
        this.jdbc = jdbc;
        this.organizations = organizations;
    }

    @Transactional(readOnly = true)
    public Day read(String actor, LocalDate date, UUID therapist) {
        var org = organizations.open(actor);
        var zone = ZoneId.of(org.timezone());
        var day = date == null ? LocalDate.now(zone) : date;
        var events = jdbc.sql("""
                SELECT a.id, a.patient_id, a.service_id, a.starts_at, a.ends_at, a.place, a.status, a.version,
                       (array_agg(r.id) FILTER (WHERE r.kind='THERAPIST'))[1] AS therapist_id,
                       (array_agg(r.id) FILTER (WHERE r.kind='ROOM'))[1] AS room_id,
                       (array_agg(r.id) FILTER (WHERE r.kind='MACHINE'))[1] AS machine_id
                FROM appointment a JOIN resource_allocation x ON x.org_id=a.org_id AND x.appointment_id=a.id
                JOIN schedule_resource r ON r.org_id=x.org_id AND r.id=x.resource_id
                WHERE a.org_id=current_org() AND a.starts_at < :until AND a.ends_at > :since
                GROUP BY a.org_id, a.id
                HAVING CAST(:therapist AS uuid) IS NULL OR bool_or(r.kind='THERAPIST' AND r.id=:therapist)
                ORDER BY a.starts_at, a.id
                """).param("since", day.atStartOfDay(zone).toOffsetDateTime())
                .param("until", day.plusDays(1).atStartOfDay(zone).toOffsetDateTime())
                .param("therapist", therapist).query(Entry.class).list();
        return new Day(day, zone.getId(),
                jdbc.sql("SELECT id,name,home_location FROM patient WHERE org_id=current_org() ORDER BY name,id").query(Patient.class).list(),
                jdbc.sql("SELECT id,name,kind,opens_at,closes_at FROM schedule_resource WHERE org_id=current_org() ORDER BY name,id").query(Resource.class).list(),
                jdbc.sql(PLANS + " ORDER BY s.name,s.id").query(ServicePlan.class).list(), events);
    }
}
