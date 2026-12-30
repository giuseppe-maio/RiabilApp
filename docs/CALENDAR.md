# Individual appointments

## Using the updated interface

With **Salta il calendario** you can get past the keyboard grid. The **+** prepares the date, time and room. You can change the minutes before you confirm. **Sposta** and drag open the same tab. If the version is outdated, compare the current data with the draft and choose **Rileggi agenda** before reopening the visit. For Saturday and Sunday use the date in **Giornaliera**.

**Stampe PDF** brings the week and filters to Report. If a move has a destination out of filter, the result indicates the room. Remove that filter to see the new location.

## Bookings in the 0.2.0 version

Increase of 24 November 2026. The home-based professional and the administrator of the center can book, consult by date, move and cancel an individual service. The view of the center offers the filter for therapist. The canceled appointments remain consultable with patient, resources and place.

## Demonstration data and open decisions

| Fixtures | Home Study | Center |
| --- | --- | --- |
| Resources | A registered synthetic home for each patient | Four therapists, two rooms, two exclusive machines. The administrator uses the calendar. |
| Individual service | 45 minutes | 60 minutes with a therapist, a room and a machine for the duration |
| Availability | Every day from 08:00 to 19:00 in the Europe/Rome time zone | Same window for demo resources |
| Transfers | The demo adaptor takes 30 minutes between the two separate addresses and zero at the same address. Check the previous appointment and the next one. | Room identifies place of performance |

The permit matrix and operational capabilities remain subordinate to DEC-001 and DEC-002. Both demo identities have the named permissions to read, book, move, and cancel. The catalog offers the postural for the center, while the calendar only admits performance with an individual plan. DEC-003 remains open for real journeys, departure, re-entry and margins. The transfer model is replaceable via `TravelTimePort`.

## Writes and conflicts

Flyway V3 and V4 migrations add schema and fixture after existing catalogs. Each command opens a transaction, resolves organization and operator from the session and takes a PostgreSQL lock for the organization's agenda. The time zone and duration come from the server. Busy intervals are half-open, so the end of a commitment may coincide with the beginning of the following, if the transfer allows.

Two GiST exclusion constraints protect the patient and each resource's intervals. The individual patient's commitment is represented on the active booking. The commitments of the individual resources are lines of `resource_allocation`. The move replaces times and allocations in a transaction. A conflict restores the starting situation. The cancellation makes intervals available and retains references for consultation.

External keys include organization and new tables use forced RLS. The master data, resources and plans are read-only for the application role. The command log retains actor, operation, request hash, reference, version, outcome, instant and motivation. The runtime can enter and read receipts.

The UI sends the CSRF token and an idempotent key per command. If the answer is lost, repeat the same submission in the same form retrieves the payment. A move or undo also requires the read version. HTTP 409 indicates conflict, HTTP 412 requires reloading the version, and HTTP 428 reports the missing precondition. The [OpenAPI contract](../contracts/openapi.yaml) describes parameters, receipts and readings.

## Traceability v1.2

| Requirements | Resisting in the increase | To be verified later |
| --- | --- | --- |
| RF-AGE-001, RF-RIS-003 · RT-SCH-001/002 | Competition for a machinery and rollback of all resources of the rejected request | Real calendars, closures, resource-specific preparation and restoration |
| RF-AGE-002, RF-ORG-002 · RT-SCH-003, RT-DAT-001, RT-SEC-002/003 | Conflict of the same patient with different resources. Isolation of references, readings and modifications | Integration with future group holdings |
| RF-AGE-003/004 · RT-SCH-004/005, RT-API-002/003 | Atomic shift, version comparison, nullification, and idempotent repetition | Corrections following a registered delivery |
| RF-AGE-005/006 · RT-SCH-006 | Place visible in the calendar. Control of the two adjacent routes with fixture | Estimate and margins agreed with the pilot |
| RF-AGE-007 · RT-SCH-007 | Daily schedule in the organization time zone, therapist filter, booked and canceled | Group sessions and disbursement status |

## Repeating the checks

On November 24, 2026, the Maven suite passed 13 tests: 7 HTTP on the calendar, 5 PostgreSQL isolation and 1 on module boundaries. The V2 → V4 step, the TypeScript/Vite build on Windows, and the Compose multi-stage build have succeeded. After the app and database was recreated on the test volume, the API returned the same booked appointment with the same intervals and resources. Repeating the command with the original key returned the same ID and version.

- **Backend.** From `backend`, with JDK 25 and Docker Desktop active, run `.\mvnw.cmd -B -ntp verify`. Testcontainers uses a temporary database. The suite also starts the real HTTP application on the runtime role and tries an update from a database with only the V1 and V2 already applied.
- **Frontend.** From `frontend`, with Node 26.13.1 and npm 11.20.0, run `npm.cmd ci` and `npm.cmd run build`.
- **Browser.** The [README](../README.md)'s guided route covers the two profiles. In testing, headless Chrome booked, moved and canceled a visit in both 1280 and 360 pixel profiles.
- **Persistence.** On a separate Test Compose project, create a booking, keep receipt and key, then run `up --build --force-recreate --wait` on the same volume. Log in again, compare the event and resources, then repeat the same POST with the original key.

The tested perimeter covers synthetic data and the individual agenda. Performance delivery and collection remain two operations to be implemented separately. Pilots' operating rules maintain documented status in the baseline.


## Completed visits and payments in 0.3.0

From 28 November 2026 both demo identities can record the delivery of an individual visit and the relative balance. The schedule retains the schedule, resources and duration of the booking. Alongside these shows the beginning, therapist and actual minutes of the visit, due and collected. The date of the payment may fall in a following month.

| Requirements v1.2 | Verified Behavior |
| --- | --- |
| RF-PRE-003, RF-PAG-001 · RT-PAY-001 | `POST /api/v1/appointments/{id}/performance` only records one payment and its consideration in the same transaction. The operator confirms the amount in euros. The cashed amount remains at zero until payment. |
| RF-PAG-002 · RT-PAY-002 | `POST /api/v1/payments` records amount, currency, date, mode and reference to the charge. The balance has its own identifier. The compound external key guarantees the correspondence between visit, amount and currency. |
| RF-AGE-003/004 · RT-SCH-004/005 | A canceled appointment cannot generate disbursement or collection. A visit made retains historical commitments and refuses ordinary displacement and cancellation. |
| RF-ORG-002 · RT-SEC-002/003, RT-API-002/003 | The server determines the organization. New tables have forced RLS and allow the read and insert application role. Simultaneous commands, outdated versions and repetitions of the same request are covered by the HTTP tests. |

**Demo assumptions.** The single collection covers the entire consideration of a visit. The demo uses EUR, admits a zero fee and accepts a description of the payment mode. The rate is included for each visit. Partial payments, refunds and adjustments require a subsequent increment and comparison with the drivers on DEC-006. The `performance.record` and `billing.record` permissions assigned to the two demo identities are subject to DEC-001.

**Checks on November 28, 2026.**

- The native TypeScript/Vite build and Compose build succeeded with the versions fixed in the project. The `mvnw.cmd -B -ntp verify` suite ran 16 tests on Windows, including 10 on the API HTTP, 5 on the PostgreSQL isolation and 1 on the modules.
- Two simultaneous deliveries of the same delivery received the same receipt. Two requests for collection with different keys and the same version produced only one balance. The delivery, consideration and collection lines were readable only in the owner organization.
- Chrome completed booking, visit and balance in the two profiles at 1280 and 360 pixels. In the practice the test recorded 48 minutes and 64,70 €, in the center 54 minutes and 89,35 €. Before the balance both agendas showed 0,00 € cashed. The October receipts remained associated with the September visit.
- On a Test Compose project, after `up --no-build --force-recreate --wait` and a new access in the two profiles, all fields of the four sold-out visits coincided with those read before recreation.
- On a second test volume, the 0.2.0 version created a booking. After upgrading to 0.3.0 the same key returned the original receipt. The pre-existing visit was then recorded as a turnaround and paid for.

To repeat the manual path follow [From the visit to the payment](../README.md#from-visit-to-payment).

## Weekly calendar and printing

Local increment of 29 November 2026. The **Settimanale** view extends the consultation of the two profiles (RF-AGE-007, RT-SCH-007). The optional `period=week` parameter of `GET /api/v1/agenda` selects the Monday of the week of the requested date. The interval closes at the beginning of the Sabbath, in the time zone of the organization. A PostgreSQL transaction with `REPEATABLE READ` isolation reads visits, group sessions and session records. The therapist filter applies to both types of engagement.

Each cell proposes a booking with day and time precompiled. Drag and drop and the **Sposta** button open the same reprogramming module, with precision per minute, motivation, version and idempotent key. The server controls availability, overlaps and transfers (RF-AGE-001/002/003/006). The center also sees the group sessions, which are handled in **Posturale di gruppo**.

**Stampe PDF** opens the [Report Form](REPORT.md) with the week and therapist selected. The summary uses the same grid cells, with actually scheduled times, status, place, resources, and filter selected. Empty lines are compacted for full hour. Printing and downloading generate the same A4 content in the browser. The pdfmake 0.3.15 library and embedded fonts load from the site at first use. Versions are fixed in `frontend/package-lock.json`. The print extends the coverage of RF-REP-004 and RT-REP-003 to the weekly view.

In the center every day groups the columns of the rooms. Group visits and sessions are assigned via ID of the room. A booking or sitting also takes up the next half-hour slots until the scheduled end. Cancellations remain available in the initial range. Active rooms are visible even when empty and inactive rooms remain available in the historical. The optional parameter `roomId` filters both readings (day and week) and combines with `therapistId` (RF-AGE-007, RT-SCH-007). Booking and dragging prefill the destination room.

### November 29, 2026

- Columns per room in the center: 41 Maven tests passed. On a copy extracted from the package a visit to Room B was booked in Chrome and moved to the next day in Room A. Also check the filter crossing, weekly and daily navigation, group sessions, 390 pixel screen scrolling and five-day view of the practice.

- Windows, PowerShell 7.6.9, Docker Engine 29.5.3 and Compose 5.1.4. With JDK 25 and Maven 3.10.2 wrapper, `mvnw.cmd -B -ntp verify` has passed 1 modularity test and 39 integration tests. The new checks cover one week at the turn of the year, excluding weekends, moving a visit between two days, group sessions, therapist filter and isolation between organizations.
- The Compose build from the lockfile completed `npm ci`, TypeScript and Vite with Node 26.13.1 and npm 11.20.0. The application and database started on a separate test volume. The smoke test of the two access points has passed.
- In Chrome, with 1280 and 360 pixel viewport and different browser time zone from the practice, insertion from the cell, drag, conflict, correction per minute, week change, return to the day and reservation in the center with the filtered therapist were tried.
- Downloaded the three PDFs and opened the print from Chrome. The two facsimiles and a week with two visits each occupy an A4 page. The multipage verification reconciled 80 individual appointments and a group session with the text of the three pages, including a cancellation and a turn-over visit. Poppler-controlled layout and text with pypdf.

## Local 0.11.0 demo for the two pilots

The `start-demo.ps1` script prepares 12 distinct patients with one visit each in each organization's test week (RF-DEMO-001/002, RT-DEM-001). Use the same application registry and agenda commands. Synthetic identities and keys to commands are repeatable. Apart from the Alba and Celeste visits of the case being driven. A historical visit by organization allows you to try the economic report as well.

On access both profiles open the week. With `preferPopulatedWeek=true` and without filters, the reading looks for the closest working week with visits or sessions of the organization (RF-AGE-007, RT-SCH-007). Saturday and Sunday the reference is the following Monday. At the same distance comes first the week ahead. A date explicitly chosen allows you to consult and fill out even empty weeks.

On the test started on November 29, 2026, 12 home visits, 12 visits to the center and two group sessions were verified in Chrome during the week from November 30 to December 4. The PDF summaries contained the 12 names of the respective profile. Both entrances were downloaded the facsimiles in the letterhead and verified the November receipts (65 € in the practice and 80 € in the center). A second run of `seed-demo.ps1` on the same volume and with the same date returned the original receipts and the same counts.

The build from the lockfile with Node 26.13.1 and npm 11.20.0 and the suite `mvnw.cmd -B -ntp verify` with JDK 25 and wrapper Maven 3.10.2 have passed (1 modularity test and 40 integration). The initial week test covers the empty database, isolation between profiles, Saturday exclusion and explicit choice of a week without visits. A second test was started from the ZIP extracted on a new volume. In that copy, a visit for each profile was moved and returned to the original time.
