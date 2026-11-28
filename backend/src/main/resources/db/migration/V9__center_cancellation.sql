ALTER TABLE group_session ADD COLUMN cancelled boolean NOT NULL DEFAULT false;
GRANT UPDATE(cancelled) ON group_session TO riabil_runtime;

-- L'aggiuntiva ha un'identità propria. In questo incremento esiste solo il piano da definire.
CREATE TABLE additional_session (
    org_id uuid NOT NULL, id uuid NOT NULL, origin_session_id uuid NOT NULL,
    state text NOT NULL DEFAULT 'UNPLANNED' CHECK (state='UNPLANNED'),
    cancelled_at timestamptz NOT NULL DEFAULT clock_timestamp(), cancelled_by text NOT NULL, reason varchar(300),
    PRIMARY KEY (org_id,id), UNIQUE (org_id,origin_session_id),
    FOREIGN KEY (org_id,origin_session_id) REFERENCES group_session,
    FOREIGN KEY (org_id,cancelled_by) REFERENCES operator_account(org_id,subject)
);
CREATE TABLE cancellation_participant (
    org_id uuid NOT NULL, additional_id uuid NOT NULL, participation_id uuid NOT NULL,
    patient_id uuid NOT NULL, patient_name text NOT NULL, subscription_id uuid NOT NULL,
    category text NOT NULL CHECK (category IN ('ORDINARY_EXPECTED','ORDINARY_ABSENT','RECOVERY_GUEST')),
    participation_status text NOT NULL, seat_no integer NOT NULL,
    right_id uuid, right_state text, offer_id uuid, offer_state text, delivery text, attempt integer,
    PRIMARY KEY (org_id,additional_id,participation_id),
    FOREIGN KEY (org_id,additional_id) REFERENCES additional_session,
    FOREIGN KEY (org_id,participation_id) REFERENCES group_participation,
    FOREIGN KEY (org_id,subscription_id,patient_id) REFERENCES group_enrollment(org_id,subscription_id,patient_id),
    FOREIGN KEY (org_id,right_id) REFERENCES recovery_right, FOREIGN KEY (org_id,offer_id) REFERENCES recovery_offer
);
DO $$
DECLARE t text;
BEGIN
    FOREACH t IN ARRAY ARRAY['additional_session','cancellation_participant'] LOOP
        EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY',t);
        EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY',t);
        EXECUTE format('CREATE POLICY scoped ON %I USING (org_id=current_org()) WITH CHECK (org_id=current_org())',t);
        EXECUTE format('GRANT SELECT, INSERT ON %I TO riabil_runtime',t);
    END LOOP;
END $$;

ALTER TABLE group_participation DROP CONSTRAINT group_participation_check,
    ADD CHECK (status IN ('EXPECTED','PRESENT','ABSENT','RELEASED') OR (recovery_offer_id IS NOT NULL AND status='HELD'));
ALTER TABLE recovery_right DROP CONSTRAINT recovery_right_state_check,
    ADD CHECK (state IN ('WAITING','OFFERED','BOOKED','TO_RECONCILE','SATISFIED','FORFEITED'));
ALTER TABLE recovery_offer DROP CONSTRAINT recovery_offer_state_check,
    ADD CHECK (state IN ('OPEN','ACCEPTED','DECLINED','NO_RESPONSE_TIMEOUT','SESSION_STARTED','SUBSCRIPTION_END','INCOMPATIBLE','CENTER_CANCELLED'));
