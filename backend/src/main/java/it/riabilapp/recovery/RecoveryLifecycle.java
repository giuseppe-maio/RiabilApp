package it.riabilapp.recovery;

import java.time.OffsetDateTime;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import static it.riabilapp.groups.GroupCommands.unavailable;

@Service
class RecoveryLifecycle {
    record Offer(UUID id, UUID rightId, UUID sessionId, UUID policyId, String state, String delivery, UUID replyToken,
                 OffsetDateTime deadline, String reply, OffsetDateTime receivedAt, int responseMinutes,
                 OffsetDateTime expiresAt, OffsetDateTime startsAt, boolean available, boolean underReview) {}

    private final JdbcClient jdbc;
    private final RecoveryMatcher matcher;
    RecoveryLifecycle(JdbcClient jdbc, RecoveryMatcher matcher) { this.jdbc=jdbc; this.matcher=matcher; }

    OffsetDateTime now() {
        return jdbc.sql("""
                SELECT coalesce((SELECT simulated_at FROM recovery_simulator_clock WHERE org_id=current_org()),clock_timestamp())
                """).query(OffsetDateTime.class).single();
    }

    private static final String OFFERS = """
            SELECT o.id,o.right_id,o.session_id,o.policy_id,o.state,o.delivery,o.reply_token,o.deadline,o.reply,o.received_at,
                o.response_minutes,r.expires_at,s.starts_at,
                recovery_available(r,s.session_date) AND group_resources_available(s) AND patient_available(person,s.session_date)
                AND NOT recovery_away(origin.patient_id,s.session_date) AND cardinality(limits.exclusions)=0 AS available,
                EXISTS(SELECT FROM attendance_correction c WHERE (c.org_id,c.right_id)=(r.org_id,r.id) AND c.state='REVIEW') AS under_review
            FROM recovery_offer o JOIN recovery_right r ON (r.org_id,r.id)=(o.org_id,o.right_id)
            JOIN group_participation origin ON (origin.org_id,origin.id)=(r.org_id,r.origin_id)
            JOIN patient person ON (person.org_id,person.id)=(origin.org_id,origin.patient_id)
            JOIN group_session s ON (s.org_id,s.id)=(o.org_id,o.session_id)
            CROSS JOIN LATERAL recovery_limits(r,s) limits
            WHERE o.org_id=current_org()
            """;

    Offer offer(UUID id) {
        return jdbc.sql(OFFERS+" AND o.id=?").param(id).query(Offer.class).optional().orElseThrow(() -> unavailable());
    }

    void sweep(OffsetDateTime now, boolean processInbox) {
        var active=jdbc.sql(OFFERS+" AND o.state='OPEN' ORDER BY r.priority_at,r.id").query(Offer.class).list();
        for (var offer : active) resolve(offer,now,processInbox);
        // A booking still open at month-end does not count as a personal absence.
        jdbc.sql("""
                UPDATE group_participation p SET status='RELEASED' FROM recovery_offer o,recovery_right r
                WHERE p.org_id=current_org() AND (p.org_id,p.recovery_offer_id)=(o.org_id,o.id)
                AND (r.org_id,r.id)=(o.org_id,o.right_id) AND p.status='EXPECTED' AND r.state='BOOKED' AND r.expires_at<=?
                """).param(now).update();
        jdbc.sql("""
                UPDATE recovery_right SET state='FORFEITED',reason='SUBSCRIPTION_END'
                WHERE org_id=current_org() AND state IN ('WAITING','BOOKED','TO_RECONCILE') AND expires_at<=?
                """).param(now).update();
    }

    void resolve(Offer o, OffsetDateTime now, boolean processInbox) {
        if (!o.state().equals("OPEN")) return;
        boolean timely=o.receivedAt()!=null && o.deadline()!=null && o.receivedAt().isBefore(o.deadline());
        boolean due=o.deadline()!=null && !now.isBefore(o.deadline());
        if (!timely && due && o.deadline().isBefore(o.expiresAt())) {
            close(o,"NO_RESPONSE_TIMEOUT","FORFEITED","NO_RESPONSE");
        } else if (!now.isBefore(o.expiresAt())) {
            close(o,"SUBSCRIPTION_END","FORFEITED","SUBSCRIPTION_END");
        } else if (timely && (processInbox || due) && "DECLINE".equals(o.reply())) {
            close(o,"DECLINED","WAITING",null);
            matcher.alternative(o.rightId(),o.responseMinutes(),now);
        } else if (!now.isBefore(o.startsAt())) {
            close(o,"SESSION_STARTED","WAITING",null);
        } else if (timely && (processInbox || due)) {
            if (o.underReview()) return;
            if (!o.available()) {
                close(o,"INCOMPATIBLE","WAITING",null);
                return;
            }
            // The HELD claim already protects both the seat and the patient's time slot.
            jdbc.sql("""
                    UPDATE recovery_offer SET state='ACCEPTED',attempt=(SELECT coalesce(max(attempt),0)+1
                    FROM recovery_offer WHERE org_id=current_org() AND right_id=?) WHERE org_id=current_org() AND id=?
                    """).params(o.rightId(),o.id()).update();
            jdbc.sql("UPDATE group_participation SET status='EXPECTED' WHERE org_id=current_org() AND recovery_offer_id=? AND status='HELD'")
                    .param(o.id()).update();
            jdbc.sql("UPDATE recovery_right SET state='BOOKED' WHERE org_id=current_org() AND id=?").param(o.rightId()).update();
        }
    }

    private void close(Offer o,String offerState,String rightState,String reason) {
        jdbc.sql("UPDATE recovery_offer SET state=? WHERE org_id=current_org() AND id=?").params(offerState,o.id()).update();
        jdbc.sql("UPDATE group_participation SET status='RELEASED' WHERE org_id=current_org() AND recovery_offer_id=? AND status='HELD'")
                .param(o.id()).update();
        jdbc.sql("UPDATE recovery_right SET state=:state,reason=:reason WHERE org_id=current_org() AND id=:id")
                .param("state",rightState).param("reason",reason).param("id",o.rightId()).update();
    }
}
