# Billing and administration · demo 0.8.0

In **Amministrazione**, both profiles can review and correct charges, record partial payments and settle balances. A center subscription appears in its service month with the group and patient. The operator enters the fee, agreed terms and optional due date. Individual visits become chargeable when recorded as completed.

## How to read the summary

| Value | Calculation |
| --- | --- |
| Charges for the period | Adjusted charges for visits during the period and subscriptions whose first day falls in it. A pending fee and an explicitly free subscription both contribute zero. |
| Payments in the period | Adjusted payments received between **Dal** and **Al**, inclusive. Each payment belongs to a visit or subscription. |
| Outstanding balance | Charges for the period minus all payments allocated to them, including those received in other months. |
| Details | Include charges that fall in the period or have at least one payment in the period. Show every payment, flag those outside the period and include the correction history. |

The patient filter includes archived patients. Visit dates follow the organization’s time zone. Include the first day of a month to include its subscriptions. Past periods reflect all corrections known today.

## Operations and traceability

- **Subscription charge.** Create one charge per subscription period. Fees can be recorded before or after seat allocation. Center cancellations, extra sessions, personal absences and make-up sessions create no financial transactions.
- **Payment.** Enter the amount in euros up to the outstanding balance, the actual date and payment method. In the calendar, **Registra incasso** proposes the remaining balance even after a partial payment.
- **Correction.** The new amount replaces the effective original value. A separate entry records the reference, previous and new values, reason, author and timestamp. Payments corrected to zero remain searchable. To change the date, method or allocation, record a reason, reduce the incorrect payment to zero and enter a new one. Check allocated payments before reducing a charge below the amount already paid.
- **Persistence.** Flyway V11 preserves existing payment IDs and command receipts. Writes check the session organization and serialize transactions by organization. Charge versions and idempotency keys protect against concurrent changes and retries. PostgreSQL applies RLS even to the table owner. Views use the caller’s privileges.
- **CSV and printing.** The browser uses the authorized summary it has already loaded. CSV uses UTF-8 with a BOM, semicolon delimiters and decimal points. Each row includes the `riabilapp-economia-v1` format, organization, period, patient filter and currency. `TOTALE` rows repeat the three totals. `POSIZIONE` identifies the source, service period, original and adjusted charges, balance, terms and due date. `INCASSO` identifies the charge, transaction, date, method and original and updated payment amounts. `RETTIFICA` identifies the corrected charge or payment. Text fields are quoted and possible formulas are escaped. Printouts show the organization, filters, amounts and history.

### v1.2 requirements affected

| Requirements | Evidence in demo |
| --- | --- |
| RF-PAG-001, RF-PAG-002 · RT-PAY-001, RT-PAY-002 | Individual delivery, expertise and collection with separate dates. Common summary and balance consistent with the calendar. |
| RF-PAG-003, RF-PAG-004 · RT-PAY-003 | Manual fee, advance payments, due corrections or single collection with audit and recalculation. |
| RF-REP-001, RF-REP-004 · RT-REP-001, RT-REP-003 | Economic history for patient and period, print and CSV with stable identifiers and filters. |
| RF-ORG-002 · RT-SEC-002, RT-API-002, RT-TST-001 | Server authorization, consistent readings in a single transaction, isolation, and verified concurrent scripts. |

DEC-006 remains open for fares, deadlines, economic treatment and operating modes of the pilots. For the demo, amounts entered by the operator, receipts in euros attributed to a position and minimum zero balance. Final formats and views require the validation of DEC-020. This increase covers economic reporting.

## Testing November 28, 2026

| Test | Outcome |
| --- | --- |
| Windows build | Temurin 25.0.5.1+2, Maven Wrapper 3.3.4 with Maven 3.10.2, Node 26.13.1 and npm 11.20.0. Build TypeScript/Vite 8.3.8 from lockfile v3 succeeded. Docker Engine 29.5.3 and Compose 5.1.4 operational. [Spring Boot Requirements](https://docs.spring.io/spring-boot/system-requirements.html) and [requirements Vite](https://vite.dev/guide/). |
| Maven Suite | With `backend/mvnw.cmd -B -ntp verify`, 1 module test and 35 integration tests were passed on PostgreSQL 18.7. The new cases cover year-round collection, simultaneous retry, competing adjustments, residue limit, isolation between profiles and balance of the visit from the calendar. |
| Local Update | On the 0.7.0 version a visit was created for **Viola Neri demo** with a cash-out of 75 €. After V11 the browser found the original ID, adjusted the cash-out to 20 € and the due to 70 €, then welded the remaining 50 € from the calendar. |
| Subscription of the center | In Chrome for **Elia Serra demo** it has gone from quota to be defined to 100 €, then to 90 €. The October down payment has been corrected from 55 € to 50 €. The balance of November 10 is 40 €. November shows due 90 €, cashed 40 €, current residue zero. October shows due zero and cashed 50 €. |
| Export and printing | CSV filtered with reference to quota, two receipts, two corrections and three totals. Verified quotes and separator in the fields. A4 printing contains the patient, dates, totals and corrections. No JavaScript error or horizontal scrolling in 360 px verification. |
| Persistence and Service | Repeated path on isolated volume. After re-creation of containers on the same volume, new authentication and reloading of the same transactions in the two profiles. Smoke test of the two access points and health HTTP of the local demo verified. |
