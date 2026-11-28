# Posturale del centro · demo 0.4.0

Il centro definisce un gruppo con giorni e orari settimanali, terapista, stanza, durata e capienza. La generazione riguarda un mese alla volta. La sottoscrizione crea un abbonamento nominativo per il mese solare successivo alla data indicata. L’iscrizione assegna un posto al paziente in tutte le sedute del gruppo comprese in quel mese. Il percorso manuale è nel [README](../README.md#provare-la-posturale-di-gruppo).

| Requisiti v1.2 | Comportamento disponibile |
| --- | --- |
| RF-GRP-001/003/004 · RT-GRP-001/004 | Ogni orario settimanale genera le proprie date nel fuso del centro. Un’identità univoca per gruppo, data e orario impedisce duplicati. Un conflitto di stanza o terapista annulla la generazione dell’intero mese. L’agenda giornaliera include le sedute anche nel filtro per terapista. |
| RF-ABB-001/002/003/004, RF-GRP-005 · RT-GRP-002/003 | Ogni abbonamento conserva paziente, programma immutabile, data di sottoscrizione e periodo. La frequenza deriva dagli orari del programma. Ogni partecipazione ordinaria conserva il riferimento alla seduta e all’iscrizione originaria. |
| RF-GRP-002, RF-AGE-002 · RT-GRP-004, RT-SCH-003 | Il salvataggio serializza le scritture dell’agenda per organizzazione. Il numero di posto attivo è univoco per seduta e limitato dalla capienza. L’iscrizione controlla posti e impegni del paziente su tutte le date prima del commit. |
| RF-GRP-006/008 · RT-GRP-004, RT-REC-006 (esiti ordinari) | A seduta terminata si registra presente o assente per persona. L’assenza libera il suo posto nella sola seduta. La registrazione ripetuta mantiene i conteggi. I comandi conservano operatore, richiesta, esito e istante. |
| RF-PRE-001, RF-ORG-002 · RT-SEC-002/003 | Interfaccia e permessi di gruppo sono riservati al centro. Le chiavi esterne comprendono l’organizzazione e le nuove tabelle applicano RLS forzata. |

### Ipotesi della demo

La stanza A offre 20 posti, la B ne offre 12. Il gruppo può usare una capienza inferiore. Il modulo propone due orari settimanali modificabili. Il centro dispone di 21 pazienti sintetici per provare la competizione per il ventesimo posto. Questi valori sono dati dimostrativi.

L’operatore può registrare una sottoscrizione storica indicando la data originaria. Il registro distingue gli attesi dagli esiti definitivi delle partecipazioni ordinarie. L’eventuale rettifica di un esito richiede un flusso successivo. Calendari di chiusura e revisioni di programmi già avviati (DEC-004), eccezioni e rinnovi (DEC-005), condizioni economiche (DEC-006) e gestione operativa delle assenze (DEC-010) restano da concordare. Per comunicazioni di assenza, diritti e proposte di recupero si veda la [demo 0.5.0](RECUPERI.md).

### Collaudo del 28 novembre 2026

- `npm.cmd run build` e `docker compose -f infra/compose/compose.yaml up --build --wait` hanno completato le build. Flyway ha applicato V6 e V7 al volume della demo. La sonda HTTP ha restituito `UP`.
- `mvnw.cmd -B -ntp verify` ha superato 21 test, inclusi cinque test HTTP sui gruppi con PostgreSQL 18.7. Da 19 iscritti, due richieste concorrenti hanno ottenuto rispettivamente conferma e conflitto. Le nove sedute sono rimaste a 20 posti. Liberare un posto nella prima non ha consentito un’iscrizione parziale sulle altre otto. In una seconda gara fra iscrizione e visita individuale per lo stesso paziente, una sola transazione ha ottenuto l’intervallo.
- Chrome, a 1280 e 360 pixel, ha creato due programmi da due posti, generato nove sedute per ciascun mese, aperto tre abbonamenti e verificato il rifiuto della terza iscrizione. Dopo un presente e un assente il registro mostrava un posto libero. Le sedute erano visibili anche nell’agenda giornaliera. Il profilo domiciliare aveva accesso alla propria agenda individuale.
- Su un progetto Compose isolato le visite individuali saldate con la 0.3.0 sono state rilette e confrontate dopo l’aggiornamento. Per i gruppi, la ricreazione di app e database sullo stesso volume e un nuovo accesso hanno restituito gli stessi programmi, appuntamenti di gruppo, abbonamenti, partecipanti ed esiti.
