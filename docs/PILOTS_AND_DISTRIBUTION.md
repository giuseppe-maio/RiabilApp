# Pilot testing and local demo distribution

## Preparing a session

Use PowerShell 7.3 or later, Docker in Linux container mode and Compose. From the project root, start a fresh demo and copy the worksheets into a separate private folder for this session.

```powershell
$demo = ./scripts/start-demo.ps1
$demo | Format-List
$demo.Scenarios | Format-List
$worksheets = New-Item -ItemType Directory -Path (Join-Path 'piloti-locali' $demo.Project) -Force
Copy-Item docs/pilots/*.md -Destination $worksheets.FullName
```

Open the demo URL. **CalendarWeek** is the Monday of the week with 12 patients per organization. **VisitDay** is yesterday in the Europe/Rome time zone. **GroupMonth** is next month. For single-day cases, select **Agenda → Giornaliera**. Each run creates two synthetic organizations in a new Compose project with its own volume. Rerun the command to start over. To keep the data, use `docker compose -p $demo.Project -f infra/compose/compose.yaml stop` followed by `docker compose -p $demo.Project -f infra/compose/compose.yaml start`. Retrieve the address with `docker compose -p $demo.Project -f infra/compose/compose.yaml port app 8080`.

| Who participates | Starting point | Evidence to be collected |
| --- | --- | --- |
| Home Professional | [Practice worksheet](pilots/PRACTICE.md). Alba is on the calendar at 09:15 | Time and steps to verify transfers, record work done, reconcile receipts and manage a change of schedule |
| Administration and Therapist | [Center worksheet](pilots/CENTER.md). Celeste is on the calendar at 09:00. The ordinary group has two seats occupied and the one of recovery a free place | Resource conflicts, last place, recovery times and interventions, contact errors, cancellation and quota |

Before the session agree on initial conditions and thresholds. Use the same synthetic cases in the usual procedure and demo. Also note incomplete attempts and separately collect the assessments of who performs the work. The completed cards are kept in `piloti-locali/`, excluded from Git. RF-DEMO-006 and DEC-022 require these surveys to assess the usefulness of the two paths.

## Back up the data and test a restore

From a running demo, create a local archive with a new name. The script also accepts the main `riabilapp-demo` project. Keeps archive and footprint for later verification.

```powershell
$file = Join-Path $env:TEMP ("riabilapp-" + [guid]::NewGuid() + ".dump")
$backup = ./scripts/backup-demo.ps1 -Project $demo.Project -Archive $file
$backup | Format-List
$restore = ./scripts/start-demo.ps1 -Archive $backup.Archive -SHA256 $backup.SHA256
$restore | Format-List
```

Use a copy produced by the known source demo. The restore checks SHA-256 before creating the project, imports the application schema into a single transaction on an empty database and checks access points and isolation of profiles. Open the day, month and records used before copying. To verify a make-up session, check the entitlement, the proposal, the outcome and the assigned seat. For an annulment, check the original attendance register and add it.

**Technical test on November 28, 2026.** Logical copy with PostgreSQL 18.7 and restore to a separate volume in 31,2 seconds with locally available images. Counts and footprints of the contents of all 34 tables, including the Flyway history, and identical sequence value before and after. In Chrome, accepted proposals, permissions, and simulated contacts were reread. The Maven suite passed a modular boundary test and 37 integration tests, including conflict, competition and isolation. The restore measure belongs to this Windows environment and this dataset.

For a break test, the contact person records pending operations with synthetic identifiers. Upon reopening, he first checks the status of each operation in the calendar or register and re-enters only those missing. Pilots must agree on responsible, procedure during stop, frequency of copies, maximum data loss and maximum recovery time (DEC-017/018).

## What evaluators can verify

| Objective | Reproducible Evidence |
| --- | --- |
| Starting, Scenarios, and Repeating · RF-DEMO-001/002/003, RT-DEM-001 | README, test start script, migrations and synthetic scenarios |
| Simulated Communications · RF-DEMO-004 | [Rules and communications](RULES_AND_COMMUNICATIONS.md), [recoveries](MAKE_UP_SESSIONS.md) and downtown HTTP suites |
| Technical Results · RF-DEMO-005, RT-DEM-002, RT-TST-004 | [Repository workflow](../.github/workflows/demo.yml), test reports and commit-associated dependencies statements |
| Continuity · RF-OPS-001, RT-OPS-004 | Copy, restore and reread described above. Scheduled backups, restore at a precise instant and operational objectives require the exercise project |
| Human Response · RF-DEMO-006, DEC-022 | Two cards with usual procedure, times, steps, errors, interventions and outcome signed by the roles involved |

The publication concerns the code and synthetic test kit in the GitHub repository. The app exposes the port on the loopback of the computer running Docker. The simulator records contacts in the local database. The demo profile offers default inputs for the two organizations. An Internet service or the use of personal data requires an agreed destination, operational identity, roles, protection and retention of data (DEC-001/017/018/019/021). The choice of a license remains open. DEC-008 and DEC-012 are confirmed. For DEC-011 the applicable terms remain to be agreed.
