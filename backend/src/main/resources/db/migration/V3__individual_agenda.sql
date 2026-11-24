CREATE TABLE patient (
    org_id uuid NOT NULL REFERENCES organization,
    id uuid NOT NULL,
    name text NOT NULL,
    home_location text,
    PRIMARY KEY (org_id, id)
);

CREATE TABLE schedule_resource (
    org_id uuid NOT NULL REFERENCES organization,
    id uuid NOT NULL,
    name text NOT NULL,
    kind text NOT NULL CHECK (kind IN ('THERAPIST','ROOM','MACHINE')),
    opens_at time NOT NULL,
    closes_at time NOT NULL CHECK (closes_at > opens_at),
    PRIMARY KEY (org_id, id)
);

CREATE TABLE individual_service_plan (
    org_id uuid NOT NULL,
    service_id uuid NOT NULL,
    duration_minutes integer NOT NULL CHECK (duration_minutes BETWEEN 1 AND 1440),
    needs_room boolean NOT NULL,
    needs_machine boolean NOT NULL,
    PRIMARY KEY (org_id, service_id),
    FOREIGN KEY (org_id, service_id) REFERENCES service_definition (org_id, id)
);

CREATE TABLE appointment (
    org_id uuid NOT NULL,
    id uuid NOT NULL,
    patient_id uuid NOT NULL,
    service_id uuid NOT NULL,
    starts_at timestamptz NOT NULL,
    ends_at timestamptz NOT NULL CHECK (ends_at > starts_at),
    place text NOT NULL,
    status text NOT NULL CHECK (status IN ('BOOKED','CANCELLED')),
    version integer NOT NULL CHECK (version > 0),
    PRIMARY KEY (org_id, id),
    FOREIGN KEY (org_id, patient_id) REFERENCES patient (org_id, id),
    FOREIGN KEY (org_id, service_id) REFERENCES individual_service_plan (org_id, service_id),
    CONSTRAINT patient_busy EXCLUDE USING gist
      (org_id WITH =, patient_id WITH =, tstzrange(starts_at, ends_at, '[)') WITH &&)
      WHERE (status = 'BOOKED')
);

CREATE TABLE resource_allocation (
    org_id uuid NOT NULL,
    appointment_id uuid NOT NULL,
    resource_id uuid NOT NULL,
    occupied tstzrange NOT NULL CHECK (NOT isempty(occupied) AND lower_inc(occupied)
        AND NOT upper_inc(occupied) AND NOT lower_inf(occupied) AND NOT upper_inf(occupied)),
    active boolean NOT NULL,
    PRIMARY KEY (org_id, appointment_id, resource_id),
    FOREIGN KEY (org_id, appointment_id) REFERENCES appointment (org_id, id),
    FOREIGN KEY (org_id, resource_id) REFERENCES schedule_resource (org_id, id),
    CONSTRAINT resource_busy EXCLUDE USING gist
      (org_id WITH =, resource_id WITH =, occupied WITH &&) WHERE (active)
);

CREATE TABLE agenda_command (
    org_id uuid NOT NULL,
    actor text NOT NULL,
    operation text NOT NULL,
    request_key uuid NOT NULL,
    payload_hash bytea NOT NULL,
    appointment_id uuid NOT NULL,
    version integer NOT NULL,
    status text NOT NULL,
    reason text,
    recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
    PRIMARY KEY (org_id, actor, operation, request_key),
    FOREIGN KEY (org_id, actor) REFERENCES operator_account (org_id, subject),
    FOREIGN KEY (org_id, appointment_id) REFERENCES appointment (org_id, id)
);

DO $$
DECLARE t text;
BEGIN
    FOREACH t IN ARRAY ARRAY['patient','schedule_resource','individual_service_plan',
                              'appointment','resource_allocation','agenda_command'] LOOP
        EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
        EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);
        EXECUTE format('CREATE POLICY scoped ON %I USING (org_id = current_org()) WITH CHECK (org_id = current_org())', t);
    END LOOP;
END $$;

GRANT SELECT ON patient, schedule_resource, individual_service_plan TO riabil_runtime;
GRANT SELECT, INSERT ON appointment, resource_allocation, agenda_command TO riabil_runtime;
GRANT UPDATE (starts_at, ends_at, place, status, version) ON appointment TO riabil_runtime;
GRANT DELETE, UPDATE (active) ON resource_allocation TO riabil_runtime;
CREATE INDEX appointment_day ON appointment (org_id, starts_at);
