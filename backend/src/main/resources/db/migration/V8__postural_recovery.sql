ALTER TABLE ordinary_participation RENAME TO group_participation;
CREATE TABLE recovery_right (
    org_id uuid NOT NULL, id uuid NOT NULL, origin_id uuid NOT NULL,
    communicated_at timestamptz NOT NULL, recorded_at timestamptz NOT NULL, priority_at timestamptz NOT NULL,
    expires_at timestamptz NOT NULL, reentry_at timestamptz,
    available_from date, availability_quality text CHECK (availability_quality IN ('CERTAIN','ESTIMATED')),
    CHECK ((available_from IS NULL) = (availability_quality IS NULL)),
    unavailable_from date, unavailable_through date, end_quality text CHECK (end_quality IN ('CERTAIN','ESTIMATED')),
    CHECK ((unavailable_through IS NULL) = (end_quality IS NULL)),
    CHECK (unavailable_through IS NULL OR (unavailable_from IS NOT NULL AND unavailable_through>=unavailable_from)),
    state text NOT NULL CHECK (state IN ('WAITING','OFFERED','BOOKED','SATISFIED','FORFEITED')),
    reason text CHECK (reason IN ('NO_RESPONSE','LAST_RECOVERY_MISSED','SUBSCRIPTION_END')),
    CHECK ((state='FORFEITED') = (reason IS NOT NULL)),
    PRIMARY KEY (org_id,id), UNIQUE (org_id,origin_id), FOREIGN KEY (org_id,origin_id) REFERENCES group_participation
);
-- Ipotesi esplicita della demo DEC-009: le indicazioni stimate che incidono sulla seduta richiedono verifica.
CREATE FUNCTION recovery_available(r recovery_right, candidate date) RETURNS boolean LANGUAGE sql IMMUTABLE AS $$
    SELECT (r.available_from IS NULL OR (r.availability_quality='CERTAIN' AND candidate>=r.available_from))
       AND (r.unavailable_from IS NULL OR candidate<r.unavailable_from OR
            (r.unavailable_through IS NOT NULL AND r.end_quality='CERTAIN' AND candidate>r.unavailable_through))
$$;
CREATE INDEX recovery_fifo ON recovery_right(org_id,priority_at,id) WHERE state='WAITING';

-- Una proposta contiene anche l'intenzione durevole di invio al simulatore e la prima risposta ricevuta.
CREATE TABLE recovery_offer (
    org_id uuid NOT NULL, id uuid NOT NULL, right_id uuid NOT NULL, session_id uuid NOT NULL,
    previous_id uuid, sequence_no integer NOT NULL, created_at timestamptz NOT NULL,
    response_minutes integer NOT NULL CHECK (response_minutes>0), reply_token uuid NOT NULL,
    delivery text NOT NULL CHECK (delivery IN ('PENDING','DELIVERED','FAILED','UNKNOWN')),
    delivered_at timestamptz, deadline timestamptz,
    CHECK ((delivery='DELIVERED')=(delivered_at IS NOT NULL) AND (deadline IS NULL)=(delivered_at IS NULL)),
    reply text CHECK (reply IN ('ACCEPT','DECLINE')), received_at timestamptz,
    CHECK ((reply IS NULL)=(received_at IS NULL)),
    state text NOT NULL CHECK (state IN ('OPEN','ACCEPTED','DECLINED','NO_RESPONSE_TIMEOUT','SESSION_STARTED','SUBSCRIPTION_END','INCOMPATIBLE')),
    attempt integer CHECK (attempt IN (1,2)),
    PRIMARY KEY (org_id,id), UNIQUE (org_id,right_id,sequence_no), UNIQUE (org_id,right_id,attempt),
    FOREIGN KEY (org_id,right_id) REFERENCES recovery_right, FOREIGN KEY (org_id,session_id) REFERENCES group_session,
    FOREIGN KEY (org_id,previous_id) REFERENCES recovery_offer
);
CREATE UNIQUE INDEX recovery_open_offer ON recovery_offer(org_id,right_id) WHERE state='OPEN';

ALTER TABLE group_participation ADD COLUMN recovery_offer_id uuid,
    ADD UNIQUE (org_id,recovery_offer_id), ADD FOREIGN KEY (org_id,recovery_offer_id) REFERENCES recovery_offer,
    DROP CONSTRAINT ordinary_participation_status_check,
    ADD CHECK (status IN ('EXPECTED','PRESENT','ABSENT') OR (recovery_offer_id IS NOT NULL AND status IN ('HELD','RELEASED'))),
    DROP CONSTRAINT ordinary_participation_org_id_session_id_patient_id_key,
    DROP CONSTRAINT ordinary_participation_org_id_patient_id_occupied_excl,
    ADD EXCLUDE USING gist (org_id WITH =, patient_id WITH =, occupied WITH &&) WHERE (status NOT IN ('ABSENT','RELEASED'));
CREATE UNIQUE INDEX group_patient_session ON group_participation(org_id,session_id,patient_id) WHERE status <> 'RELEASED';
DROP INDEX occupied_group_seat;
CREATE UNIQUE INDEX occupied_group_seat ON group_participation(org_id,session_id,seat_no) WHERE status NOT IN ('ABSENT','RELEASED');

CREATE TABLE recovery_simulator_clock (
    org_id uuid PRIMARY KEY REFERENCES organization, simulated_at timestamptz NOT NULL
);
DO $$
DECLARE t text;
BEGIN
    FOREACH t IN ARRAY ARRAY['recovery_right','recovery_offer','recovery_simulator_clock'] LOOP
        EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY',t);
        EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY',t);
        EXECUTE format('CREATE POLICY scoped ON %I USING (org_id=current_org()) WITH CHECK (org_id=current_org())',t);
        EXECUTE format('GRANT SELECT, INSERT ON %I TO riabil_runtime',t);
    END LOOP;
END $$;
GRANT UPDATE(priority_at,reentry_at,state,reason,available_from,availability_quality,unavailable_from,unavailable_through,end_quality) ON recovery_right TO riabil_runtime;
GRANT UPDATE(state,delivery,delivered_at,deadline,reply,received_at,attempt) ON recovery_offer TO riabil_runtime;
GRANT DELETE, UPDATE(simulated_at) ON recovery_simulator_clock TO riabil_runtime;
