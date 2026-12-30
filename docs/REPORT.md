# Report

La voce **Report** apre i documenti dello studio o del centro. La scorciatoia **Agenda → Stampe PDF** apre il riepilogo con la settimana, il terapista e l’eventuale stanza selezionati. È possibile cambiare i filtri prima della stampa. Per un facsimile scegli il paziente e controlla i recapiti oppure seleziona **Modello vuoto da compilare a mano**. Se il browser blocca la scheda di stampa, usa **Scarica PDF**. Il riepilogo economico è in sola lettura. Per registrare un incasso vai in **Amministrazione**.

| Documento | Dati e formato |
| --- | --- |
| Riepilogo della settimana | Da lunedì a venerdì, visite e gruppi nel fuso dell’organizzazione. PDF A4 orizzontale con intestazioni ripetute. Nel centro ogni stanza inizia su una nuova pagina. Si applicano i filtri per stanza e terapista. |
| Informativa privacy e presa visione | Facsimile A4 intestato al paziente con nome, domicilio e telefono. Firma per ricevuta. |
| Consenso informato alla fisioterapia | Stessa anagrafica, con campi per la proposta, i rischi individuali, la decisione e le firme. |
| Riepilogo economico | Consultazione per periodo e paziente. Stampa e CSV condividono dati e formato con Amministrazione. |

Per entrambi i facsimili, scegli il paziente dall’elenco e controlla i dati mostrati prima di stampare o scaricare il PDF. Un domicilio o telefono assente è indicato come «Non registrato». Puoi aggiornare i recapiti in **Gestione quotidiana → Pazienti**. Per una scheda da compilare a mano seleziona esplicitamente **Modello vuoto da compilare a mano**.

## Confini del modulo

Il package Spring Modulith `it.riabilapp.reporting` contiene il controller delle letture per i report, la proiezione economica e l’elenco dei nominativi. `GET /api/v1/reports/patients` restituisce soltanto ID e nome nella sessione autorizzata. L’API economica mantiene il percorso `GET /api/v1/admin/report`, i parametri e il permesso `billing.report`. I comandi economici appartengono a `billing`.

La lettura `GET /api/v1/reports/patients/{id}` usa il permesso anagrafico `daily.manage` e restituisce nome, domicilio e telefono del solo paziente selezionato nell’organizzazione corrente (RF-PAZ-001/002, RT-DAT-003). I documenti usano i recapiti dell’anagrafica del paziente.

Nel frontend, `src/reporting/` contiene la pagina Report, i tre modelli PDF, il riepilogo economico stampabile e l’export CSV. Per la settimana il modulo interroga la lettura autorizzata dell’agenda e usa la stessa composizione delle celle della vista interattiva. Il generatore PDF con i suoi caratteri viene caricato al primo utilizzo. Il riepilogo economico è consultabile anche in Amministrazione, che aggiunge al componente le proprie azioni di registrazione e rettifica.

## Facsimili e fonti

- **Privacy.** Il modello descrive la gestione dei dati per appuntamenti, cura e adempimenti fiscali. La firma attesta la ricezione dell’informativa. Il titolare completa recapiti, destinatari, conservazione e gli eventuali trasferimenti. Il riferimento per la struttura è il manuale dell’Ordine dei medici di Messina. Per la base giuridica dei trattamenti necessari alla cura si è seguito il chiarimento del Garante. [Manuale con facsimile](https://www.omceo.me.it/wp-content/uploads/2024/05/Manuale-Privacy-Linee-guida-per-gli-adempimenti.pdf) · [Garante, provvedimento del 14 maggio 2026](https://www.garanteprivacy.it/web/guest/home/docweb/-/docweb-display/docweb/10263774)
- **Fisioterapia.** Il modulo prevede trattamento proposto, obiettivi, rischi specifici, precauzioni, alternative e conseguenze della rinuncia. Dopo il colloquio il paziente può indicare adesione, limiti o rifiuto. Sono previsti data e firme di paziente e fisioterapista. L’esempio pubblico adattato è la scheda «Consenso informato al trattamento fisioterapico» dell’ASL di Pescara. [Procedura e modulo dell’ASL di Pescara](https://www.ausl.pe.it/DownloadAllegatoAtti.jsp?id=83511) · [Legge 219/2017](https://www.gazzettaufficiale.it/eli/id/2018/01/16/18G00006/sg)

I due facsimili sono modelli cartacei da personalizzare per lo studio e per la prestazione. Generare un PDF non registra una firma o un permesso di comunicazione nell’app. DEC-019 e DEC-020 mantengono aperti gli aspetti di conservazione e dei formati definitivi dei piloti.

## Verifiche

Il collaudo delle schede precompilate del 29 novembre 2026 comprende 41 test Maven superati. La prova HTTP legge i recapiti aggiornati dopo una modifica concorrente e verifica il rifiuto di una lettura anonima o da un’altra organizzazione. In Chrome, per entrambi i profili, stampa e download hanno prodotto lo stesso testo su una pagina A4 per ciascun documento. Sono stati provati anche cambio paziente, recapiti assenti, modello vuoto e ripresa dopo un errore di caricamento.

Il 29 novembre 2026 il test Modulith e i 39 test di integrazione sono passati. I test HTTP verificano anche il rifiuto delle richieste anonime all’elenco nominativi e la corrispondenza di ID e nomi con l’organizzazione autenticata.

In Chrome sono stati verificati l’accesso diretto dal menu e dalla settimana filtrata, la stampa e il download dei PDF. Il riepilogo economico ha prodotto CSV byte per byte identici da Report e da Amministrazione. La stampa economica è stata impaginata in A4 e il modulo per registrare un incasso è stato riaperto in Amministrazione. Per la verifica con 80 visite e una seduta di gruppo si veda il [collaudo della settimana](AGENDA.md#verifiche-del-29-novembre-2026).
