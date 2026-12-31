# React interface · testing through December 31, 2026

The [P0–P8 plan](UI_PLAN.md) uses demo 0.11.0 at revision `40d87da` on `develop` as its baseline. The changes cover the frontend, guides and tests. The session still determines the organization. The API, permissions, transactions, PDF templates, CSV format, schema, RF/RT classifications and v1.2 decisions remain unchanged.

## Profile landing pages

On December 31, 2026, the profile picker and workspace navigation changed. **Entra come professionista** opens four tiles and **Entra nello studio medico** opens six. **Home** returns to the current profile's tiles. **Cambia profilo** ends the session. The demo organization names, identities and capabilities stay unchanged (RF-ORG-001/002 and RF-DEMO-002).

The browser checks cover RF-OPS-003, RT-ARC-003 and RT-TST-003. They verify the available tiles before any calendar request, the **Home** button from every section, keyboard focus, smaller screens, the **Catalogo prestazioni** panel, unsaved edits and **Agenda → Stampe PDF**. Calendar filters survive a trip through **Home** and reset on profile change.

Run `$env:RIABIL_BROWSER = 'chrome'` and `./scripts/verify-ui.ps1 -Phone` from the project root. Add `$env:RIABIL_CAPTURE = 'home-review'` before the run to save screenshots under `frontend/ui-evidence/home-review/`. On Windows with Node 26.12.1, npm 11.11.0 and Docker Engine 29.5.3, the build, 4 component checks, 27 browser checks and 1 restart check passed. The browser checks include concurrent edits with two tabs and switching between the two organizations. Separate Java integration results below refer to the earlier P0–P8 work.

An additional Chrome check at 15 widths from 320 to 1440 pixels found no horizontal overflow on either landing page. Both headers stayed on one row. Clicking the padding or the description on the **Agenda** tile opened the calendar.

## Repeat the verification

The December 29 baseline used PowerShell 7.7.0, Node 26.12.1, npm 11.11 and Chrome on Windows. With `-Phone`, all four component checks, 25 browser checks and the restart check passed. The [deployment guide](VPS_UPDATES.md) covers separate local tests of the two demo instances.

From the root of the repository, with Docker in Linux mode, PowerShell 7.3 or later and the project versions on the PATH, run the following commands. Use a free port 5182 for isolated component testing.

```powershell
Push-Location frontend
try {
    npm.cmd ci
    npm.cmd exec -- playwright install chromium
} finally {
    Pop-Location
}
./scripts/verify-ui.ps1
```

To use an installed copy of Chrome, set `$env:RIABIL_BROWSER = 'chrome'` and skip the Chromium installation. With `./scripts/verify-ui.ps1 -Phone`, the B3 test runs at a width of 390 pixels. Other tests retain their own viewport sizes. The [pipeline](../.github/workflows/demo.yml) runs Chromium on Linux. Local tests used Chrome on Windows.

The [script](../scripts/verify-ui.ps1) checks test types, compiles the frontend, and tests components before the image is built. Start a new demo via `start-demo.ps1`, pass URL, visit day and group month to Playwright, then run the browser trials in series. Recreate containers on the same volume, verify readings and close only the test project, retaining the volume. The script prints the project identifier. Each repetition starts from a distinct volume.

For the API competition, isolation and persistence checks also run the Java suite.

```powershell
Push-Location backend
try {
    ./mvnw.cmd -B -ntp verify
} finally {
    Pop-Location
}
```

### Targeted trials

- In `frontend`, `npm.cmd run test:ui` runs components with simulated HTTP commands. The test page stays out of build.
- `npm.cmd run test:e2e` uses either `RIABIL_BASE_URL` or the local Vite server, which forwards requests to `127.0.0.1:18080`. For calendar-related cases, `RIABIL_DAY` and `RIABIL_MONTH` are returned from the scenario. Pilot scripts require `RIABIL_FRESH=1` and a newly created synthetic demo. A3 uses the booking created by A1. The persistence test also requires `RIABIL_RESTART=1` and the volume already tested. The full script handles these conditions.
- The outcomes with duration in milliseconds are in `frontend/ui-evidence/`. Error screens are in `frontend/test-results/`. To save also path views set `$env:RIABIL_CAPTURE = 'verifica'`. Screenshots mask the response references. Do not include sessions, cookies, network records or personal data in the repository. The Maven results are found in `backend/target/surefire-reports` and `backend/target/failsafe-reports`.

## Results by increment

The table recalls the main requirements. For the full list by phase see the [plan](UI_PLAN.md#implementation-phases). All tests use synthetic data.

| Phase | Verification and observed outcome | Main references |
| --- | --- | --- |
| P0 | Initial reference on `127.0.0.1:18080`. Week and visits 28/12/2026, postural January 2027. Two repetitions, 6 tests passed. After the profile change the practice does not offer groups. The selected room remains in the transition to Report. | RF-DEMO-001/002/005, RT-TST-003/004 |
| P1 | 7 passed tests between components and paths. Confirm, Esc, focus, undo, conditional edit, output and repeated request. The lost response uses the same idempotency key with equal content. | RF-OPS-003/004, RT-API-002/003 |
| P2 | 5 passed tests on access, organization change, keyboard, catalog, menu and navigation. A flaw in the accessible compact profile name was corrected after scanning P8. | RF-ORG-001/002/003, RT-SEC-002/004 |
| P3 | A1 to 10:20 rejected and 10:30 confirmed once after loss of response. A2 with 50 minutes, 65,50 € due, 20 € down payment and 45,50 € balance. A3 moved and canceled. B1 with conflict on machine A and success with B. The specific message uses the overlap visible in the calendar. Also verified drag, keyboard, Los Angeles melt and year change. | RF-AGE-003/005/006, RF-PAG-002, RT-SCH-004/006 |
| P4 | 3 tests passed. Two competing cards, conflict without overwriting, list of names and inactive, preserved search, unavailability and revocation. A correction failure leaves the records available. | RF-PAZ-001/004, RF-RIS-002, RT-DAT-004/007 |
| P5 | 4 tests passed. B5 share of 90 €, 30 € down payment adjusted to 35 €, 55 € residue. CSV identical bytes per byte in the two views, checks excluded in print, empty model and late response to patient change. | RF-PAG-002/003/004, RF-REP-001/004, RT-REP-001/003 |
| P6 | 3 browser trials and 18 targeted integration tests passed. B2 refuses additional registration. Regeneration without duplicates. B4 shows two expected in the original attendance register and only one additional. Competition on the last seat and correction review verified via HTTP. | RF-GRP-005, RF-ANN-001/002, RF-REC-015, RT-GRP-003/004 |
| P7 | Separate FIFO checks, publication, and contacts. The four-second upgrade preserves minutes and focus. Simulation doesn't take the place. The trial version has future effect. B3 completed by desktop and with phone width. After failure and uncertain delivery the deadline is absent. A confirmed delivery and related response produce only one acceptance. Waste, ambiguous responses, double reception, phone and verified deadlines in the HTTP suite. | RF-REC-013/014, RF-COM-002/006, RF-CFG-003, RT-MSG-003/004 |
| P8 | Build TypeScript and Vite, component testing, Docker image paths and visit read-through, balance and straight after app and PostgreSQL re-creation. Backend passed 1 unit test and 40 integration tests. No error in the seven HTTP and isolation suites. | RT-TST-001/002/003, RF-DEMO-006, RT-DEM-002 |

### Cross-checks and limits

- In the P8 run on `127.0.0.1:32771`, all 30 tests passed, with 4 on the components, 25 on the demo and 1 on the reopened volume. They covered long names, forced colors, independent removal of filters, Esc on the form and B3 at 390 px in 3.0 s. The local testing instances were stopped while retaining the volumes.
- In the full desktop test on `127.0.0.1:32769`, scenario preparation in 27,6 s and 24 path tests in 59,4 s, as well as 4 component tests and one after reboot. Automatic durabilitys for A1, A2, A3 and B1 respectively 1,69, 1,89, 1,79 and 1,76 s. B2 and B4 together 1,85 s, B3 2,85 s and B5 2,71 s. Operator measurements, usage errors, service requests, and out-of-application steps should be detected with [practice](pilots/PRACTICE.md) and [center](pilots/CENTER.md) cards. The thresholds remain to be agreed in DEC-022.
- A local comparison of the initial UI and the updated PDF was also performed on the same database. 11 pairs, 13 pages per version, were compared with Playwright and pypdf. Extract text, order, size and number of pages coincide for both weeks, the Room B filter with Therapist 2 and the empty and compiled facsimiles of the two profiles. Physical printer verification remains manual.
- Axe scanning on main routes, keyboard usage, and 360, 390, 768, 1280, and 1440 px verification. The 200% useful space was played with a window of 640 × 420 px. For manual acceptance, try 200% native zoom, a real touch screen, and a screen reader. Check field names, error announcement, focus on returning from dialogue, sitting line, and absence of repeated announcements during the update. Automatic testing does not certify conformity.
- The `AgendaHttpIT`, `AgendaDemoWeekIT`, `DailyHttpIT`, `AdministrationHttpIT`, `GroupHttpIT`, `RecoveryHttpIT` and `OrganizationIsolationIT` suites use PostgreSQL via Testcontainers. They cover contention for the last machine and seat, the absence of residual resources and the separation between organizations. Browser tests also covered HTTP 401, 403, 409 and 412 and network loss and recovery.
- DEC-008 and DEC-012 remain confirmed. After the first missed make-up session, the same entitlement re-enters the queue once with a new priority. A rejection keeps priority and activates a new search or wait. DEC-011 remains open for applicable terms. Failed or uncertain delivery does not establish a lack of response. Margins, amounts, places and minutes used in tests do not define rules of the pilots.

## Environment, dependencies and restoration

Windows 10.0.26300, PowerShell 7.7.0 and Git 2.56.1.windows.2. For native trials they were selected in the session [Node 26.13.1](https://nodejs.org/en/blog/release/v26.13.1), npm 11.20.0 and Temurin 25.0.5.1+2. Maven 3.10.2 with wrapper 3.3.4. Docker Desktop started with Linux Engine 29.5.3 and Compose 5.1.4. React and React DOM 19.3.1, TypeScript 7.0.2, Vite 8.3.8, pdfmake 0.3.15 and lockfile npm v3.

The build includes [Open Sans](https://fontsource.org/fonts/open-sans) 6.0.1 and [Lucide React](https://lucide.dev/guide/react) 1.96.0 to use local fonts and icons. The [licenses](../frontend/src/assets/licenze.txt) are available from the footer. [Playwright](https://playwright.dev/docs/intro) 1.66.1, axe 4.14.1 and Node 26.6.12 types are development dependencies. Component tests use the same browser as route tests. Vite reports Lucide's `use client` directives and the size of the PDF module, about 1.69 MB minified. Loading of PDFs remains deferred.

**Restore** — Keep a copy of the local work. A second Git worktree can be used to compare the initial version to the `40d87da` revision. Rebuild assets from the chosen revision along with the related lockfile, repeat tests on an isolated project and replace the application image in the normal release stream. Avoid overwriting local files or removing volumes. The frontend replacement leaves the already registered commands unchanged. No intermediate commits or packages were created for this intervention.
