# Group postural exercise at the center · demo 0.4.0

The center defines a group with days and times per week, therapist, room, duration and capacity. The generation concerns one month at a time. The subscription creates a subscription for the calendar month following the date indicated. The registration assigns a place to the patient in all the sessions of the group included in that month. The manual path is in the [README](../README.md#group-postural-exercise).

| Requirements v1.2 | Behavior available |
| --- | --- |
| RF-GRP-001/003/004 · RT-GRP-001/004 | Each weekly schedule generates its own dates in the center zone. A unique identity by group, date and time prevents duplicates. A room conflict or therapist cancels the generation of the entire month. The daily schedule also includes sessions in the therapist filter. |
| RF-ABB-001/002/003/004, RF-GRP-005 · RT-GRP-002/003 | Each subscription retains patient, immutable program, subscription date and period. The frequency derives from the schedules of the program. Each ordinary participation retains the reference to the original session and registration. |
| RF-GRP-002, RF-AGE-002 · RT-GRP-004, RT-SCH-003 | The save serializes the calendar entries by organization. The active seat number is unique per session and limited by capacity. The membership checks patient posts and commitments on all dates before the commit. |
| RF-GRP-006/008 · RT-GRP-004, RT-REC-006 (ordinary results) | After the session is over, the operator is recorded present or absent per person. Absence frees up his seat in the session only. Repeated recording keeps the counts. The commands retain operator, request, outcome and instant. |
| RF-PRE-001, RF-ORG-002 · RT-SEC-002/003 | Interface and group permissions are reserved at the center. External keys include organization and new tables apply forced RLS. |

### Demo hypothesis

Room A offers 20 seats, the B offers 12. The group can use a lower capacity. The module offers two adjustable weekly schedules. The center has 21 synthetic patients to test the competition for the twentieth place. These values are demonstrative data.

The operator can register a historical subscription indicating the original date. The register distinguishes expected from final outcomes of ordinary holdings. The eventual rectification of an outcome requires a subsequent flow. Closing calendars and revisions of programs already started (DEC-004), exceptions and renewals (DEC-005), economic conditions (DEC-006) and operational management of absences (DEC-010) remain to be agreed. For notices of absence, entitlements and make-up offers see [0.5.0 demo](MAKE_UP_SESSIONS.md).

### Testing November 28, 2026

- `npm.cmd run build` and `docker compose -f infra/compose/compose.yaml up --build --wait` completed the builds. Flyway applied V6 and V7 to the volume of the demo. The HTTP probe returned `UP`.
- `mvnw.cmd -B -ntp verify` passed 21 tests, including five HTTP tests on groups with PostgreSQL 18.7. From 19 applicants, two competing requests obtained confirmation and conflict respectively. The nine sessions remained at 20 seats. Freeing a seat in the first did not allow for a partial registration on the other eight. In a second race between registration and individual visit for the same patient, only one transaction was given the interval.
- Chrome, at 1280 and 360 pixels, created two two-seat programs, generated nine sessions for each month, opened three subscriptions and verified the rejection of the third registration. After a present and an absence the register showed a free seat. The sessions were also visible in the daily calendar. The home profile had access to its individual agenda.
- On an isolated Compose project individual visits paid for with the 0.3.0 were reviewed and compared after the update. For groups, the recreation of apps and databases on the same volume and a new access returned the same programs, group appointments, subscriptions, participants and outcomes.
