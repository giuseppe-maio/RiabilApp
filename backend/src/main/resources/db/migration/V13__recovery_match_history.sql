CREATE TABLE recovery_match_decision (
    org_id uuid NOT NULL,run_id uuid NOT NULL,session_id uuid NOT NULL,right_id uuid NOT NULL,
    policy_id uuid,offer_id uuid,priority_at timestamptz NOT NULL,evaluated_at timestamptz NOT NULL,
    reason text NOT NULL CHECK(reason IN ('SELECTED','FIFO_WAIT','FULL','SESSION_UNAVAILABLE','SUBSCRIPTION_PERIOD',
        'INCOMPATIBLE_SESSION','CHECK_AVAILABILITY','RESOURCES','UNDER_REVIEW','PATIENT_BUSY','ALREADY_PROPOSED')),
    PRIMARY KEY(org_id,run_id,right_id),
    CHECK((reason='SELECTED')=(offer_id IS NOT NULL)),
    FOREIGN KEY(org_id,session_id) REFERENCES group_session,
    FOREIGN KEY(org_id,right_id) REFERENCES recovery_right,
    FOREIGN KEY(org_id,policy_id) REFERENCES recovery_policy,
    FOREIGN KEY(org_id,offer_id) REFERENCES recovery_offer
);
ALTER TABLE recovery_match_decision ENABLE ROW LEVEL SECURITY;
ALTER TABLE recovery_match_decision FORCE ROW LEVEL SECURITY;
CREATE POLICY scoped ON recovery_match_decision USING(org_id=current_org()) WITH CHECK(org_id=current_org());
GRANT SELECT,INSERT ON recovery_match_decision TO riabil_runtime;
