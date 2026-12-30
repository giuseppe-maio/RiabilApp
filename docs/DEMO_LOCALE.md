# RiabilApp 0.11.0 · Prova per studio e centro

## Primo avvio su Windows

1. Avvia Docker Desktop in modalità container Linux. Per il primo avvio occorrono una connessione Internet e PowerShell 7.3 o successivo.
2. Estrai lo ZIP. Apri PowerShell nella cartella che contiene `scripts`, `infra`, `backend` e `frontend`.
3. Esegui questi comandi e conserva il valore di **Progetto** se vuoi riprendere la prova in un altro momento.

```powershell
$prova = ./scripts/avvia-prova.ps1
$prova.Progetto
$prova.URL
$prova.Scenari
```

Apri l’URL nel browser dello stesso computer. Ogni nuova esecuzione prepara un database indipendente con dati sintetici. Studio e centro possono usare lo stesso pacchetto sui rispettivi computer.

## Orientarsi nella build aggiornata dai sorgenti

Il nome dell’organizzazione apre il catalogo. Su uno schermo stretto seleziona **Menu** per le altre aree e per **Cambia profilo**. In Agenda scorri la settimana dentro la griglia, seleziona un giorno oppure passa a **Giornaliera**. Nel centro apri **Filtri** per scegliere terapista e stanza. Ogni pulsante sotto **Filtri attivi** rimuove un singolo criterio.

Se lasci una scheda in modifica, scegli **Resta** per continuare oppure **Esci senza salvare**. Se la risposta a un comando va persa, verifica il risultato prima di inviare valori diversi. Dopo il cambio di profilo riapri la scheda dall’elenco dell’organizzazione corrente.

## Cosa provare

- **Entra nello studio.** La settimana contiene dodici pazienti prenotati per visite domiciliari. Seleziona un **+** per aggiungere una visita. Per cambiare un orario o un giorno usa **Sposta** o trascina la visita, inserisci il motivo e conferma.
- **Entra nel centro.** Sotto ogni giorno trovi **Stanza A** e **Stanza B**, con visite e sedute di gruppo nella rispettiva colonna. Scegli una stanza in **Filtra per stanza** e, se vuoi, anche un terapista. Apri **Stampe PDF** per il riepilogo con gli stessi filtri. In **Posturale di gruppo** trovi i programmi per il mese indicato da **MesePosturale**.
- **Report.** Per provare l’informativa privacy e il consenso informato scegli **Ada Olmi demo** nello studio o **Anna Fonti demo** nel centro. Verifica nome, domicilio e telefono, poi premi **Stampa** o **Scarica PDF**. Puoi anche stampare l’agenda settimanale. Il riepilogo economico include un incasso sintetico di 65 € nello studio e 80 € nel centro.

**SettimanaAgenda** indica il lunedì dei dodici appuntamenti. Se avvii la prova sabato o domenica, è il lunedì successivo. Puoi ritrovare quella settimana anche in seguito inserendo la data nel campo **Settimana del**. Con **Cambia profilo** torni ai due ingressi. Le schede in `docs/piloti` propongono ulteriori casi da provare.

## Riprendere la stessa prova

Nella cartella estratta, sostituisci il valore tra virgolette con il nome di progetto conservato al primo avvio. Il primo comando avvia i servizi esistenti e il secondo mostra l’indirizzo del browser.

```powershell
$progetto = 'nome-del-progetto-conservato'
docker compose -p $progetto -f infra/compose/compose.yaml start
docker compose -p $progetto -f infra/compose/compose.yaml port app 8080
```

Per sospendere la prova conservando le modifiche usa `docker compose -p $progetto -f infra/compose/compose.yaml stop`.
