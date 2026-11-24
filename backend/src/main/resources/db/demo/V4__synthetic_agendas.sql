-- Intervalli e durate sono fixture della demo per DEC-002.
SELECT set_config('riabil.org_id', '00000000-0000-4000-8000-000000000001', true);
INSERT INTO patient VALUES
    (current_org(), '30000000-0000-4000-8000-000000000001', 'Paziente Alba', 'Via del Prato 1 · demo'),
    (current_org(), '30000000-0000-4000-8000-000000000002', 'Paziente Bruno', 'Via del Lago 2 · demo');
INSERT INTO schedule_resource
    SELECT org_id, id, 'Professionista Aurora', 'THERAPIST', time '08:00', time '19:00'
    FROM operator_account WHERE role = 'THERAPIST';
INSERT INTO individual_service_plan
    SELECT org_id, id, 45, false, false FROM service_definition WHERE mode = 'INDIVIDUAL';

SELECT set_config('riabil.org_id', '00000000-0000-4000-8000-000000000002', true);
INSERT INTO patient VALUES
    (current_org(), '30000000-0000-4000-8000-000000000003', 'Paziente Celeste', NULL),
    (current_org(), '30000000-0000-4000-8000-000000000004', 'Paziente Dario', NULL);
INSERT INTO schedule_resource
    SELECT org_id, id, 'Terapista ' || row_number() OVER (ORDER BY id), 'THERAPIST', time '08:00', time '19:00'
    FROM operator_account WHERE role = 'THERAPIST';
INSERT INTO schedule_resource VALUES
    (current_org(), '40000000-0000-4000-8000-000000000001', 'Stanza A', 'ROOM', '08:00', '19:00'),
    (current_org(), '40000000-0000-4000-8000-000000000002', 'Stanza B', 'ROOM', '08:00', '19:00'),
    (current_org(), '40000000-0000-4000-8000-000000000003', 'Macchinario A', 'MACHINE', '08:00', '19:00'),
    (current_org(), '40000000-0000-4000-8000-000000000004', 'Macchinario B', 'MACHINE', '08:00', '19:00');
INSERT INTO individual_service_plan
    SELECT org_id, id, 60, true, true FROM service_definition WHERE mode = 'INDIVIDUAL';
