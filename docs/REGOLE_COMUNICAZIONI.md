# Regole e comunicazioni della posturale · demo 0.9.0

Nel profilo centro, **Regole e comunicazioni** gestisce le versioni della configurazione, i permessi di contatto e le proposte di recupero. Tutte le comunicazioni del collaudo passano dal simulatore locale. I valori di esempio servono a provare le decisioni aperte con i referenti.

## Versioni e decorrenza

Ogni bozza ha un numero, un motivo, un autore, una decorrenza e parametri espliciti. Il centro può copiarla in una nuova bozza. I comandi validano i campi ammessi, i numeri interi, la disponibilità di una stanza con capienza sufficiente e la coerenza dell’eventuale fascia serale. Alla pubblicazione vengono controllate di nuovo capienza e decorrenza. Una sola versione può essere pubblicata per organizzazione e data di decorrenza. Vale la versione pubblicata con la decorrenza più recente applicabile.

| Operazione | Versione e risultato |
| --- | --- |
| Generazione delle sedute | Per ogni nuova seduta vale la configurazione alla sua data locale. La capienza effettiva è il minimo tra il limite della versione e i posti del programma. Le sedute già materializzate conservano capienza e riferimento originari. |
| Registrazione dell’assenza | Il nuovo diritto conserva la versione in vigore nel giorno della registrazione sull’orologio dei recuperi. La data dichiarata della comunicazione determina la priorità FIFO iniziale. |
| Proposta e rifiuto | L’offerta usa la versione del diritto, anche quando nasce da un rifiuto dopo una nuova pubblicazione. I diritti precedenti alla prima versione conservano il termine esplicito della singola prova. |
| Termine della proposta | Nella demo la consegna confermata, anche telefonica, avvia il conteggio. Se avviene nella fascia serale configurata, il conteggio decorre dalla riapertura nel fuso del centro. Il termine è limitato dall’inizio della seduta e dalla fine dell’abbonamento. |
| Simulazione | La prova di una bozza usa la funzione di calcolo impiegata per la consegna. L’anteprima FIFO usa lo stesso elenco ordinato e gli stessi motivi di esclusione del comando di abbinamento. Entrambe sono di sola lettura. |
| Storico operativo | L’abbinamento registra per i candidati esaminati diritto, origine ricostruibile, seduta, versione, priorità, istante ed esito. Il vincitore riferisce la proposta emessa. I retry del medesimo comando restituiscono la ricevuta originaria. |

Le prove a **18:59**, **19:00** e dopo le 19 usano una fascia campione 19–10. Con 30 minuti e consegna alle 18:59 il termine è alle 19:29. Con consegna alle 19:00 e seduta alle 08:30 del giorno seguente il limite diventa l’inizio della seduta. La fascia interviene sull’avvio del conteggio. Questi sono parametri del simulatore. DEC-011 e DEC-016 restano aperte. DEC-008 e DEC-012 mantengono gli effetti confermati su rientro in FIFO, rifiuto e silenzio qualificato.

## Permessi, invio e risposte

Il centro registra per ciascun paziente e canale il destinatario, l’evidenza, l’autore e lo stato del permesso. Il destinatario è un riferimento sintetico e può essere condiviso. Ogni modifica crea una revisione. L’autorizzazione corrente viene ricontrollata nella transazione di invio. La sola presenza di un numero, di una proposta o di un abbonamento lascia il contatto da autorizzare.

La proposta persistita con la riserva è la voce in uscita del simulatore. La schermata mostra il paziente, la seduta e il riferimento da riportare nella risposta. I tentativi di consegna conservano esito, destinatario, istante e operatore. Un errore o un esito incerto consente una nuova prova sulla stessa offerta. Il termine resta assente fino alla prima consegna confermata. L’annullamento della seduta e la chiusura del diritto impediscono nuovi invii per la proposta.

Il registro in ingresso deduplica gli eventi per organizzazione e identificativo. Una risposta viene associata automaticamente solo con riferimento esatto, mittente corrispondente alla consegna e proposta ancora valida. Un recapito condiviso da solo non seleziona un paziente. La verifica manuale conserva l’istante della ricezione, il motivo, l’operatore e l’esito. Quando una proposta è ormai chiusa la risposta può essere archiviata per verifica. Sul canale telefonico autorizzato l’operatore conferma la comunicazione e registra la risposta attraverso la stessa gestione di posto, diritto e scadenza.

## Tracciabilità e collaudo

| Requisiti | Evidenza |
| --- | --- |
| RF-CFG-001–005 · RT-CFG-001–004 | Parametri tipizzati, bozza, pubblicazione, simulazione, capienza applicata e storico della decisione FIFO. Il contratto OpenAPI chiude lo schema della bozza. Il server verifica direttamente struttura e semantica dei parametri supportati. |
| RF-COM-001, RF-COM-004, RF-COM-005 · RT-MSG-001, RT-MSG-004 | Invio locale ripetibile sulla stessa proposta, esiti di trasporto, finestra di risposta, limiti e scadenze distinti. |
| RF-COM-002, RF-COM-003, RF-COM-006 · RT-MSG-002, RT-MSG-003 | Inbox simulata deduplicata, correlazione destinatario e riferimento, autorizzazioni versionate, revoca e registrazione assistita con autore. |
| RF-ORG-002, RF-REC-012 e RF-REC-013 | Regole e permessi circoscritti al centro. Versione fissata sul diritto e sulla proposta. RLS forzata sui dati persistiti. |

Verifiche del 28 novembre 2026 su Windows, Git 2.50.1, PowerShell 7.6.9, Docker Engine 29.5.3 e Compose 5.1.4. Build con Java 25.0.5.1, wrapper Maven 3.3.4 con Maven 3.10.2, Node 26.13.1, npm 11.20.0, lockfile v3 e Vite 8.3.8. [Requisiti ufficiali di Spring Boot](https://docs.spring.io/spring-boot/system-requirements.html) e [requisiti ufficiali di Vite](https://vite.dev/guide/).

- **Maven e PostgreSQL 18.7.** `mvnw.cmd -B -ntp verify` verifica i confini del monolite e 37 test di integrazione. Le nuove prove includono pubblicazioni concorrenti sulla stessa decorrenza, capienza delle nuove sedute, pratica pendente dopo una nuova versione, mittente condiviso, duplicato concorrente dello stesso evento, revoca prima dell’invio, gestione assistita e lettura da un’altra organizzazione.
- **Demo locale.** TypeScript e Vite hanno compilato l’interfaccia. Le migrazioni V12 e V13 sono state applicate al volume esistente. In Chrome sono stati provati bozza e simulazione, anteprima FIFO, prenotazione dei posti, fallimento, esito incerto, consegna, associazione motivata e risposta telefonica. Lo studio domiciliare riceve HTTP 403 per la nuova area. Verificato anche il layout a 360 px.
- **Persistenza.** Sulla seconda istanza è stata pubblicata la versione di prova. Dopo la ricreazione di app e database sullo stesso volume, entrambe le proposte risultano accettate, con la versione, gli eventi e la verifica dell’operatore. Nel volume principale la configurazione di esempio resta in bozza. I percorsi di Alba e Bruno Fonti demo sono consultabili in **Proposte e risposte**.

Restano da validare con i piloti i parametri temporali (DEC-011), il canale reale, i destinatari e le procedure di autorizzazione (DEC-013), i ruoli e la decorrenza operativa delle pubblicazioni (DEC-016). Il collegamento a un provider esterno, i suoi webhook autenticati e la riconciliazione con ricevute reali appartengono all’integrazione successiva.
