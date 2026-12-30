-- Limits are opt-in and follow the version pinned to each entitlement.
ALTER TABLE recovery_policy
    ADD COLUMN daily_limit integer CHECK (daily_limit > 0),
    ADD COLUMN weekly_limit integer CHECK (weekly_limit > 0),
    ADD COLUMN weekly_recovery_limit integer CHECK (weekly_recovery_limit > 0),
    ADD COLUMN exclude_regular_days boolean NOT NULL DEFAULT false;

CREATE TABLE recovery_window (
    org_id uuid NOT NULL, patient_id uuid NOT NULL,
    weekday integer NOT NULL CHECK (weekday BETWEEN 1 AND 7),
    kind text NOT NULL CHECK (kind IN ('AVAILABLE','BLOCKED')),
    starts time NOT NULL, ends time NOT NULL,
    CHECK (starts < ends AND extract(second FROM starts)=0 AND extract(second FROM ends)=0),
    PRIMARY KEY (org_id,patient_id,weekday,kind,starts,ends),
    FOREIGN KEY (org_id,patient_id) REFERENCES patient
);
ALTER TABLE recovery_window ENABLE ROW LEVEL SECURITY;
ALTER TABLE recovery_window FORCE ROW LEVEL SECURITY;
CREATE POLICY scoped ON recovery_window USING (org_id=current_org()) WITH CHECK (org_id=current_org());
GRANT SELECT,INSERT,DELETE ON recovery_window TO riabil_runtime;

-- A weekly availability list restricts all days. Blocks alone leave other times free.
-- A session must fit entirely inside an allowed interval. Endpoints are half-open.
CREATE FUNCTION recovery_times(pid uuid, s group_session)
RETURNS TABLE(outside_hours boolean, blocked boolean, allowed_hours text, blocked_hours text)
LANGUAGE sql STABLE AS $$
    WITH windows AS (
        SELECT w.*, w.weekday=extract(isodow FROM s.session_date) AS same_day,
               s.starts_at AT TIME ZONE org.timezone AS local_start,
               s.ends_at AT TIME ZONE org.timezone AS local_end,
               to_char(w.starts,'HH24:MI') || '–' || to_char(w.ends,'HH24:MI') AS hours
        FROM recovery_window w JOIN organization org ON org.org_id=w.org_id
        WHERE w.org_id=s.org_id AND w.patient_id=pid
    )
    SELECT count(*) FILTER (WHERE kind='AVAILABLE')>0 AND
           count(*) FILTER (WHERE kind='AVAILABLE' AND same_day AND
                local_start>=s.session_date+starts AND local_end<=s.session_date+ends)=0,
           count(*) FILTER (WHERE kind='BLOCKED' AND same_day AND
                local_start<s.session_date+ends AND local_end>s.session_date+starts)>0,
           string_agg(hours, ', ' ORDER BY starts,ends) FILTER (WHERE same_day AND kind='AVAILABLE'),
           string_agg(hours, ', ' ORDER BY starts,ends) FILTER (WHERE same_day AND kind='BLOCKED')
    FROM windows
$$;

-- Use the same checks for a candidate, a delivery and a reply. The existing
-- hold belongs to the candidate on the latter two paths and cannot count twice.
CREATE FUNCTION recovery_limits(r recovery_right, s group_session)
RETURNS TABLE(daily_count integer, weekly_count integer, weekly_recoveries integer,
              daily_limit integer, weekly_limit integer, weekly_recovery_limit integer,
              allowed_hours text, blocked_hours text, exclusions text[])
LANGUAGE sql STABLE AS $$
    SELECT n.daily, n.weekly, n.recoveries, pol.daily_limit, pol.weekly_limit, pol.weekly_recovery_limit,
           t.allowed_hours, t.blocked_hours,
           array_remove(ARRAY[
               CASE WHEN t.outside_hours THEN 'OUTSIDE_HOURS' END,
               CASE WHEN t.blocked THEN 'BLOCKED_HOURS' END,
               CASE WHEN n.daily>=pol.daily_limit THEN 'DAILY_LIMIT' END,
               CASE WHEN n.weekly>=pol.weekly_limit THEN 'WEEKLY_LIMIT' END,
               CASE WHEN n.recoveries>=pol.weekly_recovery_limit THEN 'WEEKLY_RECOVERY_LIMIT' END,
               CASE WHEN pol.exclude_regular_days AND EXISTS (
                   SELECT FROM group_slot gs WHERE gs.org_id=r.org_id AND gs.schedule_id=origin.schedule_id
                   AND gs.weekday=extract(isodow FROM s.session_date)
               ) THEN 'REGULAR_DAY' END
           ],NULL)
    FROM group_participation p
    JOIN group_session origin ON (origin.org_id,origin.id)=(p.org_id,p.session_id)
    LEFT JOIN recovery_policy pol ON (pol.org_id,pol.id)=(r.org_id,r.policy_id)
    CROSS JOIN LATERAL recovery_times(p.patient_id,s) t
    CROSS JOIN LATERAL (
        SELECT (count(*) FILTER (WHERE g.session_date=s.session_date))::integer AS daily,
               count(*)::integer AS weekly,
               (count(*) FILTER (WHERE x.recovery_offer_id IS NOT NULL))::integer AS recoveries
        FROM group_participation x JOIN group_session g ON (g.org_id,g.id)=(x.org_id,x.session_id)
        WHERE x.org_id=p.org_id AND x.patient_id=p.patient_id AND NOT g.cancelled
          AND x.status IN ('PRESENT','EXPECTED','HELD')
          AND g.session_date BETWEEN date_trunc('week',s.session_date::timestamp)::date
                                 AND date_trunc('week',s.session_date::timestamp)::date+6
          AND NOT EXISTS (SELECT FROM recovery_offer o WHERE (o.org_id,o.id)=(x.org_id,x.recovery_offer_id)
                          AND o.right_id=r.id AND o.session_id=s.id AND o.state='OPEN')
    ) n
    WHERE (p.org_id,p.id)=(r.org_id,r.origin_id) AND r.org_id=s.org_id
$$;

-- Preserve the first reason for older clients and snapshot the additional facts.
ALTER TABLE recovery_match_decision
    DROP CONSTRAINT recovery_match_decision_reason_check,
    ADD CHECK (reason IN ('SELECTED','FIFO_WAIT','FULL','SESSION_UNAVAILABLE','SUBSCRIPTION_PERIOD',
        'INCOMPATIBLE_SESSION','CHECK_AVAILABILITY','RESOURCES','UNDER_REVIEW','PATIENT_BUSY','ALREADY_PROPOSED',
        'OUTSIDE_HOURS','BLOCKED_HOURS','DAILY_LIMIT','WEEKLY_LIMIT','WEEKLY_RECOVERY_LIMIT','REGULAR_DAY')),
    ADD COLUMN exclusions text[] NOT NULL DEFAULT '{}',
    ADD COLUMN daily_count integer, ADD COLUMN weekly_count integer, ADD COLUMN weekly_recoveries integer,
    ADD COLUMN allowed_hours text, ADD COLUMN blocked_hours text;
