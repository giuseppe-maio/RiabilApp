# Recuperi della posturale del centro · demo 0.5.0

Dalla 0.9.0 le nuove consegne richiedono un permesso esplicito per destinatario e canale. Per le versioni delle regole e per la gestione assistita vedi [Regole e comunicazioni](REGOLE_COMUNICAZIONI.md).

L’operatore comunica l’assenza dal registro della seduta. La schermata **Recuperi e simulatore** mostra la posizione in coda, il posto proposto, la consegna, la risposta e l’esito del recupero. I comandi del simulatore sono disponibili nel profilo demo del centro. Le comunicazioni rimangono locali.

| Riferimenti v1.2 | Comportamento della demo |
| --- | --- |
| RF-REC-001–004, RF-REC-014 · RT-REC-001/003 | Una comunicazione su una partecipazione ordinaria libera il posto e crea un solo diritto legato alla partecipazione e all’abbonamento. La prima priorità è l’istante comunicato dall’operatore. Il sistema conserva separatamente l’istante di registrazione. Un’assenza in un vecchio registro può ricevere una comunicazione esplicita. |
| RF-REC-005/006 · RT-REC-002/003/004 | Per ogni posto richiesto il sistema sceglie il primo diritto ammissibile. Controlla servizio, date dell’abbonamento, orari, capienza, altri impegni del paziente e disponibilità dichiarata. Un diritto escluso dalla selezione conserva la priorità. |
| RF-REC-006/007/013, RF-COM-001/002/004/005 · RT-REC-004/005, RT-MSG-001–004 | Nella stessa transazione vengono registrati proposta, intenzione di consegna e posto riservato. La risposta simulata è correlata con un token per proposta. L’accettazione converte quel posto in prenotazione. Il rifiuto libera il posto e cerca un’altra seduta per lo stesso diritto, rispettando la FIFO. In assenza di alternative il diritto torna in attesa. |
| RF-REC-008–011/013/014 · RT-REC-005/006/007 | La presenza soddisfa il diritto. La prima assenza a un recupero prenotato reinserisce lo stesso diritto con nuova priorità. Una seconda assenza conclude il diritto per ultimo recupero mancato. Soltanto un recupero accettato riceve un numero di tentativo. Ogni diritto conserva la scadenza dell’abbonamento originario. |
| RF-PRE-001, RF-ORG-002 · RT-SEC-002/003 | Il server verifica profilo e organizzazione. Il ruolo applicativo è soggetto a RLS anche su diritti, proposte e orologio. I comandi condividono con l’agenda il lock transazionale del centro e supportano il retry con chiave di idempotenza. |

### Termini, consegne e disponibilità

DEC-008 e DEC-012 sono confermate. Una proposta consegnata resta aperta fino al termine applicabile. Al termine, se manca una risposta tempestiva, decadono la proposta e il diritto, il posto viene liberato e la motivazione registrata è *Mancata risposta*. La fine dell’abbonamento e l’ultimo recupero mancato hanno motivazioni distinte.

DEC-011 resta aperta per i piloti. Per ogni prova si specifica un numero intero positivo di minuti. Nella demo la finestra decorre dalla consegna simulata, con limite all’inizio della seduta e alla fine dell’abbonamento. La risposta deve essere ricevuta prima del termine. Le consegne fallite e incerte restano riconciliabili. L’operatore può riprovare la consegna della stessa proposta. Una risposta già acquisita dal server viene confrontata con il termine usando l’ora di ricezione, anche se elaborata in seguito.

Nella demo sono compatibili i gruppi dello stesso servizio del centro. La seduta candidata inizia dopo la conclusione di quella originaria o esattamente alla sua fine e deve terminare entro l’abbonamento. Quando due priorità coincidono si usa l’identificativo stabile del diritto. Una prima disponibilità stimata o una fine d’indisponibilità stimata che incide sulla seduta richiede conferma dell’operatore. Queste scelte dimostrative riguardano DEC-007 e DEC-009. Rettifiche operative e integrazione con un canale esterno rimangono attività successive.

L’orologio del simulatore può avanzare per tutti i recuperi del centro. Dopo la chiusura dei diritti aperti si può tornare al tempo reale conservando la cronologia. Il registro ordinario e l’agenda continuano a usare la data del dispositivo e del server.

### Collaudo locale del 28 novembre 2026

- La build TypeScript/Vite è riuscita. Maven ha superato 28 test (uno sui moduli e 27 di integrazione, di cui sette sui recuperi). Le prove serali delle 18:59, 19:00 e 19:01 hanno rispettato i minuti scelti e il limite della seduta delle 08:30 del giorno seguente.
- Su PostgreSQL 18.7, due comunicazioni concorrenti per la stessa origine hanno creato un solo diritto. Due richieste per l’ultimo posto hanno prodotto una sola proposta. Il posto riservato ha bloccato una visita sovrapposta per lo stesso paziente. Il profilo domiciliare ha ricevuto HTTP 403 e il ruolo database, nel contesto dell’altra organizzazione, ha letto zero diritti e zero proposte.
- I test HTTP hanno verificato l’accettazione differita, il rifiuto con e senza alternativa, la scadenza al termine esatto, la risposta tardiva, il nuovo ingresso in coda dopo il primo recupero mancato e la chiusura dopo il secondo. Una modifica della disponibilità prima dell’accettazione ha liberato una riserva divenuta incompatibile.
- In Chrome a 1280 e 360 pixel sono state inserite due assenze in ordine inverso rispetto all’ora di comunicazione. Celeste, prima in coda, ha ricevuto la proposta. Dopo una consegna fallita e una incerta, la consegna è stata confermata. Celeste ha rifiutato il primo posto e accettato il secondo. La risposta tempestiva acquisita con elaborazione differita ha confermato il posto al termine. La presenza ha concluso il diritto. Per Dario, il silenzio successivo alla consegna ha liberato il posto senza consumare un tentativo.
- La migrazione V8 è stata applicata a un volume 0.4.0 popolato con due gruppi, nove sedute ciascuno e due iscritti ordinari. Dopo l’aggiornamento sono state rilette le partecipazioni con i loro identificativi e stati. Dopo il flusso di recupero, la ricreazione di app e database sullo stesso volume ha conservato sedute, partecipazioni, diritti, proposte, priorità, risposte ed esiti.
