# Make-up sessions for group postural exercise · demo 0.5.0

Since 0.9.0, sending a new message requires explicit permission for the recipient and channel. For rule versions and assisted workflows, see [Rules and communications](RULES_AND_COMMUNICATIONS.md).

Staff report absences in the attendance register. **Recuperi e simulatore** shows the queue position, seat offer, delivery status, response and outcome. The center demo provides simulator controls. All messages stay local.

| References v1.2 | Demo Behavior |
| --- | --- |
| RF-REC-001–004, RF-REC-014 · RT-REC-001/003 | Reporting an absence for a regular session frees the seat and creates one make-up entitlement linked to the attendance record and subscription. The reported notice time determines initial priority. The system stores the time of entry separately. Staff can also record notice for an existing absence in an older register. |
| RF-REC-005/006 · RT-REC-002/003/004 | For each seat, the system selects the first eligible entitlement. It checks the service, subscription dates, schedule, capacity, other patient commitments and declared availability. Skipped entries keep their priority. |
| RF-REC-006/007/013, RF-COM-001/002/004/005 · RT-REC-004/005, RT-MSG-001–004 | One transaction records the offer, delivery intent and seat hold. Each offer has a token that identifies the simulated reply. Acceptance turns the hold into a booking. A decline frees the seat and triggers another search in FIFO order. If no other session is available, the entitlement returns to the queue. |
| RF-REC-008–011/013/014 · RT-REC-005/006/007 | Attendance fulfills the entitlement. Missing the first booked make-up session returns the same entitlement to the queue with a new priority. A second absence closes it. Only accepted offers receive attempt numbers. The original subscription expiry still applies. |
| RF-PRE-001, RF-ORG-002 · RT-SEC-002/003 | The server checks the profile and organization. Row-level security also applies to the application role for entitlements, offers and the simulator clock. Commands share the center’s transaction lock with the calendar and support retries with an idempotency key. |

### Deadlines, delivery and availability

DEC-008 and DEC-012 are confirmed. If no reply arrives before the deadline, the offer and entitlement expire. The system releases the seat and records *Mancata risposta*. Subscription expiry and a missed final make-up session have separate reasons.

DEC-011 remains open for the pilots. Each test specifies a positive whole number of minutes. The demo starts the timer at simulated delivery and caps the deadline at the earlier of the session start and subscription expiry. A reply must arrive before that deadline. The server uses the receipt time even if it processes the reply later. Staff can reconcile failed or uncertain deliveries and retry delivery of the same offer.

The demo considers groups for the same service at the same center. A candidate session must start at or after the original session ends and finish before the subscription expires. The stable entitlement ID breaks ties in priority. Staff must confirm estimated availability dates or estimated end dates for unavailability that affect the session. These demo choices relate to DEC-007 and DEC-009. Operational corrections and an external messaging channel were left for a later phase.

Advancing the simulator clock affects all make-up sessions at the center. Once all open entitlements have closed, staff can return to real time without losing the history. The regular register and calendar continue to use device and server dates.

### Local testing on 28 November 2026

- The TypeScript/Vite build succeeded. Maven passed 28 tests, including one module test and 27 integration tests, seven of which covered make-up sessions. Tests at 18:59, 19:00 and 19:01 respected the configured response time and the next day’s 08:30 session start.
- On PostgreSQL 18.7, two concurrent notices for one absence created one entitlement. Two requests for the last seat produced one offer. The hold blocked an overlapping visit for the same patient. The home-visit profile received HTTP 403. Under the other organization, the database role could see no entitlements or offers.
- HTTP tests covered deferred acceptance, declines with and without another option, replies at or after the deadline, re-entry after a first missed make-up session and closure after a second. A change in availability before acceptance released a seat that had become unsuitable.
- In Chrome at widths of 1280 and 360 pixels, staff entered two absences in reverse order of notice. Celeste was first in line. Delivery was confirmed after one failed and one uncertain attempt. She declined the first seat and accepted the second. Her timely reply confirmed the seat despite deferred processing. Attendance fulfilled her entitlement. Dario did not reply, so the system released his seat without using an attempt.
- Migration V8 ran on a 0.4.0 volume with two groups, nine sessions per group and two regular members. The test checked attendance IDs and states after the upgrade. Recreating the application and database containers on the same volume preserved sessions, attendance, entitlements, offers, priorities, replies and outcomes.
