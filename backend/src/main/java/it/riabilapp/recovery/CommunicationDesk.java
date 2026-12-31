package it.riabilapp.recovery;

import it.riabilapp.identity.OrganizationContext;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;
import static it.riabilapp.groups.GroupCommands.center;

@Service
class CommunicationDesk {
    record Patient(UUID id,String name) {}
    record Permission(UUID patientId,String channel,int version,String recipient,boolean allowed,String evidence,String actor,OffsetDateTime recordedAt) {}
    record Event(UUID id,UUID offerId,String channel,String recipient,String event,OffsetDateTime occurredAt,String actor) {}
    record Message(UUID id,UUID rightId,UUID patientId,String patient,String groupName,OffsetDateTime startsAt,
                   String state,String delivery,String reply,UUID token,Integer version,int responseMinutes,OffsetDateTime deadline) {}
    record Decision(UUID runId,UUID rightId,UUID originId,UUID sessionId,UUID offerId,String patient,String groupName,OffsetDateTime startsAt,
                    OffsetDateTime priorityAt,OffsetDateTime evaluatedAt,Integer version,String reason,
                     String[] exclusions,Integer dailyCount,Integer weeklyCount,Integer weeklyRecoveries,
                     Integer dailyLimit,Integer weeklyLimit,Integer weeklyRecoveryLimit,String allowedHours,String blockedHours) {}
    record Call(UUID id,UUID offerId,String actor,OffsetDateTime startedAt,OffsetDateTime reviewAt,OffsetDateTime flaggedAt,
                String outcome,OffsetDateTime resolvedAt,String resolvedBy,String reason,String recipient,int permissionVersion) {}
    record Absence(UUID id,String patient,java.time.LocalDate starts,java.time.LocalDate ends,int sessions,
                   int version,String actor,OffsetDateTime recordedAt,OffsetDateTime communicatedAt,String reason) {}
    record Work(UUID id,String patient,String groupName,java.time.LocalDate sessionDate,String state,OffsetDateTime expiresAt,
                Integer version,boolean underReview,String waiverReason,String waivedBy,OffsetDateTime waivedAt) {}
    record Board(OffsetDateTime now,String timezone,List<RecoveryPolicies.Policy> policies,List<Patient> patients,
                 List<Permission> permissions,List<Message> messages,List<Event> events,List<MessageInbox.Item> inbox,List<Decision> decisions,
                 List<Call> calls,List<Absence> periods,List<Work> rights) {}
    private final JdbcClient jdbc;
    private final OrganizationContext orgs;
    private final RecoveryPolicies policies;
    private final RecoveryLifecycle life;
    private final RecoveryMatcher matcher;
    CommunicationDesk(JdbcClient jdbc,OrganizationContext orgs,RecoveryPolicies policies,RecoveryLifecycle life,RecoveryMatcher matcher) {
        this.jdbc=jdbc;this.orgs=orgs;this.policies=policies;this.life=life;this.matcher=matcher;
    }
    @Transactional(readOnly=true,isolation=Isolation.REPEATABLE_READ)
    public Board read(String actor) {
        var org=center(orgs.open(actor));
        var patients=jdbc.sql("SELECT id,name FROM patient WHERE org_id=current_org() ORDER BY name,id").query(Patient.class).list();
        var permissions=jdbc.sql("""
                SELECT patient_id,channel,version,recipient,allowed,evidence,actor,recorded_at FROM channel_permission
                WHERE org_id=current_org() ORDER BY patient_id,channel,version DESC
                """).query(Permission.class).list();
        var messages=jdbc.sql("""
                SELECT o.id,o.right_id,p.patient_id,person.name AS patient,g.name AS group_name,s.starts_at,
                       o.state,o.delivery,o.reply,o.reply_token AS token,pol.version,o.response_minutes,o.deadline
                FROM recovery_offer o JOIN group_participation p ON (p.org_id,p.recovery_offer_id)=(o.org_id,o.id)
                JOIN patient person ON (person.org_id,person.id)=(p.org_id,p.patient_id)
                JOIN group_session s ON (s.org_id,s.id)=(o.org_id,o.session_id)
                JOIN group_schedule g ON (g.org_id,g.id)=(s.org_id,s.schedule_id)
                LEFT JOIN recovery_policy pol ON (pol.org_id,pol.id)=(o.org_id,o.policy_id)
                WHERE o.org_id=current_org() ORDER BY o.created_at DESC,o.sequence_no DESC,o.id
                """).query(Message.class).list();
        var events=jdbc.sql("""
                SELECT id,offer_id,channel,recipient,event,occurred_at,actor FROM communication_event
                WHERE org_id=current_org() ORDER BY occurred_at,id
                """).query(Event.class).list();
        var decisions=jdbc.sql("""
                SELECT d.run_id,d.right_id,r.origin_id,d.session_id,d.offer_id,person.name AS patient,g.name AS group_name,s.starts_at,
                       d.priority_at,d.evaluated_at,pol.version,d.reason,array_to_string(d.exclusions,',') AS exclusions,
                       d.daily_count,d.weekly_count,d.weekly_recoveries,
                       pol.daily_limit,pol.weekly_limit,pol.weekly_recovery_limit,d.allowed_hours,d.blocked_hours
                FROM recovery_match_decision d JOIN recovery_right r ON (r.org_id,r.id)=(d.org_id,d.right_id)
                JOIN group_participation p ON (p.org_id,p.id)=(r.org_id,r.origin_id)
                JOIN patient person ON (person.org_id,person.id)=(p.org_id,p.patient_id)
                JOIN group_session s ON (s.org_id,s.id)=(d.org_id,d.session_id)
                JOIN group_schedule g ON (g.org_id,g.id)=(s.org_id,s.schedule_id)
                LEFT JOIN recovery_policy pol ON (pol.org_id,pol.id)=(d.org_id,d.policy_id)
                WHERE d.org_id=current_org() ORDER BY d.evaluated_at DESC,d.run_id,d.priority_at,d.right_id
                """).query(Decision.class).list();
        var calls=jdbc.sql("""
                SELECT a.id,a.offer_id,a.actor,a.started_at,a.review_at,a.flagged_at,a.outcome,a.resolved_at,a.resolved_by,
                       a.reason,c.recipient,c.version AS permission_version
                FROM manual_contact a JOIN channel_permission c ON (c.org_id,c.id)=(a.org_id,a.permission_id)
                WHERE a.org_id=current_org() ORDER BY a.started_at DESC,a.id
                """).query(Call.class).list();
        var periods=jdbc.sql("""
                SELECT a.id,p.name AS patient,a.starts,a.ends,cardinality(a.origins) AS sessions,pol.version,
                       a.actor,a.recorded_at,a.communicated_at,a.reason
                FROM recovery_period a JOIN patient p ON (p.org_id,p.id)=(a.org_id,a.patient_id)
                JOIN recovery_policy pol ON (pol.org_id,pol.id)=(a.org_id,a.policy_id)
                WHERE a.org_id=current_org() ORDER BY a.recorded_at DESC,a.id
                """).query(Absence.class).list();
        var rights=jdbc.sql("""
                SELECT r.id,a.name AS patient,g.name AS group_name,s.session_date,r.state,r.expires_at,pol.version,
                       EXISTS(SELECT FROM attendance_correction c WHERE (c.org_id,c.right_id)=(r.org_id,r.id)
                              AND c.state='REVIEW') AS under_review,
                       w.reason AS waiver_reason,w.actor AS waived_by,w.recorded_at AS waived_at
                FROM recovery_right r JOIN group_participation p ON (p.org_id,p.id)=(r.org_id,r.origin_id)
                JOIN patient a ON (a.org_id,a.id)=(p.org_id,p.patient_id)
                JOIN group_session s ON (s.org_id,s.id)=(p.org_id,p.session_id)
                JOIN group_schedule g ON (g.org_id,g.id)=(s.org_id,s.schedule_id)
                LEFT JOIN recovery_policy pol ON (pol.org_id,pol.id)=(r.org_id,r.policy_id)
                LEFT JOIN recovery_waiver w ON (w.org_id,w.right_id)=(r.org_id,r.id)
                WHERE r.org_id=current_org() AND r.state IN ('WAITING','OFFERED','BOOKED','TO_RECONCILE','WAIVED')
                ORDER BY r.priority_at,r.id
                """).query(Work.class).list();
        return new Board(life.now(),org.timezone(),policies.list(),patients,permissions,messages,events,
                jdbc.sql(MessageInbox.ITEMS+" ORDER BY received_at DESC,id").query(MessageInbox.Item.class).list(),decisions,calls,periods,rights);
    }
    @Transactional(readOnly=true,isolation=Isolation.REPEATABLE_READ)
    public List<RecoveryMatcher.Candidate> preview(String actor,UUID session) {
        center(orgs.open(actor)); matcher.requireSession(session);
        return matcher.candidates(session,life.now());
    }
}
