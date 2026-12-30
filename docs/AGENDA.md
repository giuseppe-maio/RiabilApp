# Agenda individuale

## Percorso nella UI aggiornata

Con **Salta il calendario** puoi superare la griglia da tastiera. Il **+** prepara data, ora e stanza. Puoi cambiare i minuti prima di confermare. **Sposta** e trascinamento aprono la stessa scheda. Se la versione è superata, confronta i dati correnti con la bozza e scegli **Rileggi agenda** prima di riaprire la visita. Per sabato e domenica usa la data in **Giornaliera**.

**Stampe PDF** porta in Report la settimana e i filtri. Se uno spostamento ha una destinazione fuori filtro, l’esito indica la stanza. Togli quel filtro per vedere la nuova collocazione.

## Prenotazioni nella versione 0.2.0

Incremento del 24 novembre 2026. Il professionista domiciliare e l’amministratore del centro possono prenotare, consultare per data, spostare e annullare una prestazione individuale. La vista del centro offre il filtro per terapista. Gli appuntamenti annullati restano consultabili con paziente, risorse e luogo.

## Dati dimostrativi e decisioni aperte

| Fixture | Studio domiciliare | Centro |
| --- | --- | --- |
| Risorse | Un professionista, domicilio sintetico registrato per ciascun paziente | Quattro terapisti, due stanze, due macchinari esclusivi. L’amministratore usa l’agenda. |
| Prestazione individuale | 45 minuti | 60 minuti con un terapista, una stanza e un macchinario per tutta la durata |
| Disponibilità | Ogni giorno dalle 08:00 alle 19:00 nel fuso Europe/Rome | Stessa finestra per le risorse della demo |
| Trasferimenti | L’adapter demo richiede 30 minuti fra i due indirizzi distinti e zero allo stesso indirizzo. Controlla l’appuntamento precedente e il successivo. | La stanza identifica il luogo della prestazione |

La matrice dei permessi e le capacità operative restano subordinate a DEC-001 e DEC-002. Entrambe le identità demo dispongono dei permessi nominati per leggere, prenotare, spostare e annullare. Il catalogo offre la posturale per il centro, mentre l’agenda ammette solo le prestazioni con un piano individuale. DEC-003 resta aperta per tragitti reali, partenza, rientro e margini. Il modello dei trasferimenti è sostituibile tramite `TravelTimePort`.

## Scritture e conflitti

Le migrazioni Flyway V3 e V4 aggiungono schema e fixture dopo i cataloghi esistenti. Ogni comando apre una transazione, risolve organizzazione e operatore dalla sessione e prende un lock PostgreSQL per l’agenda dell’organizzazione. Il fuso e la durata provengono dal server. Gli intervalli occupati sono semiaperti, per cui la fine di un impegno può coincidere con l’inizio del seguente, se il trasferimento lo consente.

Due vincoli di esclusione GiST proteggono gli intervalli del paziente e di ogni risorsa. L’impegno del paziente individuale è rappresentato sulla prenotazione attiva. Gli impegni delle singole risorse sono righe di `resource_allocation`. Lo spostamento sostituisce tempi e allocazioni in una transazione. Un conflitto ripristina la situazione di partenza. L’annullamento rende disponibili gli intervalli e conserva i riferimenti per la consultazione.

Le chiavi esterne includono l’organizzazione e le nuove tabelle usano RLS forzata. Le anagrafiche, le risorse e i piani sono in sola lettura per il ruolo applicativo. Il registro dei comandi conserva attore, operazione, hash della richiesta, riferimento, versione, esito, istante e motivazione. Il runtime può inserire e leggere le ricevute.

La UI invia il token CSRF e una chiave idempotente per comando. Se la risposta va persa, ripetere lo stesso invio nello stesso form recupera la ricevuta. Uno spostamento o un annullamento richiede anche la versione letta. HTTP 409 indica conflitto, HTTP 412 richiede di ricaricare la versione e HTTP 428 segnala la precondizione mancante. Il [contratto OpenAPI](../contracts/openapi.yaml) descrive parametri, ricevute e letture.

## Tracciabilità v1.2

| Requisiti | Riscontro nell’incremento | Da verificare in seguito |
| --- | --- | --- |
| RF-AGE-001, RF-RIS-003 · RT-SCH-001/002 | Competizione per un macchinario e rollback di tutte le risorse della richiesta respinta | Calendari reali, chiusure, preparazione e ripristino specifici per risorsa |
| RF-AGE-002, RF-ORG-002 · RT-SCH-003, RT-DAT-001, RT-SEC-002/003 | Conflitto dello stesso paziente con risorse diverse. Isolamento di riferimenti, letture e modifiche | Integrazione con le future partecipazioni di gruppo |
| RF-AGE-003/004 · RT-SCH-004/005, RT-API-002/003 | Spostamento atomico, confronto versione, annullamento e ripetizione idempotente | Rettifiche successive a un’erogazione registrata |
| RF-AGE-005/006 · RT-SCH-006 | Luogo visibile in agenda. Controllo dei due tragitti adiacenti con fixture | Stima e margini concordati con il pilota |
| RF-AGE-007 · RT-SCH-007 | Agenda giornaliera nel fuso dell’organizzazione, filtro terapista, stati prenotato e annullato | Sedute di gruppo e stato di erogazione |

## Ripetere le verifiche

Il 24 novembre 2026 la suite Maven ha superato 13 test: 7 HTTP sull’agenda,
5 di isolamento PostgreSQL e 1 sui confini dei moduli. Il passaggio V2 → V4,
la build TypeScript/Vite su Windows e la build multi-stage Compose sono riusciti.
Dopo la ricreazione dell’app e del database sul volume di prova, l’API ha
restituito lo stesso appuntamento prenotato con gli stessi intervalli e risorse.
Ripetere il comando con la chiave originale ha restituito lo stesso ID e versione.

- **Backend.** Da `backend`, con JDK 25 e Docker Desktop attivo, eseguire `.\mvnw.cmd -B -ntp verify`. Testcontainers usa un database temporaneo. La suite avvia anche l’applicazione HTTP reale sul ruolo runtime e prova un aggiornamento da un database con le sole V1 e V2 già applicate.
- **Frontend.** Da `frontend`, con Node 26.13.1 e npm 11.20.0, eseguire `npm.cmd ci` e `npm.cmd run build`.
- **Browser.** Il percorso guidato del [README](../README.md) copre i due profili. Nel collaudo Chrome headless ha prenotato, spostato e annullato una visita in entrambi i profili a 1280 e 360 pixel.
- **Persistenza.** Su un progetto Compose di prova separato, creare una prenotazione, conservare ricevuta e chiave, quindi eseguire `up --build --force-recreate --wait` sullo stesso volume. Accedere di nuovo, confrontare l’evento e le risorse, poi ripetere lo stesso POST con la chiave originaria.

Il perimetro collaudato riguarda dati sintetici e l’agenda individuale. L’erogazione della prestazione e l’incasso restano due operazioni da implementare separatamente. Le regole operative dei piloti mantengono lo stato documentato nella baseline.


## Visita svolta e incasso nella versione 0.3.0

Dal 28 novembre 2026 entrambe le identità demo possono registrare l’erogazione di una visita individuale e il relativo saldo. L’agenda conserva orario, risorse e durata della prenotazione. Accanto a questi mostra inizio, terapista e minuti effettivi della visita, dovuto e incassato. La data dell’incasso può cadere in un mese successivo.

| Requisiti v1.2 | Comportamento verificato |
| --- | --- |
| RF-PRE-003, RF-PAG-001 · RT-PAY-001 | `POST /api/v1/appointments/{id}/performance` registra una sola erogazione e il suo corrispettivo nella stessa transazione. L’operatore conferma l’importo in euro. L’incassato resta a zero fino al pagamento. |
| RF-PAG-002 · RT-PAY-002 | `POST /api/v1/payments` registra importo, valuta, data, modalità e riferimento al corrispettivo. Il saldo ha un proprio identificativo. La chiave esterna composta garantisce la corrispondenza fra visita, importo e valuta. |
| RF-AGE-003/004 · RT-SCH-004/005 | Un appuntamento annullato non può generare erogazione o incasso. Una visita svolta conserva gli impegni storici e rifiuta spostamento e annullamento ordinari. |
| RF-ORG-002 · RT-SEC-002/003, RT-API-002/003 | Il server determina l’organizzazione. Le nuove tabelle hanno RLS forzata e consentono al ruolo applicativo lettura e inserimento. Comandi simultanei, versioni superate e ripetizioni della stessa richiesta sono coperti dai test HTTP. |

**Ipotesi dimostrative.** Il singolo incasso copre l’intero corrispettivo di una visita. La demo usa EUR, ammette un corrispettivo pari a zero e accetta una descrizione della modalità di incasso. La tariffa si inserisce per ogni visita. Pagamenti parziali, rimborsi e rettifiche richiedono un incremento successivo e il confronto con i piloti su DEC-006. I permessi `performance.record` e `billing.record` assegnati alle due identità demo sono soggetti a DEC-001.

**Verifiche del 28 novembre 2026.**

- La build nativa TypeScript/Vite e la build Compose sono riuscite con le versioni fissate nel progetto. La suite `mvnw.cmd -B -ntp verify` ha eseguito 16 test su Windows, di cui 10 sull’API HTTP, 5 sull’isolamento PostgreSQL e 1 sui moduli.
- Due invii simultanei della stessa erogazione hanno ottenuto la stessa ricevuta. Due richieste di incasso con chiavi diverse e la stessa versione hanno prodotto un solo saldo. Le righe di erogazione, corrispettivo e incasso erano leggibili soltanto nell’organizzazione proprietaria.
- Chrome ha completato prenotazione, visita e saldo nei due profili a 1280 e 360 pixel. Nello studio la prova ha registrato 48 minuti e 64,70 €, nel centro 54 minuti e 89,35 €. Prima del saldo entrambe le agende mostravano 0,00 € incassati. L’incasso di ottobre è rimasto associato alla visita di settembre.
- Su un progetto Compose di prova, dopo `up --no-build --force-recreate --wait` e un nuovo accesso nei due profili, tutti i campi delle quattro visite saldate coincidevano con quelli letti prima della ricreazione.
- Su un secondo volume di prova, la versione 0.2.0 ha creato una prenotazione. Dopo l’aggiornamento a 0.3.0 la stessa chiave ha restituito la ricevuta originaria. La visita preesistente è stata poi registrata come svolta e saldata.

Per ripetere il percorso manuale seguire [Dalla visita svolta all’incasso](../README.md#dalla-visita-svolta-allincasso).

## Agenda settimanale e stampe

Incremento locale del 29 novembre 2026. La vista **Settimanale** estende la consultazione dei due profili (RF-AGE-007, RT-SCH-007). Il parametro facoltativo `period=week` di `GET /api/v1/agenda` seleziona il lunedì della settimana della data richiesta. L’intervallo si chiude all’inizio del sabato, nel fuso dell’organizzazione. Una transazione PostgreSQL con isolamento `REPEATABLE READ` legge visite, sedute di gruppo e anagrafiche della sessione. Il filtro per terapista si applica a entrambi i tipi di impegno.

Ogni cella propone una prenotazione con giorno e ora precompilati. Il trascinamento e il pulsante **Sposta** aprono lo stesso modulo di riprogrammazione, con precisione al minuto, motivazione, versione e chiave idempotente. Il server controlla disponibilità, sovrapposizioni e trasferimenti (RF-AGE-001/002/003/006). Il centro vede anche le sedute dei gruppi, che si gestiscono in **Posturale di gruppo**.

**Stampe PDF** apre il [modulo Report](REPORT.md) con la settimana e il terapista selezionati. Il riepilogo usa le stesse celle della griglia, con orari effettivamente pianificati, stato, luogo, risorse e filtro selezionato. Le righe vuote sono compattate per ora intera. La stampa e il download generano lo stesso contenuto A4 nel browser. La libreria pdfmake 0.3.15 e i caratteri incorporati si caricano dal sito al primo utilizzo. Le versioni sono fissate in `frontend/package-lock.json`. La stampa estende la copertura di RF-REP-004 e RT-REP-003 alla vista settimanale.

Nel centro ogni giorno raggruppa le colonne delle stanze. Le visite e le sedute di gruppo sono assegnate tramite ID della stanza. Una prenotazione o seduta in corso occupa anche le successive fasce di mezz’ora fino alla fine prevista. Gli annullamenti restano consultabili nella fascia iniziale. Le stanze attive sono visibili anche quando vuote e quelle inattive restano consultabili nello storico. Il parametro facoltativo `roomId` filtra entrambe le letture (giorno e settimana) e si combina con `therapistId` (RF-AGE-007, RT-SCH-007). Prenotazione e trascinamento precompilano la stanza di destinazione.

### Verifiche del 29 novembre 2026

- Colonne per stanza del centro: 41 test Maven superati. Su una copia estratta dal pacchetto è stata prenotata in Chrome una visita in Stanza B e spostata al giorno successivo in Stanza A. Verificati anche l’incrocio dei filtri, la navigazione settimanale e giornaliera, le sedute di gruppo, lo scorrimento su schermo da 390 pixel e la vista a cinque giorni dello studio.

- Windows, PowerShell 7.6.9, Docker Engine 29.5.3 e Compose 5.1.4. Con JDK 25 e wrapper Maven 3.10.2, `mvnw.cmd -B -ntp verify` ha superato 1 test di modularità e 39 test di integrazione. Le nuove verifiche coprono una settimana a cavallo dell’anno, esclusione del fine settimana, spostamento di una visita tra due giorni, sedute di gruppo, filtro terapista e isolamento fra organizzazioni.
- La build Compose dal lockfile ha completato `npm ci`, TypeScript e Vite con Node 26.13.1 e npm 11.20.0. Avviati applicazione e database su un volume di prova separato. Lo smoke test dei due accessi è passato.
- In Chrome, con viewport da 1280 e 360 pixel e fuso del browser diverso da quello dello studio, sono stati provati inserimento dalla cella, trascinamento, conflitto, correzione al minuto, cambio settimana, ritorno alla giornata e prenotazione nel centro con il terapista filtrato.
- Scaricati i tre PDF e aperta la stampa da Chrome. I due facsimili e una settimana con due visite occupano ciascuno una pagina A4. La verifica multipagina ha riconciliato 80 appuntamenti individuali e una seduta di gruppo con il testo delle tre pagine, inclusi un annullamento e una visita svolta. Layout controllato con Poppler e testo con pypdf.

## Demo locale 0.11.0 per i due piloti

Lo script `avvia-prova.ps1` prepara 12 pazienti distinti con una visita ciascuno nella settimana di prova di ogni organizzazione (RF-DEMO-001/002, RT-DEM-001). Usa gli stessi comandi di anagrafica e agenda dell’applicazione. Le identità sintetiche e le chiavi dei comandi sono ripetibili. A parte restano le visite di Alba e Celeste del caso guidato. Una visita storica per organizzazione permette di provare anche il rendiconto economico.

All’accesso entrambi i profili aprono la settimana. Con `preferPopulatedWeek=true` e senza filtri, la lettura cerca la settimana lavorativa più vicina con visite o sedute dell’organizzazione (RF-AGE-007, RT-SCH-007). Sabato e domenica il riferimento è il lunedì successivo. A parità di distanza viene prima la settimana futura. Una data scelta esplicitamente permette di consultare e compilare anche settimane vuote.

Sulla prova avviata il 29 novembre 2026 sono state verificate in Chrome 12 visite domiciliari, 12 visite nel centro e due sedute di gruppo nella settimana dal 30 novembre al 4 dicembre. I riepiloghi PDF contenevano i 12 nomi del rispettivo profilo. In entrambi gli ingressi sono stati scaricati i facsimili intestati e verificati gli incassi di novembre (65 € nello studio e 80 € nel centro). Una seconda esecuzione di `scenari-prova.ps1` sullo stesso volume e con la stessa data ha restituito le ricevute originali e gli stessi conteggi.

La build dal lockfile con Node 26.13.1 e npm 11.20.0 e la suite `mvnw.cmd -B -ntp verify` con JDK 25 e wrapper Maven 3.10.2 sono passate (1 test di modularità e 40 di integrazione). Il test della settimana iniziale copre il database vuoto, l’isolamento tra profili, l’esclusione del sabato e la scelta esplicita di una settimana senza visite. È stata avviata una seconda prova dallo ZIP estratto su un volume nuovo. In quella copia è stata spostata e riportata all’orario originario una visita per ciascun profilo.
