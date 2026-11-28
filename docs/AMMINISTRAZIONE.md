# Amministrazione economica · demo 0.8.0

Da **Amministrazione** entrambi i profili possono consultare e correggere le posizioni economiche e registrare acconti o saldi. Nel centro, ogni abbonamento mensile compare nel mese di competenza con il proprio gruppo e paziente. L’operatore inserisce importo, condizioni concordate ed eventuale scadenza. La visita individuale acquisisce il dovuto quando si registra l’erogazione effettiva.

## Come leggere il riepilogo

| Valore | Calcolo |
| --- | --- |
| Dovuto di competenza | Somma dei dovuti aggiornati delle visite svolte nel periodo e degli abbonamenti con primo giorno del mese nel periodo. Una quota da definire ha importo nullo. Una quota esplicitamente gratuita vale zero. |
| Incassato nel periodo | Somma degli incassi aggiornati la cui data effettiva è compresa tra **Dal** e **Al**, estremi inclusi. Ogni incasso è imputato a una visita o un abbonamento. |
| Residuo attuale di competenza | Dovuto delle posizioni di competenza meno tutti gli incassi aggiornati imputati a quelle posizioni, anche in mesi diversi. |
| Dettaglio | Le posizioni entrano nella vista per competenza o per data di almeno un incasso. Per ciascuna si leggono tutti gli incassi, con indicazione di quelli fuori periodo, e lo storico delle rettifiche. |

Il filtro per paziente comprende anche i pazienti archiviati. La data della visita segue il fuso dell’organizzazione. Per vedere l’intero mese di un abbonamento selezionare anche il giorno 1. Il filtro temporale rilegge i valori con le rettifiche conosciute oggi.

## Operazioni e tracciabilità

- **Dovuto dell’abbonamento.** Il comando crea una sola obbligazione per periodo sottoscritto. La quota può precedere o seguire l’iscrizione ai posti. Annullamento del centro, aggiuntiva, assenza personale e recupero non generano movimenti economici.
- **Incasso.** L’operatore indica importo in euro entro il residuo, data effettiva e modalità. Dall’agenda **Registra incasso** propone il saldo integrale del residuo della visita, anche dopo un acconto.
- **Rettifica.** L’importo corretto sostituisce il valore efficace dell’originale. Un movimento aggiuntivo conserva riferimento, valore precedente, nuovo valore, motivo, autore e istante. Un incasso corretto a zero rimane consultabile. Per correggere data, modalità o imputazione si può azzerare l’incasso errato con motivazione e registrarne uno corretto. Se la diminuzione del dovuto porterebbe il saldo sotto zero, l’operatore verifica prima gli incassi imputati.
- **Persistenza.** Flyway V11 mantiene gli identificativi degli incassi individuali e delle ricevute di comando esistenti. Ogni scrittura verifica l’organizzazione della sessione e opera nella transazione serializzata per organizzazione. Versione della posizione e chiave di idempotenza proteggono da modifiche concorrenti e retry. PostgreSQL applica RLS anche al proprietario delle tabelle. Le viste usano i privilegi dell’invocante.
- **CSV e stampa.** Il browser genera entrambi dal riepilogo autorizzato già caricato. Il CSV UTF-8 con BOM usa il punto e virgola e i decimali con il punto. Ogni riga riporta formato `riabilapp-economia-v1`, organizzazione, intervallo, filtro paziente e valuta. Le righe `TOTALE` ripetono i tre valori della vista. `POSIZIONE` identifica origine e competenza, dovuto originale e aggiornato, residuo, condizioni e scadenza. `INCASSO` indica posizione, ID movimento, data, modalità, importo originale e aggiornato. `RETTIFICA` riferisce la posizione o il singolo incasso corretto. I campi testuali sono quotati e quelli interpretabili come formule vengono protetti. La stampa comprende organizzazione, filtri, importi e storico.

### Requisiti v1.2 interessati

| Requisiti | Evidenza nella demo |
| --- | --- |
| RF-PAG-001, RF-PAG-002 · RT-PAY-001, RT-PAY-002 | Erogazione individuale, competenza e incasso con date distinte. Riepilogo comune e saldo coerente con l’agenda. |
| RF-PAG-003, RF-PAG-004 · RT-PAY-003 | Quota manuale, acconti, correzioni di dovuto o singolo incasso con audit e ricalcolo. |
| RF-REP-001, RF-REP-004 · RT-REP-001, RT-REP-003 | Storico economico per paziente e periodo, stampa e CSV con identificativi stabili e filtri. |
| RF-ORG-002 · RT-SEC-002, RT-API-002, RT-TST-001 | Autorizzazione sul server, letture coerenti in una singola transazione, isolamento e scritture concorrenti verificate. |

DEC-006 resta aperta per tariffe, scadenze, trattamenti economici e modalità operative dei piloti. Per la demo sono stati scelti importi inseriti dall’operatore, incassi in euro imputati a una posizione e saldo minimo zero. Formati e viste definitivi richiedono la validazione di DEC-020. Il presente incremento copre la reportistica economica.

## Collaudo del 28 novembre 2026

| Prova | Esito |
| --- | --- |
| Build Windows | Temurin 25.0.5.1+2, Maven Wrapper 3.3.4 con Maven 3.10.2, Node 26.13.1 e npm 11.20.0. Build TypeScript/Vite 8.3.8 dal lockfile v3 riuscita. Docker Engine 29.5.3 e Compose 5.1.4 operativi. [Requisiti Spring Boot](https://docs.spring.io/spring-boot/system-requirements.html) e [requisiti Vite](https://vite.dev/guide/). |
| Suite Maven | Con `backend/mvnw.cmd -B -ntp verify` sono passati 1 test dei moduli e 35 test di integrazione su PostgreSQL 18.7. I nuovi casi coprono incasso a cavallo d’anno, retry simultanei, rettifiche concorrenti, limite del residuo, isolamento tra profili e saldo della visita da agenda. |
| Aggiornamento locale | Sulla versione 0.7.0 è stata creata per **Viola Neri demo** una visita svolta con un incasso di 75 €. Dopo V11 il browser ha ritrovato l’ID originario, rettificato l’incasso a 20 € e il dovuto a 70 €, poi saldato i restanti 50 € dall’agenda. |
| Abbonamento del centro | In Chrome per **Elia Serra demo** si è passati da quota da definire a 100 €, poi a 90 €. L’acconto di ottobre è stato corretto da 55 € a 50 €. Il saldo del 10 novembre è di 40 €. Novembre mostra dovuto 90 €, incassato 40 €, residuo attuale zero. Ottobre mostra dovuto zero e incassato 50 €. |
| Export e stampa | CSV filtrato con riferimento alla quota, due incassi, due rettifiche e tre totali. Verificati virgolette e separatore nei campi. La stampa A4 contiene il paziente, le date, i totali e le rettifiche. Nessun errore JavaScript o scorrimento orizzontale nella verifica a 360 px. |
| Persistenza e servizio | Percorso ripetuto su volume isolato. Dopo la ricreazione dei container sullo stesso volume, nuova autenticazione e rilettura degli stessi movimenti nei due profili. Smoke test dei due accessi e salute HTTP della demo locale verificati. |
