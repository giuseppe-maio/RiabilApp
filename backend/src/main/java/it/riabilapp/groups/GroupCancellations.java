package it.riabilapp.groups;

import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import static it.riabilapp.groups.GroupCommands.*;

@Service
class GroupCancellations {
    record Cancellation(String reason) {}
    private record Request(UUID sessionId, String reason) {}

    private final JdbcClient jdbc;
    private final GroupCommands commands;

    GroupCancellations(JdbcClient jdbc, GroupCommands commands) {
        this.jdbc = jdbc;
        this.commands = commands;
    }

    Result cancel(String actor, UUID key, UUID sessionId, Cancellation input) {
        String reason = input.reason() == null ? "" : input.reason().strip();
        if (reason.length() > 300) throw invalid("Il motivo può contenere fino a 300 caratteri.");
        return commands.run(actor,key,"cancel-group-session",new Request(sessionId,reason),org -> {
            var previous = jdbc.sql("SELECT id FROM additional_session WHERE org_id=current_org() AND origin_session_id=?")
                    .param(sessionId).query(UUID.class).optional();
            if (previous.isPresent()) return new Result(previous.get(),0);
            boolean performed = jdbc.sql("""
                    SELECT EXISTS (SELECT FROM group_participation WHERE org_id=current_org() AND session_id=s.id
                        AND (status='PRESENT' OR (status='ABSENT' AND recovery_offer_id IS NOT NULL)))
                    FROM group_session s WHERE s.org_id=current_org() AND s.id=?
                    """).param(sessionId).query(Boolean.class).optional().orElseThrow(GroupCommands::unavailable);
            if (performed) throw conflict("La seduta ha già presenze o esiti di recupero registrati. È necessaria una rettifica.");
            var additional = UUID.randomUUID();
            jdbc.sql("""
                    INSERT INTO additional_session(org_id,id,origin_session_id,cancelled_by,reason)
                    VALUES(current_org(),?,?,?,nullif(?,''))
                    """).params(additional,sessionId,actor,reason).update();
            jdbc.sql("""
                    INSERT INTO cancellation_participant(org_id,additional_id,participation_id,patient_id,patient_name,
                        subscription_id,category,participation_status,seat_no,right_id,right_state,offer_id,offer_state,delivery,attempt)
                    SELECT p.org_id,?,p.id,p.patient_id,a.name,p.subscription_id,
                        CASE WHEN o.id IS NOT NULL THEN 'RECOVERY_GUEST' WHEN p.status='ABSENT' THEN 'ORDINARY_ABSENT'
                             ELSE 'ORDINARY_EXPECTED' END,p.status,p.seat_no,coalesce(guest.id,personal.id),
                        coalesce(guest.state,personal.state),o.id,o.state,o.delivery,o.attempt
                    FROM group_participation p JOIN patient a ON (a.org_id,a.id)=(p.org_id,p.patient_id)
                    LEFT JOIN recovery_offer o ON (o.org_id,o.id)=(p.org_id,p.recovery_offer_id)
                    LEFT JOIN recovery_right guest ON (guest.org_id,guest.id)=(o.org_id,o.right_id)
                    LEFT JOIN recovery_right personal ON (personal.org_id,personal.origin_id)=(p.org_id,p.id) AND personal.state<>'WITHDRAWN'
                    WHERE p.org_id=current_org() AND p.session_id=? AND p.status<>'RELEASED'
                    """).params(additional,sessionId).update();
            // Un posto riservato o prenotato per un ospite richiede una decisione del centro (DEC-014).
            jdbc.sql("""
                    UPDATE recovery_right r SET state='TO_RECONCILE' FROM cancellation_participant p
                    WHERE p.org_id=current_org() AND p.additional_id=? AND p.category='RECOVERY_GUEST'
                      AND (r.org_id,r.id)=(p.org_id,p.right_id) AND r.state IN ('OFFERED','BOOKED')
                    """).param(additional).update();
            jdbc.sql("""
                    UPDATE recovery_offer SET state='CENTER_CANCELLED'
                    WHERE org_id=current_org() AND session_id=? AND state IN ('OPEN','ACCEPTED')
                    """).param(sessionId).update();
            jdbc.sql("UPDATE group_participation SET status='RELEASED' WHERE org_id=current_org() AND session_id=? AND status IN ('EXPECTED','HELD')")
                    .param(sessionId).update();
            jdbc.sql("UPDATE resource_allocation SET active=false WHERE org_id=current_org() AND session_id=? AND active")
                    .param(sessionId).update();
            jdbc.sql("UPDATE group_session SET cancelled=true WHERE org_id=current_org() AND id=?").param(sessionId).update();
            return new Result(additional,1);
        });
    }
}
