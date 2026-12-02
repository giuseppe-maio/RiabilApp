package it.riabilapp.scheduling;

import it.riabilapp.identity.OrganizationContext;
import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.time.temporal.TemporalAdjusters;
import java.util.List;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

@Service
class AgendaReader {
    enum Period { day, week }
    record Patient(UUID id, String name, String homeLocation, boolean active) {}
    record Resource(UUID id, String name, String kind, LocalTime opensAt, LocalTime closesAt, boolean active) {}
    record ServicePlan(UUID id, String name, String locationKind, int durationMinutes, boolean needsRoom, boolean needsMachine) {}
    record Entry(UUID id, UUID patientId, UUID serviceId, UUID therapistId, UUID roomId, UUID machineId,
                 OffsetDateTime startsAt, OffsetDateTime endsAt, String place, String status, int version,
                 OffsetDateTime performedAt, UUID performedTherapistId, Integer actualMinutes, String amountDue,
                 UUID paymentId, String amountPaid, LocalDate paidOn, String paymentMethod, String remaining) {}
    record GroupEntry(UUID id, String name, String therapist, UUID roomId, String room, OffsetDateTime startsAt, OffsetDateTime endsAt, boolean cancelled) {}
    record Day(LocalDate date, String timezone, List<Patient> patients, List<Resource> resources,
               List<ServicePlan> services, List<Entry> appointments, List<GroupEntry> groupSessions) {}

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

    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    public Day read(String actor, LocalDate date, UUID therapist, UUID room, Period period, boolean preferPopulatedWeek) {
        var org = organizations.open(actor);
        var zone = ZoneId.of(org.timezone());
        var selected = date == null ? LocalDate.now(zone) : date;
        var first = period == Period.week ? selected.with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY)) : selected;
        if (preferPopulatedWeek && period == Period.week && date == null && therapist == null && room == null) {
            var preferred = selected.getDayOfWeek().getValue() >= 6 ? first.plusWeeks(1) : first;
            first = nearestPopulatedWeek(preferred, zone);
        }
        var until = first.plusDays(period == Period.week ? 5 : 1);
        var events = jdbc.sql("""
                SELECT a.id, a.patient_id, a.service_id, a.starts_at, a.ends_at, a.place, a.status, a.version,
                       v.performed_at, v.therapist_id AS performed_therapist_id, v.actual_minutes,
                       b.amount_due::text AS amount_due, b.last_id AS payment_id, b.amount_paid::text AS amount_paid,
                       b.last_date AS paid_on, b.last_method AS payment_method, b.remaining::text AS remaining,
                       (array_agg(r.id) FILTER (WHERE r.kind='THERAPIST'))[1] AS therapist_id,
                       (array_agg(r.id) FILTER (WHERE r.kind='ROOM'))[1] AS room_id,
                       (array_agg(r.id) FILTER (WHERE r.kind='MACHINE'))[1] AS machine_id
                FROM appointment a JOIN resource_allocation x ON x.org_id=a.org_id AND x.appointment_id=a.id
                JOIN schedule_resource r ON r.org_id=x.org_id AND r.id=x.resource_id
                LEFT JOIN performed_service v ON (v.org_id,v.appointment_id)=(a.org_id,a.id)
                LEFT JOIN billing_position b ON (b.org_id,b.id)=(a.org_id,a.id) AND b.kind='VISIT'
                WHERE a.org_id=current_org() AND a.starts_at < :until AND a.ends_at > :since
                GROUP BY a.org_id, a.id, v.org_id, v.appointment_id, b.amount_due,b.last_id,b.amount_paid,b.last_date,b.last_method,b.remaining
                HAVING (CAST(:therapist AS uuid) IS NULL OR bool_or(r.kind='THERAPIST' AND r.id=:therapist))
                   AND (CAST(:room AS uuid) IS NULL OR bool_or(r.kind='ROOM' AND r.id=:room))
                ORDER BY a.starts_at, a.id
                """).param("since", first.atStartOfDay(zone).toOffsetDateTime())
                .param("until", until.atStartOfDay(zone).toOffsetDateTime())
                .param("therapist", therapist).param("room", room).query(Entry.class).list();
        var groups = jdbc.sql("""
                SELECT s.id,g.name,t.name AS therapist,r.id AS room_id,r.name AS room,s.starts_at,s.ends_at,s.cancelled FROM group_session s
                JOIN group_schedule g ON (g.org_id,g.id)=(s.org_id,s.schedule_id)
                JOIN schedule_resource t ON (t.org_id,t.id)=(g.org_id,g.therapist_id)
                JOIN schedule_resource r ON (r.org_id,r.id)=(g.org_id,g.room_id)
                WHERE s.org_id=current_org() AND s.session_date>=:first AND s.session_date<:until
                  AND (CAST(:therapist AS uuid) IS NULL OR t.id=:therapist)
                  AND (CAST(:room AS uuid) IS NULL OR r.id=:room)
                ORDER BY s.starts_at,g.name,s.id
                """).param("first",first).param("until",until).param("therapist",therapist).param("room",room).query(GroupEntry.class).list();
        return new Day(first, zone.getId(),
                jdbc.sql("SELECT id,name,home_location,active FROM patient WHERE org_id=current_org() ORDER BY name,id").query(Patient.class).list(),
                jdbc.sql("SELECT id,name,kind,opens_at,closes_at,active FROM schedule_resource WHERE org_id=current_org() ORDER BY name,id").query(Resource.class).list(),
                jdbc.sql(PLANS + " ORDER BY s.name,s.id").query(ServicePlan.class).list(), events, groups);
    }

    private LocalDate nearestPopulatedWeek(LocalDate preferred, ZoneId zone) {
        return jdbc.sql("""
                WITH event_dates AS (
                    SELECT (starts_at AT TIME ZONE :zone)::date AS day FROM appointment WHERE org_id=current_org()
                    UNION ALL
                    SELECT session_date FROM group_session WHERE org_id=current_org()
                ), weeks AS (
                    SELECT DISTINCT (day - (extract(isodow FROM day)::int - 1)) AS monday
                    FROM event_dates WHERE extract(isodow FROM day) <= 5
                )
                SELECT monday FROM weeks ORDER BY abs(monday - CAST(:preferred AS date)), monday DESC LIMIT 1
                """).param("zone", zone.getId()).param("preferred", preferred).query(LocalDate.class).optional().orElse(preferred);
    }
}
