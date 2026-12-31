# RiabilApp · Interface Update Plan

**Status** — Plan implemented in the React sources of the 0.11.0 demo from `develop`, revision `40d87da`. The reliefs on the starting code describe that revision. See [testing and elements yet to be verified manually](UI_TESTING.md) for P0–P8 results.

**Navigation update, December 31, 2026** — The [profile landing pages](UI_TESTING.md#profile-landing-pages) supersede the original P2 menu and direct entry into the work week. Choose **Agenda** from **Home** to open the calendar.

**Original goal** — Enter the work week directly, identify the organization, period and filters, and distinguish confirmed outcomes from data that needs verification. Support the same workflows on desktop and phone.

**Technical approach** — Keep the React SPA with functional components, TypeScript in strict mode, Vite and CSS. The Java backend continues to serve assets and decide permissions, availability, and results. Exclude migrations to Angular, porting libraries of the CCE, Kendo, Bootstrap, Nx, global stores and a new router for this intervention. No new service, endpoint, or data schema is needed for the proposed perimeter.

[Frontend analysis](#existing-code-and-planned-changes) · [Theme and layout](#shared-styles-and-interactions) · [States and HTTP responses](#data-loading-and-failures) · [Testing](#minimum-testing-matrix) · [74 Rules Map](#how-the-74-rules-apply)

## Implementation order

The first usable delivery includes **sign-in, navigation and calendar**. It is the point where you check density, contrast, keyboard, error handling and filter retention before extending the drawing to other areas.

| Phase | Depends on | Verifiable Delivery | Try to proceed |
| --- | --- | --- | --- |
| [P0](#p0-baseline-and-pre-change-tests) | — | Visual references and repeatable paths on the current version | Two profiles, comparable synthetic and screen data |
| [P1](#p1-theme-controls-and-shared-rules) | P0 | Theme, controls, messages, confirmations and proof-of-concept protection | States and interactions proven in isolation |
| [P2](#p2-sign-in-and-workspace) | P1 | Choose profile, header, menu, title and catalog | Four areas in the practice, six in the center, week at the entrance |
| [P3](#p3-calendar-workflow) | P2 | Agenda, booking, visit and balance | Cases A1–A3 and B1, plus move to Report |
| [P4](#p4-daily-operations) | P3 | Patients, resources, availability and review corrections | Secure card change and conflict between two operators |
| [P5](#p5-administration-and-reporting) | P3 | Administration and Report | Case B5, Print Parity, CSV and Summary |
| [P6](#p6-group-exercise-attendance-and-center-cancellations) | P4 | Programs, enrollment, registry, cancellation and rectification | Cases B2 and B4, with resource verification in Agenda |
| [P7](#p7-make-up-sessions-rules-and-communications) | P6 | Recoverys, simulators, rules, permissions and answers | Case B3, rejection, failure to respond and assisted response |
| [P8](#p8-testing-theme-rollout-and-rollback) | P5, P7 | Removing outdated styles, complete regression and guides | Evidence-based testing matrix tests for both profiles |

P4 and P5 can proceed separately after P3. Keep changes to data-sharing views together, for example the two uses of the financial summary. Prepare small increments on `develop` or `feature/*` to be reinstated in `develop` according to [AGENTS.md](../AGENTS.md). No publication is provided for by the plan.

## Existing code and planned changes

Static relief of [sources](../frontend/src/) and [HTTP contract](../contracts/openapi.yaml). Counts are about the source code. One button generated for each cell counts only once.

| Starting point | Consequence for work |
| --- | --- |
| [main.tsx](../frontend/src/main.tsx) handles session, catalog, two profiles, six memory views and `AgendaSelection`. Today the `h1` contains the name of the organization. | Keep context at the top, give the main title to the current view, and keep the selection between Agenda and Report. Use the same criterion to show and open a view. |
| [style.css](../frontend/src/style.css) uses green, a title that grows to 3,7 rem, an initial space of up to 82 px and generic rules for `section`, buttons and tables. All areas use `.agenda`. | Separate shared graphics and calendar. A change to `.agenda label` today can also change receipts or rules. Also check `theme-color` in [index.html](../frontend/index.html). |
| 21 form statements, 104 button statements and 11 calls to `fetch`. Forms combine `FormData`, initial values and React status. | Migrate one stream at a time. Keep field names, optional values, constraints, and payloads. Keep login/logout POST HTMLs separate from JSON commands. |
| [useQueryData.ts](../frontend/src/useQueryData.ts) associates the responses to URL and revision. [useCommand.ts](../frontend/src/useCommand.ts) handles sending and repeating. Agenda maintains its own version of the command. | Reuse deletion, double send protection, and keys. Respect the differences between readings, versed scripts, and simulations. |
| [WeekGrid.tsx](../frontend/src/WeekGrid.tsx) is already a table with fixed headers, sliding area, labeled "+" and "Move". [agendaData.ts](../frontend/src/agendaData.ts) also powers the PDF. | Keep these properties. Modify the presentation leaving the construction of the week unique. |
| [package.json](../frontend/package.json) exhibits `dev` and `build`. The [Automatic Verification](../.github/workflows/demo.yml) performs Maven and a demo test. | Add evidence of behavior in the browser. The existing HTTP script does not exert focus, layout, or React interactions. |

## Shared styles and interactions

### Visual theme

Define CSS variables in `frontend/src/styles/tokens.css`, imported once from `style.css`. Pages use names related to the color function. Keep literal values in one place of the web theme.

| Usage | Initial Specification | Visual Criterion |
| --- | --- | --- |
| Navigation and Primary Action | `--accent` **#00AAEC**, **#00A3E3** pointer pass, **#0B294C** text and icons | Theoretical contrast 5,54 to 1 and 5,12 to 1. White on the accent only reaches 2,64 to 1. Add a dark border where it is needed to recognize control. |
| Hierarchy | Titles **#0B294C**, text **#333333**, secondary **#555555**, navigation cards **#153F54** on white | White page background, **#F3F3F3** bars and headers, **#ECF3FC** selection accompanied by border and status indication. |
| Fields and separators | Controls **#808080**, light separator **#EAEAEA** | Restrict the separator to decorative divisions. Highlight the focus with at least 2 px contour and visible detachment even on dark surfaces. |
| Outcomes | Success **#5CB85C**, **#F0AD4E** warning, **#5BC0DE** information, **#D9534F** error as accents | Always add readable words or symbols. For the destructive button propose **#B42318** with white text, 6,57 to 1 ratio. No clinical scale. |
| Fonts | Local Open Sans, Segoe UI and sans-serif fallback. Body 1 rem, `h1` 1,8 rem, `h2` 1,6 rem, `h3` and `h4` 1 rem. Compact controls 0,875 rem. | Normal and bold weights, tab numbers for hours and money. Let the long names go to the top. Make sure the fields stay comfortable on the phone. |
| Space and Form | Scale 0,25 / 0,45 / 0,75 / 1 / 1,5 rem. 0,4 rem panels radius, 1,25 rem commands, short fields up to 1,5 rem, 10 px dialogues. | Sober edges, light shadow on raised panels. Calendar cells remain compact. Avoid nested boxes for each section. |

Project verification objectives — at least **4.5 to 1** for plain text and **3 to 1** for large text, functional icons, necessary outlines and focus. Measure actual colors even in selection, error and pointer passing. The above reports are calculations on the palette, to be rechecked in the browser.

**Asset.** Before including Open Sans or Font Awesome Light check availability and distribution conditions in the demo. Keep authorized files and notes in `src/assets/`, already included in [Docker build](../infra/compose/Dockerfile). Avoid CDN dependencies. Failing assets use system characters and a small set of locally consistent SVGs. No Pro package assumed. The text must remain understandable even without an icon.

**Action labels.** Centralize names in `Icon` and their use in `Button`. New → plus, edit → pencil, save → diskette, search → lens, filter → funnel, print → printer, close → cross, undo changes → arrow back, update → circular arrow. Distinguish canceling a visit from the close of the module. Reserve icons only for frequent actions with little space.

### Proposed layout

Example for center. Checks in square brackets indicate functions already available. The active filter bar is only seen when needed.

```text
Desktop
RiabilApp     Centro riabilitativo · Demo locale              [Cambia profilo]
[Agenda] [Report] [Posturale di gruppo] [Gestione quotidiana]
[Amministrazione] [Regole e comunicazioni]
Agenda                                          [Stampe PDF] [Nuova prenotazione]
[Settimanale] [Giornaliera]    [Precedente] [Data] [Successiva]      [Aggiorna]
[Terapista] [Stanza]       Filtri attivi  [Terapista 1 ×] [Stanza A ×]
Ora      Lunedì             Martedì            Mercoledì         …
         Stanza A           Stanza A           Stanza A
09:00    09:00–09:45  [+]   [+]                [+]
         Visita · Prenotato
         [Sposta]

Phone
[Menu] RiabilApp    Centro · Demo
Agenda                [Prenota]
[Settimanale] [Giornaliera]
[Indietro] [Data] [Avanti]
[Filtri (2)] [Stampe PDF] [Aggiorna]
[Terapista 1 ×] [Stanza A ×]
Ora    Lunedì       Martedì  →   scorre solo il calendario
09:00  09:00–09:45     [+]
       Prenotato
       [Sposta]
```

- On desktop use a bar at least 64 px high, a line of title and reference actions 70 px and a patient context only in the tab that requires it. Make persistent only what is needed while scrolling. Calculate spaces from the actual size of visible bands. No overlap when text wraps.
- Keep the useful width for the week per room, today up to 1480 px. Propose up to 1200 px for lists and summaries and a smaller size for tabs. Under the space required by the commands, switch to the compact menu, then to a single column. The menu also contains ‘Change Profile'.
- At 360 and 390 px keep the weekly entry, the one-touch daily view and the same operations. The calendar keeps the internal scrolling even from a keyboard. No horizontal scrolling of the entire page or block by resolution. Aim for targets of 44 px on touch and explicitly try the densest cells.

### React components and state

Create under `frontend/src/` only the components used by the current phase. The following folders are proposed. Keep domain files where they are until extraction reduces a concrete duplication.

| Responsibility | Intervention |
| --- | --- |
| `ui/Button.tsx`, `Icon.tsx`, `StatusLabel.tsx` | An HTML button with primary, secondary, discrete and destructive variants, plus compact size. `type="button"` except explicit sending. While sending block the second click, keep the width and indicate the action in progress. |
| `ui/PageHeader.tsx`, `FilterBar.tsx`, `ActiveFilters.tsx` | An `h1` per view with main action, view filters and removable indicators. Each module decides parameters, options and sort. Reuse the same functions for filter summary and request. |
| `ui/Field.tsx`, `FormActions.tsx` | Associated label, explained asterisk and `required`, format indication, error connected via `aria-describedby` and `aria-invalid`. Groups with `fieldset` and `legend`. Bottom ‘Cancel’ and then ‘Save patient’, ‘Book’ or another verb precise. |
| `ui/QueryState.tsx`, `Feedback.tsx`, `ConfirmDialog.tsx` | A shared template for waiting, empty, error, and confirmation. Use a native modal dialogue with accessible title for short steps. Leave the complex tabs on the page. |
| `usePendingChanges.ts` and Workspace-Restricted Context | Record which modules have changes or a current submission. Call the same function before each transition that would unmount them. Drafts remain in the state of the proprietary component. |
| `format.ts` and domain functions | Uniformize civil dates `gg/mm/aaaa`, `gg/mm/aaaa HH:mm` moments, seconds where relevant for priorities and deadlines, euros with two decimal places. Keep data ISO separate, input values and displayed text. |

**Forms.** Keep native controls with `FormData` for simple fields and been checked for dependencies. Compare normalized data with the initial state, including conditional fields, boxes, and time lists. Initialization and return to original values leave the module clean. Show why a submission is unavailable, validate when it is sent, and bring the focus to the first error. A server error leaves the values intact.

**Three ways to leave a form.** Intercept before the React status change navigation between areas and the POST «Change profile». Also cover internal patient changes, period, tab, filters, data update, and closing dialogues that discard a draft. For browser output or reload record `beforeunload` only when necessary, with native alert where available. "Stay", X and Esc retain draft. "Get out without saving" applies transition once. Remove protection after success or explicit discard. During the sending prevent the inland navigation from losing the outcome.

**Actions with consequences.** Name subject and effect. For a session use, for example, «Cancel the Monday session at 09:00? You will free room and therapist. An additional session will be created to plan.» Actions «Keep sitting» and «Cancel sitting». If the form already has motivation and effects, use it as a unique confirmation. No second questions for a normal save.

**Language and keyboard.** Italian, second person singular, capital initial, verbs explicit. A link navigates, a button executes. Use `aria-pressed` for selectors and `aria-expanded` for expandable menus and filters. Buttons with only icon give `title` and `aria-label` equivalent and contextual, hiding the decorative icon from assistive technologies. Move the focus to the title at the change of view, keep it in the open dialogue and return it to the source at the close. If the origin disappears, point to the updated line or the title of the list.

## Data, loading and failures

### What the operator needs to see

| Situation | Expected Behavior |
| --- | --- |
| First entry | Local placeholder of content size and text "Agenda upload..." with announced status. Do not show empty lists or center functions for an instant. |
| Update | Indicate which section is occupied with `aria-busy`. Keep previous results only if they belong in the same context, reporting them as not up to date. Avoid repeated announcements during the periodic update. |
| No record | "No patients registered." with "New patient" when available. |
| Filters without matches | «No patients for active filters». with «Clear filters». Keep the empty grid bookable in Agenda. |
| Reading Failed | ‘Can't load patients.’ with ‘Retry’ in the affected section. Terminate the waiting indicator. |
| Sending successful | Synthetic result in `role="status"` and update view with read data. If rereading fails, distinguish the successful command from the failed update. |
| Failed or uncertain sending | Persistent and announced context error once with `role="alert"`. Distinguish explicit rejection from lost response. No local confirmation or offline queue. |

### Server communication

1. **Session and profile.** `GET /api/v1/session` provides `subject` and `csrf`. `GET /api/v1/catalog` provides organization, profile, time zone and performance. Local type `Catalog` should be aligned to the `timezone` field. The current contract does not set out the operator's permit list. Deriving only known differences between profiles, without deriving roles from the username or the staff. For future differences between operators of the same profile, a dedicated contract and the definition of DEC-001 will be required.
2. **Access.** Hide the excluded entries from the profile and omit the relevant requests. If an action is temporarily unavailable, keep it disabled and explain why. For a task ended show its outcome. Always check for real permissions in [WebSecurity.java](../backend/src/main/java/it/riabilapp/identity/internal/WebSecurity.java). No organization client selector.
3. **Readings.** Extend `useQueryData` with explicit status, HTTP code and rereading action. Store `AbortController`, `cache: "no-store"` and key for URL and revision. Ignore outdated responses from patient change, period, card or session. Treat a suspended request because a selection as an initial state distinct from the upload is missing. Avoid patient data, permissions, drafts or tokens in persistent browser memory.
4. **Scriptures.** Share the interpretation of the HTTP response between `useCommand` and `AppointmentForm`. Separate the adapters until the tests prove equivalence. Preserve `X-CSRF-TOKEN`, `Idempotency-Key` for commands that require it and `If-Match` with the quote version for operations on an existing visit, balance included. For personal data, permits and economic operations keep `version` in the body where it is intended. For registry corrections keep the preview token.
5. **Repeat.** Disable command immediately and maintain synchronous block via React reference. At the repetition of the same uncertain request reuse original key, path, version and body. If the content changes, ask before checking the previous outcome and use a new key for the new command. Do not automatically re-launch a writing. Keep the path separate for simulation rules, which reads a result via POST.

| Answer | Interface reaction |
| --- | --- |
| 400 | Show the legible pattern available, linking it to a field only if identifiable. For local validations highlight the fields before POST. |
| 401 | Block actions on protected data, remove them from view and request new access. No re-submit to identity change. |
| 403 | Invalid access denied or possible CSRF. Please indicate the local problem without automatically logging out. If necessary, double-check the session before allowing a new attempt. |
| 404 | Report that the item is unavailable and offer to return to the list without revealing data from another organization. |
| 409 | Show the conflict, for example "Machine already engaged", and offer correction or rereading. Even an outdated version can produce 409 in the daily and economic cards. |
| 412 o 428 | Reread the current version before a new submission. Keep what you typed for comparison as long as the session is valid. A missing precondition should also be reported as a client defect. |
| Network error, 5xx or unexpected response | Propose rereading, distinguish ‘Exit to be verified’ from ‘Operation refused’ and not set out technical exceptions. |

Treating these cases according to the individual endpoint. The 422 convention proposed in the technical analysis is not a prerequisite of the current contract.

## Implementation phases

The RF and RT references indicate what to preserve and test. The official links remain those of [copertura.json](cataloghi/copertura.json). The activities of the plan do not change the classification of requirements.

### P0 Baseline and pre-change tests

- Prepare an isolated test with [start-demo.ps1](../scripts/start-demo.ps1). Write down URL, commit, versions, `CalendarWeek`, `VisitDay` and `GroupMonth`. Use the [Practice A1–A3](pilots/PRACTICE.md) and [Center B1–B5](pilots/CENTER.md) cases. The dates come from the scenario. Treat times, places and amounts as test data. No example closes a pilot decision.
- Acquire access, week by profile, day, conflicting form, patient card, log, proposal, rules and summary. Record tab order, actions, filters, printed content and essential requests. Separate pre-existing defects and regressions.
- Introduce repeatable browser tests in `frontend/tests/` with separate data and sessions. Evaluate as developer-only dependencies Playwright for browser paths, Vitet and Testing Library for components that require isolated tests. Check first compatibility and versions on official sources, fix them in the lockfile and add dedicated scripts. Use test configurations distinct from the app compilation.
- **Exit** — Repeat profile selection twice → week → day → Report. A test must fail if you lose the room filter or if a center module appears in the practice.
- **References** — RF-DEMO-001, RF-DEMO-002, RF-DEMO-005, RF-OPS-003, RT-ARC-003, RT-TST-003, RT-TST-004.

### P1 Theme, controls and shared rules

- Introduce tokens first, then [React components](#react-components-and-state) and [Managing Outcomes](#data-loading-and-failures). Separate into `styles/` base, controls, page layout and print. Leave calendar rules in a specific sheet. Migrate global styles to last.
- Temporarily limit previous selectors to areas still to migrate. Avoid `.agenda .secondary`, `.booking-form` or `.money-position` from prevailing over new controls in the already converted modules. Keep only one CSS entry point and check the import order.
- Try components with examples of booking, revocation and economic rectification, including conditional fields and delayed responses. No permanent demonstration page.
- **Exit** — Focus Test, Esc, Undo, Double Click, Errors, Three Releases with Draft and Contrast. No accidental variation on views yet to migrate.
- **References** — RF-OPS-003, RF-OPS-004, RF-AGE-003, RF-PAG-004, RT-ARC-003, RT-API-002, RT-API-003, RT-OPS-006.

### P2 Sign-in and workspace

- In [main.tsx](../frontend/src/main.tsx), separate `ProfileSelection`, `Workspace` and header. Keep the two input cards, side-by-side or stacked, the name RiabilApp, the demo indication, the version and the actions ‘Enter the practice’ and ‘Enter the center’. Also test `?accesso=fallito`.
- Define in `navigation.ts` a typed register with ID, title, icon and allowed profiles. Generate desktop bar and compact menu from the same entries. Validate the required view even before rendering. Bring focus to the title when the view changes.
- Keep Agenda, Report, Daily operations and Administration for both. Add Group Postural and Rules and Communications for the center only. Keep organization and profile visible, move organic and catalog performance in an expandable summary accessible from each area. No intermediate dashboard.
- Store `AgendaSelection` in `Workspace`. When changing profile reset selections, data, messages, timers and previews. Respect login and logout HTML with `_csrf`. Include logout form in draft protection even if it stays out of `Workspace`.
- **Exit** — Navigate all keyboard areas, go from center to studio and back. Verify that no names, filters or actions of the other organization remain and that the practice does not question the APIs of the groups.
- **References** — RF-ORG-001, RF-ORG-002, RF-ORG-003, RF-PRE-001, RT-DAT-006, RT-SEC-002, RT-SEC-004.

### P3 Calendar workflow

- In [Agenda.tsx](../frontend/src/Agenda.tsx) separate command bar, filters, daily list and `AppointmentForm`. Store the states `book`, `reschedule`, `cancel`, `performance`, `payment`. Extract the filters common to Agenda and Report week by reusing [RoomFilter.tsx](../frontend/src/RoomFilter.tsx).
- Preserving `preferPopulatedWeek` at first entry, Monday–Friday week, access to Saturday and Sunday from the daily and combinable filters for therapist and room. Remove one filter without modifying the others. «Prints PDF» transfers the week actually open.
- In `WeekGrid` keep day/room headers, fixed hours, occupancy until the end time, «Roomless» cells, inactive resources with history, visits, groups and cancellations. Distinguish states even in grayscale. Avoid the time column or page bar covering the focus. Offer a link to skip the grid.
- «+» proposes day, time and room of the cell. Drag and move » open the same module with editable minutes and reason. No changes until confirmation. Keep the home in the practice, show room and machine only if required. After saving return to the useful selection, reporting the destination room if it is out of filter.
- In the daily grouping time, patient, place, status and shares. Separate effective duration, amount due and collection. Keep the possibility of paying only the remaining. In case of conflict keep the form and the original reservation.
- **Exit** — Override A1, A2, A3 and B1. A repeated send has only one effect. Compare week and print after move, room filter, year change and different browser time zone. Check the same move without dragging. For A1 use the synthetic case with end to 10:00, conflict to 10:20 and success to 10:30. The test margin does not close DEC-003.
- **References** — [Calendar](CALENDAR.md), RF-AGE-001, RF-AGE-003, RF-AGE-004, RF-AGE-005, RF-AGE-006, RF-AGE-007, RF-RIS-003, RF-PRE-003, RF-PAG-002, RT-SCH-002, RT-SCH-004, RT-SCH-006, RT-SCH-007, RT-PAY-001, RT-PAY-002.

### P4 Daily operations

- In [Daily.tsx](../frontend/src/Daily.tsx), turn the selector into a searchable list with a name, status, short identifier for names and an "Open" button. Desktop with list and tab side by side, phone with list and later detail. "Back to list" preserves search, inactive inclusion, location and focus.
- Avoid that a search that excludes the open patient silently activates the first tab found. Separate creation, selection and modification. Show only one header with name and status of the saved registry. Make explicit the presence of commitments to verify.
- Reuse [Availability.tsx](../frontend/src/Availability.tsx) even in recoveries. Keep separate before availability, unavailability interval and respective qualifications. An estimate remains visible as such, an omitted value remains absent.
- For resources distinguish therapist, room and machine. The creation of rooms and machines remains of the center. Side by side schedules, relevant capacity, intervals and fallout on reservations. Ask for confirmation for «Revoke interval».
- Separate reading `/daily` from `/attendance-corrections` to prevent a correction error from blocking the master records. Reuse [Corrections.tsx](../frontend/src/Corrections.tsx) for practices to review, maintained outcome, and historical.
- **Exit** — Try homonyms, inactive, shared delivery and unavailable resource. Two competing cards do not overwrite. The operator can stay on the draft after an involuntary filter change. No correction of the register in the practice.
- **References** — [Daily operations](DAILY_OPERATIONS.md), RF-PAZ-001, RF-PAZ-002, RF-PAZ-003, RF-PAZ-004, RF-PAZ-005, RF-RIS-001, RF-RIS-002, RF-REC-015, RT-DAT-003, RT-DAT-004, RT-DAT-005, RT-DAT-007, RT-REC-008. DEC-009 and DEC-010 remain to be completed.

### P5 Administration and reporting

- In [Administration.tsx](../frontend/src/Administration.tsx) and [FinancialOverview.tsx](../frontend/src/reporting/FinancialOverview.tsx) keep a single summary. In the high period and patient, then the three distinct totals, then positions, individual receipts and history. Align amounts and distinguish "Due to define" from zero. In Report omit writing actions.
- Keep `MoneyForm` next to the selected position. Before a filter or ‘Update’ closes the form, apply proof protection. To rectify, show previous value, new amount and pattern. Keep the difference between the date of competence, date of collection and current residue.
- In [Reports.tsx](../frontend/src/reporting/Reports.tsx) keep four choices. For the week show filters and counts. For the two facsimiles show the selected patient and the summary of contact details, or the explicit choice of the empty model. At the patient change hide the previous details immediately and disable print and download until the new answer.
- Store `PdfActions`, deferred loading of [agendaPdf.ts](../frontend/src/reporting/agendaPdf.ts) and opening of the print card during the user gesture. If blocked, propose "Download PDF". Use existing print preview. A built-in PDF view would require a separate evaluation.
- Update `@media print` rules along with page structure. Current selectors depend on `main > …` and `.financial-overview`. Exclude menus, dialogues, catalog and commands without hiding the summary. Keep PDF templates and CSV format of [financialReport.ts](../frontend/src/reporting/financialReport.ts). The screen palette must not alter document rendering by side effect.
- **Exit** — A2 and B5 with down payment and balance, month change and rectification. CSV identical to equal data and filters in the two areas. PDF weekly with page-by-room jumps, A4 facsimiles also corrected with missing data and economic print proof from both views.
- **References** — [Administration](ADMINISTRATION.md), [Report](REPORT.md), RF-ORG-004, RF-PAG-001, RF-PAG-002, RF-PAG-003, RF-PAG-004, RF-REP-001, RF-REP-004, RT-PAY-001, RT-PAY-002, RT-PAY-003, RT-REP-001, RT-REP-003. DEC-006, DEC-019 and DEC-020 remain open.

### P6 Group exercise, attendance and center cancellations

- In [Groups.tsx](../frontend/src/Groups.tsx), keep the two sections "Programs and Attendances" and "Recoveries and Simulator". Sort the first one by month, group, times and capacity, subscriptions, sessions and register. Make explicit the difference between subscription and subscription. Repeatable times have labels with line number and keyboard-accessible add and remove commands.
- In the register, use columns for participant, type of seat, outcome and actions. On the phone stack the values with labels. Keep separate "Sign Away", "Communication Absence" and "Undo Sitting in the Centre". Distinguish the reserved seat from a confirmed reservation. Show the reason when the register is not yet open.
- Extract `CorrectionForm` as a shared revision step with P4. Show before and after, proposals and conflicts, then reason and outcome of the command. If the preview is over, request a new one. Differentiate «Applied correction», «To be verified» and «Original result confirmed».
- For cancellation show group, day, time, resources and consequences before sending. After confirmation show the original attendance register with expected, absent already declared and guests, plus the link to the additional session «To be planned». Leave the subsequent planning and the attribution of benefits out of this change.
- **Exit** — B2 and B4, regeneration of the same month, disputed place and review of a correction. The absence of the individual frees his place. The cancellation of the center also frees room and therapist and creates an additional one, without granting individual entitlements to everyone.
- **References** — [Groups](GROUPS.md), [Cancellations](CANCELLATIONS.md), RF-GRP-001, RF-GRP-002, RF-GRP-005, RF-GRP-006, RF-GRP-008, RF-ABB-002, RF-ABB-004, RF-ANN-001, RF-ANN-002, RF-ANN-004, RF-REC-015, RT-GRP-001, RT-GRP-003, RT-GRP-004, RT-ANN-001, RT-ANN-003, RT-REC-008. DEC-014 and DEC-015 remain partially defined.

### P7 Make-up sessions, rules and communications

Split the phase into three verifiable changes on the same scenario.

1. **Queue and offers** in [Recoveries.tsx](../frontend/src/Recoveries.tsx). Present queue ordered as returned by server, candidate seat, FIFO preview, proposal and history. Separate simulation actions from commands that reserve seats. Show origin, priority, availability and its quality, version, attempt if it exists, delivery, term and final pattern. Do not expose the outcome of a preview as definitive. Invalidate the preview when changing the session and ignore late responses from the previous selection.
2. **Versions** in [PolicyPane.tsx](../frontend/src/PolicyPane.tsx). Keep draft, copy, simulation and publication distinct. Preface "Public demo version" by version summary, decurrence and consequences. Show the limit that determined the simulated term. Preserve explicit test case values and the ability to abandon a draft without publishing it.
3. **Contacts and Answers** in [RulesDesk.tsx](../frontend/src/RulesDesk.tsx). Separate permission status by channel, history, and answers to verify. Highlight recipient, reference, delivery, receipt and motivation of the association or filing. Keep 'Simulated Message' and 'Assisted Phone' separate. For a revocation confirm channel and recipient. Do not infer permission from the number in the register.

**Periodic update.** Keep the current cycle of recoveries every four seconds with unmountable. Do not move focus, reset a modified field, or announce the whole list at every read. If an update renders the proposal no longer usable, show the new status and prevent outdated confirmation. Please note that the test clock covers the entire center. Use the merged data or catalog for the moments in the organization. Keep explicit inputs that today specify the time of the device.

| Event | Result to be shown and verified |
| --- | --- |
| First booked recovery missed | Same entitlement, new FIFO priority from re-entry, one last attempt. Repeating the event does not move the priority again. **DEC-008 confirmed.** |
| Valid rejection | Proposal closed, new research on the same entitlement to unchanged priority. Without alternatives it remains pending. No absence or attempt consumed. **DEC-012 confirmed.** |
| Silence | Before the applicable deadline the offer remains unchanged. At the qualified deadline without response the proposal and entitlement shall expire. **DEC-011 open** for duration, date, window and delivery conditions. No implicit value approved. |
| Failed or uncertain delivery | Making `FAILED` and `UNKNOWN` stand out. A failure does not prove silence. A response received in time and processed after preserves the outcome assigned by the server. |
| Closed entitlement | Show separately ‘Missing response’ (`NO_RESPONSE`), ‘Last missed recovery’ (`LAST_RECOVERY_MISSED`), ‘End subscription’ (`SUBSCRIPTION_END`) and recovery performed. |

- **Exit** — B3 from desktop and phone. Add uncertain delivery, ambiguous response on shared delivery, assisted telephone contact, rejection with and without alternative, double reception and expiration. The simulation does not take up seats. Demo publishing is tried on an isolated instance.
- **References** — [Make-up sessions](MAKE_UP_SESSIONS.md), [Rules and communications](RULES_AND_COMMUNICATIONS.md), RF-REC-004, RF-REC-006, RF-REC-007, RF-REC-013, RF-REC-014, RF-COM-002, RF-COM-003, RF-COM-004, RF-COM-005, RF-COM-006, RF-CFG-002, RF-CFG-003, RF-CFG-004, RT-REC-003, RT-REC-004, RT-REC-005, RT-MSG-003, RT-MSG-004, RT-CFG-002, RT-CFG-003, RT-CFG-004. Remain to be agreed also DEC-013 e DEC-016.

## P8 Testing, theme rollout and rollback

### Minimum testing matrix

Perform single area tests with each increment. Repeat the entire path before deleting the previous CSS rules. Use only synthetic data.

| Test | Overshoot condition |
| --- | --- |
| Size and accessibility | At 360, 390, 768, 1280 and 1440 px, with long names and 200% zoom test, no unreachable or covered action. Also check without mouse, with screen reader and without color. |
| Navigation | The title identifies the area. The focus remains visible. Esc cancels, does not send. "Move" completes the same path as the drag. No filters are lost between Agenda and Report. |
| Network and session | Try slow reading, empty result, unsuccessful filter, error, network return, 401, 403, 409 and 412. No old data attributed to a new selection. No automatic disconnection for simple denial. |
| Persistence | After each operation, reread through API, reload the browser and check the data. On trial instance restart the app while retaining the volume and repeat reading of agenda, balance and entitlement. |
| Competition | With two sessions in the same organization, contend the last machine and the last seat. A winner, a understandable conflict, no residual resources for the loser. Repeat the same command after a lost answer and count one effect. |
| Isolation | From separate sessions of the practice and center verify the readings and commands prohibited under the HTTP tests, then the visible data, the PDF and the CSV. No information from the other organization even at the profile change. |
| Artifacts | Compare content, headers, pagination and print filters. PDF loaded on request, export CSV unchanged, economic screen without navigation in print. |
| Pilots | Repeat A1–A3 and B1–B5. Record outcome, timing, errors, manual steps, and assistance. Driver thresholds remain to be agreed in DEC-022. |

React evidence tests perceived behavior. For persistence, competition and isolation also run the existing suites on PostgreSQL with Testcontainers, especially `AgendaHttpIT`, `AgendaDemoWeekIT`, `DailyHttpIT`, `GroupHttpIT`, `RecoveryHttpIT`, `AdministrationHttpIT` and `OrganizationIsolationIT`. Compare cases with RT-TST-001, RT-TST-002 and RT-TST-003. Record gaps and add missing targeted tests without giving the UI transaction control. For comparison with pilots use RF-DEMO-006 and RT-DEM-002.

### How to perform verifications during implementation

**Prerequisites.** The project fixes React and React DOM 19.3.1, TypeScript 7.0.2, Vite 8.3.8, pdfmake 0.3.15, Node 26.13.1 and npm 11.20.0 in [package.json](../frontend/package.json), [.node-version](../frontend/.node-version) and [package-lock.json](../frontend/package-lock.json) v3. For Maven native serve Temurin 25 and the [3.3.4 wrapper with Maven 3.10.2](../backend/.mvn/wrapper/maven-wrapper.properties). Before build, verify versions and compatibility on official sources and record any deviations from [ENVIRONMENT.md](ENVIRONMENT.md).

Relief during drafting, on Windows 10.0.26300 and PowerShell 7.7.0 with Git 2.56.1.windows.2 — the active PATH returns Node 26.12.1, npm 11.11.0, Java 8u513 and `javac` 17.0.17. Docker CLI 29.5.3 and Compose 5.1.4 are present, the Linux engine does not respond to `docker info`. For native trials, select the project versions in the session. For the Compose demo and Testcontainers tests, a working engine is required. The container build uses its own toolchain.

Run the following commands from the project root with the prerequisites active. Stop in case of an error before moving to the next block. For browser testing use the URL returned by the script. The local Vite proxy instead points to port 18080, to be reserved with `-Port 18080` only if the development server is used and the port is free.

```powershell
Push-Location frontend
try {
    npm.cmd ci
    npm.cmd run build
} finally {
    Pop-Location
}

docker info
Push-Location backend
try {
    .\mvnw.cmd -B -ntp verify
} finally {
    Pop-Location
}

$demo = .\scripts\start-demo.ps1
$demo.URL
$demo.Scenarios
.\scripts\verify-demo.ps1 -BaseUrl $demo.URL -CalendarWeek $demo.Scenarios.CalendarWeek
```

The `./scripts/verify-ui.ps1` orchestra `test:ui` command, the start of a test, `test:e2e` and the reread after restart. For prerequisites, URL, variables, results and restore consult the [audit report](UI_TESTING.md).

### Completion criterion

- [x] Each increment indicates modified areas, affected RF/RT, performed test, outcome and limits. Distinguish observed behavior, expected behavior and open decisions.
- [x] The comparison before/after shows that both profiles complete their respective paths. No new production dependencies were introduced without motivation.
- [x] Deleted improperly shared selectors and duplicate variants after last area test. Maintain print and calendar specific rules.
- [x] Updated [README](../README.md), module guide, [Local demo](LOCAL_DEMO.md) and driver cards for path or text changes only. No retroactive changes to v1.2 analyses.
- [x] Documented recovery from the start revision without restoring the database. The graphical restore does not cancel commands already registered.

If you lose a command on your phone, confuse organizations, duplicate a writing or alter amounts or prints, stop the extension to the next step and restore the last working increment until the regression is correct.

## How the 74 rules apply

The manual has 12 documented rules, 18 observed customs and 44 proposals. The classification describes the source. The table indicates the proposed choice for RiabilApp, regardless of the status of the original rule. Intervals are inclusive. Numerical references allow verification with the personal copy, which remains out of the material to be distributed.

| Rules | Choice for RiabilApp | Phase |
| --- | --- | --- |
| R-2.01–R-2.02 | Adopt variables and accent, correct the contrast of the color pairs. | P1 |
| R-2.03 | Exclude clinical scales. Operational states have their own vocabulary. | P1 |
| R-2.04–R-2.05 | Adapting bands and theme to global CSS variables and actual heights. | P1–P2 |
| R-2.06–R-2.10 | Adapt light style, symbolic names, and icon dictionary to deployable assets. | P1 |
| R-2.11–R-2.14 | Adjust priority to reuse with HTML and React components. A family of buttons with variations in Administration as well. | P1 |
| R-3.01–R-3.03 | Adapt browsing to a local typed log and to the profiles returned by the server. Keep direct access to the week. | P2 |
| R-3.04–R-3.06 | Adapt the context to the register card, with only one header and relevant actions. No additional medical records. | P4 |
| R-3.07–R-3.08 | Exclude embedding modes in external applications. | Out of perimeter |
| R-4.01–R-4.02 | Adapt lists and search criteria with React composition and domain functions. | P3–P5 |
| R-4.03 | Exclude the filter catalog for a configurable dashboard. | Out of perimeter |
| R-4.04–R-4.08 | Adopt shared filters, title, local states, and controlled scrolling. Separate views from reusable parts. | P1–P4 |
| R-4.09–R-4.11 | Adapt tables with selected row actions and complex tabs in memory. Avoid URL with personal data. | P4–P6 |
| R-4.12–R-4.15 | Adapt modules, mandatory fields, validation, and background commands with React and HTML. Keep document production separate. | P1–P7 |
| R-4.16 | Exclude style for a dynamic clinical document engine absent from the product. | Out of perimeter |
| R-4.17–R-4.20 | Adapt short dialogues and confirmations to a common component. Use the detail side by side for tabs and stacked on phone. | P1, P4–P7 |
| R-4.21–R-4.22 | Adapt document list and control to the pre-print summary and existing PDF generator. | P5 |
| R-4.23 | Exclude PIN and digital signature. Facsimiles remain paper. | Out of perimeter |
| R-4.24–R-4.25 | Adapting register, title and documentation to existing areas. In RiabilApp Administration it concerns economic movements. | P2, P5, P8 |
| R-4.26 | Exclude a second administrative home. | Out of perimeter |
| R-5.01–R-5.03 | Adopt local indicators and distinct messages for empty list and search without results. | P1–P7 |
| R-5.04–R-5.06 | Adapt notifications, errors, and denial to the demo's HTTP contract. | P1–P7 |
| R-5.07–R-5.10 | Adopt explicit confirmation, three draft protections, distinction between permission and temporary unavailability. | P1–P7 |
| R-5.11–R-5.15 | Adopt direct Italian, verbs and formats consistent by date and time. | P1–P7 |
| R-5.16–R-5.18 | Adopt native semantics, focus, labels and text signals. Correct contrast even in common components. | P1–P8 |
| R-6.01–R-6.04 | Adapt module separation to `frontend/src` folders, with exports limited to shared parts. | P1–P7 |
| R-6.05–R-6.06 | Adapt access checks and local status to existing contracts and hooks. | P1–P2 |
| R-6.07–R-6.08 | Adapt controls to TypeScript strict and behavior tests. Also check unexpected React errors and alerts. | P0, P8 |

**Project basis** — [Context](CONTEXT.md) · [Functional analysis](analisi/01_Analisi_funzionale_v1.2.txt) · [Technical Analysis](analisi/02_Analisi_tecnica_v1.2.txt) · [Matrix](analisi/03_Matrice_requisiti_v1.2.txt) · [Functional catalog](cataloghi/funzionale.json) · [Technical catalog](cataloghi/tecnico.json). In PDF copies see in particular [profiles on p. 1](analisi/01_Analisi_funzionale_v1.2.pdf#page=1), [stack and diagram at pp. 2 – 3](analisi/02_Analisi_tecnica_v1.2.pdf#page=2), [domain streams at pp. 27 – 29](analisi/02_Analisi_tecnica_v1.2.pdf#page=27) and [the requirement for desktop and phone on p. 11](analisi/03_Matrice_requisiti_v1.2.pdf#page=11).
