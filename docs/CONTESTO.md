# Contesto e baseline di RiabilApp

## Origine e obiettivi

Le analisi v1.2 sono state preparate e aggiornate con il committente del progetto
in una precedente conversazione. Questo riepilogo facilita l'avvio del lavoro
locale e non sostituisce i requisiti completi.

Il progetto ha tre scopi: portfolio per candidature professionali, verifica delle
esigenze amministrative e operative dei piloti, ed evoluzione verso un prodotto
riutilizzabile da più organizzazioni.

I due piloti sono un professionista individuale prevalentemente domiciliare e un
centro con quattro terapisti e un amministratore distinto. Il singolo gestisce
principalmente la propria disponibilità; il centro gestisce anche stanze e
macchinari condivisi. Gruppi, abbonamenti e recuperi appartengono al profilo centro.

## Regole centrali già acquisite

- Il recupero riguarda soltanto la ginnastica posturale di gruppo in abbonamento.
  Le prestazioni individuali hanno un corrispettivo riferito alla prestazione
  effettivamente fruita e non generano recuperi; tempi e modalità di incasso
  restano da definire in DEC-006.
- La seduta di gruppo occupa terapista e stanza per tutta la durata. Capienza e
  frequenza sono parametri del centro; 20 persone e 2 sedute a settimana sono
  valori di riferimento del caso discusso, non costanti universali.
- L'abbonamento dura un mese, solitamente solare; le iscrizioni avvengono nel
  mese corrente per il successivo. La sua scadenza limita i diritti originari.
- Il primo recupero mancato per motivi personali può essere recuperato una sola
  ulteriore volta. Si conserva lo stesso diritto originario: una sola presenza
  sostitutiva e, al massimo, due tentativi di partecipazione al recupero.
- DEC-008 confermata: dopo il primo recupero mancato il diritto ancora valido
  rientra con nuova priorità FIFO basata sull'istante di rientro. L'operazione
  registra il nuovo istante una sola volta anche in caso di retry.
- DEC-012 confermata: il rifiuto esplicito valido chiude la proposta e attiva una
  nuova ricerca/proposta compatibile sullo stesso diritto, mantenendo la priorità.
  Se non ci sono alternative il diritto resta in attesa. Il rifiuto non è assenza.
- In assenza di risposta la proposta originaria resta invariata fino al termine
  applicabile. Alla sua scadenza senza risposta decadono proposta e diritto.
  Il documento interpreta i termini come termine di risposta alla proposta.
  DEC-011 resta aperta per durata, decorrenza, finestra serale e condizioni di
  comunicazione/consegna: non introdurre una durata predefinita come approvata.
- Distinguere NO_RESPONSE, LAST_RECOVERY_MISSED e SUBSCRIPTION_END. Un problema di
  trasporto non dimostra da solo il silenzio del paziente. Una risposta acquisita
  in tempo e processata in ritardo non va scambiata per mancata risposta.
- L'annullamento del centro genera una seduta di gruppo aggiuntiva separata dagli
  abbonamenti esistenti; non confonderla con il diritto personale a un recupero.
- DEC-009: la prima disponibilità indicata dal paziente e una fine indisponibilità
  soltanto stimata mantengono la rispettiva qualificazione. Restano da definire
  i dettagli operativi non confermati nella decisione.

## Prima sequenza di sviluppo

1. Ambiente locale, struttura, build, migrazioni e avvio riproducibile.
2. Agenda individuale nei due profili, persistenza, isolamento e conflitti risorse.
3. Gruppi, iscrizioni, abbonamenti e presenze.
4. Diritti e proposte di recupero governati da configurazione versionata.
5. Integrazioni e funzioni amministrative, verifica con i piloti e pubblicazione.

La fondazione con dati sintetici può iniziare. I dettagli operativi dell'agenda
dipendono in particolare da DEC-001 (ruoli), DEC-002 (prestazioni e risorse) e
DEC-003 (spostamenti); si possono usare fixture dichiarate, senza chiudere le DEC.

## Tracciabilità

La baseline contiene 85 RF, 68 RT e 235 relazioni D/S/V. Ogni RF ha almeno una
realizzazione diretta progettata. La copertura è progettuale: non è una misura
dell'avanzamento dell'implementazione. Il registro conserva 22 decisioni, delle
quali 20 restano aperte almeno in parte. DEC-008 e DEC-012 restano referenziate,
ma non sono condizioni aperte della copertura.
