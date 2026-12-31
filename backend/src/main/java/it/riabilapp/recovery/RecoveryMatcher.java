package it.riabilapp.recovery;

import it.riabilapp.groups.GroupCommands;
import java.time.OffsetDateTime;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;

@Service
class RecoveryMatcher {
    record Candidate(UUID rightId, UUID patientId, UUID subscriptionId, String patient, OffsetDateTime priorityAt, Integer seatNo,
                     UUID policyId,Integer version,Integer responseMinutes,String reason,
                     String[] exclusions,Integer dailyCount,Integer weeklyCount,Integer weeklyRecoveries,
                     Integer dailyLimit,Integer weeklyLimit,Integer weeklyRecoveryLimit,String allowedHours,String blockedHours) {}
    private final JdbcClient jdbc;
    RecoveryMatcher(JdbcClient jdbc) { this.jdbc = jdbc; }

    private static final String CANDIDATES = """
            SELECT r.id AS right_id,p.patient_id,p.subscription_id,person.name AS patient,r.priority_at,free.seat_no,
              r.policy_id,pol.version,pol.response_minutes,
              coalesce(checks.exclusions[1],'ELIGIBLE') AS reason,array_to_string(checks.exclusions,',') AS exclusions,
              limits.daily_count,limits.weekly_count,limits.weekly_recoveries,
              limits.daily_limit,limits.weekly_limit,limits.weekly_recovery_limit,limits.allowed_hours,limits.blocked_hours
            FROM group_session s JOIN group_schedule target ON (target.org_id,target.id)=(s.org_id,s.schedule_id)
            JOIN recovery_right r ON r.org_id=s.org_id AND r.state='WAITING'
            JOIN group_participation p ON (p.org_id,p.id)=(r.org_id,r.origin_id)
            JOIN patient person ON (person.org_id,person.id)=(p.org_id,p.patient_id)
            JOIN group_session origin ON (origin.org_id,origin.id)=(p.org_id,p.session_id)
            JOIN monthly_subscription sub ON (sub.org_id,sub.id)=(p.org_id,p.subscription_id)
            JOIN group_schedule source ON (source.org_id,source.id)=(origin.org_id,origin.schedule_id)
            LEFT JOIN recovery_policy pol ON (pol.org_id,pol.id)=(r.org_id,r.policy_id)
            LEFT JOIN LATERAL (
                SELECT n AS seat_no FROM generate_series(1,s.capacity) n WHERE NOT EXISTS (
                    SELECT FROM group_participation seat WHERE seat.org_id=s.org_id AND seat.session_id=s.id
                    AND seat.seat_no=n AND seat.status NOT IN ('ABSENT','RELEASED')) ORDER BY n LIMIT 1
            ) free ON true
            CROSS JOIN LATERAL recovery_limits(r,s) limits
            CROSS JOIN LATERAL (
                SELECT array_remove(ARRAY[
                   CASE WHEN s.starts_at<=:now OR s.cancelled THEN 'SESSION_UNAVAILABLE' END,
                   CASE WHEN free.seat_no IS NULL THEN 'FULL' END,
                   CASE WHEN s.ends_at>r.expires_at OR s.session_date<sub.month_start THEN 'SUBSCRIPTION_PERIOD' END,
                   CASE WHEN s.starts_at<origin.ends_at OR target.service_id<>source.service_id THEN 'INCOMPATIBLE_SESSION' END,
                   CASE WHEN NOT recovery_available(r,s.session_date) OR NOT patient_available(person,s.session_date)
                       THEN 'CHECK_AVAILABILITY' END,
                   CASE WHEN recovery_away(p.patient_id,s.session_date) THEN 'PROLONGED_ABSENCE' END,
                   CASE WHEN NOT group_resources_available(s) THEN 'RESOURCES' END,
                   CASE WHEN EXISTS(SELECT FROM attendance_correction ac WHERE (ac.org_id,ac.right_id)=(r.org_id,r.id)
                        AND ac.state='REVIEW') THEN 'UNDER_REVIEW' END,
                   CASE WHEN EXISTS(SELECT FROM group_participation x WHERE x.org_id=s.org_id AND x.patient_id=p.patient_id
                        AND x.status<>'RELEASED' AND (x.session_id=s.id OR
                        (x.status<>'ABSENT' AND x.occupied && tstzrange(s.starts_at,s.ends_at,'[)'))))
                        OR EXISTS(SELECT FROM appointment a WHERE a.org_id=s.org_id AND a.patient_id=p.patient_id
                        AND a.status<>'CANCELLED' AND a.starts_at<s.ends_at AND a.ends_at>s.starts_at) THEN 'PATIENT_BUSY' END,
                   CASE WHEN EXISTS(SELECT FROM recovery_offer o WHERE o.org_id=s.org_id AND o.right_id=r.id AND o.session_id=s.id)
                        THEN 'ALREADY_PROPOSED' END
                ],NULL) || limits.exclusions AS exclusions
            ) checks
            WHERE s.org_id=current_org() AND s.id=:session ORDER BY r.priority_at,r.id
            """;

    java.util.List<Candidate> candidates(UUID session,OffsetDateTime now) {
        return jdbc.sql(CANDIDATES).param("session",session).param("now",now).query(Candidate.class).list();
    }

    UUID match(UUID session, int minutes, OffsetDateTime now, UUID onlyRight) {
        var candidates=candidates(session,now);
        var next=candidates.stream().filter(c->"ELIGIBLE".equals(c.reason())).findFirst();
        if (next.isEmpty() || (onlyRight!=null && !onlyRight.equals(next.get().rightId()))) {
            recordDecisions(candidates,onlyRight,session,now,null,null);
            return null;
        }
        var winner=next.get();
        int duration=winner.responseMinutes()==null?minutes:winner.responseMinutes();
        if (duration<1) throw GroupCommands.invalid("Il diritto precede le regole pubblicate. Indica i minuti per questa prova.");
        var offer = UUID.randomUUID();
        jdbc.sql("""
                INSERT INTO recovery_offer(org_id,id,right_id,session_id,previous_id,sequence_no,created_at,response_minutes,reply_token,delivery,state,policy_id)
                SELECT current_org(),:id,:right,:session,
                    (SELECT id FROM recovery_offer WHERE org_id=current_org() AND right_id=:right ORDER BY sequence_no DESC LIMIT 1),
                    coalesce(max(sequence_no),0)+1,:now,:minutes,gen_random_uuid(),'PENDING','OPEN',:policy
                FROM recovery_offer WHERE org_id=current_org() AND right_id=:right
                """).param("id",offer).param("right",winner.rightId()).param("session",session)
                .param("now",now).param("minutes",duration).param("policy",winner.policyId()).update();
        jdbc.sql("""
                INSERT INTO group_participation(org_id,id,session_id,subscription_id,patient_id,capacity,seat_no,occupied,status,recovery_offer_id)
                SELECT org_id,gen_random_uuid(),id,?,?,capacity,?,tstzrange(starts_at,ends_at,'[)'),'HELD',?
                FROM group_session WHERE org_id=current_org() AND id=?
                """).params(winner.subscriptionId(),winner.patientId(),winner.seatNo(),offer,session).update();
        jdbc.sql("UPDATE recovery_right SET state='OFFERED' WHERE org_id=current_org() AND id=?").param(winner.rightId()).update();
        recordDecisions(candidates,onlyRight,session,now,winner.rightId(),offer);
        return offer;
    }

    private void recordDecisions(java.util.List<Candidate> candidates,UUID onlyRight,UUID session,OffsetDateTime now,UUID winner,UUID offer) {
        var run=UUID.randomUUID();
        for(var candidate:candidates) {
            if (onlyRight!=null && !onlyRight.equals(candidate.rightId())) continue;
            boolean selected=candidate.rightId().equals(winner);
            String reason=selected?"SELECTED":"ELIGIBLE".equals(candidate.reason())?"FIFO_WAIT":candidate.reason();
            jdbc.sql("""
                    INSERT INTO recovery_match_decision(org_id,run_id,session_id,right_id,policy_id,offer_id,priority_at,evaluated_at,reason,
                        exclusions,daily_count,weekly_count,weekly_recoveries,allowed_hours,blocked_hours)
                    VALUES(current_org(),:run,:session,:right,:policy,:offer,:priority,:now,:reason,
                           string_to_array(:exclusions,','),:daily,:weekly,:recoveries,:allowed,:blocked)
                    """).param("run",run).param("session",session).param("right",candidate.rightId()).param("policy",candidate.policyId())
                    .param("offer",selected?offer:null).param("priority",candidate.priorityAt()).param("now",now).param("reason",reason)
                    .param("exclusions",String.join(",",candidate.exclusions()))
                    .param("daily",candidate.dailyCount()).param("weekly",candidate.weeklyCount())
                    .param("recoveries",candidate.weeklyRecoveries()).param("allowed",candidate.allowedHours())
                    .param("blocked",candidate.blockedHours()).update();
        }
    }

    void alternative(UUID right, int minutes, OffsetDateTime now) {
        var sessions = jdbc.sql("""
                SELECT s.id FROM group_session s JOIN recovery_right r ON r.org_id=s.org_id
                WHERE s.org_id=current_org() AND NOT s.cancelled AND r.id=? AND s.starts_at>? AND s.ends_at<=r.expires_at ORDER BY s.starts_at,s.id
                """).params(right,now).query(UUID.class).list();
        for (var session : sessions) if (match(session,minutes,now,right)!=null) return;
    }

    void requireSession(UUID id) {
        jdbc.sql("SELECT id FROM group_session WHERE org_id=current_org() AND NOT cancelled AND id=?").param(id)
                .query(UUID.class).optional().orElseThrow(GroupCommands::unavailable);
    }
}
