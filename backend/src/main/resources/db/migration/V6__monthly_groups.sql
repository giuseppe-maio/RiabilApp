ALTER TABLE schedule_resource ADD COLUMN group_capacity integer
    CHECK (group_capacity IS NULL OR (kind = 'ROOM' AND group_capacity > 0));

-- Ogni programma è una configurazione immutabile delle ricorrenze e delle risorse.
CREATE TABLE group_schedule (
    org_id uuid NOT NULL, id uuid NOT NULL, name text NOT NULL,
    service_id uuid NOT NULL, therapist_id uuid NOT NULL, room_id uuid NOT NULL,
    duration_minutes integer NOT NULL CHECK (duration_minutes > 0),
    capacity integer NOT NULL CHECK (capacity > 0),
    PRIMARY KEY (org_id,id), UNIQUE (org_id,name),
    FOREIGN KEY (org_id,service_id) REFERENCES service_definition,
    FOREIGN KEY (org_id,therapist_id) REFERENCES schedule_resource,
    FOREIGN KEY (org_id,room_id) REFERENCES schedule_resource
);
CREATE TABLE group_slot (
    org_id uuid NOT NULL, schedule_id uuid NOT NULL,
    weekday integer NOT NULL CHECK (weekday BETWEEN 1 AND 7), starts time NOT NULL,
    PRIMARY KEY (org_id,schedule_id,weekday,starts),
    FOREIGN KEY (org_id,schedule_id) REFERENCES group_schedule
);
CREATE TABLE group_session (
    org_id uuid NOT NULL, id uuid NOT NULL, schedule_id uuid NOT NULL,
    session_date date NOT NULL, slot_start time NOT NULL,
    starts_at timestamptz NOT NULL, ends_at timestamptz NOT NULL CHECK (ends_at > starts_at),
    capacity integer NOT NULL CHECK (capacity > 0),
    PRIMARY KEY (org_id,id), UNIQUE (org_id,schedule_id,session_date,slot_start),
    UNIQUE (org_id,id,capacity), FOREIGN KEY (org_id,schedule_id) REFERENCES group_schedule
);
CREATE INDEX group_session_date ON group_session(org_id,session_date);
-- Entrambi i tipi di seduta acquisiscono lo stesso vincolo di esclusione resource_busy.
ALTER TABLE resource_allocation DROP CONSTRAINT resource_allocation_pkey,
    ALTER COLUMN appointment_id DROP NOT NULL,
    ADD COLUMN session_id uuid,
    ADD FOREIGN KEY (org_id,session_id) REFERENCES group_session,
    ADD CHECK (num_nonnulls(appointment_id,session_id)=1),
    ADD UNIQUE (org_id,appointment_id,resource_id), ADD UNIQUE (org_id,session_id,resource_id);

CREATE TABLE monthly_subscription (
    org_id uuid NOT NULL, id uuid NOT NULL, patient_id uuid NOT NULL, schedule_id uuid NOT NULL,
    registered_on date NOT NULL, month_start date NOT NULL,
    CHECK (month_start = (date_trunc('month',registered_on::timestamp) + interval '1 month')::date),
    PRIMARY KEY (org_id,id), UNIQUE (org_id,patient_id,schedule_id,month_start),
    UNIQUE (org_id,id,patient_id),
    FOREIGN KEY (org_id,patient_id) REFERENCES patient, FOREIGN KEY (org_id,schedule_id) REFERENCES group_schedule
);
CREATE TABLE group_enrollment (
    org_id uuid NOT NULL, subscription_id uuid NOT NULL, patient_id uuid NOT NULL,
    PRIMARY KEY (org_id,subscription_id), UNIQUE (org_id,subscription_id,patient_id),
    FOREIGN KEY (org_id,subscription_id,patient_id) REFERENCES monthly_subscription(org_id,id,patient_id)
);
CREATE TABLE ordinary_participation (
    org_id uuid NOT NULL, id uuid NOT NULL, session_id uuid NOT NULL, subscription_id uuid NOT NULL, patient_id uuid NOT NULL,
    capacity integer NOT NULL, seat_no integer NOT NULL CHECK (seat_no BETWEEN 1 AND capacity),
    occupied tstzrange NOT NULL, status text NOT NULL CHECK (status IN ('EXPECTED','PRESENT','ABSENT')),
    PRIMARY KEY (org_id,id), UNIQUE (org_id,session_id,patient_id),
    FOREIGN KEY (org_id,session_id,capacity) REFERENCES group_session(org_id,id,capacity),
    FOREIGN KEY (org_id,subscription_id,patient_id) REFERENCES group_enrollment(org_id,subscription_id,patient_id),
    EXCLUDE USING gist (org_id WITH =, patient_id WITH =, occupied WITH &&) WHERE (status <> 'ABSENT')
);
CREATE UNIQUE INDEX occupied_group_seat ON ordinary_participation(org_id,session_id,seat_no) WHERE status <> 'ABSENT';
CREATE TABLE group_command (
    org_id uuid NOT NULL, actor text NOT NULL, operation text NOT NULL, request_key uuid NOT NULL,
    payload jsonb NOT NULL, result_id uuid NOT NULL, affected integer NOT NULL,
    recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
    PRIMARY KEY (org_id,actor,operation,request_key),
    FOREIGN KEY (org_id,actor) REFERENCES operator_account(org_id,subject)
);
DO $$
DECLARE t text;
BEGIN
    FOREACH t IN ARRAY ARRAY['group_schedule','group_slot','group_session','monthly_subscription',
                              'group_enrollment','ordinary_participation','group_command'] LOOP
        EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
        EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);
        EXECUTE format('CREATE POLICY scoped ON %I USING (org_id=current_org()) WITH CHECK (org_id=current_org())', t);
        EXECUTE format('GRANT SELECT, INSERT ON %I TO riabil_runtime', t);
    END LOOP;
END $$;
GRANT UPDATE(status) ON ordinary_participation TO riabil_runtime;
