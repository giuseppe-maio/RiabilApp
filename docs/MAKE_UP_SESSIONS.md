# Make-up sessions for group postural exercise

Since 0.9.0, sending a new message requires explicit permission for the recipient and channel. For rule versions and assisted workflows, see [Rules and communications](RULES_AND_COMMUNICATIONS.md).

Staff report absences in the attendance register. **Recuperi e simulatore** shows the queue position, seat offer, delivery status, response and outcome. The center demo provides simulator controls. All messages stay local.

| References v1.2 | Demo Behavior |
| --- | --- |
| RF-REC-001–004, RF-REC-014 · RT-REC-001/003 | Reporting an absence for a regular session frees the seat and creates one make-up entitlement linked to the attendance record and subscription. The reported notice time determines initial priority. The system stores the time of entry separately. Staff can also record notice for an existing absence in an older register. |
| RF-REC-005/006 · RT-REC-002/003/004 | For each seat, the system selects the first eligible entitlement. It checks the service, subscription dates, schedule, capacity, other patient commitments and declared availability. Skipped entries keep their priority. |
| RF-REC-006/007/013, RF-COM-001/002/004/005 · RT-REC-004/005, RT-MSG-001–004 | One transaction records the offer, delivery intent and seat hold. Each offer has a token that identifies the simulated reply. Acceptance turns the hold into a booking. A decline frees the seat and triggers another search in FIFO order. If no other session is available, the entitlement returns to the queue. |
| RF-REC-008–011/013/014 · RT-REC-005/006/007 | Attendance fulfills the entitlement. Missing the first booked make-up session returns the same entitlement to the queue with a new priority. A second absence closes it. Only accepted offers receive attempt numbers. The original subscription expiry still applies. |
| RF-PRE-001, RF-ORG-002 · RT-SEC-002/003 | The server checks the profile and organization. Row-level security also applies to the application role for entitlements, offers and the simulator clock. Commands share the center’s transaction lock with the calendar and support retries with an idempotency key. |

### Patient schedules, attendance limits and explanations (V14)

The [Aruba walkthrough](ARUBA_MAKE_UP_WALKTHROUGH.md) covers the Italian controls, a two-patient test, expected counts, decision history and cleanup.

These demo options extend RF-REC-004/005/006/007/013/014 and RT-REC-002/003/004/005. DEC-009 remains open for pilot eligibility choices. DEC-008 and DEC-012 still govern re-entry and declines. DEC-011 remains open for response deadlines.

1. Open **Gestione quotidiana → Pazienti → Apri → Fasce orarie per i recuperi** in the center. Choose **Aggiungi fascia**, select a weekday and **Disponibile** or **Indisponibile**, then enter times in the center’s time zone and use **Salva paziente**. Multiple rows are allowed. **Rimuovi fascia** followed by saving removes a row.
2. Open **Regole e comunicazioni → Regole → Nuova bozza** or copy a version. Under **Frequenza per paziente nei recuperi**, set any combination of daily sessions, weekly sessions, weekly make-ups and **Escludi i giorni abituali del gruppo di origine**. Leave a limit empty to disable it. Publish the draft to apply it to new entitlements from its effective date.
3. In **Posturale di gruppo → Recuperi e simulatore**, select a session and use **Simula abbinamento FIFO**. The ordered list shows all exclusions, applicable counts and the first eligible patient. A preview creates no hold. **Cerca il primo diritto idoneo** checks again and records the result in **Regole e comunicazioni → Regole → Storico degli abbinamenti**.

| Rule | Behavior in the demo |
| --- | --- |
| Weekly windows | By default all times are possible. Once one or more available windows exist, the entire session must fit within a single listed window. Unlisted weekdays are then unavailable. A block excludes any overlap, including a partial overlap. A session ending when a block starts is allowed. Times use minute precision within a day. Existing date and uncertainty checks also apply. |
| Scope | Windows affect make-ups only. Editing a patient updates current eligibility and flags conflicting holds or bookings in **Impegni da verificare**. Bookings remain in place. The patient edit API preserves windows if omitted and clears them for an empty list. |
| Limits | Only group sessions in this center count, across groups and subscriptions. Count attended, expected and held seats once each, including regular sessions for the total. The make-up limit counts only make-up seats. Exclude absences, released seats, canceled sessions and the offer’s own hold. Weeks run Monday through Sunday by local session date. Individual appointments still block conflicting times. |
| Policy | Positive integers or no limit. The regular-day option excludes every weekday scheduled for the original group, even after an absence. All four settings are off for older policy versions and unversioned entitlements. Changes to the center’s policy never reorder existing entitlements. |
| Rechecks | The same eligibility checks run for a replacement search after refusal. Time windows and counts are checked again at delivery and acceptance. A newly incompatible acceptance releases the hold and returns the entitlement to the queue with its priority intact. |
| Audit | The original primary reason remains available. New decisions also store exclusion codes, attendance counts and the day’s time windows. Limits come from the pinned version. Older decisions keep their original reason and have no historical counts. |

For a boundary check, give a patient a Monday window from 11:00 to 11:44 and try a Monday session from 11:00 to 11:45. The next eligible patient should be first. Extend the window to 11:45 and repeat the preview before reserving a seat. The original patient regains eligibility with the same priority.

V14 is a reviewed Flyway migration. The [Aruba updater](VPS_UPDATES.md#database-migrations-on-aruba) restores a copy, runs Flyway there and verifies the result before switching databases.

### Center operations (V15)

See [Center make-up operations](RECOVERY_OPERATIONS.md) for the telephone queue, verified recovery of unfinished calls, operational dashboard, explicit waivers and prolonged absence registration. Each feature uses the existing center policies. A waiver closes the selected entitlement permanently. Declining a single proposal keeps the same priority under DEC-012. A prolonged absence excludes make-up sessions in its date range while retaining the original FIFO and monthly expiry rules.

### Deadlines, delivery and availability

DEC-008 and DEC-012 are confirmed. If no reply arrives before the deadline, the offer and entitlement expire. The system releases the seat and records *Mancata risposta*. Subscription expiry and a missed final make-up session have separate reasons.

DEC-011 remains open for the pilots. Each test specifies a positive whole number of minutes. The demo starts the timer at simulated delivery and caps the deadline at the earlier of the session start and subscription expiry. A reply must arrive before that deadline. The server uses the receipt time even if it processes the reply later. Staff can reconcile failed or uncertain deliveries and retry delivery of the same offer.

The demo considers groups for the same service at the same center. A candidate session must start at or after the original session ends and finish before the subscription expires. The stable entitlement ID breaks ties in priority. Staff must confirm estimated availability dates or estimated end dates for unavailability that affect the session. These demo choices relate to DEC-007 and DEC-009. Operational corrections and an external messaging channel were left for a later phase.

Advancing the simulator clock affects all make-up sessions at the center. Once all open entitlements have closed, staff can return to real time without losing the history. The regular register and calendar continue to use device and server dates.

### V14 verification on 30 December 2026

- PowerShell 7.7.0 on Windows, Temurin 25.0.5.1, Maven wrapper 3.3.4 with Maven 3.10.2, PostgreSQL 18.7 and Docker Engine 29.5.3. Running `./mvnw.cmd -B -ntp verify` in `backend` passed the module test and 44 integration tests. Recovery cases include concurrent offers for one weekly allowance, the Monday reset, changing availability before a reply, center-only editing, version pinning, patient edits from older clients and historical explanations.
- Node 26.13.1 and npm 11.20.0 with the existing lockfile. The TypeScript checks and Vite build passed. A synthetic V13 demo backup was restored into a separate Compose project and migrated to V14. Both profile checks passed. Chrome passed 31 component and browser cases, followed by the retained-volume restart test. No live data or external communications were used.

### Local testing on 28 November 2026

- The TypeScript/Vite build succeeded. Maven passed 28 tests, including one module test and 27 integration tests, seven of which covered make-up sessions. Tests at 18:59, 19:00 and 19:01 respected the configured response time and the next day’s 08:30 session start.
- On PostgreSQL 18.7, two concurrent notices for one absence created one entitlement. Two requests for the last seat produced one offer. The hold blocked an overlapping visit for the same patient. The home-visit profile received HTTP 403. Under the other organization, the database role could see no entitlements or offers.
- HTTP tests covered deferred acceptance, declines with and without another option, replies at or after the deadline, re-entry after a first missed make-up session and closure after a second. A change in availability before acceptance released a seat that had become unsuitable.
- In Chrome at widths of 1280 and 360 pixels, staff entered two absences in reverse order of notice. Celeste was first in line. Delivery was confirmed after one failed and one uncertain attempt. She declined the first seat and accepted the second. Her timely reply confirmed the seat despite deferred processing. Attendance fulfilled her entitlement. Dario did not reply, so the system released his seat without using an attempt.
- Migration V8 ran on a 0.4.0 volume with two groups, nine sessions per group and two regular members. The test checked attendance IDs and states after the upgrade. Recreating the application and database containers on the same volume preserved sessions, attendance, entitlements, offers, priorities, replies and outcomes.
