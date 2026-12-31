package it.riabilapp.recovery;

import it.riabilapp.groups.GroupCommands;
import it.riabilapp.identity.OrganizationContext;
import java.time.*;
import java.util.List;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

@Service
class RecoveryBoard {
    record Right(UUID id, UUID originId, UUID subscriptionId, String patient, String groupName, LocalDate sessionDate,
                 OffsetDateTime communicatedAt, OffsetDateTime recordedAt, OffsetDateTime priorityAt,
                 OffsetDateTime expiresAt, OffsetDateTime reentryAt, LocalDate availableFrom,String availabilityQuality,LocalDate unavailableFrom,LocalDate unavailableThrough,String endQuality,String state,String reason,Integer policyVersion) {}
    record Offer(UUID id, UUID rightId, UUID sessionId, UUID previousId, int sequenceNo, String groupName,
                 OffsetDateTime startsAt, OffsetDateTime endsAt, int responseMinutes, String state, String delivery,
                 OffsetDateTime deliveredAt, OffsetDateTime deadline, UUID replyToken, String reply,
                 OffsetDateTime receivedAt, Integer attempt, String participationStatus,Integer policyVersion,String deliveryChannel,boolean pendingCall) {}
    record Board(OffsetDateTime now, boolean simulated, List<Right> rights, List<Offer> offers) {}
    private final OrganizationContext orgs;
    private final RecoveryLifecycle life;
    private final JdbcClient jdbc;
    RecoveryBoard(OrganizationContext orgs,RecoveryLifecycle life,JdbcClient jdbc) {this.orgs=orgs;this.life=life;this.jdbc=jdbc;}

    @Transactional(readOnly=true,isolation=Isolation.REPEATABLE_READ)
    public Board read(String actor) {
        GroupCommands.center(orgs.open(actor));
        var rights=jdbc.sql("""
                SELECT r.id,r.origin_id,p.subscription_id,a.name AS patient,g.name AS group_name,s.session_date,
                    r.communicated_at,r.recorded_at,r.priority_at,r.expires_at,r.reentry_at,r.available_from,r.availability_quality,r.unavailable_from,r.unavailable_through,r.end_quality,r.state,r.reason,pol.version AS policy_version
                FROM recovery_right r JOIN group_participation p ON (p.org_id,p.id)=(r.org_id,r.origin_id)
                LEFT JOIN recovery_policy pol ON (pol.org_id,pol.id)=(r.org_id,r.policy_id)
                JOIN patient a ON (a.org_id,a.id)=(p.org_id,p.patient_id)
                JOIN group_session s ON (s.org_id,s.id)=(p.org_id,p.session_id)
                JOIN group_schedule g ON (g.org_id,g.id)=(s.org_id,s.schedule_id)
                WHERE r.org_id=current_org() ORDER BY r.priority_at,r.id
                """).query(Right.class).list();
        var offers=jdbc.sql("""
                SELECT o.id,o.right_id,o.session_id,o.previous_id,o.sequence_no,g.name AS group_name,s.starts_at,s.ends_at,
                    o.response_minutes,o.state,o.delivery,o.delivered_at,o.deadline,o.reply_token,o.reply,o.received_at,o.attempt,
                    p.status AS participation_status,pol.version AS policy_version,e.channel AS delivery_channel,
                    EXISTS(SELECT FROM manual_contact a WHERE (a.org_id,a.offer_id)=(o.org_id,o.id) AND a.outcome IS NULL) AS pending_call
                FROM recovery_offer o
                LEFT JOIN recovery_policy pol ON (pol.org_id,pol.id)=(o.org_id,o.policy_id)
                LEFT JOIN communication_event e ON (e.org_id,e.offer_id)=(o.org_id,o.id) AND e.event='DELIVERED'
                JOIN group_session s ON (s.org_id,s.id)=(o.org_id,o.session_id)
                JOIN group_schedule g ON (g.org_id,g.id)=(s.org_id,s.schedule_id)
                JOIN group_participation p ON (p.org_id,p.recovery_offer_id)=(o.org_id,o.id)
                WHERE o.org_id=current_org() ORDER BY o.created_at DESC,o.sequence_no DESC,o.id
                """).query(Offer.class).list();
        return new Board(life.now(),jdbc.sql("SELECT EXISTS(SELECT FROM recovery_simulator_clock WHERE org_id=current_org())")
                .query(Boolean.class).single(),rights,offers);
    }
}
