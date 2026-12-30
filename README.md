# RiabilApp

Demo locale **0.11.0** per Windows. Baseline delle analisi **v1.2** del 23 novembre 2026.

## Stato effettivo

La demo consente di prenotare, spostare e annullare prestazioni individuali
nello studio domiciliare e nel centro. Dall’agenda si registrano anche la visita svolta,
la durata effettiva e il corrispettivo. Un secondo comando registra l’incasso.
Nel centro si pianificano anche le sedute ricorrenti di posturale, si sottoscrivono
gli abbonamenti mensili, si assegnano i posti e si registrano le presenze.
Dal registro si comunica un’assenza personale. La coda FIFO assegna i posti di
recupero disponibili e il simulatore gestisce consegna, risposte e scadenze.
Quando il centro annulla una seduta, libera stanza, terapista e posti, conserva
il registro originario e crea una seduta aggiuntiva da pianificare.
In **Gestione quotidiana** entrambi i profili gestiscono pazienti, recapiti,
disponibilità e risorse. Il centro può rettificare il registro dopo aver visto
gli effetti su posti, proposte e diritti di recupero.
In **Amministrazione** si consultano dovuto, incassi e residui per paziente e periodo,
si registrano le quote mensili del centro e si esporta o stampa il riepilogo.
In **Regole e comunicazioni** il centro prepara e simula le versioni della posturale,
registra i permessi per canale e gestisce consegne, risposte incerte e contatti assistiti.
Il server assegna l'organizzazione alla sessione e
PostgreSQL applica Row Level Security. Nel centro sono presenti quattro terapisti
e un amministratore distinto. Identità e prestazioni sono sintetiche.

## Interfaccia React nei sorgenti

L’accesso apre l’Agenda. Seleziona il nome dell’organizzazione per vedere organico e prestazioni. Sul telefono apri **Menu** per cambiare area o profilo. Le schede in modifica chiedono conferma prima di scartare i dati.

Per ripetere i controlli su una nuova istanza con dati sintetici consulta [Collaudo dell’interfaccia](docs/VERIFICA_UI.md).

## Provare la demo locale 0.11.0

Estrai il pacchetto **RiabilApp-demo-0.11.0.zip**. Apri PowerShell 7.3 o successivo nella cartella che contiene questo README, con Docker Desktop avviato in modalità container Linux. Dalla stessa cartella puoi avviare la prova anche se lavori sui sorgenti.

```powershell
$prova = ./scripts/avvia-prova.ps1
$prova.URL
$prova.Scenari
```

Apri l’URL stampato sul computer che esegue Docker. **Entra nello studio** apre l’agenda domiciliare con 12 pazienti sintetici prenotati su cinque giorni. **Entra nel centro** apre l’agenda con altri 12 pazienti, quattro terapisti, stanze e macchinari. Entrambi i profili hanno anche una visita svolta con un incasso nel mese di avvio.

Premi **+** per inserire una visita o **Sposta** per riprogrammarla. In **Report** puoi scaricare il riepilogo settimanale, i facsimili privacy e consenso, oppure consultare il riepilogo economico. **Cambia profilo** riapre la scelta tra studio e centro.

**SettimanaAgenda** è il lunedì della settimana preparata, quella corrente nei giorni lavorativi e la successiva nel weekend. **GiornoVisite** indica il giorno degli esempi guidati di Alba e Celeste e **MesePosturale** il mese dei gruppi. Ogni esecuzione dello script crea una prova con volume proprio. La prima build richiede una connessione Internet. Per scegliere la porta, ad esempio 18081, usa `./scripts/avvia-prova.ps1 -Porta 18081`.

[Guida del pacchetto locale](docs/DEMO_LOCALE.md) · [Prova dello studio](docs/piloti/STUDIO.md) · [Prova del centro](docs/piloti/CENTRO.md) · [Guida al collaudo e alle copie](docs/PILOTI_E_PUBBLICAZIONE.md)

## Avviare la demo

Da PowerShell nella radice del progetto, con Docker Desktop acceso in modalità
container Linux e Compose disponibile, eseguire il comando seguente. Il primo
avvio scarica immagini e dipendenze e crea il volume locale.

```powershell
docker compose -f infra/compose/compose.yaml up --build --wait
```

Aprire [RiabilApp locale](http://127.0.0.1:18080/). Selezionare **Entra nello
studio** per vedere la fisioterapia domiciliare. Con **Cambia profilo** si torna
alla selezione. **Entra nel centro** mostra fisioterapia in studio e ginnastica
posturale. Il browser riceve gli asset dal backend Java. Il database è accessibile
sulla rete privata di Compose. Per scegliere un'altra porta impostare ad esempio
`$env:RIABIL_PORT = '18081'` prima dell'avvio.

Il comando Compose qui sopra avvia i servizi con le anagrafiche di base. Per la settimana popolata e gli esempi di incasso usa lo script della prova.

### Provare l'agenda

1. Nel centro aprire **Nuova prenotazione**, scegliere paziente, ora, terapista,
   stanza e macchinario, quindi **Conferma prenotazione**. La giornata mostra luogo e risorse.
2. Provare a prenotare allo stesso orario con l'altro paziente, un altro terapista
   e un'altra stanza, mantenendo il macchinario già occupato. Il server segnala
   il conflitto. Scegliere il secondo macchinario per confermare.
3. Usare **Sposta** o **Annulla** su una voce dell'agenda e indicare il motivo.
   L'annullamento libera gli impegni e conserva la voce nello storico della giornata.
4. Nello studio la visita usa il domicilio sintetico del paziente. Una visita di
   45 minuti alle 09:15 termina alle 10:00. Per l'altro domicilio provare le
   10:20 e poi le 10:30. La fixture demo prevede 30 minuti tra indirizzi diversi.

### Agenda settimanale e stampe PDF

All’accesso la demo apre **Agenda → Settimanale**. Con **Giornaliera** puoi consultare anche sabato e domenica.
La griglia mostra dal lunedì al venerdì della data scelta. Premi **+** nella
fascia desiderata per prenotare. Per riprogrammare una visita, trascinala sulla
nuova fascia oppure scegli **Sposta**. Puoi precisare i minuti e confermare il
motivo del cambio. Il nome del giorno apre la relativa agenda giornaliera.

Nel centro ogni giorno ha una colonna per stanza. Le fasce occupate mostrano
visite e gruppi fino all’ora di fine. **Filtra per stanza** si combina con il
terapista e vale anche per la giornata. Il **+** e il trascinamento propongono
la stanza della cella scelta.

Nel modulo **Report** scegli il riepilogo della settimana, l’informativa
privacy con presa visione o il consenso informato alla fisioterapia. Il riepilogo
si apre anche da **Agenda → Stampe PDF** con la settimana e i filtri selezionati. Nel centro il PDF presenta una sezione per stanza. Per privacy e consenso scegli
il paziente e verifica nome, domicilio e telefono prima di stampare. I dati provengono da **Gestione quotidiana → Pazienti**.
Per ottenere una scheda da compilare a mano scegli **Modello vuoto da compilare a mano**. **Stampa** apre la
stampa del PDF e **Scarica PDF** salva il documento.

[Modelli e fonti dei facsimili](docs/REPORT.md) · [Verifiche dell’agenda settimanale](docs/AGENDA.md#agenda-settimanale-e-stampe)

### Dalla visita svolta all’incasso

1. Entra in uno dei due profili e prenota una visita per **ieri alle 09:00**.
2. Nell’agenda di ieri scegli **Registra visita svolta**. Indica l’inizio effettivo,
   il terapista, **50 minuti** e un importo dimostrativo di **65,50 €**. Conferma.
   La visita compare come **Svolta**, con **65,50 € dovuti** e **0,00 € incassati**.
3. Quando ricevi il saldo, scegli **Registra incasso**, indica la data di oggi
   e la modalità (per esempio «Bonifico»). Conferma e riapri la stessa giornata.
   L’agenda conserva la durata effettiva e mostra **65,50 € incassati** con la data del saldo.

Dall’agenda si salda il residuo in euro della visita. In **Amministrazione** si possono
registrare anche acconti e rettifiche. L’operatore inserisce
l’importo e la modalità. Le condizioni economiche dei piloti restano aperte in DEC-006.

### Provare la posturale di gruppo

1. Scegli **Entra nel centro → Posturale di gruppo**. Come **Mese di attività**
   seleziona **giugno 2026** per provare anche le presenze di sedute già concluse.
2. Scegli **Nuovo gruppo**, assegna un nome e una stanza, imposta **2 posti** per
   questa prova e salva il programma con martedì alle 17:00 e giovedì alle 18:00.
   **Genera sedute del mese** crea le nove sedute di giugno. Ripetere il comando
   conserva le stesse sedute. Ogni seduta compare anche nell’agenda del giorno.
3. Scegli **Nuovo abbonamento**, seleziona un paziente e indica **20 maggio 2026**
   come data di sottoscrizione. Conferma, poi premi **Iscrivi al gruppo**.
   Il paziente ora compare nel registro di tutte e nove le sedute.
4. Ripeti per un secondo paziente. Puoi sottoscrivere un terzo abbonamento,
   ma l’iscrizione segnala i posti esauriti e lascia il paziente da iscrivere.
5. Seleziona una seduta conclusa e registra un presente e un assente. Il registro
   mostra un posto libero in quella seduta. Le altre conservano entrambi i posti occupati.

La [verifica dei gruppi](docs/GRUPPI.md) descrive concorrenza, isolamento e
ipotesi del centro. Le migrazioni V6 e V7 si applicano al volume esistente all’avvio.

### Provare i recuperi nel centro

1. Entra nel centro e apri **Posturale di gruppo**. Scegli un mese futuro con due
   gruppi dello stesso servizio, almeno un paziente iscritto al primo e un posto
   libero nel secondo. Genera le sedute di entrambi.
2. In **Programmi e presenze** scegli una seduta del primo gruppo. Nel registro,
   premi **Comunica assenza** e conferma l’ora effettiva della comunicazione.
   Per provare la FIFO, registra anche una seconda assenza con un orario diverso.
3. Apri **Recuperi e simulatore**. Scegli una seduta successiva compatibile nel
   mese dell’abbonamento. Per un diritto precedente alla pubblicazione indica i minuti
   di questa prova. **Simula abbinamento FIFO** mostra i candidati. Premi **Cerca il
   primo diritto idoneo**. Il simulatore mostra a chi è stato riservato il posto.
4. In **Regole e comunicazioni → Permessi** registra per il paziente il destinatario
   sintetico, il permesso per **Messaggio simulato** e la sua evidenza. Torna alla
   proposta e premi **Simula consegna** e poi **Simula rifiuto**. Se esiste un altro posto
   compatibile, compare una nuova proposta per lo stesso diritto. Consegnala e
   accettala. Con **Avanza a fine seduta** puoi poi registrare l’esito.
5. Per provare il silenzio, consegna un’altra proposta e premi **Avanza al termine
   della proposta**. Il diritto riporta *Mancata risposta* e il posto torna libero.
   L’avanzamento interessa tutti i recuperi del centro. Dopo averli conclusi, da
   **Orologio del simulatore** puoi scegliere **Riprendi tempo reale**.

Durata e decorrenza del termine sono parametri di collaudo. DEC-011 resta aperta
per i piloti. Scenari verificati e condizioni di ammissibilità sono descritti
nella [verifica dei recuperi](docs/RECUPERI.md).

### Annullare una seduta del centro

In **Posturale di gruppo → Programmi e presenze** seleziona mese, gruppo e seduta.
Scegli **Annulla seduta del centro**, inserisci un motivo facoltativo e conferma.
Il registro mostra chi era atteso, chi aveva già comunicato l’assenza e chi era
ospite in recupero. **Sedute aggiuntive da pianificare** elenca le aggiuntive del
gruppo per mese della seduta originaria. L’agenda conserva l’occorrenza annullata
e permette di riutilizzarne le risorse.

Nella demo locale collaudata, seleziona **dicembre 2026**, gruppo **Posturale
pomeriggio · annullamento centro**, seduta del **1 dicembre alle 15:00**. L’agenda
dello stesso giorno contiene anche la visita prenotata dopo il rilascio di stanza
e terapista. Per ripetere la prova su un volume nuovo basta generare un gruppo
e annullare una sua occorrenza. [Esiti del collaudo](docs/ANNULLAMENTI.md).

### Gestione quotidiana

- In **Pazienti** cerca un nominativo, oppure scegli **Nuovo paziente**. Puoi
  aggiornare recapito, domicilio, stato e indicazioni di disponibilità. La
  scheda elenca gli impegni futuri che richiedono verifica.
- In **Risorse** seleziona un terapista oppure, nel centro, una stanza o un
  macchinario. Modifica gli orari o scegli **Aggiungi indisponibilità**. Il
  centro può anche censire stanze e macchinari. Nella demo collaudata, **Sala
  quotidiana demo** mostra la visita coinvolta dalla manutenzione del 10 febbraio 2027.
- Per correggere il registro apri **Posturale di gruppo → Programmi e presenze**,
  scegli la seduta e premi **Rettifica esito** sul partecipante. Controlla
  l’anteprima e indica il motivo. **Gestione quotidiana → Rettifiche** raccoglie
  gli esiti applicati e le pratiche da riesaminare. Nella demo locale il gruppo
  **Posturale · registro quotidiano** di ottobre 2026 mostra entrambi i casi.

Regole dimostrative, concorrenza e risultati sono nella [verifica della gestione quotidiana](docs/GESTIONE_QUOTIDIANA.md).

### Amministrazione

1. Entra nel centro, apri **Amministrazione** e seleziona **novembre 2026** con i
   campi **Dal** e **Al**. Filtra per **Elia Serra demo**. Nella demo collaudata
   trovi la quota di **90 €**, l’acconto di **50 €** del 28 ottobre e il saldo
   di **40 €** del 10 novembre. Il residuo è **0 €**. Selezionando ottobre,
   l’acconto compare nel totale incassato di quel mese.
2. Su un nuovo abbonamento scegli il mese di competenza e premi **Registra dovuto**.
   Indica importo, condizioni e l’eventuale scadenza. Con **Registra incasso** puoi
   imputare un acconto o il saldo con data e modalità. Per correggere un importo
   scegli **Rettifica dovuto** o **Rettifica incasso** e indica il motivo.
3. Nello studio, per lo stesso novembre, **Viola Neri demo** mostra la visita
   svolta, la rettifica e il saldo ricevuto dall’agenda. **Esporta CSV** e
   **Stampa riepilogo** usano i dati e i filtri visualizzati.

Gli esempi nominativi sono sul volume locale collaudato. Su un volume nuovo
crea una visita svolta o un abbonamento per provare il percorso.
[Regole di calcolo e collaudo](docs/AMMINISTRAZIONE.md).

### Regole e comunicazioni

1. Nel **Centro → Regole e comunicazioni → Regole** scegli la versione da provare,
   oppure **Nuova bozza**. Indica decorrenza, limite posti, minuti dalla consegna,
   eventuale fascia serale e motivo. **Simula regole** mostra posti e termine del
   caso inserito. **Pubblica versione demo** rende la versione applicabile dalla
   decorrenza ai nuovi diritti e alle sedute ancora da generare.
2. In **Permessi** scegli il paziente e il canale. Registra il destinatario sintetico
   e l’evidenza per autorizzare o revocare il contatto. Il telefono assistito ha un
   permesso proprio. In **Proposte e risposte** scegli la proposta per simulare la
   consegna, registrare un esito tecnico o confermare il contatto telefonico.
3. Per simulare una risposta inserisci mittente e riferimento della proposta. Senza
   riferimento la risposta va in verifica. L’operatore può associarla a una proposta
   compatibile con il mittente, indicando il motivo, oppure archiviarla.
4. Sul volume locale trovi la **bozza v1** e le proposte del **4 dicembre 2026 alle
   13:00**. **Alba Fonti demo** mostra un invio fallito, uno incerto, la consegna e
   una risposta associata dall’operatore. **Bruno Fonti demo** mostra revoca del
   canale messaggi e accettazione telefonica. La pubblicazione è stata provata su
   una seconda istanza isolata.

[Comportamenti verificati e decisioni dei piloti](docs/REGOLE_COMUNICAZIONI.md).

### Verificare e arrestare

```powershell
docker compose -f infra/compose/compose.yaml ps -a
Invoke-RestMethod http://127.0.0.1:18080/actuator/health
.\scripts\verifica-demo.ps1
docker compose -f infra/compose/compose.yaml down
```

Lo script richiede PowerShell 7 e accetta `-BaseUrl` per una porta diversa.
L'esito atteso è `healthy` per app e db, `Exited (0)` per migrate e due righe
`OK` per lo smoke test. Il comando `down` conserva il volume e la cronologia Flyway.

### Sviluppo e test

Per Maven nativo selezionare Temurin 25 in `JAVA_HOME` e aggiungere la sua
cartella `bin` all'inizio del PATH della sessione. Testcontainers richiede il
motore Docker attivo. Dalla radice:

```powershell
Push-Location backend
.\mvnw.cmd -B -ntp verify
Pop-Location
```

Per modificare l'interfaccia con aggiornamento immediato, avviare prima la demo
sulla porta 18080. Con Node 26.13.1 e npm 11.20.0 selezionati, eseguire questi
comandi nella cartella `frontend`. Vite inoltra API, login e logout alla demo.

```powershell
npm.cmd ci
npm.cmd run dev
```

La suite Maven verifica i confini dei moduli, l'isolamento e i comandi HTTP su
PostgreSQL 18.7. Chrome ha completato il percorso di agenda nei due profili a
1280 e 360 pixel, dalla prenotazione al saldo. Gli esiti e le ipotesi demo sono nel [rapporto dell'agenda](docs/AGENDA.md).
Per la fondazione 0.1.0 consultare il [rapporto ambiente](docs/AMBIENTE.md) e
l'[ADR sulla build e sull'identità](docs/adr/0001-build-e-identita-demo.md).

## Obiettivi

- Prototipo riproducibile per un portfolio professionale pubblico.
- Verifica delle necessità di due piloti: professionista individuale domiciliare
  e centro con quattro terapisti e un amministratore distinto.
- Prodotto comune a più organizzazioni, con configurazioni e capacità distinte.

## Analisi incluse

| Documento | Copia completa per lettura | Testo per strumenti di sviluppo |
| --- | --- | --- |
| Analisi funzionale | [PDF](docs/analisi/01_Analisi_funzionale_v1.2.pdf) | [TXT](docs/analisi/01_Analisi_funzionale_v1.2.txt) |
| Analisi tecnica | [PDF](docs/analisi/02_Analisi_tecnica_v1.2.pdf) | [TXT](docs/analisi/02_Analisi_tecnica_v1.2.txt) |
| Matrice dei requisiti | [PDF](docs/analisi/03_Matrice_requisiti_v1.2.pdf) | [TXT](docs/analisi/03_Matrice_requisiti_v1.2.txt) |

Le copie PDF provengono dai tre Google Docs v1.2 verificati nella conversazione.
I TXT contengono tutto il testo del corpo, già confrontato con i documenti nativi;
l'appiattimento delle tabelle richiede il PDF o i cataloghi JSON per interpretarne
le colonne. I diagrammi sono visibili nel PDF tecnico e hanno sorgenti Mermaid
in `docs/cataloghi/diagrammi.json`.

I cataloghi in `docs/cataloghi/` conservano gli identificativi RF, RT e DEC.
`copertura.json` contiene le 235 relazioni fra 85 RF e 68 RT, con ruoli D/S/V.
Per provenienza, collegamenti Drive e integrità dei file, leggi
[docs/PROVENIENZA.md](docs/PROVENIENZA.md) e `docs/manifesto.json`.

## Perimetro dello sviluppo

I moduli attuali sono identity, catalog, scheduling, billing, groups, recovery, daily e reporting. Il contratto HTTP è in
[contracts/openapi.yaml](contracts/openapi.yaml). OIDC e collegamento a un canale di messaggistica reale restano da sviluppare. I parametri operativi
dei due piloti richiedono ancora il confronto con i referenti.

## Lavoro e tracciabilità

Il progetto segue Gitflow. Fino al rilascio della 1.0 si può lavorare
direttamente su `develop`, il ramo predefinito. Il primo rilascio su
`master` sarà la versione 1.0. Il flusso per funzionalità, rilasci e
correzioni urgenti è descritto in [AGENTS.md](AGENTS.md#sviluppo-e-rilasci-con-gitflow).

Ogni incremento deve indicare requisiti interessati, comportamento realizzato,
comandi eseguiti e risultati osservati. Conservare la distinzione fra progettato,
implementato e verificato. Le decisioni aperte non diventano approvate per effetto
di un valore usato nella demo. La matrice va aggiornata senza rinumerare gli ID.
