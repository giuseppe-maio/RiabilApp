ALTER TABLE patient ADD COLUMN phone varchar(80), ADD COLUMN active boolean NOT NULL DEFAULT true,
    ADD COLUMN version integer NOT NULL DEFAULT 1, ADD COLUMN available_from date, ADD COLUMN availability_quality text,
    ADD COLUMN unavailable_from date, ADD COLUMN unavailable_through date, ADD COLUMN end_quality text,
    ADD CHECK ((available_from IS NULL)=(availability_quality IS NULL) AND availability_quality IN ('CERTAIN','ESTIMATED')),
    ADD CHECK ((unavailable_through IS NULL)=(end_quality IS NULL) AND end_quality IN ('CERTAIN','ESTIMATED')),
    ADD CHECK (unavailable_through IS NULL OR (unavailable_from IS NOT NULL AND unavailable_through>=unavailable_from));
ALTER TABLE schedule_resource ADD COLUMN active boolean NOT NULL DEFAULT true, ADD COLUMN version integer NOT NULL DEFAULT 1;
GRANT INSERT (org_id,id,name,home_location,phone,active,available_from,availability_quality,unavailable_from,unavailable_through,end_quality),
      UPDATE (name,home_location,phone,active,version,available_from,availability_quality,unavailable_from,unavailable_through,end_quality) ON patient TO riabil_runtime;
GRANT INSERT (org_id,id,name,kind,opens_at,closes_at,group_capacity,active),
      UPDATE (name,opens_at,closes_at,group_capacity,active,version) ON schedule_resource TO riabil_runtime;

CREATE TABLE resource_block (
    org_id uuid NOT NULL,id uuid NOT NULL,resource_id uuid NOT NULL, starts_at timestamptz NOT NULL, ends_at timestamptz NOT NULL,
    reason varchar(250) NOT NULL, revoked boolean NOT NULL DEFAULT false,
    PRIMARY KEY(org_id,id), FOREIGN KEY(org_id,resource_id) REFERENCES schedule_resource, CHECK(ends_at>starts_at)
);
CREATE INDEX resource_block_dates ON resource_block(org_id,resource_id,starts_at) WHERE NOT revoked;
CREATE TABLE attendance_correction (
    org_id uuid NOT NULL, id uuid NOT NULL, participation_id uuid NOT NULL, right_id uuid, before_status text NOT NULL,
    requested_status text NOT NULL, reason varchar(250) NOT NULL, actor text NOT NULL, created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
    state text NOT NULL CHECK (state IN ('APPLIED','REVIEW','KEPT')), impact jsonb NOT NULL,
    resolution_impact jsonb, closed_by text, closed_at timestamptz, resolution varchar(250),
    PRIMARY KEY(org_id,id), FOREIGN KEY(org_id,participation_id) REFERENCES group_participation,
    FOREIGN KEY(org_id,right_id) REFERENCES recovery_right, FOREIGN KEY(org_id,actor) REFERENCES operator_account(org_id,subject),
    FOREIGN KEY(org_id,closed_by) REFERENCES operator_account(org_id,subject)
);
CREATE UNIQUE INDEX one_attendance_review ON attendance_correction(org_id,participation_id) WHERE state='REVIEW';
CREATE INDEX review_right ON attendance_correction(org_id,right_id) WHERE state='REVIEW';
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['resource_block','attendance_correction'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY',t);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY',t);
    EXECUTE format('CREATE POLICY scoped ON %I USING (org_id=current_org()) WITH CHECK (org_id=current_org())',t);
    EXECUTE format('GRANT SELECT,INSERT ON %I TO riabil_runtime',t);
  END LOOP;
END $$;
GRANT UPDATE(revoked) ON resource_block TO riabil_runtime;
GRANT UPDATE(state,closed_by,closed_at,resolution,resolution_impact) ON attendance_correction TO riabil_runtime;

CREATE FUNCTION patient_available(p patient, day date) RETURNS boolean LANGUAGE sql IMMUTABLE AS $$
    SELECT p.active AND (p.available_from IS NULL OR (p.availability_quality='CERTAIN' AND day>=p.available_from))
       AND (p.unavailable_from IS NULL OR day<p.unavailable_from OR
            (p.end_quality='CERTAIN' AND p.unavailable_through IS NOT NULL AND day>p.unavailable_through))
$$;
CREATE FUNCTION resource_available(r schedule_resource, start_at timestamptz, end_at timestamptz, zone text, seats integer)
RETURNS boolean LANGUAGE sql STABLE AS $$
    SELECT r.active AND (seats IS NULL OR coalesce(r.group_capacity,0)>=seats)
      AND (start_at AT TIME ZONE zone)::date=(end_at AT TIME ZONE zone)::date
      AND (start_at AT TIME ZONE zone)::time>=r.opens_at AND (end_at AT TIME ZONE zone)::time<=r.closes_at
      AND NOT EXISTS(SELECT FROM resource_block b WHERE b.org_id=r.org_id AND b.resource_id=r.id AND NOT b.revoked
                     AND b.starts_at<end_at AND b.ends_at>start_at)
$$;
CREATE FUNCTION group_resources_available(s group_session) RETURNS boolean LANGUAGE sql STABLE AS $$
    SELECT resource_available(t,s.starts_at,s.ends_at,o.timezone,NULL) AND resource_available(r,s.starts_at,s.ends_at,o.timezone,s.capacity)
    FROM group_schedule g JOIN organization o ON o.org_id=g.org_id
    JOIN schedule_resource t ON (t.org_id,t.id)=(g.org_id,g.therapist_id)
    JOIN schedule_resource r ON (r.org_id,r.id)=(g.org_id,g.room_id) WHERE (g.org_id,g.id)=(s.org_id,s.schedule_id)
$$;

ALTER TABLE recovery_right DROP CONSTRAINT recovery_right_state_check,
    ADD CHECK (state IN ('WAITING','OFFERED','BOOKED','TO_RECONCILE','SATISFIED','FORFEITED','WITHDRAWN'));
GRANT UPDATE(communicated_at,recorded_at) ON recovery_right TO riabil_runtime;
