-- Existing policies retain the legacy workflow. Optional thresholds also enable their workflow.
ALTER TABLE recovery_policy
    ADD COLUMN manual_review_minutes integer CHECK (manual_review_minutes BETWEEN 1 AND 10080),
    ADD COLUMN allow_waiver boolean NOT NULL DEFAULT false,
    ADD COLUMN prolonged_min_days integer CHECK (prolonged_min_days BETWEEN 1 AND 366),
    ADD COLUMN alert_minutes integer CHECK (alert_minutes BETWEEN 1 AND 10080);

ALTER TABLE recovery_right DROP CONSTRAINT recovery_right_state_check,
    ADD CHECK (state IN ('WAITING','OFFERED','BOOKED','TO_RECONCILE','SATISFIED','FORFEITED','WITHDRAWN','WAIVED'));
ALTER TABLE recovery_offer DROP CONSTRAINT recovery_offer_state_check,
    ADD CHECK (state IN ('OPEN','ACCEPTED','DECLINED','NO_RESPONSE_TIMEOUT','SESSION_STARTED','SUBSCRIPTION_END',
                         'INCOMPATIBLE','CENTER_CANCELLED','WAIVED'));

CREATE TABLE recovery_waiver (
    org_id uuid NOT NULL, right_id uuid NOT NULL, offer_id uuid,
    actor text NOT NULL, recorded_at timestamptz NOT NULL,
    reason varchar(300) NOT NULL CHECK (length(trim(reason))>0),
    PRIMARY KEY(org_id,right_id), FOREIGN KEY(org_id,right_id) REFERENCES recovery_right,
    FOREIGN KEY(org_id,offer_id) REFERENCES recovery_offer,
    FOREIGN KEY(org_id,actor) REFERENCES operator_account(org_id,subject)
);

-- A period blocks make-ups for this patient, including earlier entitlements.
-- The recorded origins preserve the exact set accepted at confirmation.
CREATE TABLE recovery_period (
    org_id uuid NOT NULL, id uuid NOT NULL, patient_id uuid NOT NULL, policy_id uuid NOT NULL,
    starts date NOT NULL, ends date NOT NULL CHECK (ends>=starts), origins uuid[] NOT NULL CHECK (cardinality(origins)>0),
    actor text NOT NULL, recorded_at timestamptz NOT NULL, communicated_at timestamptz NOT NULL,
    reason varchar(300) NOT NULL CHECK (length(trim(reason))>0),
    PRIMARY KEY(org_id,id), FOREIGN KEY(org_id,patient_id) REFERENCES patient,
    FOREIGN KEY(org_id,policy_id) REFERENCES recovery_policy,
    FOREIGN KEY(org_id,actor) REFERENCES operator_account(org_id,subject),
    EXCLUDE USING gist (org_id WITH =, patient_id WITH =, daterange(starts,ends,'[]') WITH &&)
);

CREATE FUNCTION recovery_away(pid uuid, candidate date) RETURNS boolean LANGUAGE sql STABLE AS $$
    SELECT EXISTS (SELECT FROM recovery_period WHERE org_id=current_org() AND patient_id=pid
                    AND candidate BETWEEN starts AND ends)
$$;

ALTER TABLE recovery_match_decision DROP CONSTRAINT recovery_match_decision_reason_check,
    ADD CHECK (reason IN ('SELECTED','FIFO_WAIT','FULL','SESSION_UNAVAILABLE','SUBSCRIPTION_PERIOD',
        'INCOMPATIBLE_SESSION','CHECK_AVAILABILITY','RESOURCES','UNDER_REVIEW','PATIENT_BUSY','ALREADY_PROPOSED',
        'OUTSIDE_HOURS','BLOCKED_HOURS','DAILY_LIMIT','WEEKLY_LIMIT','WEEKLY_RECOVERY_LIMIT','REGULAR_DAY','PROLONGED_ABSENCE'));

-- Reserve the human task before contact. No lease timeout may cause a second call.
CREATE TABLE manual_contact (
    org_id uuid NOT NULL, id uuid NOT NULL, offer_id uuid NOT NULL, permission_id uuid NOT NULL,
    actor text NOT NULL, started_at timestamptz NOT NULL, review_at timestamptz NOT NULL,
    flagged_at timestamptz, outcome text CHECK (outcome IN ('DELIVERED','NO_ANSWER','NOT_CONTACTED','ARCHIVED')),
    resolved_at timestamptz, resolved_by text, reason varchar(300) CHECK (length(trim(reason))>0),
    PRIMARY KEY(org_id,id), FOREIGN KEY(org_id,offer_id) REFERENCES recovery_offer,
    FOREIGN KEY(org_id,permission_id) REFERENCES channel_permission,
    FOREIGN KEY(org_id,actor) REFERENCES operator_account(org_id,subject),
    FOREIGN KEY(org_id,resolved_by) REFERENCES operator_account(org_id,subject),
    CHECK ((outcome IS NULL)=(resolved_at IS NULL) AND (outcome IS NULL)=(resolved_by IS NULL)
        AND (outcome IS NULL)=(reason IS NULL))
);
CREATE UNIQUE INDEX one_pending_call ON manual_contact(org_id,offer_id) WHERE outcome IS NULL;
CREATE INDEX call_history ON manual_contact(org_id,offer_id,started_at DESC);
DO $$
DECLARE t text;
BEGIN
    FOREACH t IN ARRAY ARRAY['recovery_waiver','recovery_period','manual_contact'] LOOP
        EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY',t);
        EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY',t);
        EXECUTE format('CREATE POLICY scoped ON %I USING (org_id=current_org()) WITH CHECK (org_id=current_org())',t);
        EXECUTE format('GRANT SELECT, INSERT ON %I TO riabil_runtime',t);
    END LOOP;
END $$;
GRANT UPDATE(flagged_at,outcome,resolved_at,resolved_by,reason) ON manual_contact TO riabil_runtime;
