# Annullamento di una seduta di posturale · demo 0.6.0

## Dal calendario alla seduta aggiuntiva

In **Posturale di gruppo → Programmi e presenze**, il centro seleziona un’occorrenza e conferma l’annullamento. Può indicare il motivo. L’agenda giornaliera conserva la seduta con l’indicazione *Annullata dal centro*. Nella schermata del gruppo l’operatore ritrova la seduta aggiuntiva nel mese della seduta originaria e può consultare i partecipanti al momento dell’annullamento.

| Requisiti v1.2 | Comportamento verificato |
| --- | --- |
| RF-ANN-001/002 · RT-ANN-001 | Un’unica transazione annulla l’occorrenza, disattiva le allocazioni della stanza e del terapista, libera posti e impegni dei pazienti, conserva il registro e crea l’aggiuntiva. Una chiave univoca per organizzazione e origine protegge dagli invii ripetuti. L’audit conserva autore, istante e motivo. |
| RF-ANN-003 · RT-ANN-002, stato iniziale | L’aggiuntiva nasce *Da pianificare* (UNPLANNED), con un’identità propria e il riferimento all’origine. Data, risorse e partecipazioni saranno assegnate in una fase successiva. La fine del mese originario conserva l’aggiuntiva. |
| RF-ANN-004 · RT-ANN-003 | Il registro storico conserva identità e nome del paziente, partecipazione, abbonamento, posto e categoria. Per gli ospiti conserva anche diritto, proposta, stati, consegna e numero del tentativo eventualmente già prenotato. Gli aggiornamenti degli iscritti successivi all’annullamento lasciano integra la fotografia. |

Gli iscritti già assenti conservano traccia dell’assenza personale precedente. Un ospite con posto riservato o prenotato viene segnalato **da riconciliare**. La proposta risulta chiusa per annullamento del centro e il numero dei tentativi già assegnati resta invariato. Il diritto conserva la scadenza originaria. Il centro deciderà i benefici per ciascuna categoria secondo DEC-014. DEC-015 riguarda autorizzazione e modifiche del piano successivo. Una seduta con presenza già registrata o con esito definitivo di un recupero richiede una rettifica.

## Verifiche del 28 novembre 2026

- Build TypeScript/Vite e Compose completate. Il wrapper Maven ha superato 29 test, uno sui moduli e 28 di integrazione. La prova concorrente ha inviato due annullamenti con chiavi diverse ottenendo la stessa aggiuntiva. Anche la ripetizione con la chiave originale ha restituito l’esito già acquisito.
- Il test HTTP su PostgreSQL 18.7 ha congelato quattro posizioni, con un iscritto atteso, uno già assente, un ospite confermato e uno con proposta aperta. Ha verificato il rifiuto di una risposta alla proposta chiusa, l’esclusione della seduta dalle nuove iscrizioni e dai recuperi e la conservazione del registro dopo un’iscrizione successiva e a fine abbonamento. Il profilo domiciliare ha ricevuto HTTP 403. Nel contesto dell’altra organizzazione il ruolo applicativo ha letto zero aggiuntive e zero partecipanti storici.
- In Chrome l’annullamento della seduta del 1 dicembre 2026 alle 15:00 ha conservato tre categorie di partecipanti. Prima dell’annullamento una visita nello stesso intervallo riceveva conflitto. Dopo la conferma è stato possibile prenotarla dall’agenda con lo stesso paziente, la stessa stanza e lo stesso terapista. Il percorso è stato provato a 1280 e 360 pixel.
- Su una seconda istanza locale, la ricreazione dei contenitori app e database con lo stesso volume ha conservato identificativo dell’aggiuntiva, autore, motivo, partecipanti e nuova visita. Sulla demo principale la migrazione V9 ha aggiornato il volume 0.5.0. Il confronto con il collaudo precedente ha ritrovato i dati delle 18 sedute, delle 19 partecipazioni, dei due diritti e delle tre proposte preesistenti.
