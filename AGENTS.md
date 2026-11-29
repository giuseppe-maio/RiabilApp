# RiabilApp — istruzioni di lavoro

## Contesto e fonti

Comunica con l'utente in italiano. Leggi `README.md`, `docs/CONTESTO.md` e le tre
analisi v1.2 indicate nel README. Usa i TXT per il testo completo, i PDF per
diagrammi e tabelle, e i JSON per gli identificativi e le relazioni. Il pacchetto
è una fotografia v1.2; eventuali istruzioni successive dell'utente hanno priorità.

Mantieni RF, RT e DEC stabili. Non affermare che un requisito sia implementato
solo perché compare nella specifica. Le scelte tecniche sono proposte da
verificare al bootstrap. Conserva lo stato documentato delle decisioni:
DEC-008 e DEC-012 sono confermate; DEC-011 resta aperta per i termini applicabili.
Un dato dimostrativo non approva una regola operativa dei piloti.

## Ambiente locale

Opera nella cartella aperta dall'utente. Controlla file e repository esistenti
prima di modificare o inizializzare Git; conserva il lavoro già presente.
Rileva sistema, shell, Git, Java/JDK, Node/npm, Docker e Compose. Distingui
presenza dell'eseguibile, versione e funzionamento del servizio Docker.
Usa comandi compatibili con la shell osservata; su Windows gestisci correttamente
i percorsi e prova `npm.cmd` se l'invocazione di `npm.ps1` è impedita.
Per l'avvio usa l'agente Windows nativo e la cartella locale scelta dall'utente;
valuta WSL2 solo se serve al flusso effettivo o è già lo standard dell'utente.

Verifica versioni e compatibilità con fonti ufficiali prima di generare build.
Registra versioni effettive, wrapper e lockfile. Se serve correggere una proposta
tecnica incompatibile, documenta motivo e modifica minima in `docs/adr/`.
Se manca uno strumento, prosegui il lavoro indipendente possibile e indica
esattamente quale prerequisito impedisce il successivo comando. Le autorizzazioni
per installazioni e modifiche di sistema seguono le istruzioni dell'utente e
le regole del client; queste istruzioni non le sostituiscono.

## Implementazione

Procedi per incrementi piccoli e verificabili. Mantieni il monolite modulare,
l'isolamento tra organizzazioni e i due profili del prodotto. Demo e test usano
dati sintetici; le integrazioni esterne partono con simulatori sostituibili.
Collega le modifiche ai requisiti e aggiorna la documentazione pertinente.
Usa verifiche sostanziali per persistenza, concorrenza e isolamento secondo l'AT.
Riporta sempre cosa è stato eseguito, cosa ha funzionato e cosa resta da verificare.

La prima attività richiesta nel messaggio di avvio riguarda ambiente, repository
locale e fondazione eseguibile. La pubblicazione del repository e il rilascio
dei servizi saranno attività successive, secondo le istruzioni dell'utente.

## Sviluppo e rilasci con Gitflow

Il ramo predefinito è `develop`. Fino al rilascio della versione 1.0 si può
lavorare e pubblicare i commit direttamente su `develop`. `master` rimane
vuoto fino al primo rilascio 1.0.

Per le funzionalità in Gitflow, apri `feature/*` da `develop` e reintegra
il lavoro in `develop`. Per preparare un rilascio, apri `release/*` da
`develop`. Alla pubblicazione, unisci il ramo di rilascio in `master`,
applica il tag di versione (es. `v1.0.0`) su `master` e riporta le modifiche
in `develop`. Per correggere una versione pubblicata, apri `hotfix/*` da
`master` e chiudilo su entrambi i rami, con un nuovo tag su `master`.
