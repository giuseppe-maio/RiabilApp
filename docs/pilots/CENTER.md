# Testing with the administrator and a center therapist

**Card to be filled in with contact persons  –  RF-DEMO-006  –  RT-DEM-002  –  DEC-022.**

Copy the card to `piloti-locali/`. Record the role each action plays. The demo center uses a shared access for synthetic testing. The individual operator permission matrix requires comparison of DEC-001. Use a new instance for independent repetition.

| Before the test | To be agreed |
| --- | --- |
| Session code, date, roles of the administrative contact, the therapist and the observer | |
| Release or commit, device and browser | |
| Current procedure, sample, repetitions and duration of detection | |
| Thresholds for timing, conflict, contact errors, and assistance | |

Open the URL returned by `./scripts/start-demo.ps1` and choose **Entra nello studio medico**. Use the **VisitDay** and **GroupMonth** indicated. Repeat the cases with the same synthetic data in the usual procedure and in RiabilApp. Measure each path from the request to confirmation. Write down separately the interventions of the administration and those of the therapist.

Choose **Agenda** to check the 12 individual visits in **CalendarWeek**. On your phone, open **Filtri**. Filter by therapist and use **Stampe PDF** to get the filtered summary. For B1 select **Giornaliera** and the date **VisitDay**. Use the **Home** icon to switch sections.

| Case | Actions | What to Watch |
| --- | --- | --- |
| B1 · Machine Conflict | At 09:00 there is a visit of **Paziente Celeste** with Therapist 1, Room A and Machinery A. Try to book Dario with Therapist 2, Room B and the same machinery. Try again with Machinery B. | The conflict is about the shared car. Count successful bookings, reports and manual work to find the alternative. RF-AGE-001, RF-RIS-003/004. |
| B2 · Last place | In **Posturale di gruppo** select **Prova ordinaria**. Celeste and Dario occupy the two places. Try enrolling **Paziente Posturale 01**, already subscribed. | The additional registration is rejected. The sessions retain the previous participations. RF-GRP-002/005, RF-ABB-002/004. |
| B3 · Absence and Response | On the first ordinary session, he communicates Celeste's absence at the actual time. In **Recuperi e simulatore** choose the **Prova recuperi** session of 11 o'clock on the same day. Choose **Simula abbinamento FIFO** and verify that the simulation leaves the seat free, then propose the seat indicating the minutes agreed for this test. In **Regole e comunicazioni → Permessi**, he authorizes Celeste's synthetic recipient. Simulate failed send, then deliver. In **Proposte e risposte**, enter the received reference and accept. | Detects time, missed or requested phone calls/passages, association errors, and requests for help. Failure does not void the entitlement. After replying, the seat is booked once. RF-COM-001–006, RF-REC-013, DEC-011/013. |
| B4 · Cancellation by the center | On a different ordinary session, select **Annulla seduta del centro**, check the day and resources, confirm and consult the original attendance register. Check the room and therapist on the calendar. | An additional to be planned, original participants available and resources released. RF-ANN-001–004, DEC-014/015. |
| B5 · Monthly Share | In **Amministrazione**, select the month of Dario's subscription. Record trial fee, optional deadline and a down payment. Export or print the patient summary. | It records time and manual checks to reconcile competence, receipts and residue. RF-PAG-002–004, RF-REP-004, DEC-006/020. |

### Measures observed

For each repetition it records the times in minutes and seconds, the manual steps in and out of the management, the errors and the interventions of the facilitator. It indicates whether the result is completed, partial or blocked. It duplicates the lines for further tests.

| Case | Mode | Role | Time (min:s) | Manual Steps | Errors / assistance | Outcome and Difficulty |
| --- | --- | --- | --- | --- | --- | --- |
| B1 | Current | | | | | |
| B1 | RiabilApp | | | | | |
| B2 | Current | | | | | |
| B2 | RiabilApp | | | | | |
| B3 | Current | | | | | |
| B3 | RiabilApp | | | | | |
| B4 | Current | | | | | |
| B4 | RiabilApp | | | | | |
| B5 | Current | | | | | |
| B5 | RiabilApp | | | | | |

### Outcome of referents

| Question | Reconverged |
| --- | --- |
| For which cases was the agreed threshold reached, and with which sample? | |
| What exceptions still require verification by a person? | |
| What permissions, terms and contact details should be agreed? | |
| What to correct or repeat, who takes care of it and when? | |
| Separate assessments of administration and therapist, date and decision | |
