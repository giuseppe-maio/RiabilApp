# Interfaccia React · collaudo del 29 dicembre 2026

Il [piano P0–P8](PIANO_UI.md) usa come riferimento la demo 0.11.0 su `develop` alla revisione `40d87da`. Gli interventi riguardano il frontend, le guide e le verifiche. La sessione continua a determinare l’organizzazione. API, autorizzazioni, transazioni, modelli PDF, formato CSV e schema dati restano quelli del monolite. La classificazione RF/RT e le decisioni della v1.2 restano invariate.

## Ripetere la verifica

Dalla radice del repository, con Docker in modalità Linux, PowerShell 7.3 o successivo e le versioni di progetto sul PATH, esegui i comandi seguenti. Usa una porta 5182 libera per le prove isolate dei componenti.

```powershell
Push-Location frontend
try {
    npm.cmd ci
    npm.cmd exec -- playwright install chromium
} finally {
    Pop-Location
}
./scripts/verifica-ui.ps1
```

Per usare Chrome già installato, imposta `$env:RIABIL_BROWSER = 'chrome'` nella sessione e ometti l’installazione di Chromium. Con `./scripts/verifica-ui.ps1 -Telefono` il percorso B3 si svolge a 390 px. Le altre prove mantengono le proprie dimensioni. La [pipeline](../.github/workflows/demo.yml) esegue il percorso con Chromium su Linux. È stata predisposta nel repository. L’esecuzione locale è avvenuta su Windows con Chrome.

Lo [script](../scripts/verifica-ui.ps1) controlla i tipi dei test, compila il frontend e prova i componenti prima della build dell’immagine. Avvia una demo nuova tramite `avvia-prova.ps1`, passa URL, giorno delle visite e mese dei gruppi a Playwright, poi esegue le prove browser in serie. Ricrea i container sullo stesso volume, verifica le letture e chiude solo il progetto di prova, conservando il volume. Lo script stampa l’identificativo del progetto. Ogni ripetizione parte da un volume distinto.

Per le verifiche di concorrenza, isolamento e persistenza delle API esegui anche la suite Java.

```powershell
Push-Location backend
try {
    ./mvnw.cmd -B -ntp verify
} finally {
    Pop-Location
}
```

### Prove mirate

- In `frontend`, `npm.cmd run test:ui` esegue i componenti con i comandi HTTP simulati. La pagina di prova resta fuori dalla build.
- `npm.cmd run test:e2e` usa `RIABIL_BASE_URL` oppure il server Vite locale, che inoltra le richieste a `127.0.0.1:18080`. Per i casi legati al calendario servono `RIABIL_DAY` e `RIABIL_MONTH` restituiti dallo scenario. Le scritture dei piloti richiedono `RIABIL_FRESH=1` e una demo sintetica appena creata. A3 usa la prenotazione creata da A1. La prova di persistenza richiede anche `RIABIL_RESTART=1` e il volume già collaudato. Lo script completo gestisce queste condizioni.
- Gli esiti con durata in millisecondi sono in `frontend/evidenze-ui/`. Le schermate di errore sono in `frontend/test-results/`. Per salvare anche le viste dei percorsi imposta `$env:RIABIL_CAPTURE = 'verifica'`. Le schermate mascherano i riferimenti di risposta. Non includere nel repository sessioni, cookie, registrazioni di rete o dati personali. I risultati Maven si trovano in `backend/target/surefire-reports` e `backend/target/failsafe-reports`.

## Risultati per incremento

La tabella richiama i requisiti principali. Per l’elenco completo per fase consulta il [piano](PIANO_UI.md#lavoro-per-incremento). Tutte le prove usano dati sintetici.

| Fase | Verifica ed esito osservato | Riferimenti principali |
| --- | --- | --- |
| P0 | Riferimento iniziale su `127.0.0.1:18080`. Settimana e visite 28/12/2026, posturale gennaio 2027. Due ripetizioni, 6 prove superate. Dopo il cambio di profilo lo studio non offre i gruppi. La stanza selezionata resta nel passaggio a Report. | RF-DEMO-001/002/005, RT-TST-003/004 |
| P1 | 7 prove superate tra componenti e percorsi. Conferma, Esc, focus, annullamento, modifica condizionale, uscita e richiesta ripetuta. La risposta persa usa la stessa chiave di idempotenza a parità di contenuto. | RF-OPS-003/004, RT-API-002/003 |
| P2 | 5 prove superate su accesso, cambio organizzazione, tastiera, catalogo, menu e navigazione. Un difetto nel nome accessibile del profilo compatto è stato corretto dopo la scansione P8. | RF-ORG-001/002/003, RT-SEC-002/004 |
| P3 | A1 alle 10:20 respinto e alle 10:30 confermato una volta dopo perdita della risposta. A2 con 50 minuti, 65,50 € dovuti, 20 € di acconto e 45,50 € di saldo. A3 spostato e annullato. B1 con conflitto sulla macchina A e successo con B. Il messaggio specifico usa la sovrapposizione visibile in agenda. Verificati anche trascinamento, tastiera, fuso di Los Angeles e cambio d’anno. | RF-AGE-003/005/006, RF-PAG-002, RT-SCH-004/006 |
| P4 | 3 prove superate. Due schede concorrenti, conflitto senza sovrascrittura, elenco di omonimi e inattivi, ricerca preservata, indisponibilità e revoca. Un guasto delle rettifiche lascia disponibili le anagrafiche. | RF-PAZ-001/004, RF-RIS-002, RT-DAT-004/007 |
| P5 | 4 prove superate. Quota B5 di 90 €, acconto di 30 € rettificato a 35 €, residuo 55 €. CSV identici byte per byte nelle due viste, controlli esclusi in stampa, modello vuoto e risposta tardiva al cambio paziente. | RF-PAG-002/003/004, RF-REP-001/004, RT-REP-001/003 |
| P6 | 3 prove browser e 18 prove di integrazione mirate superate. B2 rifiuta l’iscrizione aggiuntiva. Rigenerazione senza duplicati. B4 mostra due attesi nel registro originario e una sola aggiuntiva. Concorrenza sull’ultimo posto e riesame di rettifica verificati via HTTP. | RF-GRP-005, RF-ANN-001/002, RF-REC-015, RT-GRP-003/004 |
| P7 | Verifiche separate di FIFO, pubblicazione e contatti. L’aggiornamento a quattro secondi conserva i minuti e il focus. La simulazione non occupa il posto. La versione di prova ha decorrenza futura. B3 completato da desktop e con larghezza telefonica. Dopo fallimento e consegna incerta il termine è assente. Una consegna confermata e la risposta correlata producono una sola accettazione. Rifiuti, risposte ambigue, doppia ricezione, telefono e scadenze verificati nella suite HTTP. | RF-REC-013/014, RF-COM-002/006, RF-CFG-003, RT-MSG-003/004 |
| P8 | Build TypeScript e Vite, test dei componenti, percorsi su immagine Docker e rilettura di visita, saldo e diritto dopo la ricreazione di app e PostgreSQL. Il backend ha superato 1 test unitario e 40 test d’integrazione. Nessun errore nelle sette suite HTTP e di isolamento. | RT-TST-001/002/003, RF-DEMO-006, RT-DEM-002 |

### Controlli incrociati e limiti

- Nell’ultima esecuzione su `127.0.0.1:32771` sono passate tutte le 30 prove frontend, con 4 sui componenti, 25 sulla demo e 1 sul volume riaperto. Inclusi nomi lunghi, colori forzati, rimozione indipendente dei filtri, Esc sul modulo e B3 a 390 px in 3,0 s. Le istanze locali di collaudo sono state arrestate conservandone i volumi.
- Nella prova desktop completa su `127.0.0.1:32769`, preparazione dello scenario in 27,6 s e 24 prove di percorso in 59,4 s, oltre a 4 prove dei componenti e una dopo il riavvio. Durate automatiche per A1, A2, A3 e B1 rispettivamente 1,69, 1,89, 1,79 e 1,76 s. B2 e B4 insieme 1,85 s, B3 2,85 s e B5 2,71 s. Le misure degli operatori, gli errori d’uso, le richieste di assistenza e i passaggi fuori applicazione vanno rilevati con le schede [studio](piloti/STUDIO.md) e [centro](piloti/CENTRO.md). Le soglie restano da concordare in DEC-022.
- Per i PDF è stato eseguito anche un confronto locale fra la UI iniziale e quella aggiornata sullo stesso database. Con Playwright e pypdf sono state confrontate 11 coppie, 13 pagine per versione. Testo estratto, ordine, dimensioni e numero di pagine coincidono per entrambe le settimane, il filtro Stanza B con Terapista 2 e i facsimili vuoti e compilati dei due profili. La verifica della stampante fisica rimane manuale.
- Scansione axe sui percorsi principali, uso della tastiera e verifiche a 360, 390, 768, 1280 e 1440 px. Lo spazio utile al 200% è stato riprodotto con una finestra di 640 × 420 px. Per l’accettazione manuale provare lo zoom nativo al 200%, uno schermo tattile reale e un lettore di schermo. Controllare nomi dei campi, annuncio degli errori, focus al ritorno dal dialogo, riga della seduta e assenza di annunci ripetuti durante l’aggiornamento. Le prove automatiche non certificano la conformità.
- Le suite `AgendaHttpIT`, `AgendaDemoWeekIT`, `DailyHttpIT`, `AdministrationHttpIT`, `GroupHttpIT`, `RecoveryHttpIT` e `OrganizationIsolationIT` usano PostgreSQL tramite Testcontainers. Coprono la contesa dell’ultima macchina e dell’ultimo posto, l’assenza di risorse residue e la separazione tra organizzazioni. Sul browser sono stati verificati anche 401, 403, 409, 412, interruzione e ripristino della rete.
- DEC-008 e DEC-012 restano confermate. Dopo il primo recupero mancato lo stesso diritto rientra una sola volta con nuova priorità. Un rifiuto mantiene la priorità e attiva una nuova ricerca o l’attesa. DEC-011 resta aperta per i termini applicabili. Un guasto o una consegna incerta non dimostrano silenzio. Margini, importi, posti e minuti usati nei test non definiscono regole dei piloti.

## Ambiente, dipendenze e ripristino

Windows 10.0.26300, PowerShell 7.7.0 e Git 2.56.1.windows.2. Per le prove native sono stati selezionati nella sessione [Node 26.13.1](https://nodejs.org/en/blog/release/v26.13.1), npm 11.20.0 e Temurin 25.0.5.1+2. Maven 3.10.2 con wrapper 3.3.4. Docker Desktop avviato con Engine Linux 29.5.3 e Compose 5.1.4. React e React DOM 19.3.1, TypeScript 7.0.2, Vite 8.3.8, pdfmake 0.3.15 e lockfile npm v3.

La build include [Open Sans](https://fontsource.org/fonts/open-sans) 6.0.1 e [Lucide React](https://lucide.dev/guide/react) 1.96.0 per usare font e icone locali. Le [licenze](../frontend/src/assets/licenze.txt) sono raggiungibili dal piè di pagina. [Playwright](https://playwright.dev/docs/intro) 1.66.1, axe 4.14.1 e i tipi Node 26.6.12 sono dipendenze di sviluppo. Le prove dei componenti usano lo stesso browser delle prove di percorso. Vite segnala le direttive `use client` di Lucide e la dimensione del modulo PDF, circa 1,69 MB minificato. Il caricamento dei PDF resta differito.

**Ripristino** — Conservare una copia del lavoro locale. Per confrontare la versione iniziale si può usare una seconda cartella di lavoro Git alla revisione `40d87da`. Ricostruire gli asset dalla revisione scelta insieme al relativo lockfile, ripetere i test su un progetto isolato e sostituire l’immagine applicativa nel normale flusso di rilascio. Evitare di sovrascrivere file locali o rimuovere volumi. La sostituzione del frontend lascia invariati i comandi già registrati. Per questo intervento non sono stati creati commit intermedi o pubblicati pacchetti.
