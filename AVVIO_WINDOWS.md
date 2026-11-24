# Avvio sulla workstation Windows

## 1. Estrai la cartella

L'archivio contiene una cartella radice chiamata `RiabilApp`.
Scegli una directory di lavoro locale, ad esempio
`C:\Users\NomeUtente\source`, e usa **Estrai tutto** dall'Esplora file.
Se `source` non esiste, creala. La cartella da aprire nel client sarà quindi
`C:\Users\NomeUtente\source\RiabilApp`.

Verifica che `README.md` e `AGENTS.md` siano immediatamente dentro la cartella
che apri. Se l'estrazione crea una cartella intermedia con il nome dell'archivio,
apri la sottocartella `RiabilApp` che contiene questi file.

## 2. Apri il progetto locale

Nel client desktop seleziona **Codex**. Aggiungi o apri un progetto locale e
seleziona la cartella `RiabilApp`; nella guida Windows l'azione è indicata come
**Add new project** e si può usare **Ctrl+O**. La lingua e la versione del client
possono cambiare il testo del comando. Scegli l'esecuzione sul computer locale
se il client presenta una scelta dell'ambiente di lavoro.

La documentazione distingue un progetto locale collegato a una cartella da
un progetto ChatGPT che organizza conversazioni e fonti. Per modificare questi
file serve il progetto locale. Il client Windows supporta l'agente nativo con
PowerShell; questa è la modalità iniziale proposta per questa workstation.

## 3. Avvia la prima attività

Apri `PRIMO_MESSAGGIO.txt`, copia il contenuto e invialo in una nuova conversazione
Codex dentro il progetto locale. Il primo lavoro controllerà gli strumenti
presenti e userà i documenti di questa cartella come contesto.

L'installazione del client non implica che Git, JDK, Node o Docker siano già
presenti. Il controllo locale stabilirà cosa è disponibile e quali installazioni
sono necessarie. Non è richiesta una copia manuale di questa conversazione:
il contesto operativo e le specifiche sono inclusi nel pacchetto.

## Risultato atteso della prima attività

- Riepilogo degli strumenti rilevati, delle versioni e delle eventuali mancanze.
- Repository Git locale inizializzato, se Git è disponibile e non esiste già.
- Fondazione backend/frontend/database coerente con le versioni verificate.
- Comandi di avvio e risultati dei controlli documentati.
- Eventuali blocchi precisi, senza dichiarare riuscita una build non eseguita.

## Riferimenti ufficiali consultati il 23 novembre 2026

- [Client Windows](https://learn.chatgpt.com/docs/windows/windows-app)
- [Progetti e conversazioni](https://learn.chatgpt.com/docs/projects)
- [Guida iniziale](https://learn.chatgpt.com/docs/quickstart)
