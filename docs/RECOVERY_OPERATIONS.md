# Center make-up operations · V15

These features are available in **Entra nello studio medico → Regole e comunicazioni**. The home-visit profile has no access to them. Use synthetic data only. The demo never places calls or sends external messages.

## Set up the center

Open **Regole → Nuova bozza** or **Copia in una nuova bozza**. Set **Decorrenza** to the center's current day for immediate testing. Enter a capacity supported by the room, the response minutes for this test and a reason. Check the existing frequency and quiet-hour settings when copying a policy.

Under **Gestione operativa dei recuperi**, choose the options below. The example values are for testing.

| Italian control | Example | Behavior |
| --- | --- | --- |
| **Coda telefonica · minuti prima della verifica** | 5 | Enables the telephone queue. An unfinished contact needs review after this many minutes. Range 1–10,080. |
| **Avviso di scadenza · minuti di anticipo** | 45 | Highlights approaching reply deadlines and entitlement expiry in the dashboard. Range 1–10,080. |
| **Assenza prolungata · giorni minimi** | 7 | Enables batch absence registration for a period of at least this many calendar days, including both endpoints. Range 1–366. |
| **Consenti la rinuncia esplicita al diritto** | Checked | Allows staff to record an explicit waiver of a waiting or offered entitlement. |

Choose **Salva bozza → Pubblica versione demo → Conferma pubblicazione**. Leave a number empty or clear the checkbox to disable that option. Existing policies and unversioned entitlements retain their earlier behavior. A published policy belongs to one organization. New entitlements keep the version effective on the day the absence was recorded, including any later replacement offer. The period preview uses the effective version on the center's simulator clock. A later policy does not reopen or reorder existing cases.

## Try all five workflows

Start with a fresh, populated local demo and the options above. The two example groups meet on Mondays and Thursdays in the following month.

1. **Register a prolonged absence.** In **Assenze prolungate**, select **Paziente Dario**. Use days 8–14 of the populated group month. Enter the actual synthetic notice time and an administrative reason without medical details. Choose **Verifica sedute**. Check the two ordinary sessions, then select **Registra periodo → Conferma assenze**. The register releases both seats. Each absence produces one ordinary entitlement with its original subscription expiry and the same notice timestamp. A changed set of sessions or policy requires another preview. No payment changes occur.
2. **Check the dashboard.** Open **Quadro operativo**. Expect two waiting rights. The dashboard also lists proposals, bookings, failed or uncertain deliveries, pending corrections, unresolved replies and upcoming deadlines. Use **Aggiorna** to refresh the snapshot. **Apri proposta** opens the corresponding proposal in **Proposte e risposte**.
3. **Record an explicit waiver.** On one of Dario's two rights expand **Rinuncia al diritto**. Enter the evidence, check the confirmation and choose **Registra rinuncia → Conferma rinuncia**. Check **Rinunce registrate**. One right remains. A waiver permanently closes only the specified right, releases any held seat and consumes no attempt. A booked right, a pending reply, an open correction or an unfinished call prevents a waiver. Use the usual refusal action if only one time slot was declined.
4. **Take a call from the queue.** Under **Permessi**, select Dario and **Telefono assistito**, enter a synthetic recipient and evidence, then choose **Salva permesso**. In **Posturale di gruppo → Recuperi e simulatore**, select a **Prova recuperi** session after the 14th. Check **Simula abbinamento FIFO** and choose **Cerca il primo diritto idoneo**. Return to **Regole e comunicazioni → Coda telefonica**. Choose **Prendi in carico**. Record **Nessuna risposta alla chiamata**, a verification note and **Registra esito → Conferma esito**. The task is available again. No delivery or reply deadline was recorded.
5. **Recover after an interruption.** Choose **Prendi in carico** again, then **Segnala esito incerto**. Reload the page or restart the app with its database volume retained. Return to **Quadro operativo → Apri coda telefonica**. Expect the same unresolved task and no second claim button. Verify what occurred before proceeding. Choose **Comunicazione confermata** only for a verified delivery. Enter the note and confirm once. Check **Storico telefonate** and **Quadro operativo**. A 30-minute test reply window triggers the 45-minute warning. Open the proposal to record an acceptance or refusal.

## Interruption and exception handling

- Take ownership before making a simulated contact. The server persists the attempt before displaying a successful claim. A lost HTTP response calls for refreshing and checking history. Retrying the identical request with its original idempotency key returns its receipt. A stale page cannot start a second call after the previous attempt finishes.
- An overdue or uncertain task remains reserved. The verification threshold allows another authorized operator to reconcile it. The threshold never sends a message or releases a seat. A changed or revoked permission prevents delivery confirmation. **Contatto non avvenuto** requires verification that there was no contact. Leave an unknown outcome pending. When the proposal is closed use **Verifica conclusa a proposta chiusa** to document the check without reviving it.
- Delivery confirmation starts the usual deadline using the center clock and the pinned policy. A failed or unanswered call alone never causes forfeiture. A simulator result of **Consegna incerta** needs reconciliation before a phone claim.
- Periods apply to the selected patient's make-ups across the center, including previously existing entitlements. In-period candidates are skipped with **Assenza prolungata**. The original FIFO priority is unchanged. Periods cover only ordinary sessions in the confirmed preview for attendance updates. Canceled sessions and already recorded absences are skipped. Overlapping periods, recorded presences, reserved make-ups and pending attendance corrections are rejected. Verify dates carefully. The current workflow records a fixed interval and has no bulk undo. Individual attendance corrections remain separate.
- Keep the demo online while entering commands. A client cannot infer whether a human actually made a call during an outage. There is no offline confirmation or automatic redial.

## Implementation and verification

V15 adds four settings and three tables with forced organization-level row security. The [HTTP contract](../contracts/openapi.yaml) describes the additional fields on the communications board, the preview and four write commands. Commands share the existing organization transaction lock and receipt ledger. The dashboard is read-only until an operator takes an explicit action.

This extends RF-REC-001–007/013/014, RF-COM-003–006, RF-CFG-001–005 and RF-OPS-001 through RT-REC-002–005, RT-MSG-003/004, RT-CFG-001–004 and RT-OPS-006. Explicit waiver, batch registration and manual claim thresholds are new demo extensions. DEC-008 and DEC-012 remain unchanged. The production response terms in DEC-011 remain open.

Run the following checks from the repository root with the documented JDK, Node and Docker prerequisites.

```powershell
Push-Location backend
try { ./mvnw.cmd -B -ntp verify } finally { Pop-Location }
./scripts/verify-ui.ps1 -Phone
```

[RecoveryHttpIT](../backend/src/test/java/it/riabilapp/RecoveryHttpIT.java) exercises replays, races, tenant isolation, policy boundaries and transactional rollback on stale previews. The [browser checks](../frontend/tests/zz-operations.e2e.spec.ts) verify the operator workflow and a retained-volume restart. See [Aruba updates](VPS_UPDATES.md) for the separate release procedure.

### Local results on 31 December 2026

- Windows 11, PowerShell 7.7.0, Git 2.56.1, Temurin 25.0.5.1, Maven wrapper 3.3.4 with Maven 3.10.2, Node 26.13.1 and npm 11.20.0 with lockfile v3. Docker Engine 29.5.3 and Compose 5.1.4 ran PostgreSQL 18.7. No project dependency changes were needed.
- The module boundary test and 52 integration tests passed. The 24 recovery cases include competing claims, concurrent waiver and acceptance, replay after a lost response, blocked delivery after revocation, stale previews and cross-organization reads of each new table.
- The TypeScript application and test checks and Vite build passed. Chrome passed four component tests, 28 browser scenarios and two retained-volume restart checks. At 360 pixels the dashboard and contact queue fit the viewport.
- An isolated populated V14 database migrated to V15 and retained 16 group register entries. With two published versions, the older entitlement remained first and retained its original 30-minute window. A separate backup restored a flagged call, a prolonged period and a waiver. The restored app rejected a duplicate claim and kept the deadline empty on a verified unanswered call.
- The local Aruba updater test used the previous V14 image and a package built with `./scripts/update-vps.ps1 -Action Package -IncludeChanges`. It passed staged migration, backup and restore, repeat updates, rollback, protection against newer writes, simulated failures, recovery after interruption and schema verification. No remote services were contacted by the deployment test.
- All communications used synthetic recipients and the local simulator. These checks do not qualify a live communication provider or production identity management.
