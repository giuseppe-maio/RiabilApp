# Prova con il professionista domiciliare

**Scheda da compilare con il referente · RF-DEMO-006 · RT-DEM-002 · DEC-022.**

Copia questa scheda in `piloti-locali/`. Registra solo il codice della sessione, il ruolo e osservazioni prive di riferimenti ai pazienti. Il professionista e l’osservatore concordano prima della prova i casi, la durata della rilevazione, il numero di ripetizioni e le condizioni di successo. Un campo vuoto indica una misura da raccogliere.

| Prima della prova | Da concordare |
| --- | --- |
| Codice sessione, data, ruolo del referente e dell’osservatore | |
| Release o commit, dispositivo e browser | |
| Procedura attuale usata per il confronto | |
| Campione, ripetizioni, ordine delle due prove | |
| Soglie di successo per tempo, errori e assistenza | |

Apri l’URL restituito da `scripts/avvia-prova.ps1`. Scegli **Entra nello studio**. Usa il **GiornoVisite** mostrato dallo script. Ripeti ogni caso prima nella procedura abituale con gli stessi dati sintetici e poi nella demo. Cronometra dall’inizio dell’azione alla conferma visibile. Conta come passaggio manuale anche una verifica fatta fuori dall’app.

All’accesso verifica le 12 visite domiciliari della settimana in **SettimanaAgenda**. In **Report** scarica il PDF settimanale e un facsimile per uno dei pazienti. Per la stampa puoi usare anche **Agenda → Stampe PDF**. Sul telefono trovi **Amministrazione** nel **Menu**. Per A1 e A2 seleziona **Giornaliera** e il giorno indicato in **GiornoVisite**.

| Caso | Azione del professionista | Cosa controllare |
| --- | --- | --- |
| A1 · Trasferimento | Nell’agenda trovi **Paziente Alba** alle 09:15 per 45 minuti. Prenota **Paziente Bruno** nell’altro domicilio alle 10:20. Prova poi le 10:30. | Il primo orario segnala il conflitto. Il secondo viene salvato una volta. Registra quanto è chiaro il motivo e quanto tempo serve per correggere. RF-AGE-005/006, DEC-003. |
| A2 · Visita e incasso | Su Alba registra inizio 09:15, 50 minuti effettivi e 65,50 € dovuti. Controlla l’agenda prima di registrare l’incasso. In Amministrazione registra un acconto di 20 € e salda 45,50 € dall’agenda. | Dopo la visita risultano 65,50 € dovuti e zero incassati. Il saldo chiude il residuo. Verifica paziente, periodo e totale nel CSV. RF-PAG-001/002, RF-REP-004, DEC-006. |
| A3 · Cambio del programma | Sposta o annulla la visita di Bruno con una motivazione sintetica. Consulta di nuovo la giornata e prova a utilizzare il tempo liberato. | L’agenda conserva lo storico e la nuova disponibilità. Annota eventuali passaggi su carta o telefono. RF-AGE-003/004. |

### Misure osservate

Compila una riga per caso, modalità e ripetizione. Duplica le righe necessarie. Conta gli errori che l’operatore deve correggere e gli interventi del facilitatore. Indica se il caso è completato, parziale o bloccato.

| Caso / ripetizione | Modalità | Tempo (min:s) | Passaggi manuali | Errori / interventi | Esito e difficoltà |
| --- | --- | --- | --- | --- | --- |
| A1 | Attuale | | | | |
| A1 | RiabilApp | | | | |
| A2 | Attuale | | | | |
| A2 | RiabilApp | | | | |
| A3 | Attuale | | | | |
| A3 | RiabilApp | | | | |

### Esito del referente

| Domanda | Riscontro |
| --- | --- |
| Quali casi raggiungono le soglie concordate? Riporta scarti e casi incompleti. | |
| Quali durate, tempi di trasferimento e modalità di incasso vanno confermati? | |
| Quale correzione ha priorità, chi la verifica e quando? | |
| Valutazione del professionista, data e decisione sulla prova successiva | |
