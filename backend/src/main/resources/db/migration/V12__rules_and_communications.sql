CREATE TABLE recovery_policy (
    org_id uuid NOT NULL, id uuid NOT NULL, version integer NOT NULL CHECK(version>0),
    effective_from date NOT NULL, capacity_limit integer NOT NULL CHECK(capacity_limit>0),
    response_minutes integer NOT NULL CHECK(response_minutes>0),
    quiet_from time, quiet_until time, CHECK ((quiet_from IS NULL)=(quiet_until IS NULL)),
    CHECK (quiet_from>quiet_until), reason varchar(300) NOT NULL CHECK(length(trim(reason))>0),
    actor text NOT NULL, created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
    published_at timestamptz, published_by text,
    CHECK ((published_at IS NULL)=(published_by IS NULL)),
    PRIMARY KEY(org_id,id), UNIQUE(org_id,version),
    FOREIGN KEY(org_id,actor) REFERENCES operator_account(org_id,subject),
    FOREIGN KEY(org_id,published_by) REFERENCES operator_account(org_id,subject)
);
CREATE UNIQUE INDEX policy_start ON recovery_policy(org_id,effective_from) WHERE published_at IS NOT NULL;
ALTER TABLE group_session ADD COLUMN policy_id uuid, ADD FOREIGN KEY(org_id,policy_id) REFERENCES recovery_policy;
ALTER TABLE recovery_right ADD COLUMN policy_id uuid, ADD FOREIGN KEY(org_id,policy_id) REFERENCES recovery_policy;
ALTER TABLE recovery_offer ADD COLUMN policy_id uuid, ADD FOREIGN KEY(org_id,policy_id) REFERENCES recovery_policy;
GRANT UPDATE(policy_id) ON recovery_right TO riabil_runtime;

CREATE TABLE channel_permission (
    org_id uuid NOT NULL,id uuid NOT NULL,patient_id uuid NOT NULL,channel text NOT NULL CHECK(channel IN ('SIMULATOR','PHONE')),
    version integer NOT NULL CHECK(version>0),recipient varchar(100) NOT NULL CHECK(length(trim(recipient))>0),
    allowed boolean NOT NULL,evidence varchar(300) NOT NULL CHECK(length(trim(evidence))>0),
    actor text NOT NULL,recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
    PRIMARY KEY(org_id,id), UNIQUE(org_id,patient_id,channel,version),
    FOREIGN KEY(org_id,patient_id) REFERENCES patient, FOREIGN KEY(org_id,actor) REFERENCES operator_account(org_id,subject)
);
CREATE VIEW current_channel_permission WITH (security_invoker=true) AS
    SELECT DISTINCT ON (org_id,patient_id,channel) * FROM channel_permission ORDER BY org_id,patient_id,channel,version DESC;

CREATE TABLE communication_event (
    org_id uuid NOT NULL,id uuid NOT NULL,offer_id uuid NOT NULL,channel text NOT NULL CHECK(channel IN ('SIMULATOR','PHONE')),
    recipient varchar(100) NOT NULL,event text NOT NULL CHECK(event IN ('DELIVERED','FAILED','UNKNOWN','ACCEPT','DECLINE')),
    occurred_at timestamptz NOT NULL, actor text NOT NULL,
    PRIMARY KEY(org_id,id), FOREIGN KEY(org_id,offer_id) REFERENCES recovery_offer,
    FOREIGN KEY(org_id,actor) REFERENCES operator_account(org_id,subject)
);
CREATE UNIQUE INDEX delivered_message ON communication_event(org_id,offer_id) WHERE event='DELIVERED';
CREATE INDEX message_history ON communication_event(org_id,offer_id);
CREATE TABLE communication_inbox (
    org_id uuid NOT NULL,id uuid NOT NULL,recipient varchar(100) NOT NULL,token varchar(160),
    decision text NOT NULL CHECK(decision IN ('ACCEPT','DECLINE')),received_at timestamptz NOT NULL,
    state text NOT NULL CHECK(state IN ('REVIEW','APPLIED','DISMISSED')),offer_id uuid,reason varchar(300),
    handled_by text, handled_at timestamptz,
    PRIMARY KEY(org_id,id),FOREIGN KEY(org_id,offer_id) REFERENCES recovery_offer,
    FOREIGN KEY(org_id,handled_by) REFERENCES operator_account(org_id,subject),
    CHECK((state='REVIEW')=(handled_at IS NULL)),CHECK((handled_at IS NULL)=(handled_by IS NULL)),
    CHECK((state='APPLIED')=(offer_id IS NOT NULL))
);
DO $$
DECLARE t text;
BEGIN
    FOREACH t IN ARRAY ARRAY['recovery_policy','channel_permission','communication_event','communication_inbox'] LOOP
        EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY',t);
        EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY',t);
        EXECUTE format('CREATE POLICY scoped ON %I USING (org_id=current_org()) WITH CHECK (org_id=current_org())',t);
        EXECUTE format('GRANT SELECT, INSERT ON %I TO riabil_runtime',t);
    END LOOP;
END $$;
GRANT SELECT ON current_channel_permission TO riabil_runtime;
GRANT UPDATE(published_at,published_by) ON recovery_policy TO riabil_runtime;
GRANT UPDATE(state,offer_id,reason,handled_by,handled_at) ON communication_inbox TO riabil_runtime;
