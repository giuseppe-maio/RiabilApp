# RiabilApp · Piano di aggiornamento dell’interfaccia

**Stato** — Piano attuato nei sorgenti React della demo 0.11.0 a partire da `develop`, revisione `40d87da`. I rilievi sul codice di partenza descrivono quella revisione. Consulta [collaudo ed elementi ancora da verificare manualmente](VERIFICA_UI.md) per i risultati P0–P8.

**Obiettivo** — Aprendo lo studio o il centro, l’operatore entra direttamente nella settimana di lavoro. Riconosce organizzazione, periodo e filtri, vede quali azioni sono disponibili e, dopo ogni comando, può distinguere un esito confermato da un dato da verificare. Lo stesso percorso deve funzionare al computer e al telefono.

**Scelta tecnica** — Conservare la SPA React con componenti funzionali, TypeScript in modalità strict, Vite e CSS. Il backend Java continua a servire gli asset e a decidere permessi, disponibilità e risultati. Escludere migrazioni ad Angular, porting di librerie della CCE, Kendo, Bootstrap, Nx, store globali e un nuovo router per questo intervento. Nessun nuovo servizio, endpoint o schema dati è necessario per il perimetro proposto.

[Analisi del frontend](#cosa-esiste-e-dove-intervenire) · [Tema e layout](#aspetto-e-interazioni-comuni) · [Stati e risposte HTTP](#dati-attese-e-fallimenti) · [Collaudo](#matrice-minima-di-collaudo) · [Mappa delle 74 regole](#indice-di-applicazione-del-manuale)

## Ordine di lavoro

La prima consegna utilizzabile comprende **accesso, navigazione e Agenda**. È il punto in cui verificare densità, contrasto, tastiera, gestione degli errori e conservazione dei filtri prima di estendere il disegno alle altre aree.

| Fase | Dipende da | Consegna verificabile | Prova per procedere |
| --- | --- | --- | --- |
| [P0](#p0-riferimenti-e-prove-prima-della-modifica) | — | Riferimenti visivi e percorsi ripetibili sulla versione attuale | Due profili, dati sintetici e schermate confrontabili |
| [P1](#p1-tema-controlli-e-regole-condivise) | P0 | Tema, controlli, messaggi, conferme e protezione delle bozze | Stati e interazioni provati in isolamento |
| [P2](#p2-accesso-e-area-di-lavoro) | P1 | Scelta profilo, intestazione, menu, titolo e catalogo | Quattro aree nello studio, sei nel centro, settimana all’ingresso |
| [P3](#p3-agenda-come-primo-percorso-completo) | P2 | Agenda, prenotazione, visita e saldo | Casi A1–A3 e B1, più passaggio a Report |
| [P4](#p4-gestione-quotidiana) | P3 | Pazienti, risorse, disponibilità e riesame rettifiche | Cambio scheda protetto e conflitto fra due operatori |
| [P5](#p5-amministrazione-e-report) | P3 | Amministrazione e Report | Caso B5, parità di stampa, CSV e riepiloghi |
| [P6](#p6-posturale-presenze-e-annullamenti-del-centro) | P4 | Programmi, iscrizioni, registro, annullamento e rettifica | Casi B2 e B4, con verifica delle risorse in Agenda |
| [P7](#p7-recuperi-regole-e-comunicazioni) | P6 | Recuperi, simulatore, regole, permessi e risposte | Caso B3, rifiuto, mancata risposta e risposta assistita |
| [P8](#p8-verifica-passaggio-al-nuovo-tema-e-ripristino) | P5, P7 | Rimozione degli stili superati, regressione completa e guide | Prove della matrice di collaudo con evidenze per entrambi i profili |

P4 e P5 possono procedere separatamente dopo P3. Tenere insieme le modifiche a viste che condividono dati, per esempio i due usi del riepilogo economico. Preparare incrementi piccoli su `develop` o su `feature/*` da reintegrare in `develop` secondo [AGENTS.md](../AGENTS.md). Nessuna pubblicazione è prevista dal piano.

## Cosa esiste e dove intervenire

Rilievo statico dei [sorgenti](../frontend/src/) e del [contratto HTTP](../contracts/openapi.yaml). I conteggi riguardano il codice sorgente. Un pulsante generato per ogni cella conta una volta sola.

| Punto di partenza | Conseguenza per il lavoro |
| --- | --- |
| [main.tsx](../frontend/src/main.tsx) gestisce sessione, catalogo, due profili, sei viste in memoria e `AgendaSelection`. Oggi l’`h1` contiene il nome dell’organizzazione. | Tenere il contesto in alto, dare il titolo principale alla vista corrente e conservare la selezione fra Agenda e Report. Usare lo stesso criterio per mostrare e aprire una vista. |
| [style.css](../frontend/src/style.css) usa il verde, un titolo che cresce fino a 3,7 rem, uno spazio iniziale fino a 82 px e regole generiche per `section`, pulsanti e tabelle. Tutte le aree usano `.agenda`. | Separare grafica condivisa e calendario. Una modifica a `.agenda label` oggi può cambiare anche incassi o regole. Controllare anche `theme-color` in [index.html](../frontend/index.html). |
| 21 dichiarazioni di form, 104 di pulsanti e 11 chiamate a `fetch`. I form combinano `FormData`, valori iniziali e stato React. | Migrare un flusso alla volta. Conservare nomi dei campi, valori opzionali, vincoli e payload. Tenere i POST HTML di login/logout separati dai comandi JSON. |
| [useQueryData.ts](../frontend/src/useQueryData.ts) associa le risposte a URL e revisione. [useCommand.ts](../frontend/src/useCommand.ts) gestisce invio e ripetizione. Agenda mantiene una propria versione del comando. | Riutilizzare cancellazione, protezione dal doppio invio e chiavi. Rispettare le differenze fra letture, scritture versionate e simulazioni. |
| [WeekGrid.tsx](../frontend/src/WeekGrid.tsx) è già una tabella con intestazioni fisse, area scorrevole, «+» etichettato e «Sposta». [agendaData.ts](../frontend/src/agendaData.ts) alimenta anche il PDF. | Mantenere queste proprietà. Modificare la presentazione lasciando unica la costruzione della settimana. |
| [package.json](../frontend/package.json) espone `dev` e `build`. La [verifica automatica](../.github/workflows/demo.yml) esegue Maven e una prova della demo. | Aggiungere prove di comportamento nel browser. Lo script HTTP esistente non esercita focus, impaginazione o interazioni React. |

## Aspetto e interazioni comuni

### Tema visivo

Definire le variabili CSS in `frontend/src/styles/tokens.css`, importate una volta da `style.css`. Le pagine usano nomi legati alla funzione del colore. Tenere i valori letterali in un solo punto del tema web.

| Uso | Specifica iniziale | Criterio visivo |
| --- | --- | --- |
| Navigazione e azione primaria | `--accent` **#00AAEC**, passaggio del puntatore **#00A3E3**, testo e icone **#0B294C** | Contrasto teorico 5,54 a 1 e 5,12 a 1. Il bianco sull’accento arriva solo a 2,64 a 1. Aggiungere un bordo scuro dove serve per riconoscere il controllo. |
| Gerarchia | Titoli **#0B294C**, testo **#333333**, secondario **#555555**, schede di navigazione **#153F54** su bianco | Sfondo pagina bianco, barre e intestazioni **#F3F3F3**, selezione **#ECF3FC** accompagnata da bordo e indicazione di stato. |
| Campi e separatori | Contorno controlli **#808080**, separatore leggero **#EAEAEA** | Riservare il separatore alle divisioni decorative. Evidenziare il focus con contorno da almeno 2 px e distacco visibile anche sulle superfici scure. |
| Esiti | Successo **#5CB85C**, avviso **#F0AD4E**, informazione **#5BC0DE**, errore **#D9534F** come accenti | Aggiungere sempre parole o simboli leggibili. Per il pulsante distruttivo proporre **#B42318** con testo bianco, rapporto 6,57 a 1. Nessuna scala clinica. |
| Caratteri | Open Sans locale, ripiego Segoe UI e sans-serif. Corpo 1 rem, `h1` 1,8 rem, `h2` 1,6 rem, `h3` e `h4` 1 rem. Controlli compatti 0,875 rem. | Pesi normale e grassetto, numeri tabulari per ore e denaro. Lasciare andare a capo i nomi lunghi. Verificare che i campi restino comodi su telefono. |
| Spazio e forma | Scala 0,25 / 0,45 / 0,75 / 1 / 1,5 rem. Pannelli 0,4 rem di raggio, comandi 1,25 rem, campi brevi fino a 1,5 rem, dialoghi 10 px. | Bordi sobri, ombra leggera sui pannelli sollevati. Le celle del calendario restano compatte. Evitare riquadri annidati per ogni sezione. |

Obiettivi di verifica per il progetto — almeno **4,5 a 1** per testo normale e **3 a 1** per testo grande, icone funzionali, contorni necessari e focus. Misurare i colori effettivi anche in selezione, errore e passaggio del puntatore. I rapporti sopra sono calcoli sulla tavolozza, da ricontrollare nel browser.

**Asset.** Prima di includere Open Sans o Font Awesome Light verificare disponibilità e condizioni di distribuzione nella demo. Tenere file autorizzati e relative note in `src/assets/`, già compreso nella [build Docker](../infra/compose/Dockerfile). Evitare dipendenze da CDN. In mancanza degli asset usare i caratteri di sistema e un piccolo insieme di SVG locali a tratto coerente. Nessun pacchetto Pro presupposto. Il testo deve restare comprensibile anche senza icona.

**Vocabolario delle azioni.** Centralizzare i nomi in `Icon` e il loro impiego in `Button`. Nuovo → più, modifica → matita, salva → dischetto, cerca → lente, filtra → imbuto, stampa → stampante, chiudi → croce, annulla modifiche → freccia indietro, aggiorna → freccia circolare. Distinguere l’annullamento di una visita dalla chiusura del modulo. Riservare le sole icone alle azioni frequenti con poco spazio.

### Disposizione proposta

Esempio per il centro. I controlli fra parentesi quadre indicano funzioni già disponibili. La barra dei filtri attivi si vede solo quando serve.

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

Telefono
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

- Su desktop usare una barra alta almeno 64 px, una riga di titolo e azioni di riferimento 70 px e un contesto paziente solo nella scheda che lo richiede. Rendere persistente solo ciò che serve durante lo scorrimento. Calcolare gli spazi dalla dimensione effettiva delle fasce visibili. Nessuna sovrapposizione quando il testo va a capo.
- Conservare la larghezza utile per la settimana per stanza, oggi fino a 1480 px. Proporre fino a 1200 px per elenchi e riepiloghi e una misura più contenuta per le schede. Sotto lo spazio richiesto dai comandi, passare al menu compatto, poi a una sola colonna. Il menu contiene anche «Cambia profilo».
- A 360 e 390 px mantenere l’ingresso settimanale, la vista giornaliera a un tocco e le stesse operazioni. Il calendario mantiene lo scorrimento interno anche da tastiera. Nessuno scorrimento orizzontale dell’intera pagina o blocco per risoluzione. Puntare a bersagli di 44 px su touch e provare esplicitamente le celle più dense.

### Componenti e stato React

Creare sotto `frontend/src/` solo i componenti usati dalla fase corrente. Le cartelle seguenti sono proposte. Conservare i file di dominio dove si trovano finché l’estrazione non riduce una duplicazione concreta.

| Responsabilità | Intervento |
| --- | --- |
| `ui/Button.tsx`, `Icon.tsx`, `StatusLabel.tsx` | Un pulsante HTML con varianti primaria, secondaria, discreta e distruttiva, più dimensione compatta. `type="button"` salvo invio esplicito. Durante l’invio bloccare il secondo clic, mantenere la larghezza e indicare l’azione in corso. |
| `ui/PageHeader.tsx`, `FilterBar.tsx`, `ActiveFilters.tsx` | Un `h1` per vista con azione principale, filtri a vista e indicatori rimovibili. Ogni modulo decide parametri, opzioni e ordinamento. Riutilizzare le stesse funzioni per il riepilogo dei filtri e la richiesta. |
| `ui/Field.tsx`, `FormActions.tsx` | Etichetta associata, asterisco spiegato e `required`, indicazione di formato, errore collegato tramite `aria-describedby` e `aria-invalid`. Gruppi con `fieldset` e `legend`. In fondo «Annulla» e poi «Salva paziente», «Prenota» o un altro verbo preciso. |
| `ui/QueryState.tsx`, `Feedback.tsx`, `ConfirmDialog.tsx` | Un modello condiviso per attesa, vuoto, errore e conferma. Usare un dialogo modale nativo con titolo accessibile per passi brevi. Lasciare le schede complesse nella pagina. |
| `usePendingChanges.ts` e contesto limitato all’area di lavoro | Registrare quali moduli hanno modifiche o un invio in corso. Chiamare la stessa funzione prima di ogni transizione che li smonterebbe. Le bozze restano nello stato del componente proprietario. |
| `format.ts` e funzioni di dominio | Uniformare date civili `gg/mm/aaaa`, istanti `gg/mm/aaaa HH:mm`, secondi dove rilevanti per priorità e scadenze, euro con due decimali. Tenere separati dati ISO, valori degli input e testo visualizzato. |

**Moduli.** Mantenere i controlli nativi con `FormData` per i campi semplici e stato controllato per le dipendenze. Confrontare i dati normalizzati con lo stato iniziale, includendo campi condizionali, caselle e liste di orari. L’inizializzazione e il ritorno ai valori originali lasciano il modulo pulito. Mostrare perché un invio è indisponibile, validare anche all’invio e portare il focus al primo errore. Un errore del server lascia intatti i valori.

**Tre uscite da proteggere.** Intercettare prima del cambio di stato React la navigazione fra aree e il POST «Cambia profilo». Coprire anche cambi interni di paziente, periodo, scheda, filtri, aggiornamento dati e chiusura di dialoghi che scartano una bozza. Per uscita o ricarica del browser registrare `beforeunload` soltanto quando necessario, con avviso nativo dove disponibile. «Resta», X ed Esc conservano la bozza. «Esci senza salvare» applica la transizione una volta. Rimuovere la protezione dopo successo o scarto esplicito. Durante l’invio impedire che la navigazione interna perda l’esito.

**Azioni con conseguenze.** Nominare oggetto ed effetto. Per una seduta usare, ad esempio, «Annullare la seduta di lunedì alle 09:00? Libererai stanza e terapista. Verrà creata una seduta aggiuntiva da pianificare.» Azioni «Mantieni seduta» e «Annulla seduta». Se il modulo presenta già motivazione ed effetti, usarlo come conferma unica. Nessuna seconda domanda per un normale salvataggio.

**Lingua e tastiera.** Italiano, seconda persona singolare, maiuscola iniziale, verbi espliciti. Un link naviga, un pulsante esegue. Usare `aria-pressed` per i selettori e `aria-expanded` per menu e filtri espandibili. Ai pulsanti con sola icona dare `title` e `aria-label` equivalenti e contestuali, nascondendo l’icona decorativa alle tecnologie assistive. Spostare il focus sul titolo al cambio vista, tenerlo nel dialogo aperto e restituirlo all’origine alla chiusura. Se l’origine sparisce, puntare alla riga aggiornata o al titolo dell’elenco.

## Dati, attese e fallimenti

### Cosa deve vedere l’operatore

| Situazione | Comportamento atteso |
| --- | --- |
| Primo ingresso | Segnaposto locale delle dimensioni del contenuto e testo «Caricamento agenda…» con stato annunciato. Non mostrare per un istante liste vuote o funzioni del centro. |
| Aggiornamento | Indicare quale sezione è occupata con `aria-busy`. Tenere i risultati precedenti solo se appartengono allo stesso contesto, segnalandoli come non aggiornati. Evitare annunci ripetuti durante l’aggiornamento periodico. |
| Nessun record | «Nessun paziente registrato.» con «Nuovo paziente» quando disponibile. |
| Filtri senza corrispondenze | «Nessun paziente per i filtri attivi.» con «Azzera filtri». Conservare la griglia vuota prenotabile in Agenda. |
| Lettura fallita | «Impossibile caricare i pazienti.» con «Riprova» nella sezione interessata. Terminare l’indicatore di attesa. |
| Invio riuscito | Esito sintetico in `role="status"` e aggiornamento della vista con i dati riletti. Se la rilettura fallisce, distinguere il comando riuscito dal mancato aggiornamento. |
| Invio fallito o incerto | Errore contestuale persistente e annunciato una volta con `role="alert"`. Distinguere il rifiuto esplicito dalla risposta persa. Nessuna conferma locale o coda offline. |

### Collegamento al server

1. **Sessione e profilo.** `GET /api/v1/session` fornisce `subject` e `csrf`. `GET /api/v1/catalog` fornisce organizzazione, profilo, fuso e prestazioni. Il tipo locale `Catalog` va allineato al campo `timezone`. Il contratto attuale non espone l’elenco dei permessi dell’operatore. Derivare le sole differenze note fra profili, senza ricavare ruoli dal nome utente o dall’organico. Per future differenze tra operatori dello stesso profilo occorrerà un contratto dedicato e la definizione di DEC-001.
2. **Accessi.** Nascondere le voci escluse dal profilo e omettere le relative richieste. Se un’azione ammessa è momentaneamente indisponibile, mantenerla disabilitata e spiegarne il motivo. Per un’attività conclusa mostrare il suo esito. Verificare sempre i permessi reali in [WebSecurity.java](../backend/src/main/java/it/riabilapp/identity/internal/WebSecurity.java). Nessun selettore client dell’organizzazione.
3. **Letture.** Estendere `useQueryData` con stato esplicito, codice HTTP e azione di rilettura. Conservare `AbortController`, `cache: "no-store"` e chiave per URL e revisione. Ignorare risposte superate da cambio paziente, periodo, scheda o sessione. Trattare una richiesta sospesa perché manca una selezione come stato iniziale distinto dal caricamento. Evitare dati di pazienti, permessi, bozze o token in memoria persistente del browser.
4. **Scritture.** Condividere l’interpretazione della risposta HTTP fra `useCommand` e `AppointmentForm`. Separare gli adattatori finché i test non dimostrano l’equivalenza. Preservare `X-CSRF-TOKEN`, `Idempotency-Key` per i comandi che la richiedono e `If-Match` con la versione fra virgolette per le operazioni su una visita esistente, saldo incluso. Per anagrafiche, permessi e operazioni economiche mantenere `version` nel corpo dove previsto. Per le rettifiche del registro mantenere il token di anteprima.
5. **Ripetizione.** Disabilitare subito il comando e mantenere il blocco sincrono tramite riferimento React. Alla ripetizione della stessa richiesta incerta riusare chiave, percorso, versione e corpo originali. Se cambia il contenuto, chiedere prima di verificare l’esito precedente e usare una nuova chiave per il nuovo comando. Non rilanciare automaticamente una scrittura. Conservare il percorso separato per la simulazione di regole, che legge un risultato tramite POST.

| Risposta | Reazione dell’interfaccia |
| --- | --- |
| 400 | Mostrare il motivo leggibile disponibile, collegandolo a un campo solo se identificabile. Per validazioni locali evidenziare i campi prima del POST. |
| 401 | Bloccare le azioni sui dati protetti, rimuoverli dalla vista e richiedere un nuovo accesso. Nessun reinvio al cambio di identità. |
| 403 | Accesso negato o possibile CSRF non valido. Indicare il problema locale senza disconnettere automaticamente. Se necessario ricontrollare la sessione prima di consentire un nuovo tentativo. |
| 404 | Segnalare che l’elemento non è disponibile e offrire il ritorno all’elenco senza rivelare dati di un’altra organizzazione. |
| 409 | Mostrare il conflitto, per esempio «Macchinario già impegnato», e offrire correzione o rilettura. Anche una versione superata può produrre 409 nelle schede quotidiane ed economiche. |
| 412 o 428 | Rileggere la versione corrente prima di un nuovo invio. Conservare quanto digitato per confronto finché la sessione è valida. Una precondizione mancante va anche segnalata come difetto del client. |
| Errore di rete, 5xx o risposta inattesa | Proporre la rilettura, distinguere «Esito da verificare» da «Operazione rifiutata» e non esporre eccezioni tecniche. |

Trattare questi casi secondo il singolo endpoint. La convenzione 422 proposta nell’analisi tecnica non è un prerequisito del contratto corrente.

## Lavoro per incremento

I riferimenti RF e RT indicano cosa preservare e collaudare. I collegamenti ufficiali restano quelli di [copertura.json](cataloghi/copertura.json). Le attività del piano non cambiano la classificazione dei requisiti.

### P0 Riferimenti e prove prima della modifica

- Preparare una prova isolata con [avvia-prova.ps1](../scripts/avvia-prova.ps1). Annotare URL, commit, versioni, `SettimanaAgenda`, `GiornoVisite` e `MesePosturale`. Usare i casi [A1–A3 dello studio](piloti/STUDIO.md) e [B1–B5 del centro](piloti/CENTRO.md). Le date provengono dallo scenario. Trattare orari, posti e importi come dati di collaudo. Nessun esempio chiude una decisione dei piloti.
- Acquisire accesso, settimana per profilo, giornata, modulo in conflitto, scheda paziente, registro, proposta, regole e riepilogo. Registrare ordine di tabulazione, azioni, filtri, contenuto stampato e richieste essenziali. Separare difetti preesistenti e regressioni.
- Introdurre prove browser ripetibili in `frontend/tests/` con dati e sessioni separati. Valutare come dipendenze di solo sviluppo Playwright per i percorsi browser, Vitest e Testing Library per i componenti che richiedono prove isolate. Verificare prima compatibilità e versioni sulle fonti ufficiali, fissarle nel lockfile e aggiungere script dedicati. Usare configurazioni di test distinte dalla compilazione dell’app.
- **Uscita** — Ripetere due volte selezione profilo → settimana → giornata → Report. Una prova deve fallire se si perde il filtro stanza o se un modulo del centro appare nello studio.
- **Riferimenti** — RF-DEMO-001, RF-DEMO-002, RF-DEMO-005, RF-OPS-003, RT-ARC-003, RT-TST-003, RT-TST-004.

### P1 Tema, controlli e regole condivise

- Introdurre prima i token, poi i [componenti React](#componenti-e-stato-react) e la [gestione degli esiti](#dati-attese-e-fallimenti). Separare in `styles/` base, controlli, disposizione delle pagine e stampa. Lasciare le regole del calendario in un foglio specifico. Migrare gli stili globali per ultimi.
- Limitare temporaneamente i selettori precedenti alle aree ancora da migrare. Evitare che `.agenda .secondary`, `.booking-form` o `.money-position` prevalgano sui nuovi controlli nei moduli già convertiti. Mantenere un solo punto d’ingresso CSS e verificare l’ordine di importazione.
- Provare i componenti con esempi di prenotazione, revoca e rettifica economica, includendo campi condizionali e risposte ritardate. Nessuna pagina dimostrativa permanente.
- **Uscita** — Test di focus, Esc, annullamento, doppio clic, errori, tre uscite con bozza e contrasto. Nessuna variazione accidentale sulle viste ancora da migrare.
- **Riferimenti** — RF-OPS-003, RF-OPS-004, RF-AGE-003, RF-PAG-004, RT-ARC-003, RT-API-002, RT-API-003, RT-OPS-006.

### P2 Accesso e area di lavoro

- In [main.tsx](../frontend/src/main.tsx) separare `ProfileSelection`, `Workspace` e intestazione. Mantenere le due schede di ingresso, affiancate o impilate, il nome RiabilApp, l’indicazione demo, la versione e le azioni «Entra nello studio» e «Entra nel centro». Testare anche `?accesso=fallito`.
- Definire in `navigation.ts` un registro tipizzato con identificativo, titolo, icona e profili ammessi. Generare barra desktop e menu compatto dalle stesse voci. Convalidare la vista richiesta anche prima del rendering. Portare il focus al titolo quando la vista cambia.
- Conservare Agenda, Report, Gestione quotidiana e Amministrazione per entrambi. Aggiungere Posturale di gruppo e Regole e comunicazioni solo per il centro. Mantenere visibili organizzazione e profilo, spostare organico e catalogo prestazioni in un riepilogo espandibile raggiungibile da ogni area. Nessuna dashboard intermedia.
- Conservare `AgendaSelection` in `Workspace`. Al cambio di profilo azzerare selezioni, dati, messaggi, timer e anteprime. Rispettare login e logout HTML con `_csrf`. Includere il modulo di logout nella protezione delle bozze anche se resta fuori da `Workspace`.
- **Uscita** — Navigare tutte le aree da tastiera, passare da centro a studio e tornare. Verificare che non restino nomi, filtri o azioni dell’altra organizzazione e che lo studio non interroghi le API dei gruppi.
- **Riferimenti** — RF-ORG-001, RF-ORG-002, RF-ORG-003, RF-PRE-001, RT-DAT-006, RT-SEC-002, RT-SEC-004.

### P3 Agenda come primo percorso completo

- In [Agenda.tsx](../frontend/src/Agenda.tsx) separare barra dei comandi, filtri, lista giornaliera e `AppointmentForm`. Conservare gli stati `book`, `reschedule`, `cancel`, `performance`, `payment`. Estrarre i filtri comuni ad Agenda e settimana di Report riutilizzando [RoomFilter.tsx](../frontend/src/RoomFilter.tsx).
- Preservare `preferPopulatedWeek` al primo ingresso, settimana lunedì–venerdì, accesso a sabato e domenica dalla giornaliera e filtri combinabili per terapista e stanza. Rimuovere un filtro senza modificare gli altri. «Stampe PDF» trasferisce la settimana effettivamente aperta.
- In `WeekGrid` mantenere intestazioni giorno/stanza, ore fisse, occupazione fino all’ora di fine, celle «Senza stanza», risorse inattive con storico, visite, gruppi e annullamenti. Distinguere gli stati anche in scala di grigi. Evitare che la colonna dell’ora o la barra di pagina coprano il focus. Offrire un collegamento per saltare la griglia.
- «+» propone giorno, ora e stanza della cella. Trascinamento e «Sposta» aprono lo stesso modulo con minuti modificabili e motivo. Nessuna modifica fino alla conferma. Mantenere il domicilio nello studio, mostrare stanza e macchina solo se richieste. Dopo il salvataggio ritornare alla selezione utile, segnalando la stanza di destinazione se è fuori filtro.
- Nella giornaliera raggruppare orario, paziente, luogo, stato e azioni. Separare durata effettiva, importo dovuto e incasso. Conservare la possibilità di saldare il solo residuo. In caso di conflitto mantenere il modulo e la prenotazione originaria.
- **Uscita** — Superare A1, A2, A3 e B1. Un invio ripetuto ha un solo effetto. Confrontare settimana e stampa dopo spostamento, filtro stanza, cambio anno e fuso del browser diverso. Verificare lo stesso spostamento senza trascinare. Per A1 usare il caso sintetico con fine alle 10:00, conflitto alle 10:20 e successo alle 10:30. Il margine di prova non chiude DEC-003.
- **Riferimenti** — [Agenda](AGENDA.md), RF-AGE-001, RF-AGE-003, RF-AGE-004, RF-AGE-005, RF-AGE-006, RF-AGE-007, RF-RIS-003, RF-PRE-003, RF-PAG-002, RT-SCH-002, RT-SCH-004, RT-SCH-006, RT-SCH-007, RT-PAY-001, RT-PAY-002.

### P4 Gestione quotidiana

- In [Daily.tsx](../frontend/src/Daily.tsx) trasformare il selettore in elenco ricercabile con nome, stato, identificatore breve per omonimi e pulsante «Apri». Desktop con elenco e scheda affiancati, telefono con elenco e dettaglio successivi. «Torna all’elenco» conserva ricerca, inclusione inattivi, posizione e focus.
- Evitare che una ricerca che esclude il paziente aperto attivi silenziosamente la prima scheda trovata. Separare creazione, selezione e modifica. Mostrare una sola intestazione con nome e stato dell’anagrafica salvata. Rendere esplicita la presenza di impegni da verificare.
- Riutilizzare [Availability.tsx](../frontend/src/Availability.tsx) anche nei recuperi. Mantenere separati prima disponibilità, intervallo di indisponibilità e rispettive qualifiche. Una stima resta visibile come tale, un valore omesso resta assente.
- Per le risorse distinguere terapista, stanza e macchina. La creazione di stanze e macchine rimane del centro. Affiancare orari, capienza pertinente, intervalli e ricadute sulle prenotazioni. Chiedere conferma per «Revoca intervallo».
- Separare la lettura di `/daily` da `/attendance-corrections` per evitare che un errore delle rettifiche blocchi le anagrafiche. Riutilizzare [Corrections.tsx](../frontend/src/Corrections.tsx) per pratiche da riesaminare, esito mantenuto e storico.
- **Uscita** — Provare omonimi, inattivi, recapito condiviso e risorsa indisponibile. Due schede concorrenti non si sovrascrivono. L’operatore può restare sulla bozza dopo un cambio involontario di filtro. Nessuna rettifica del registro nello studio.
- **Riferimenti** — [Gestione quotidiana](GESTIONE_QUOTIDIANA.md), RF-PAZ-001, RF-PAZ-002, RF-PAZ-003, RF-PAZ-004, RF-PAZ-005, RF-RIS-001, RF-RIS-002, RF-REC-015, RT-DAT-003, RT-DAT-004, RT-DAT-005, RT-DAT-007, RT-REC-008. DEC-009 e DEC-010 restano da completare.

### P5 Amministrazione e Report

- In [Administration.tsx](../frontend/src/Administration.tsx) e [FinancialOverview.tsx](../frontend/src/reporting/FinancialOverview.tsx) mantenere un unico riepilogo. In alto periodo e paziente, poi i tre totali distinti, quindi posizioni, singoli incassi e storico. Allineare gli importi e distinguere «Dovuto da definire» dallo zero. In Report omettere le azioni di scrittura.
- Tenere `MoneyForm` accanto alla posizione selezionata. Prima che un filtro o «Aggiorna» chiuda il modulo, applicare la protezione delle bozze. Per rettificare, mostrare valore precedente, nuovo importo e motivo. Conservare la differenza tra data di competenza, data dell’incasso e residuo corrente.
- In [Reports.tsx](../frontend/src/reporting/Reports.tsx) mantenere quattro scelte. Per la settimana mostrare filtri e conteggi. Per i due facsimili mostrare il paziente selezionato e il riepilogo dei recapiti, oppure la scelta esplicita del modello vuoto. Al cambio paziente nascondere subito i dettagli precedenti e disabilitare stampa e download fino alla nuova risposta.
- Conservare `PdfActions`, caricamento differito di [agendaPdf.ts](../frontend/src/reporting/agendaPdf.ts) e apertura della scheda di stampa durante il gesto dell’utente. Se bloccata, proporre «Scarica PDF». Usare l’anteprima di stampa esistente. Una visualizzazione PDF incorporata richiederebbe una valutazione separata.
- Aggiornare le regole `@media print` insieme alla struttura di pagina. I selettori attuali dipendono da `main > …` e `.financial-overview`. Escludere menu, dialoghi, catalogo e comandi senza nascondere il riepilogo. Conservare i modelli PDF e il formato CSV di [financialReport.ts](../frontend/src/reporting/financialReport.ts). La tavolozza dello schermo non deve alterare per effetto collaterale la resa dei documenti.
- **Uscita** — A2 e B5 con acconto e saldo, cambio mese e rettifica. CSV identici a parità di dati e filtri nelle due aree. PDF settimanale con salti pagina per stanza, facsimili A4 corretti anche con dati mancanti e prova di stampa economica da entrambe le viste.
- **Riferimenti** — [Amministrazione](AMMINISTRAZIONE.md), [Report](REPORT.md), RF-ORG-004, RF-PAG-001, RF-PAG-002, RF-PAG-003, RF-PAG-004, RF-REP-001, RF-REP-004, RT-PAY-001, RT-PAY-002, RT-PAY-003, RT-REP-001, RT-REP-003. Restano aperte DEC-006, DEC-019 e DEC-020.

### P6 Posturale, presenze e annullamenti del centro

- In [Groups.tsx](../frontend/src/Groups.tsx) mantenere le due sezioni «Programmi e presenze» e «Recuperi e simulatore». Ordinare la prima per mese, gruppo, orari e capienza, abbonamenti, sedute e registro. Rendere esplicita la differenza fra sottoscrizione e iscrizione. Gli orari ripetibili hanno etichette con numero di riga e comandi di aggiunta e rimozione raggiungibili da tastiera.
- Nel registro usare colonne per partecipante, tipo di posto, esito e azioni. Su telefono impilare i valori con etichette. Tenere separati «Segna assente», «Comunica assenza» e «Annulla seduta del centro». Distinguere il posto riservato da una prenotazione confermata. Mostrare il motivo quando il registro non è ancora aperto.
- Estrarre `CorrectionForm` come passaggio di revisione condiviso con P4. Mostrare prima e dopo, proposte e conflitti, quindi motivo ed esito del comando. Se l’anteprima è superata, richiederne una nuova. Differenziare «Rettifica applicata», «Da verificare» ed «Esito originario confermato».
- Per l’annullamento mostrare gruppo, giorno, orario, risorse e conseguenze prima dell’invio. Dopo la conferma mostrare il registro originario con attesi, assenti già dichiarati e ospiti, più il collegamento alla seduta aggiuntiva «Da pianificare». Lasciare la successiva pianificazione e l’attribuzione dei benefici fuori da questa modifica.
- **Uscita** — B2 e B4, rigenerazione dello stesso mese, posto conteso e riesame di una rettifica. L’assenza del singolo libera il suo posto. L’annullamento del centro libera anche stanza e terapista e crea una sola aggiuntiva, senza diritti personali generalizzati.
- **Riferimenti** — [Gruppi](GRUPPI.md), [Annullamenti](ANNULLAMENTI.md), RF-GRP-001, RF-GRP-002, RF-GRP-005, RF-GRP-006, RF-GRP-008, RF-ABB-002, RF-ABB-004, RF-ANN-001, RF-ANN-002, RF-ANN-004, RF-REC-015, RT-GRP-001, RT-GRP-003, RT-GRP-004, RT-ANN-001, RT-ANN-003, RT-REC-008. DEC-014 e DEC-015 restano parzialmente definite.

### P7 Recuperi, regole e comunicazioni

Dividere la fase in tre modifiche verificabili sullo stesso scenario.

1. **Coda e proposte** in [Recoveries.tsx](../frontend/src/Recoveries.tsx). Presentare coda ordinata come restituita dal server, seduta candidata, anteprima FIFO, proposta e storico. Separare le azioni di simulazione dai comandi che riservano posti. Mostrare origine, priorità, disponibilità e sua qualità, versione, tentativo se esiste, consegna, termine e motivo finale. Non esporre come definitivo l’esito di un’anteprima. Invalidare l’anteprima al cambio di seduta e ignorare risposte tardive della selezione precedente.
2. **Versioni** in [PolicyPane.tsx](../frontend/src/PolicyPane.tsx). Mantenere distinte bozza, copia, simulazione e pubblicazione. Far precedere «Pubblica versione demo» da riepilogo di versione, decorrenza e conseguenze. Mostrare il limite che ha determinato il termine simulato. Preservare i valori espliciti del caso di prova e la possibilità di abbandonare una bozza senza pubblicarla.
3. **Contatti e risposte** in [RulesDesk.tsx](../frontend/src/RulesDesk.tsx). Separare lo stato del permesso per canale, lo storico e le risposte da verificare. Evidenziare destinatario, riferimento, consegna, ricezione e motivazione dell’associazione o archiviazione. Tenere separati «Messaggio simulato» e «Telefono assistito». Per una revoca confermare canale e destinatario. Non dedurre il permesso dal numero presente nell’anagrafica.

**Aggiornamento periodico.** Conservare il ciclo corrente dei recuperi ogni quattro secondi con annullamento allo smontaggio. Non spostare il focus, azzerare un campo modificato o annunciare tutto l’elenco a ogni lettura. Se un aggiornamento rende la proposta non più utilizzabile, mostrare il nuovo stato e impedire la conferma obsoleta. Segnalare che l’orologio di prova riguarda l’intero centro. Usare il fuso restituito dai dati o dal catalogo per gli istanti dell’organizzazione. Mantenere espliciti gli input che oggi specificano l’ora del dispositivo.

| Evento | Risultato da mostrare e verificare |
| --- | --- |
| Primo recupero prenotato mancato | Stesso diritto, nuova priorità FIFO dal rientro, un solo ultimo tentativo. Ripetere l’evento non sposta nuovamente la priorità. **DEC-008 confermata.** |
| Rifiuto valido | Proposta chiusa, nuova ricerca sullo stesso diritto a priorità invariata. Senza alternative resta in attesa. Nessuna assenza né tentativo consumato. **DEC-012 confermata.** |
| Silenzio | Prima del termine applicabile la proposta resta invariata. Alla scadenza qualificata senza risposta decadono proposta e diritto. **DEC-011 aperta** per durata, decorrenza, finestra e condizioni di consegna. Nessun valore implicito approvato. |
| Consegna fallita o incerta | Rendere distinti `FAILED` e `UNKNOWN`. Un guasto non prova il silenzio. Una risposta ricevuta in tempo ed elaborata dopo conserva l’esito assegnato dal server. |
| Diritto concluso | Mostrare separatamente «Mancata risposta» (`NO_RESPONSE`), «Ultimo recupero mancato» (`LAST_RECOVERY_MISSED`), «Fine abbonamento» (`SUBSCRIPTION_END`) e recupero svolto. |

- **Uscita** — B3 da desktop e telefono. Aggiungere consegna incerta, risposta ambigua su recapito condiviso, contatto telefonico assistito, rifiuto con e senza alternativa, doppia ricezione e scadenza. La simulazione non occupa posti. La pubblicazione demo si prova su un’istanza isolata.
- **Riferimenti** — [Recuperi](RECUPERI.md), [Regole e comunicazioni](REGOLE_COMUNICAZIONI.md), RF-REC-004, RF-REC-006, RF-REC-007, RF-REC-013, RF-REC-014, RF-COM-002, RF-COM-003, RF-COM-004, RF-COM-005, RF-COM-006, RF-CFG-002, RF-CFG-003, RF-CFG-004, RT-REC-003, RT-REC-004, RT-REC-005, RT-MSG-003, RT-MSG-004, RT-CFG-002, RT-CFG-003, RT-CFG-004. Restano da concordare anche DEC-013 e DEC-016.

## P8 Verifica, passaggio al nuovo tema e ripristino

### Matrice minima di collaudo

Eseguire le prove della singola area a ogni incremento. Ripetere l’intero percorso prima di eliminare le regole CSS precedenti. Usare solo dati sintetici.

| Prova | Condizione di superamento |
| --- | --- |
| Dimensioni e accessibilità | A 360, 390, 768, 1280 e 1440 px, con nomi lunghi e prova di zoom al 200%, nessuna azione irraggiungibile o coperta. Verificare anche senza mouse, con lettore di schermo e senza colore. |
| Navigazione | Il titolo identifica l’area. Il focus rimane visibile. Esc annulla, non invia. «Sposta» completa lo stesso percorso del trascinamento. Nessun filtro viene perso fra Agenda e Report. |
| Rete e sessione | Provare lettura lenta, risultato vuoto, filtro senza esito, errore, ritorno della rete, 401, 403, 409 e 412. Nessun dato vecchio attribuito a una nuova selezione. Nessuna disconnessione automatica per un semplice diniego. |
| Persistenza | Dopo ogni operazione rileggere tramite API, ricaricare il browser e verificare il dato. Su istanza di prova riavviare l’app conservando il volume e ripetere la lettura di agenda, saldo e diritto. |
| Concorrenza | Con due sessioni della stessa organizzazione contendere l’ultima macchina e l’ultimo posto. Un vincitore, un conflitto comprensibile, nessuna risorsa residua per chi perde. Ripetere lo stesso comando dopo una risposta persa e contare un solo effetto. |
| Isolamento | Da sessioni separate dello studio e del centro verificare le letture e i comandi vietati previsti dai test HTTP, poi i dati visibili, i PDF e i CSV. Nessuna informazione dell’altra organizzazione anche al cambio profilo. |
| Artefatti | Confrontare contenuto, intestazioni, paginazione e filtri delle stampe. PDF caricato su richiesta, export CSV invariato, schermata economica senza navigazione in stampa. |
| Piloti | Ripetere A1–A3 e B1–B5. Registrare esito, tempi, errori, passaggi manuali e assistenza. Le soglie dei piloti restano da concordare in DEC-022. |

Le prove React verificano il comportamento percepito. Per persistenza, competizione e isolamento eseguire anche le suite esistenti su PostgreSQL con Testcontainers, in particolare `AgendaHttpIT`, `AgendaDemoWeekIT`, `DailyHttpIT`, `GroupHttpIT`, `RecoveryHttpIT`, `AdministrationHttpIT` e `OrganizationIsolationIT`. Confrontare i casi con RT-TST-001, RT-TST-002 e RT-TST-003. Registrare le lacune e aggiungere i test mirati mancanti senza attribuire alla UI il controllo delle transazioni. Per il confronto con i piloti usare RF-DEMO-006 e RT-DEM-002.

### Come eseguire le verifiche durante l’implementazione

**Prerequisiti.** Il progetto fissa React e React DOM 19.3.1, TypeScript 7.0.2, Vite 8.3.8, pdfmake 0.3.15, Node 26.13.1 e npm 11.20.0 in [package.json](../frontend/package.json), [.node-version](../frontend/.node-version) e [package-lock.json](../frontend/package-lock.json) v3. Per Maven nativo servono Temurin 25 e il [wrapper 3.3.4 con Maven 3.10.2](../backend/.mvn/wrapper/maven-wrapper.properties). Prima della build verificare versioni e compatibilità sulle fonti ufficiali e registrare gli eventuali scostamenti rispetto a [AMBIENTE.md](AMBIENTE.md).

Rilievo durante la stesura, su Windows 10.0.26300 e PowerShell 7.7.0 con Git 2.56.1.windows.2 — il PATH attivo restituisce Node 26.12.1, npm 11.11.0, Java 8u513 e `javac` 17.0.17. Docker CLI 29.5.3 e Compose 5.1.4 sono presenti, il motore Linux non risponde a `docker info`. Per le prove native selezionare le versioni di progetto nella sessione. Per la demo Compose e i test Testcontainers occorre un motore funzionante. La build in container usa la propria toolchain.

Eseguire i comandi seguenti dalla radice del progetto con i prerequisiti attivi. Fermarsi in caso di errore prima di passare al blocco successivo. Per la prova browser utilizzare l’URL restituito dallo script. Il proxy Vite locale punta invece alla porta 18080, da riservare con `-Porta 18080` solo se si usa il server di sviluppo e la porta è libera.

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

$prova = .\scripts\avvia-prova.ps1
$prova.URL
$prova.Scenari
.\scripts\verifica-demo.ps1 -BaseUrl $prova.URL -SettimanaAgenda $prova.Scenari.SettimanaAgenda
```

Il comando `./scripts/verifica-ui.ps1` orchestra `test:ui`, l’avvio di una prova, `test:e2e` e la rilettura dopo il riavvio. Per prerequisiti, URL, variabili, risultati e ripristino consulta il [resoconto delle verifiche](VERIFICA_UI.md).

### Criterio di completamento

- [x] Ogni incremento indica aree modificate, RF/RT interessati, prova eseguita, esito e limiti. Distinguere comportamento osservato, comportamento previsto e decisioni aperte.
- [x] Il confronto prima/dopo mostra che entrambi i profili completano i rispettivi percorsi. Nessuna nuova dipendenza di produzione è stata introdotta senza motivazione.
- [x] Eliminati i selettori condivisi impropriamente e le varianti duplicate dopo la prova dell’ultima area. Mantenute le regole specifiche per stampa e calendario.
- [x] Aggiornati [README](../README.md), guida del modulo, [demo locale](DEMO_LOCALE.md) e schede dei piloti per i soli cambi di percorso o testo. Nessuna modifica retroattiva alle analisi v1.2.
- [x] Documentato il ripristino dalla revisione di partenza senza ripristinare il database. Il ripristino grafico non annulla i comandi già registrati.

Se si perde un comando su telefono, si confondono organizzazioni, si duplica una scrittura o si alterano importi o stampe, fermare l’estensione alla fase successiva e ripristinare l’ultimo incremento funzionante finché la regressione non è corretta.

## Indice di applicazione del manuale

Il manuale presenta 12 regole documentate, 18 consuetudini osservate e 44 proposte. La classificazione descrive la fonte. La tabella indica la scelta proposta per RiabilApp, indipendentemente dallo stato della regola originale. Gli intervalli sono inclusivi. I riferimenti numerici permettono la verifica con la copia personale, che resta fuori dal materiale da distribuire.

| Regole | Scelta per RiabilApp | Fase |
| --- | --- | --- |
| R-2.01–R-2.02 | Adottare variabili e accento, correggere il contrasto delle coppie di colori. | P1 |
| R-2.03 | Escludere le scale cliniche. Gli stati operativi hanno un vocabolario proprio. | P1 |
| R-2.04–R-2.05 | Adattare fasce e tema a variabili CSS globali e altezze effettive. | P1–P2 |
| R-2.06–R-2.10 | Adattare stile leggero, nomi simbolici e dizionario di icone agli asset distribuibili. | P1 |
| R-2.11–R-2.14 | Adattare la priorità al riuso con HTML e componenti React. Una famiglia di pulsanti con varianti anche in Amministrazione. | P1 |
| R-3.01–R-3.03 | Adattare la navigazione a un registro tipizzato locale e ai profili restituiti dal server. Conservare l’accesso diretto alla settimana. | P2 |
| R-3.04–R-3.06 | Adattare il contesto alla scheda anagrafica, con una sola intestazione e azioni pertinenti. Nessuna cartella clinica aggiuntiva. | P4 |
| R-3.07–R-3.08 | Escludere le modalità di incorporamento in applicazioni esterne. | Fuori perimetro |
| R-4.01–R-4.02 | Adattare elenchi e criteri di ricerca con composizione React e funzioni di dominio. | P3–P5 |
| R-4.03 | Escludere il catalogo di filtri per una dashboard configurabile. | Fuori perimetro |
| R-4.04–R-4.08 | Adottare filtri condivisi, titolo, stati locali e scorrimento controllato. Separare le viste dalle parti riutilizzabili. | P1–P4 |
| R-4.09–R-4.11 | Adattare le tabelle con azioni di riga e schede complesse selezionate in memoria. Evitare URL con dati personali. | P4–P6 |
| R-4.12–R-4.15 | Adattare moduli, campi obbligatori, validazione e comandi di fondo con React e HTML. Tenere separata la produzione dei documenti. | P1–P7 |
| R-4.16 | Escludere lo stile per un motore di documenti clinici dinamici assente dal prodotto. | Fuori perimetro |
| R-4.17–R-4.20 | Adattare dialoghi brevi e conferme a un componente comune. Usare il dettaglio affiancato per le schede e impilato su telefono. | P1, P4–P7 |
| R-4.21–R-4.22 | Adattare elenco e controllo dei documenti al riepilogo pre-stampa e al generatore PDF esistente. | P5 |
| R-4.23 | Escludere PIN e firma digitale. I facsimili restano cartacei. | Fuori perimetro |
| R-4.24–R-4.25 | Adattare registro, titolo e documentazione alle aree esistenti. In RiabilApp Amministrazione riguarda i movimenti economici. | P2, P5, P8 |
| R-4.26 | Escludere una seconda home amministrativa. | Fuori perimetro |
| R-5.01–R-5.03 | Adottare indicatori locali e messaggi distinti per elenco vuoto e ricerca senza risultati. | P1–P7 |
| R-5.04–R-5.06 | Adattare notifiche, errori e diniego al contratto HTTP della demo. | P1–P7 |
| R-5.07–R-5.10 | Adottare conferma esplicita, tre protezioni della bozza, distinzione fra permesso e indisponibilità temporanea. | P1–P7 |
| R-5.11–R-5.15 | Adottare italiano diretto, verbi e formati coerenti per data e ora. | P1–P7 |
| R-5.16–R-5.18 | Adottare semantica nativa, focus, etichette e segnali testuali. Correggere il contrasto anche nei componenti comuni. | P1–P8 |
| R-6.01–R-6.04 | Adattare la separazione dei moduli alle cartelle di `frontend/src`, con esportazioni limitate alle parti condivise. | P1–P7 |
| R-6.05–R-6.06 | Adattare le verifiche di accesso e lo stato locale ai contratti esistenti e agli hook. | P1–P2 |
| R-6.07–R-6.08 | Adattare i controlli a TypeScript strict e prove di comportamento. Verificare anche errori e avvisi React inattesi. | P0, P8 |

**Base di progetto** — [Contesto](CONTESTO.md) · [Analisi funzionale](analisi/01_Analisi_funzionale_v1.2.txt) · [Analisi tecnica](analisi/02_Analisi_tecnica_v1.2.txt) · [Matrice](analisi/03_Matrice_requisiti_v1.2.txt) · [Catalogo funzionale](cataloghi/funzionale.json) · [Catalogo tecnico](cataloghi/tecnico.json). Nelle copie PDF vedere in particolare [i profili a p. 1](analisi/01_Analisi_funzionale_v1.2.pdf#page=1), [lo stack e il diagramma alle pp. 2–3](analisi/02_Analisi_tecnica_v1.2.pdf#page=2), [i flussi di dominio alle pp. 27–29](analisi/02_Analisi_tecnica_v1.2.pdf#page=27) e [il requisito per desktop e telefono a p. 11](analisi/03_Matrice_requisiti_v1.2.pdf#page=11).
