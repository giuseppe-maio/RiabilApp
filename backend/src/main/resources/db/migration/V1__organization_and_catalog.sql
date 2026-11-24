CREATE TABLE organization (
    org_id uuid PRIMARY KEY,
    name text NOT NULL,
    profile text NOT NULL CHECK (profile IN ('SOLE_PRACTITIONER', 'CENTER')),
    timezone text NOT NULL
);

CREATE TABLE operator_account (
    org_id uuid NOT NULL REFERENCES organization (org_id),
    id uuid NOT NULL,
    subject text NOT NULL,
    role text NOT NULL CHECK (role IN ('THERAPIST', 'ADMIN')),
    PRIMARY KEY (org_id, id),
    UNIQUE (org_id, subject)
);

CREATE TABLE service_definition (
    org_id uuid NOT NULL REFERENCES organization (org_id),
    id uuid NOT NULL,
    name text NOT NULL,
    mode text NOT NULL CHECK (mode IN ('INDIVIDUAL', 'GROUP')),
    location_kind text NOT NULL CHECK (location_kind IN ('HOME', 'CENTER')),
    PRIMARY KEY (org_id, id)
);

CREATE FUNCTION current_org() RETURNS uuid
LANGUAGE sql STABLE AS $$
    SELECT NULLIF(current_setting('riabil.org_id', true), '')::uuid
$$;

ALTER TABLE organization ENABLE ROW LEVEL SECURITY;
ALTER TABLE organization FORCE ROW LEVEL SECURITY;
CREATE POLICY scoped ON organization USING (org_id = current_org()) WITH CHECK (org_id = current_org());

ALTER TABLE operator_account ENABLE ROW LEVEL SECURITY;
ALTER TABLE operator_account FORCE ROW LEVEL SECURITY;
CREATE POLICY scoped ON operator_account USING (org_id = current_org()) WITH CHECK (org_id = current_org());

ALTER TABLE service_definition ENABLE ROW LEVEL SECURITY;
ALTER TABLE service_definition FORCE ROW LEVEL SECURITY;
CREATE POLICY scoped ON service_definition USING (org_id = current_org()) WITH CHECK (org_id = current_org());

GRANT SELECT ON organization, operator_account, service_definition TO riabil_runtime;
