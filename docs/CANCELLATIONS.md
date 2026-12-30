# Center cancellations of postural exercise sessions · demo 0.6.0

## From cancellation to an additional session

In **Posturale di gruppo → Programmi e presenze**, staff select a session, optionally enter a reason and confirm cancellation. The calendar retains the session marked *Annullata dal centro*. The group screen lists the additional session in the original month and shows the roster at cancellation.

| Requirements v1.2 | Verified Behavior |
| --- | --- |
| RF-ANN-001/002 · RT-ANN-001 | One transaction cancels the session, releases the room, therapist, seats and patient commitments, preserves the register and creates the additional session. A unique key per organization and original session prevents duplicates. The audit log records who cancelled, when and why. |
| RF-ANN-003 · RT-ANN-002, initial state | The additional session starts in *Da pianificare* (UNPLANNED) with its own ID and a reference to the original session. Scheduling, resource allocation and registration follow later. The session remains on record after the original month ends. |
| RF-ANN-004 · RT-ANN-003 | The historical register records patient ID and name, attendance record, subscription, seat and category. For guests, it also records the entitlement, offer, statuses, delivery and any booked attempt number. Later enrollment changes leave this snapshot intact. |

The register retains any earlier personal absences. A guest with a held or booked seat is marked **da riconciliare**. Cancellation closes the offer and preserves the number of attempts already assigned and the original entitlement deadline. The center will decide what each category receives under DEC-014. DEC-015 covers authorization and changes to the subsequent plan. A recorded attendance or final make-up outcome requires a correction.

## Checks on November 28, 2026

- The TypeScript/Vite and Compose builds succeeded. Maven passed one module test and 28 integration tests. Two concurrent cancellations with different keys returned the same additional session. Repeating the original key returned the same result.
- An HTTP test on PostgreSQL 18.7 captured four entries at cancellation. These covered an expected member, an absent member, a confirmed guest and a guest with an open offer. The test rejected a reply to the closed offer and excluded the session from new registrations and make-up offers. The register survived a later registration and subscription expiry. The home-visit profile received HTTP 403. The application role in the other organization saw no additional sessions or historical participants.
- In Chrome at widths of 1280 and 360 pixels, cancelling the December 1, 2026 session at 15:00 preserved three participant categories. Before cancellation, an overlapping visit returned a conflict. After cancellation the same patient, room and therapist could be booked for that time.
- On a second local instance, recreating the application and database containers on the same volume preserved the additional session ID, author, reason, participants and new visit. Migration V9 upgraded the main demo’s 0.5.0 volume. All 18 sessions, 19 attendance records, two entitlements and three offers remained intact.
