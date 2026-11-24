# Agenda individuale 0.2.0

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
