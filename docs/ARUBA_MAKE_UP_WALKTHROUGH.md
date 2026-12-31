# Testing make-up sessions on Aruba

Open [demo.riabilapp.it](https://demo.riabilapp.it/), pass the usual access prompt and choose **Entra nello studio medico**. Use **Cambia profilo** if you are in the home-visit practice. On desktop and mobile, choose **Home** to return to the tiles.

The [printable V15 walkthrough](../output/pdf/RiabilApp-Aruba-Make-Up-Guide.pdf) covers center setup and five tests on Aruba. Use pages 1-6 for prolonged absences, the dashboard, explicit waivers, the telephone queue and interrupted calls. Pages 7-8 cover the optional FIFO and attendance checks. For the underlying rules, see [Center make-up operations](RECOVERY_OPERATIONS.md).

Give Anna the earlier notice time, make her temporarily ineligible, then check that she keeps her place in the first-in, first-out (FIFO) queue. You will also see why a seat stays empty when everyone reaches a limit.

> **Before changing the shared center**, agree on a quiet test period. Use synthetic data only. Publishing affects everyone in the center. Groups, subscriptions and history persist. Use an isolated demo if you need a completely disposable test. Leave the simulator clock alone.

## 1. Configure one center at a time

1. In **Posturale di gruppo → Recuperi e simulatore**, check **Ora dei recuperi** and **Coda FIFO**. The example assumes **tempo reale** and an empty queue. If other people have waiting entries, use a separate demo for the matching steps.
2. Open **Regole e comunicazioni → Regole**. Note the active **Versione** and settings. If they already match the example, go to section 2. Otherwise select **Copia in una nuova bozza** to preserve the other settings, or **Nuova bozza** for the first version.
3. Set **Decorrenza** to today at the center. Keep the existing seat cap and response settings if possible. For a first version, try **Limite di posti per seduta** 20 if a room supports it, **Minuti dalla consegna confermata** 30 and both evening fields blank. The example needs at least two seats.
4. Under **Frequenza per paziente nei recuperi**, enter these test values.

| Italian field | Value | Effect for each patient |
| --- | --- | --- |
| Sedute massime al giorno | 1 | At most one group session per day |
| Sedute massime a settimana | 2 | At most two group sessions from Monday to Sunday |
| Recuperi massimi a settimana | 1 | At most one make-up in that week |
| Escludi i giorni abituali del gruppo di origine | Checked | Exclude the original group's weekdays even after an absence |

5. Enter **Prova recuperi V14** in **Motivo della versione**. Click **Salva bozza** and review **Limiti per paziente**. Choose **Pubblica versione demo → Conferma pubblicazione**. Note the published version number. **Simula regole** checks capacity and response timing only.

**Publish before recording absences.** Each new entitlement keeps the version active when the absence is recorded. Only one version can take effect per date. If today's version differs, choose the next unused future date and wait until it takes effect. Never advance the shared clock to bypass this.

Repeat in each center's own session. The Aruba demo has one center and one home-visit practice. Each attendance limit accepts a positive whole number. Leave it blank to disable it.

## 2. Create two patients and a FIFO queue

### Choose the dates

Use **next calendar month**. Registration takes place in the preceding month. Start on its first Monday. Throughout this guide, **first Tuesday, Thursday and Friday** mean the days immediately after that Monday. The example uses January 2027 for a test run in December 2026. Shift all dates together for a later run.

| First Monday | Tuesday | Thursday | Friday | Following Tuesday |
| --- | --- | --- | --- | --- |
| 4 Jan | 5 Jan | 7 Jan | 8 Jan | 12 Jan |

### Prepare two groups

1. Open **Gestione quotidiana → Pazienti → Nuovo paziente**. Enter **Anna Prova V14** in **Nome e cognome**. Keep **Paziente attivo** checked. Leave availability and contact fields blank. Click **Salva paziente**. Repeat for **Bruno Prova V14**. Add a unique suffix to the patient and group names if needed.
2. Go to **Posturale di gruppo → Programmi e presenze**. Set **Mese di attività** to next month. Choose **Nuovo gruppo** for each row below. Select an available **Terapista** and **Stanza**, then set **Posti per seduta** to 2 and **Durata (minuti)** to 45. Use **Aggiungi orario** for extra days.

| Nome del gruppo | Orari settimanali | Enrollment |
| --- | --- | --- |
| Prova V14 ordinario | Lunedì and Giovedì at 14:00 | Anna and Bruno |
| Prova V14 recuperi | Lunedì, Martedì, Giovedì and Venerdì at 16:00 | Leave empty |

3. For each group, click **Salva programma → Genera sedute del mese**. If a date conflicts, create a group with a fresh name and resources free for the whole month. Keep the same days and times for the expected results below.
4. Select **Prova V14 ordinario** under **Gruppo**. For each patient, choose **Nuovo abbonamento**, select **Paziente**, set **Data di sottoscrizione** to the first of this month, then click **Conferma abbonamento → Iscrivi al gruppo**. Check **Iscrizione confermata** for both.

### Put Anna first by notice time

5. Select the first Monday at 14:00 under **Seduta**. In **Registro presenze**, choose **Comunica assenza** for Bruno first. Set **Comunicata il (ora del dispositivo)** to ten minutes ago. Leave optional dates blank and choose **Conferma comunicazione**. Repeat for Anna with a time twenty minutes ago. Both times must follow registration and be in the past.
6. Open **Recuperi e simulatore**. Under **Coda FIFO**, check that Anna comes before Bruno and that both show the published **Regole v** number. Write down their **Priorità** times. An older version means the new limits will not apply to that entry.

**Missing a control?** If **Nuovo abbonamento** is missing, verify the month and check that the patients are active. If **Seduta candidata** is missing, check that the host group has generated future sessions with free seats in the selected month.

## 3. Test availability and attendance limits

### Establish the baseline

In **Posturale di gruppo → Recuperi e simulatore**, check **Mese di attività** each time you return. Under **Seduta candidata**, select **Prova V14 recuperi** on the first Tuesday at **16:00**. Leave the test minutes blank for these versioned entries. Click **Simula abbinamento FIFO**.

**Anteprima FIFO** should show Anna as **Primo idoneo in FIFO** and Bruno as **Idoneo, preceduto in FIFO**. Neither patient gets a hold. If leaving this preview triggers **Modifiche non salvate**, choose **Esci senza salvare** to discard just the session selection.

### Change only Anna's weekly availability

Open **Gestione quotidiana → Pazienti**, search for Anna and choose **Apri → Fasce orarie per i recuperi**. Use **Aggiungi fascia** and set **Giorno**, **Tipo di fascia**, **Dalle** and **Alle**. After each row below, click **Salva paziente**, return to the same Tuesday session and repeat the preview.

| Change on Anna's record | Expected result for the 16:00 to 16:45 session |
| --- | --- |
| Add Martedì, Disponibile, 16:00 to 16:44 | Anna shows **Disponibile solo 16:00–16:44**. Bruno is first eligible. |
| Change Alle to 16:45 | Anna is first eligible again with her original priority. |
| Add Martedì, Indisponibile, 16:30 to 16:50 | Anna shows **Indisponibile 16:30–16:50**. The partial overlap puts Bruno first. |
| Click Rimuovi fascia 2, then Rimuovi fascia 1 | Anna is first eligible again. Leave both rows removed for the next checks. |

The entire session must fit inside one available window. Once a patient has an available window, unlisted weekdays are unavailable. A block overrides availability. A skipped patient keeps the same queue position.

### Compare the candidate sessions

Select each **Prova V14 recuperi** session at 16:00 and repeat **Simula abbinamento FIFO**. Check both patients. Counts include attended, scheduled and held group seats across this center before adding the candidate. Absences, canceled sessions and released seats are excluded.

| Candidate | Expected explanation |
| --- | --- |
| First Monday | **Giorno abituale del gruppo di origine**, even though both reported an absence. |
| First Tuesday | Both eligible. **Sedute del giorno 0/1**, **Sedute della settimana 1/2**, **Recuperi della settimana 0/1**. Thursday still counts. |
| Following Tuesday | **Limite settimanale raggiunto** and **2/2**. Both regular sessions count that week. |
| First Thursday | Both **Limite giornaliero raggiunto** and **Giorno abituale del gruppo di origine**. The 14:00 seat counts as **1/1**. |

## 4. Check the history and finish

### Record a decision without reserving a seat

1. Keep the first Thursday at 16:00 selected. Preview again. Proceed only if **everyone** is excluded and you control the test queue. **Cerca il primo diritto idoneo** checks the live queue again and can reserve a seat if anyone qualifies.
2. Click **Cerca il primo diritto idoneo** once. Expect **Nessun diritto compatibile per la seduta.** Both patients stay in the queue.
3. Open **Regole e comunicazioni → Regole → Storico degli abbinamenti**. Find the Thursday entries for Anna and Bruno. Verify both reasons, counts, priority, rule version and absence reference. Previews alone leave no history.

### Optional test that reserves a seat

> **This creates a persistent offer.** Use an isolated demo or a coordinated session where the center can keep the test offer. Skip this section for the simplest cleanup.

1. Return to the first Tuesday at 16:00. Preview and verify Anna is first eligible. Click **Cerca il primo diritto idoneo** once. Expect **Posto riservato. La proposta è nel simulatore.** Leave the proposal undelivered. History now shows **Primo diritto idoneo in FIFO** for Anna and **Precede un altro diritto idoneo** for Bruno.
2. In **Programmi e presenze**, select **Prova V14 ordinario** on the first Thursday at 14:00. Record another absence for Anna using **Comunica assenza → Conferma comunicazione** with the current time.
3. Preview the first Friday at 16:00. Anna's second entry shows **Limite settimanale di recuperi raggiunto** and **Recuperi della settimana 1/1**. Her Tuesday hold counts even before delivery. Bruno is first eligible.
4. To check a change after reservation, add the Tuesday **Indisponibile** block from 16:30 to 16:50 to Anna's record again. Save and look for **Impegni da verificare**. Remove the block and save again. The warning flags the conflict for review.

### Finish without disturbing other testers

- **Without an offer**, reopen the original Monday register. For each test absence, choose **Rettifica esito**. Check **Assente → Atteso** and that the preview says it will withdraw the entitlement. Enter **Fine prova V14** in **Motivo della rettifica** and choose **Conferma rettifica**. Verify the two entries have left the queue.
- **With an offer or conflict**, stop if the preview requires review. Coordinate with the center before changing the offer or opening a case. Never advance the shared clock for cleanup.
- **To restore the center's settings**, copy the prior version into a new draft and publish it for the next agreed unused date. If this was the first version, you can disable the test limits by clearing the three numbers and unchecking the weekday option in a new version. This still leaves a published policy in place. Existing entitlements keep their original settings.

Verified in Chrome with synthetic data on an isolated copy of the Aruba build `ba8c90c` (V14). The examples are test values. See [make-up rules](MAKE_UP_SESSIONS.md) and [versioning](RULES_AND_COMMUNICATIONS.md).
