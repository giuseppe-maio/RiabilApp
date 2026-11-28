package it.riabilapp.groups;

import it.riabilapp.identity.OrganizationContext;
import java.time.*;
import java.util.List;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

@Service
class GroupCalendar {
    record Patient(UUID id, String name, boolean active) {}
    record Resource(UUID id, String name, String kind, Integer capacity, boolean active) {}
    record Schedule(UUID id, String name, UUID therapistId, UUID roomId, int durationMinutes, int capacity) {}
    record Slot(UUID scheduleId, int weekday, LocalTime starts) {}
    record Session(UUID id, UUID scheduleId, LocalDate sessionDate, LocalTime starts, OffsetDateTime startsAt, OffsetDateTime endsAt,
                   int capacity, int occupied, int present, int absent, boolean cancelled,Integer policyVersion) {}
    record Subscription(UUID id, UUID scheduleId, UUID patientId, LocalDate registeredOn, LocalDate monthStart,
                        LocalDate monthEnd, boolean enrolled) {}
    record Participant(UUID id, UUID sessionId, UUID patientId, UUID subscriptionId, String status, UUID recoveryOfferId, boolean personalAbsence) {}
    record Additional(UUID id, UUID originSessionId, String state, OffsetDateTime cancelledAt, String cancelledBy, String reason) {}
    record Snapshot(UUID additionalId, UUID participationId, UUID patientId, String patientName, UUID subscriptionId, String category,
                    String participationStatus, int seatNo, UUID rightId, String rightState, UUID offerId, String offerState, String delivery, Integer attempt) {}
    record Month(YearMonth month, LocalDate today, String timezone, List<Patient> patients, List<Resource> resources,
                 List<Schedule> schedules, List<Slot> slots, List<Session> sessions, List<Subscription> subscriptions,
                 List<Participant> participants, List<Additional> additionalSessions, List<Snapshot> cancellationParticipants) {}

    private final OrganizationContext organizations;
    private final JdbcClient jdbc;

    GroupCalendar(OrganizationContext organizations, JdbcClient jdbc) { this.organizations = organizations; this.jdbc = jdbc; }

    @Transactional(readOnly=true, isolation=Isolation.REPEATABLE_READ)
    public Month read(String actor, YearMonth requested) {
        var org = GroupCommands.center(organizations.open(actor));
        var today = LocalDate.now(ZoneId.of(org.timezone()));
        var month = requested == null ? YearMonth.from(today).plusMonths(1) : requested;
        if (month.getYear()<1 || month.getYear()>9999) throw GroupCommands.invalid("Indica un mese valido.");
        var from = month.atDay(1);
        var until = month.atEndOfMonth();
        var sessions = jdbc.sql("""
                SELECT s.id,s.schedule_id,s.session_date,s.slot_start AS starts,s.starts_at,s.ends_at,s.capacity,s.cancelled,
                    count(p.id) FILTER (WHERE p.status NOT IN ('ABSENT','RELEASED')) AS occupied,
                    count(p.id) FILTER (WHERE p.status='PRESENT') AS present,count(p.id) FILTER (WHERE p.status='ABSENT') AS absent,
                    (SELECT version FROM recovery_policy pol WHERE (pol.org_id,pol.id)=(s.org_id,s.policy_id)) AS policy_version
                FROM group_session s LEFT JOIN group_participation p ON (p.org_id,p.session_id)=(s.org_id,s.id)
                WHERE s.org_id=current_org() AND s.session_date BETWEEN ? AND ?
                GROUP BY s.org_id,s.id ORDER BY s.session_date,s.slot_start,s.id
                """).params(from,until).query(Session.class).list();
        var subscriptions = jdbc.sql("""
                SELECT s.id,s.schedule_id,s.patient_id,s.registered_on,s.month_start,
                    (s.month_start+interval '1 month - 1 day')::date AS month_end,e.subscription_id IS NOT NULL AS enrolled
                FROM monthly_subscription s LEFT JOIN group_enrollment e ON (s.org_id,s.id)=(e.org_id,e.subscription_id)
                WHERE s.org_id=current_org() AND s.month_start=? ORDER BY s.registered_on,s.id
                """).param(from).query(Subscription.class).list();
        var participants = jdbc.sql("""
                SELECT p.id,p.session_id,p.patient_id,p.subscription_id,p.status,p.recovery_offer_id,
                    EXISTS(SELECT FROM recovery_right r WHERE (r.org_id,r.origin_id)=(p.org_id,p.id) AND r.state<>'WITHDRAWN') AS personal_absence
                FROM group_participation p
                JOIN group_session s ON (s.org_id,s.id)=(p.org_id,p.session_id) JOIN patient a ON (a.org_id,a.id)=(p.org_id,p.patient_id)
                WHERE s.org_id=current_org() AND p.status <> 'RELEASED' AND NOT s.cancelled AND s.session_date BETWEEN ? AND ? ORDER BY a.name,p.id
                """).params(from,until).query(Participant.class).list();
        var additional = jdbc.sql("""
                SELECT a.id,a.origin_session_id,a.state,a.cancelled_at,a.cancelled_by,a.reason FROM additional_session a
                JOIN group_session s ON (s.org_id,s.id)=(a.org_id,a.origin_session_id)
                WHERE a.org_id=current_org() AND s.session_date BETWEEN ? AND ? ORDER BY s.starts_at,a.id
                """).params(from,until).query(Additional.class).list();
        var snapshots = jdbc.sql("""
                SELECT p.additional_id,p.participation_id,p.patient_id,p.patient_name,p.subscription_id,p.category,p.participation_status,
                    p.seat_no,p.right_id,p.right_state,p.offer_id,p.offer_state,p.delivery,p.attempt
                FROM cancellation_participant p JOIN additional_session a ON (a.org_id,a.id)=(p.org_id,p.additional_id)
                JOIN group_session s ON (s.org_id,s.id)=(a.org_id,a.origin_session_id)
                WHERE p.org_id=current_org() AND s.session_date BETWEEN ? AND ? ORDER BY p.patient_name,p.participation_id
                """).params(from,until).query(Snapshot.class).list();
        return new Month(month,today,org.timezone(),
                jdbc.sql("SELECT id,name,active FROM patient WHERE org_id=current_org() ORDER BY name").query(Patient.class).list(),
                jdbc.sql("""
                        SELECT id,name,kind,group_capacity AS capacity,active FROM schedule_resource
                        WHERE org_id=current_org() AND kind IN ('THERAPIST','ROOM') ORDER BY name
                        """).query(Resource.class).list(),
                jdbc.sql("SELECT id,name,therapist_id,room_id,duration_minutes,capacity FROM group_schedule WHERE org_id=current_org() ORDER BY name")
                        .query(Schedule.class).list(),
                jdbc.sql("SELECT schedule_id,weekday,starts FROM group_slot WHERE org_id=current_org() ORDER BY weekday,starts")
                        .query(Slot.class).list(), sessions, subscriptions, participants, additional, snapshots);
    }
}
