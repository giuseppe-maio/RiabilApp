CREATE TABLE subscription_charge (
    org_id uuid NOT NULL, subscription_id uuid NOT NULL,
    amount numeric(11,2) NOT NULL CHECK (amount >= 0 AND amount <> 'NaN'::numeric),
    terms varchar(300) NOT NULL CHECK (length(trim(terms)) > 0), due_on date,
    actor text NOT NULL, recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
    PRIMARY KEY (org_id,subscription_id),
    FOREIGN KEY (org_id,subscription_id) REFERENCES monthly_subscription,
    FOREIGN KEY (org_id,actor) REFERENCES operator_account(org_id,subject)
);

-- Gli incassi v5 conservano identità, data e collegamenti ai comandi già eseguiti.
ALTER TABLE individual_payment RENAME TO billing_payment;
ALTER TABLE billing_payment
    DROP CONSTRAINT individual_payment_org_id_appointment_id_amount_currency_fkey,
    DROP CONSTRAINT individual_payment_org_id_appointment_id_key,
    ALTER COLUMN appointment_id DROP NOT NULL, ADD COLUMN subscription_id uuid,
    ADD CHECK (currency='EUR' AND amount <> 'NaN'::numeric),
    ADD CHECK (num_nonnulls(appointment_id,subscription_id)=1),
    ADD FOREIGN KEY (org_id,appointment_id) REFERENCES individual_charge,
    ADD FOREIGN KEY (org_id,subscription_id) REFERENCES subscription_charge;
CREATE INDEX payment_visit ON billing_payment(org_id,appointment_id);
CREATE INDEX payment_subscription ON billing_payment(org_id,subscription_id);
CREATE VIEW individual_payment WITH (security_invoker=true) AS
    SELECT org_id,id,appointment_id,amount,currency,paid_on,method
    FROM billing_payment WHERE appointment_id IS NOT NULL;

CREATE TABLE billing_correction (
    org_id uuid NOT NULL, id uuid NOT NULL, seq bigint GENERATED ALWAYS AS IDENTITY,
    appointment_id uuid, subscription_id uuid, payment_id uuid,
    previous_amount numeric(11,2) NOT NULL, new_amount numeric(11,2) NOT NULL,
    actor text NOT NULL, reason varchar(300) NOT NULL CHECK (length(trim(reason))>0),
    recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
    PRIMARY KEY (org_id,id),
    CHECK (num_nonnulls(appointment_id,subscription_id,payment_id)=1),
    CHECK (new_amount >= 0 AND new_amount <> 'NaN'::numeric AND previous_amount <> new_amount),
    FOREIGN KEY (org_id,actor) REFERENCES operator_account(org_id,subject),
    FOREIGN KEY (org_id,appointment_id) REFERENCES individual_charge,
    FOREIGN KEY (org_id,subscription_id) REFERENCES subscription_charge,
    FOREIGN KEY (org_id,payment_id) REFERENCES billing_payment
);
CREATE INDEX correction_visit ON billing_correction(org_id,appointment_id,seq);
CREATE INDEX correction_subscription ON billing_correction(org_id,subscription_id,seq);
CREATE INDEX correction_payment ON billing_correction(org_id,payment_id,seq);

DO $$
DECLARE t text;
BEGIN
    FOREACH t IN ARRAY ARRAY['subscription_charge','billing_correction'] LOOP
        EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY',t);
        EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY',t);
        EXECUTE format('CREATE POLICY scoped ON %I USING (org_id=current_org()) WITH CHECK (org_id=current_org())',t);
        EXECUTE format('GRANT SELECT, INSERT ON %I TO riabil_runtime',t);
    END LOOP;
END $$;

CREATE VIEW effective_payment WITH (security_invoker=true) AS
    SELECT p.*, coalesce(c.amount,p.amount) AS effective_amount,c.revisions
    FROM billing_payment p CROSS JOIN LATERAL (
        SELECT (array_agg(new_amount ORDER BY seq DESC))[1] AS amount,count(*) AS revisions
        FROM billing_correction WHERE org_id=p.org_id AND payment_id=p.id
    ) c;

CREATE VIEW billing_position WITH (security_invoker=true) AS
    WITH origins AS (
        SELECT v.org_id,'VISIT' AS kind,v.appointment_id AS id,v.patient_id,s.name AS label,
               (v.performed_at AT TIME ZONE o.timezone)::date AS period_on,
               c.amount AS original_due,NULL::text AS terms,NULL::date AS due_on
        FROM performed_service v JOIN individual_charge c USING(org_id,appointment_id)
        JOIN appointment a ON (a.org_id,a.id)=(v.org_id,v.appointment_id)
        JOIN service_definition s ON (s.org_id,s.id)=(a.org_id,a.service_id)
        JOIN organization o ON o.org_id=v.org_id
        UNION ALL
        SELECT m.org_id,'SUBSCRIPTION',m.id,m.patient_id,g.name,m.month_start,c.amount,c.terms,c.due_on
        FROM monthly_subscription m JOIN group_schedule g ON (m.org_id,m.schedule_id)=(g.org_id,g.id)
        LEFT JOIN subscription_charge c ON (c.org_id,c.subscription_id)=(m.org_id,m.id)
    )
    SELECT o.*,coalesce(c.amount,o.original_due) AS amount_due,p.amount_paid,
           coalesce(c.amount,o.original_due)-coalesce(p.amount_paid,0) AS remaining,
           p.last_id,p.last_date,p.last_method,
           ((o.original_due IS NOT NULL)::int+c.revisions+p.revisions)::int AS version
    FROM origins o CROSS JOIN LATERAL (
        SELECT (array_agg(new_amount ORDER BY seq DESC))[1] AS amount,count(*) AS revisions
        FROM billing_correction WHERE org_id=o.org_id AND
            ((o.kind='VISIT' AND appointment_id=o.id) OR (o.kind='SUBSCRIPTION' AND subscription_id=o.id))
    ) c CROSS JOIN LATERAL (
        SELECT sum(effective_amount) AS amount_paid,count(*)+coalesce(sum(revisions),0) AS revisions,
               (array_agg(id ORDER BY paid_on DESC,id) FILTER (WHERE effective_amount>0))[1] AS last_id,
               max(paid_on) FILTER (WHERE effective_amount>0) AS last_date,
               (array_agg(method ORDER BY paid_on DESC,id) FILTER (WHERE effective_amount>0))[1] AS last_method
        FROM effective_payment WHERE org_id=o.org_id AND
            ((o.kind='VISIT' AND appointment_id=o.id) OR (o.kind='SUBSCRIPTION' AND subscription_id=o.id))
    ) p;
GRANT SELECT ON individual_payment,effective_payment,billing_position TO riabil_runtime;
