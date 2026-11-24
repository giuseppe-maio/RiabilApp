-- Flyway esegue questa migrazione PostgreSQL in una sola transazione.
SELECT set_config('riabil.org_id', '00000000-0000-4000-8000-000000000001', true);
INSERT INTO organization VALUES (current_org(), 'Studio domiciliare Aurora', 'SOLE_PRACTITIONER', 'Europe/Rome');
INSERT INTO operator_account VALUES
    (current_org(), '10000000-0000-4000-8000-000000000001', 'domicilio.demo', 'THERAPIST');
INSERT INTO service_definition VALUES
    (current_org(), '20000000-0000-4000-8000-000000000001', 'Fisioterapia domiciliare', 'INDIVIDUAL', 'HOME');

SELECT set_config('riabil.org_id', '00000000-0000-4000-8000-000000000002', true);
INSERT INTO organization VALUES (current_org(), 'Centro riabilitativo Ginestra', 'CENTER', 'Europe/Rome');
INSERT INTO operator_account VALUES
    (current_org(), '10000000-0000-4000-8000-000000000002', 'centro.demo', 'ADMIN'),
    (current_org(), '10000000-0000-4000-8000-000000000003', 'terapista.1.demo', 'THERAPIST'),
    (current_org(), '10000000-0000-4000-8000-000000000004', 'terapista.2.demo', 'THERAPIST'),
    (current_org(), '10000000-0000-4000-8000-000000000005', 'terapista.3.demo', 'THERAPIST'),
    (current_org(), '10000000-0000-4000-8000-000000000006', 'terapista.4.demo', 'THERAPIST');
INSERT INTO service_definition VALUES
    (current_org(), '20000000-0000-4000-8000-000000000002', 'Fisioterapia in studio', 'INDIVIDUAL', 'CENTER'),
    (current_org(), '20000000-0000-4000-8000-000000000003', 'Ginnastica posturale', 'GROUP', 'CENTER');
