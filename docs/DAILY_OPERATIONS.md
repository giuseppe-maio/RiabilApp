# Daily operations · 0.7.0 demo

## Patients and resources

**Gestione quotidiana** is available in the practice and center. The operator searches for a patient by name or surname, records or updates the card, address, home address, availability information and active status. The address can be shared. In case of homonym, the list also shows a part of the identifier. The assignments and the history continue to refer to the same identity. Lists for a new activity propose active patients. The **Includi inattivi** filter allows you to reopen an old card.

Select **Apri** in the desired row. **Torna all’elenco** preserves the search and inactive-patient filter. A search with no results leaves the tab closed. **Nuovo paziente** opens a separate tab. If two operators edit the same version, the recipient of a conflict can review the text before choosing **Rileggi dati**.

The resource tab contains name, status, daily schedule and, for a group room, capacity. In the center you can add rooms and machinery. Therapists come from the existing staff. Both profiles record or revoke an unavailability by indicating the interval in the organization's time zone and the motivation. Before confirming **Revoca intervallo** check the resource and the start and end times. In the tab, **Impegni da verificare** lists the date, time and visit or session concerned. For a changed domicile one sees the future visit that still preserves the previous place.

New bookings and rescheduling check the patient and each resource. The one-month generation checks the individual occurrences, the registration checks the entire month and recoveries verify availability to both the proposal and the confirmation. An existing seat whose scheduled capacity exceeds the room's updated capacity is reported to the operator. Events already booked remain available. In the demo, an estimated indication that affects the candidate date requires verification. The indications on the patient card add up to those on the individual make-up entitlement. The final operating rules on estimates remain in DEC-009.

## Corrections in the center

In **Registro presenze**, select **Rettifica esito** to preview the proposed change, entitlement status, related offers and scheduling conflicts. The server checks again before saving and requires a fresh preview if the data has changed. Staff enter a reason. **Gestione quotidiana → Rettifiche** shows outcomes and cases with the patient, session, author and reason.

| Proven situation | Outcome in demo |
| --- | --- |
| Ordinary presence incorrect | Correction in absence frees the place and retains correction. Personal communication that entitles to recovery has a distinct command. |
| Wrong personal absence, entitlement still pending, no proposals, free seat | The operator can restore the wait before the session or the presence at the end of the session. The entitlement is withdrawn from the queue. A new communication valid on the same origin reuses the identifier, retains the deadline and records the new entry. |
| Incorrect recovery result with valid entitlement and no subsequent proposals | The applicable correction updates outcome and entitlement in the same transaction. A presence satisfies the entitlement. The first absence allows the intended reentry by DEC-008. The last missed attempt closes the entitlement. A chain already continued requires verification. |
| Reassigned place, busy patient interval or straight with dependencies to be assessed | The command opens a practice and preserves the preview with the original assignments. As long as the practice is open the matcher excludes the entitlement from the new assignments. The operator can review the practice when the conflict is resolved or confirm the original outcome with a reason. |

The demo procedure covers RF-PAZ-001–005, the RF-RIS-001–003 aspects of inventory, availability and capacity, RF-GRP-008 and the described cases of RF-REC-015. The technical references are RT-DAT-003–005, RT-SCH-001/003 and RT-REC-008. The permissions here assigned to demo operators and adjustments that require a benefit decision remain to be validated with drivers in DEC-001 and DEC-010. The management of consents to external contact remains in DEC-013/019.

## November 28, 2026, verifications

- Maven passed 34 tests, one on modules and 33 integration on PostgreSQL. Two competing changes of the same version of a card produced only one update. The tests covered distinct identities with the same phone, deactivation with history, isolation between organizations, maintenance intervals and time limits.
- The group trials verified the estimated and then confirmed end of unavailability, the monthly generation block, the reassessment of a proposal to the response and the rejection of an outdated preview. An open practice for a reassigned place was applied on the same identifier after releasing the seat. Another scenario verified the correction of a guest's outcome on the same entitlement.
- In Chrome at 1280 and 360 pixels, a patient's delivery of the practice was modified. In the center a room was surveyed, then made unavailable during a visit already booked. The visit was among the commitments to be verified and a new superimposed reservation was refused. The register applied an ordinary correction and opened a practice for an already reassigned post. On mobile, an estimated end and first certain availability were also saved and re-read. The request for proof verified the withdrawal of maintenance and the reasoned closure of a practice.
- V10 migration updated the volume of the demo. The 0.5.0 sessions, participations, entitlements and proposals were reviewed, as well as the canceled session and the addition of the 0.6.0. On a separate test volume both containers were recreated. Tabs, availability lock, interested visit and practices were found after a new access. Build TypeScript/Vite, Compose startup and smoke test of the two completed profiles.
