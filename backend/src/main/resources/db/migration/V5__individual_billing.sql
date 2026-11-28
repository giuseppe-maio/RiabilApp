ALTER TABLE appointment DROP CONSTRAINT appointment_status_check,
    ADD CHECK (status IN ('BOOKED','CANCELLED','PERFORMED')),
    DROP CONSTRAINT patient_busy,
    ADD CONSTRAINT patient_busy EXCLUDE USING gist
      (org_id WITH =, patient_id WITH =, tstzrange(starts_at, ends_at, '[)') WITH &&)
      WHERE (status <> 'CANCELLED');

-- Una sola prestazione e un solo corrispettivo per appuntamento individuale.
CREATE TABLE performed_service (
    org_id uuid NOT NULL,
    appointment_id uuid NOT NULL,
    patient_id uuid NOT NULL,
    therapist_id uuid NOT NULL,
    performed_at timestamptz NOT NULL,
    actual_minutes integer NOT NULL CHECK (actual_minutes BETWEEN 1 AND 1440),
    PRIMARY KEY (org_id, appointment_id),
    FOREIGN KEY (org_id, appointment_id) REFERENCES appointment,
    FOREIGN KEY (org_id, patient_id) REFERENCES patient,
    FOREIGN KEY (org_id, therapist_id) REFERENCES schedule_resource
);

CREATE TABLE individual_charge (
    org_id uuid NOT NULL,
    appointment_id uuid NOT NULL,
    amount numeric(11,2) NOT NULL CHECK (amount >= 0 AND amount <> 'NaN'::numeric),
    currency text NOT NULL CHECK (currency = 'EUR'),
    PRIMARY KEY (org_id, appointment_id),
    FOREIGN KEY (org_id, appointment_id) REFERENCES performed_service,
    UNIQUE (org_id, appointment_id, amount, currency)
);

-- Per la demo ogni incasso è imputato integralmente a un singolo corrispettivo.
CREATE TABLE individual_payment (
    org_id uuid NOT NULL,
    id uuid NOT NULL,
    appointment_id uuid NOT NULL,
    amount numeric(11,2) NOT NULL CHECK (amount > 0),
    currency text NOT NULL,
    paid_on date NOT NULL,
    method text NOT NULL CHECK (length(trim(method)) BETWEEN 1 AND 80),
    PRIMARY KEY (org_id, id),
    UNIQUE (org_id, appointment_id),
    FOREIGN KEY (org_id, appointment_id, amount, currency)
        REFERENCES individual_charge (org_id, appointment_id, amount, currency)
);

ALTER TABLE agenda_command ADD COLUMN payment_id uuid,
    ADD FOREIGN KEY (org_id, payment_id) REFERENCES individual_payment;

DO $$
DECLARE t text;
BEGIN
    FOREACH t IN ARRAY ARRAY['performed_service','individual_charge','individual_payment'] LOOP
        EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
        EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);
        EXECUTE format('CREATE POLICY scoped ON %I USING (org_id = current_org()) WITH CHECK (org_id = current_org())', t);
        EXECUTE format('GRANT SELECT, INSERT ON %I TO riabil_runtime', t);
    END LOOP;
END $$;
