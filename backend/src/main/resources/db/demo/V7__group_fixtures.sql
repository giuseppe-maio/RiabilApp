SELECT set_config('riabil.org_id','00000000-0000-4000-8000-000000000002',true);
UPDATE schedule_resource SET group_capacity=20 WHERE kind='ROOM' AND name='Stanza A';
UPDATE schedule_resource SET group_capacity=12 WHERE kind='ROOM' AND name='Stanza B';
-- Con i due pazienti esistenti la demo permette di provare anche la richiesta del ventunesimo posto.
INSERT INTO patient(org_id,id,name)
    SELECT current_org(), gen_random_uuid(), 'Paziente Posturale ' || lpad(n::text,2,'0')
    FROM generate_series(1,19) AS n;
