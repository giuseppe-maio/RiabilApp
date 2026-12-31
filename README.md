# RiabilApp

RiabilApp is a rehabilitation scheduling and billing demo for a **home-visit practice** and a **rehabilitation center**. This checkout targets demo 0.11.0 and the November 23, 2026 v1.2 requirements baseline. Developer documentation and commands are in English. The application, sample records, reports and button labels are in Italian.

## Run a populated demo on Windows

Open PowerShell 7.3 or later in this checkout and start Docker Desktop in Linux container mode. The first build needs internet access.

```powershell
$demo = ./scripts/start-demo.ps1
$demo.URL
$demo.Scenarios
```

Open the URL on the computer running Docker. Choose **Entra come professionista** for the home-visit practice or **Entra nello studio medico** for the center with four therapists, a separate administrator, rooms and equipment. Each profile opens its own **Home** page.

- **Professionista** has four tiles for **Agenda**, **Report**, **Gestione quotidiana** and **Amministrazione**.
- **Studio medico** also has **Posturale di gruppo** and **Regole e comunicazioni**.

Choose **Agenda** to see 12 synthetic patients scheduled over five weekdays. Each profile also has a completed visit with a payment recorded in the launch month. On desktop and mobile, the **Home** icon returns to the tiles and **Cambia profilo** returns to profile selection. Select the organization name to see staff and services. Unsaved forms ask for confirmation before you leave.

Every run creates a separate project and volume. Keep `$demo.Project` to resume it. Use `./scripts/start-demo.ps1 -Port 18081` to select a port. The scenario data includes the following dates.

| Property | Meaning |
| --- | --- |
| `CalendarWeek` | Monday of the populated week, this week on weekdays and next week on weekends |
| `VisitDay` | Day of the guided visits for Alba and Celeste |
| `GroupMonth` | Month of the postural exercise groups |

[Local demo](docs/LOCAL_DEMO.md) · [Practice walkthrough](docs/pilots/PRACTICE.md) · [Center walkthrough](docs/pilots/CENTER.md) · [Pilot testing and backups](docs/PILOTS_AND_DISTRIBUTION.md) · [UI checks](docs/UI_TESTING.md)

## Publish an update to Aruba

A push to `develop` runs the [GitHub checks](https://github.com/giuseppe-maio/RiabilApp/actions/workflows/demo.yml). Publishing is a separate step. After [setting up SSH](docs/VPS_UPDATES.md#set-up-your-existing-ssh-key-once), start Docker Desktop and check a clean checkout in PowerShell.

```powershell
./scripts/update-vps.ps1 -Action Check
```

After the check passes, arrange a short interruption and run `./scripts/update-vps.ps1 -Action Update -ExpectedImage $tested`, where `$tested` is the candidate image ID printed by Check. The script backs up the database, configuration and old image. For reviewed migrations it upgrades and verifies a restored copy before switching. Use `./scripts/update-vps.ps1 -Action Rollback` for the previous release. Across schema versions the updater refuses to discard newer data. See [Aruba deployment, testing and recovery](docs/VPS_UPDATES.md#publish-to-aruba) for image pinning, local changes and failure handling.

## Start the base services

To start with the base records only, run the following command from the project root.

```powershell
docker compose -f infra/compose/compose.yaml up --build --wait
```

Open [the local app](http://127.0.0.1:18080/). The Java backend serves the compiled UI. PostgreSQL is accessible on the private Compose network. Set `$env:RIABIL_PORT = '18081'` before startup to use another port. The server associates each session with an organization and PostgreSQL enforces row-level security.

## Try the workflows

### Individual appointments

1. In the center choose **Agenda → Nuova prenotazione**, select the patient, time, therapist, room and machine, then choose **Conferma prenotazione**. The day view shows the location and resources.
2. Book another patient at the same time with a different therapist and room but the same machine. The server reports a conflict. Select the second machine and confirm.
3. Choose **Sposta** or **Annulla** and enter a reason. Canceling releases the resources and retains the booking in the day's history.
4. In the practice, a 45-minute home visit at 09:15 ends at 10:00. Try a visit at a different address at 10:20, then at 10:30. This fixture allows 30 minutes for travel. The pilot travel policy is still open.

### Weekly calendar and PDF reports

**Agenda** opens in **Settimanale** view, Monday through Friday. **Giornaliera** also covers weekends. Press **+** in a time slot to book. To reschedule, drag a visit or choose **Sposta**, adjust the minutes and confirm the reason. Select a weekday to open its day view.

In the center each day has a column per room. Visits and group sessions occupy their full time intervals. **Filtra per stanza** works together with the therapist filter in both views. The selected cell supplies the room when adding or dragging a visit.

In **Report**, choose a weekly summary, a privacy acknowledgment or consent to physiotherapy. **Agenda → Stampe PDF** carries over the week and filters. The center PDF has a section for each room. For privacy and consent forms, confirm the patient's name, address and phone from **Gestione quotidiana → Pazienti**. Choose **Modello vuoto da compilare a mano** for a blank form. Use **Stampa** to print or **Scarica PDF** to download.

[Sample forms and sources](docs/REPORT.md) · [Calendar tests](docs/CALENDAR.md#weekly-calendar-and-printing)

### From visit to payment

1. Book a center visit for yesterday at 09:00.
2. In yesterday's calendar choose **Registra visita svolta**. Enter the actual start, therapist, 50 minutes and a sample fee of €65.50. Confirm. The visit shows **Svolta**, €65.50 due and €0.00 paid.
3. Select **Registra incasso**, today's date and a payment method such as **Bonifico**. Reopen the day to check the duration, payment and date.

The calendar accepts the full outstanding balance in euros. **Amministrazione** also supports partial payments and corrections. Pilot payment terms remain open under DEC-006.

### Group postural exercise

1. Choose **Entra nello studio medico → Posturale di gruppo**. Set **Mese di attività** to June 2026 to include past sessions.
2. Select **Nuovo gruppo**, enter a name and a room, set capacity to two and schedule Tuesdays at 17:00 and Thursdays at 18:00. Save and select **Genera sedute del mese**. The nine sessions also appear in the calendar. Repeating the operation keeps the same nine sessions.
3. Choose **Nuovo abbonamento**, select a patient and May 20, 2026 as the registration date. Confirm, then choose **Iscrivi al gruppo**. The patient appears on all nine attendance lists.
4. Repeat for a second patient. A third patient can subscribe, but enrollment reports that the group is full.
5. For a completed session, mark one patient present and the other absent. That session now has one free seat. Other sessions still have two occupied seats.

The [group checks](docs/GROUPS.md) cover concurrency, isolation and pilot assumptions. On normal startup, migrations V6 and V7 apply to existing volumes that need them.

### Make-up sessions at the center

Follow the [Aruba walkthrough](docs/ARUBA_MAKE_UP_WALKTHROUGH.md) to set each center's attendance limits, test patient availability and check FIFO decisions with two synthetic patients.

1. For a future month, create two groups for the same service. Enroll at least one patient in the first group and leave a seat free in the second. Generate sessions for both.
2. Under **Programmi e presenze**, open a session and select **Comunica assenza**. Enter when the patient actually notified the center. For a FIFO test, record a second absence with a different notification time.
3. Open **Recuperi e simulatore**, select a later compatible session in the subscription month and enter test minutes if the entitlement predates the policy. **Simula abbinamento FIFO** previews eligible patients. **Cerca il primo diritto idoneo** holds the seat.
4. Under **Regole e comunicazioni → Permessi**, record the synthetic recipient, permission for **Messaggio simulato** and supporting evidence. Return to the offer, choose **Simula consegna**, then **Simula rifiuto**. If an alternative exists, deliver and accept the new offer for the same entitlement. After **Avanza a fine seduta**, record attendance.
5. For a no-response case, deliver another offer and choose **Avanza al termine della proposta**. The offer shows **Mancata risposta** and releases the seat. The simulated clock affects the whole center. Once open entitlements close, use **Orologio del simulatore → Riprendi tempo reale**.

For weekly availability, use **Gestione quotidiana → Pazienti → Apri → Fasce orarie per i recuperi**. Each center can set optional attendance limits and exclude regular group days in **Regole e comunicazioni → Regole → Nuova bozza**. New limits are off by default. See [eligibility and explanations](docs/MAKE_UP_SESSIONS.md#patient-schedules-attendance-limits-and-explanations-v14).

For the [five center workflows](docs/RECOVERY_OPERATIONS.md), open **Regole e comunicazioni → Regole → Nuova bozza**. Under **Gestione operativa dei recuperi**, configure the telephone queue, interruption checks, dashboard warnings, prolonged absences and explicit waivers. These options start disabled.

The duration and start of the response window are test parameters. DEC-011 remains open. See [eligibility and make-up tests](docs/MAKE_UP_SESSIONS.md).

### Center cancellations

Under **Posturale di gruppo → Programmi e presenze**, select a month, group and session. Choose **Annulla seduta del centro**, optionally enter a reason and confirm. The original register keeps expected participants, notified absences and make-up guests. **Sedute aggiuntive da pianificare** lists the additional sessions by group and original month. The calendar retains the canceled session and releases its resources.

On the previously tested volume, select **Posturale pomeriggio · annullamento centro** on December 1, 2026 at 15:00. That day also shows a visit booked after the room and therapist were released. On a new volume, create a group and cancel one occurrence. See [cancellation tests](docs/CANCELLATIONS.md).

### Daily operations

- In **Pazienti**, search for a patient or choose **Nuovo paziente**. Update contact details, address, active status and availability. The form lists future commitments requiring review.
- In **Risorse**, select a therapist or, in the center, a room or machine. Change the schedule or choose **Aggiungi indisponibilità**. The center can also register rooms and equipment. On the tested volume, **Sala quotidiana demo** shows a visit affected by maintenance on February 10, 2027.
- To correct attendance, choose **Posturale di gruppo → Programmi e presenze → Rettifica esito**. Review the effects on seats, offers and entitlements, then enter a reason. **Gestione quotidiana → Rettifiche** shows applied corrections and cases needing review. On the tested volume, **Posturale · registro quotidiano** in October 2026 contains both cases.

[Daily workflow rules, concurrency and results](docs/DAILY_OPERATIONS.md)

### Administration

1. In the center, open **Amministrazione** and use **Dal** and **Al** for November 2026. On the tested volume, **Elia Serra demo** has a €90 fee, a €50 payment on October 28 and a €40 payment on November 10. The balance is zero. Select October to see the first payment in October receipts.
2. On a new subscription choose the accrual month and **Registra dovuto**. Enter the amount, terms and optional due date. Use **Registra incasso** for partial or full payments. Use **Rettifica dovuto** or **Rettifica incasso** to change an amount with a reason.
3. In the practice, **Viola Neri demo** in November 2026 shows a visit, a correction and a payment from the calendar. **Esporta CSV** and **Stampa riepilogo** use the displayed data and filters.

These named examples belong to the tested volume. Create a completed visit or subscription to repeat the workflow on a fresh instance. See [calculation rules and tests](docs/ADMINISTRATION.md).

### Rules and communications

1. In **Studio medico → Regole e comunicazioni → Regole**, select a version or **Nuova bozza**. Set the effective date, seat limit, minutes from delivery, optional evening window and reason. **Simula regole** shows available seats and the deadline. **Pubblica versione demo** applies the version from its effective date to new entitlements and sessions yet to be generated.
2. Under **Permessi**, select a patient and channel. Record the synthetic recipient and evidence for a grant or revocation. Assisted phone contact has its own permission. In **Proposte e risposte**, simulate delivery, record a technical outcome or confirm a phone contact.
3. Enter a sender and offer reference to simulate a response. An unreferenced response goes to review. An operator can associate it with a compatible offer from that sender or archive it with a reason.
4. The tested volume contains **bozza v1** and offers for December 4, 2026 at 13:00. **Alba Fonti demo** illustrates failed and uncertain delivery, successful delivery and a manually matched response. **Bruno Fonti demo** illustrates revoked messaging permission and phone acceptance. Publication was tested on a second isolated instance.

[Verified behavior and open pilot decisions](docs/RULES_AND_COMMUNICATIONS.md)

## Verify and stop the base services

```powershell
docker compose -f infra/compose/compose.yaml ps -a
Invoke-RestMethod http://127.0.0.1:18080/actuator/health
./scripts/verify-demo.ps1
docker compose -f infra/compose/compose.yaml down
```

Expect healthy app and database services, a migration exit code of zero and two successful profile checks. Use `-BaseUrl` for another port. For a populated demo, use the [project-specific commands](docs/LOCAL_DEMO.md). The standard `down` command retains the volume and Flyway history.

## Development and testing

For native Maven builds, set `JAVA_HOME` to Temurin 25 and put its `bin` directory first on the session PATH. Testcontainers requires Docker.

```powershell
Push-Location backend
./mvnw.cmd -B -ntp verify
Pop-Location
```

For hot reload, first start the demo on port 18080. Select Node 26.13.1 and npm 11.20.0, then run `npm.cmd ci` and `npm.cmd run dev` in `frontend`. Vite proxies API, login and logout requests. For full UI checks follow [UI testing](docs/UI_TESTING.md).

Maven tests cover module boundaries, isolation and HTTP commands on PostgreSQL 18.7. Chrome tests covered booking through payment at widths of 1280 and 360 pixels for both profiles. See [calendar results](docs/CALENDAR.md), [environment notes](docs/ENVIRONMENT.md) and [the build and identity ADR](docs/adr/0001-build-and-demo-identity.md).

## Scope and requirements

The project supports a reproducible public portfolio, pilot evaluation and a shared product with organization-specific settings and capabilities. The current modules are identity, catalog, scheduling, billing, groups, recovery, daily and reporting. See the [HTTP contract](contracts/openapi.yaml). OIDC, a live messaging channel and agreement on the pilots' operational parameters remain outstanding.

| v1.2 document | English reading copy | Original PDF | Original text |
| --- | --- | --- | --- |
| Functional analysis | [TXT](docs/analysis/01_Functional_analysis_v1.2.txt) | [PDF](docs/analisi/01_Analisi_funzionale_v1.2.pdf) | [TXT](docs/analisi/01_Analisi_funzionale_v1.2.txt) |
| Technical analysis | [TXT](docs/analysis/02_Technical_analysis_v1.2.txt) | [PDF](docs/analisi/02_Analisi_tecnica_v1.2.pdf) | [TXT](docs/analisi/02_Analisi_tecnica_v1.2.txt) |
| Requirements matrix | [TXT](docs/analysis/03_Requirements_matrix_v1.2.txt) | [PDF](docs/analisi/03_Matrice_requisiti_v1.2.pdf) | [TXT](docs/analisi/03_Matrice_requisiti_v1.2.txt) |

The [English catalogs](docs/catalogs/) include 85 RF requirements, 68 RT elements, 235 D/S/V links, decisions and Mermaid diagrams. The [Italian originals](docs/cataloghi/) and original PDFs preserve the verified baseline. Use them for authoritative wording and table layout. See [provenance](docs/PROVENANCE.md) and [the original manifest](docs/manifesto.json).

Work on `develop` until the first release on `master` at 1.0. Follow [Gitflow](AGENTS.md#development-and-releases-with-gitflow). Record affected requirements, behavior, commands and observed results for each increment. Distinguish design, implementation and verification. Keep decision statuses and identifiers stable when updating traceability.
