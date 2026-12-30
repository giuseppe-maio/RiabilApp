# Prova con amministrazione e terapista del centro

**Scheda da compilare con i referenti · RF-DEMO-006 · RT-DEM-002 · DEC-022.**

Copia la scheda in `piloti-locali/`. Registra il ruolo che svolge ciascuna azione. Il centro demo usa un accesso condiviso per il collaudo sintetico. La matrice dei permessi dei singoli operatori richiede il confronto di DEC-001. Usa un’istanza nuova per una ripetizione indipendente.

| Prima della prova | Da concordare |
| --- | --- |
| Codice sessione, data, ruoli del referente amministrativo, del terapista e dell’osservatore | |
| Release o commit, dispositivo e browser | |
| Procedura attuale, campione, ripetizioni e durata della rilevazione | |
| Soglie per tempi, conflitti, errori di contatto e assistenza | |

Dall’URL di `scripts/avvia-prova.ps1` scegli **Entra nel centro**. Usa il **GiornoVisite** e il **MesePosturale** indicati. Ripeti i casi con gli stessi dati sintetici nella procedura abituale e in RiabilApp. Misura ciascun percorso dalla richiesta alla conferma. Annota separatamente gli interventi dell’amministrazione e quelli del terapista.

All’accesso verifica le 12 visite individuali della settimana in **SettimanaAgenda**. Sul telefono apri **Filtri**. Filtra per terapista e usa **Stampe PDF** per ottenere il riepilogo filtrato. Per B1 seleziona **Giornaliera** e la data **GiornoVisite**.

| Caso | Azioni | Cosa osservare |
| --- | --- | --- |
| B1 · Conflitto macchina | Alle 09:00 c’è la visita di **Paziente Celeste** con Terapista 1, Stanza A e Macchinario A. Prova a prenotare Dario con Terapista 2, Stanza B e lo stesso macchinario. Riprova con Macchinario B. | Il conflitto riguarda la macchina condivisa. Conta prenotazioni riuscite, segnalazioni e lavoro manuale per trovare l’alternativa. RF-AGE-001, RF-RIS-003/004. |
| B2 · Ultimo posto | In **Posturale di gruppo** seleziona **Prova ordinaria**. Celeste e Dario occupano i due posti. Prova a iscrivere **Paziente Posturale 01**, già abbonato. | L’iscrizione aggiuntiva è respinta. Le sedute conservano le partecipazioni precedenti. RF-GRP-002/005, RF-ABB-002/004. |
| B3 · Assenza e risposta | Sulla prima seduta ordinaria comunica l’assenza di Celeste all’ora effettiva. In **Recuperi e simulatore** scegli la seduta di **Prova recuperi** delle 11 dello stesso giorno. Scegli **Simula abbinamento FIFO** e verifica che la simulazione lasci libero il posto, poi proponi il posto indicando i minuti concordati per questa prova. In **Regole e comunicazioni → Permessi** autorizza il destinatario sintetico di Celeste. Simula invio fallito, poi consegna. In **Proposte e risposte** inserisci il riferimento ricevuto e accetta. | Rileva tempo, telefonate/passaggi evitati o richiesti, errori di associazione e richieste di aiuto. Il fallimento non fa decadere il diritto. Dopo la risposta, il posto risulta prenotato una volta. RF-COM-001–006, RF-REC-013, DEC-011/013. |
| B4 · Annullamento del centro | Su una diversa seduta ordinaria seleziona **Annulla seduta del centro**, verifica giorno e risorse, conferma e consulta il registro originario. Verifica stanza e terapista nell’agenda. | Un’aggiuntiva da pianificare, partecipanti originari consultabili e risorse liberate. RF-ANN-001–004, DEC-014/015. |
| B5 · Quota mensile | In **Amministrazione** seleziona il mese dell’abbonamento di Dario. Registra quota di prova, scadenza facoltativa e un acconto. Esporta o stampa il riepilogo del paziente. | Registra tempo e verifiche manuali per riconciliare competenza, incassi e residuo. RF-PAG-002–004, RF-REP-004, DEC-006/020. |

### Misure osservate

Per ogni ripetizione registra i tempi in minuti e secondi, i passaggi manuali fuori e dentro il gestionale, gli errori e gli interventi del facilitatore. Indica se il risultato è completato, parziale o bloccato. Duplica le righe per ulteriori prove.

| Caso | Modalità | Ruolo | Tempo (min:s) | Passaggi manuali | Errori / assistenza | Esito e difficoltà |
| --- | --- | --- | --- | --- | --- | --- |
| B1 | Attuale | | | | | |
| B1 | RiabilApp | | | | | |
| B2 | Attuale | | | | | |
| B2 | RiabilApp | | | | | |
| B3 | Attuale | | | | | |
| B3 | RiabilApp | | | | | |
| B4 | Attuale | | | | | |
| B4 | RiabilApp | | | | | |
| B5 | Attuale | | | | | |
| B5 | RiabilApp | | | | | |

### Esito dei referenti

| Domanda | Riscontro |
| --- | --- |
| Per quali casi è stata raggiunta la soglia concordata, e con quale campione? | |
| Quali eccezioni richiedono ancora verifica da parte di una persona? | |
| Quali permessi, termini e modalità di contatto vanno concordati? | |
| Cosa correggere o ripetere, chi se ne occupa e quando? | |
| Valutazioni distinte di amministrazione e terapista, data e decisione | |
