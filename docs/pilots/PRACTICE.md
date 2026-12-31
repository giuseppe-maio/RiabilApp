# Try with the home-visit practitioner

**Card to be filled in with referent  –  RF-DEMO-006  –  RT-DEM-002  –  DEC-022.**

Copy this card to `piloti-locali/`. It only records the session code, role and observations without patient references. The professional and observer agree before the test the cases, duration of detection, number of repetitions and conditions of success. An empty field indicates a measure to be collected.

| Before the test | To be agreed |
| --- | --- |
| Session code, date, role of referent and observer | |
| Release or commit, device and browser | |
| Current procedure used for comparison | |
| Sample, repeat, order of the two tests | |
| Thresholds for time, error and assistance | |

Open the URL returned by `./scripts/start-demo.ps1`. Choose **Entra come professionista**. Use the **VisitDay** shown by the script. Repeat each case first in the usual procedure with the same synthetic data and then in the demo. Measure the time from the first action to visible confirmation. Count any verification outside the app as a manual step.

Choose **Agenda** to check the 12 home visits in **CalendarWeek**. In **Home → Report** download the weekly PDF and a facsimile for one of the patients. For printing you can also use **Agenda → Stampe PDF**. On desktop and mobile, use **Home → Amministrazione** to record payments. For A1 and A2 select **Agenda → Giornaliera** and the day indicated in **VisitDay**.

| Case | Action of the professional | What to check |
| --- | --- | --- |
| A1 · Transfer | In the calendar you will find **Paziente Alba** at 09:15 for 45 minutes. Book **Paziente Bruno** in the other home at 10:20. Then try the 10:30. | The first time reports the conflict. The second time is saved once. It records how clear the reason is and how long it takes to correct. RF-AGE-005/006, DEC-003. |
| A2 · Visit and collection | On Alba records beginning 09:15, 50 minutes effective and 65,50 € due. Check the calendar before recording the payment. In Administration records a down payment of 20 € and settles 45,50 € from the calendar. | After the visit, 65,50 € is due and zero cashed. The balance closes the residue. Patient, period and total verification in CSV. RF-PAG-001/002, RF-REP-004, DEC-006. |
| A3 · Change of Program | Move or cancel Bruno's visit with a synthetic motivation. Consult the day again and try to use the time freed. | The calendar keeps the history and new availability. Write down any passages on paper or telephone. RF-AGE-003/004. |

### Measures observed

Fill in a line by case, mode and repetition. Duplicate the necessary lines. Count the errors that the operator must correct and the interventions of the facilitator. Indicates whether the case is completed, partial or blocked.

| Case / Repeat | Mode | Time (min:s) | Manual Steps | Errors / Interventions | Outcome and Difficulty |
| --- | --- | --- | --- | --- | --- |
| A1 | Current | | | | |
| A1 | RiabilApp | | | | |
| A2 | Current | | | | |
| A2 | RiabilApp | | | | |
| A3 | Current | | | | |
| A3 | RiabilApp | | | | |

### Outcome of the referent

| Question | Reconverged |
| --- | --- |
| Which cases reach the agreed thresholds? Reports scraps and incomplete cases. | |
| What durations, transfer times and collection modes should be confirmed? | |
| Which correction has priority, who verifies it and when? | |
| Professional evaluation, date and decision on the next test | |
