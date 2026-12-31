# Postural exercise rules and communications · demo 0.9.0

In the center profile, **Regole e comunicazioni** handles configuration versions, contact permissions, and make-up offers. All test communications go through the local simulator. Sample values are used to review open decisions with pilot contacts.

For the versioned telephone queue, interrupted calls, deadline warnings, prolonged absences and waiver controls, see [Center make-up operations](RECOVERY_OPERATIONS.md).

## Versions and effective dates

Each draft has a number, reason, author, effective date and explicit parameters. The center can copy it to a new draft. Validation checks allowed fields, whole numbers, room capacity and any evening time window. Publication checks capacity and the effective date again. Each organization can publish one version per effective date. The most recent applicable published version governs.

| Operation | Version and result |
| --- | --- |
| Session generation | A new session uses the rules effective on its local date. Capacity is the smaller of the version limit and the program seat count. Existing sessions retain their original capacity and rule version. |
| Recording an absence | The entitlement keeps the version in force on the registration date according to the simulator clock. The reported notice time determines initial FIFO priority. |
| Attendance limits | The pinned version supplies optional daily and weekly totals, a weekly make-up limit and the regular-day exclusion. [Patient time windows](MAKE_UP_SESSIONS.md#patient-schedules-attendance-limits-and-explanations-v14) are checked against the current patient record. |
| Offers and declines | Offers keep the entitlement’s rule version even after a decline and a subsequent rule change. Entitlements created before the first published version keep their explicit test deadlines. |
| Response deadline | Confirmed delivery, including by phone, starts the timer. During the configured evening window, the timer starts at reopening in the center’s time zone. The deadline cannot extend beyond the session start or subscription expiry. |
| Simulation | Testing a draft uses the delivery calculation. The FIFO preview uses the same order and exclusion reasons as matching. Both operations are read-only. |
| Operational history | For each candidate, matching records the entitlement, traceable origin, session, version, priority, time and outcome. The selected entry links to the resulting offer. A retry returns the original receipt. |

Tests at **18:59**, **19:00** and after 19 use a 19–10 sample band. With 30 minutes and delivery to 18:59 the deadline is 19:29. With delivery to 19:00 and sitting at 08:30 the following day the limit becomes the beginning of the session. The band intervenes on the start of the count. These are parameters of the simulator. DEC-011 and DEC-016 remain open. DEC-008 and DEC-012 maintain confirmed effects on re-entry into FIFO, rejection and qualified silence.

## Permissions, Submissions, and Answers

The center records the recipient, the evidence, the author and the status of the permit for each patient and channel. The recipient is a synthetic reference and can be shared. Each change creates a review. The current authorization is rechecked in the sending transaction. The mere presence of a number, a proposal or a subscription leaves the contact to be authorized.

The proposal that persisted with the reserve is the outbound entry of the simulator. The screen shows the patient, the session and the reference to be reported in the response. Delivery attempts retain outcome, recipient, instant and operator. An uncertain error or outcome allows for a new test on the same bid. The deadline remains absent until the first confirmed delivery. The annulment of the session and the termination of the entitlement prevent new submissions for the proposal.

The incoming register deduplicates events by organization and identifier. A reply is automatically associated only with exact reference, sender corresponding to the delivery and proposal still valid. A shared delivery alone does not select a patient. Manual verification retains the instant of receipt, the reason, the operator and the outcome. When a proposal is now closed the answer can be filed for verification. On the authorized telephone channel the operator confirms the communication and records the response through the same management of place, entitlement and deadline.

## Traceability and testing

| Requirements | Evidence |
| --- | --- |
| RF-CFG-001–005 · RT-CFG-001–004 | Typed parameters, draft, publication, simulation, applied capacity and history of the FIFO decision. The OpenAPI contract closes the draft schema. The server directly verifies structure and semantics of supported parameters. |
| RF-COM-001, RF-COM-004, RF-COM-005 · RT-MSG-001, RT-MSG-004 | Repeatable local submission on the same proposal, transport outcomes, response window, limits and separate deadlines. |
| RF-COM-002, RF-COM-003, RF-COM-006 · RT-MSG-002, RT-MSG-003 | Deduplicate simulated inbox, recipient and reference correlation, versioned permissions, revocation and author assisted registration. |
| RF-ORG-002, RF-REC-012 e RF-REC-013 | Rules and permissions limited to the center. Version fixed on the entitlement and proposal. RLS forced on the data that persisted. |

November 28, 2026 checks on Windows, Git 2.50.1, PowerShell 7.6.9, Docker Engine 29.5.3 and Compose 5.1.4. Build with Java 25.0.5.1, Maven 3.3.4 wrapper with Maven 3.10.2, Node 26.13.1, npm 11.20.0, lockfile v3 and Vite 8.3.8. [Official Spring Boot Requirements](https://docs.spring.io/spring-boot/system-requirements.html) and [official requirements of Vite](https://vite.dev/guide/).

- **Maven and PostgreSQL 18.7.** `mvnw.cmd -B -ntp verify` verifies monolith boundaries and 37 integration tests. New tests include competing publications on the same run-off, capacity of new sessions, pending practice after a new version, shared sender, duplicate competitor of the same event, revocation before sending, assisted management and reading from another organization.
- **Local demo.** TypeScript and Vite compiled the interface. Migrations V12 and V13 were applied to the existing volume. In Chrome, draft and simulation were tested, FIFO preview, seat reservation, failure, uncertain outcome, delivery, motivated association and telephone response. The home studio receives HTTP 403 for the new area. Also verified the 360 px layout.
- **Persistence.** The second instance has been published with the trial version. After the re-creation of apps and databases on the same volume, both proposals are accepted, with the version, events and operator verification. In the main volume the sample configuration remains in draft. The paths of Alba and Bruno Fonti demo are available in **Proposte e risposte**.

The time parameters (DEC-011), the actual channel, the recipients and the authorization procedures (DEC-013), the roles and the operational running of the publications (DEC-016) remain to be validated with the pilots. The link to an external provider, its authenticated webhooks and the reconciliation with real receipts belong to the next integration.
