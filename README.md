# RiabilApp

Demo locale 0.2.0 per Windows. Baseline delle analisi **v1.2** del 23 novembre 2026.

## Stato effettivo

La demo consente di prenotare, spostare e annullare prestazioni individuali
nello studio domiciliare e nel centro, consultando l'agenda giornaliera e il catalogo.
Il server assegna l'organizzazione alla sessione e
PostgreSQL applica Row Level Security. Nel centro sono presenti quattro terapisti
e un amministratore distinto. Identità e prestazioni sono sintetiche.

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

Il comando di avvio applica automaticamente le migrazioni V3 e V4 anche su
un volume già inizializzato dalla versione 0.1.0.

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
1280 e 360 pixel. Gli esiti e le ipotesi demo sono nel [rapporto dell'agenda](docs/AGENDA.md).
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

I moduli attuali sono identity, catalog e scheduling. Il contratto HTTP è in
[contracts/openapi.yaml](contracts/openapi.yaml). Erogazione e incasso individuale,
gruppi, recuperi, OIDC e messaggistica restano da sviluppare. I parametri operativi
dei due piloti richiedono ancora il confronto con i referenti.

## Lavoro e tracciabilità

Ogni incremento deve indicare requisiti interessati, comportamento realizzato,
comandi eseguiti e risultati osservati. Conservare la distinzione fra progettato,
implementato e verificato. Le decisioni aperte non diventano approvate per effetto
di un valore usato nella demo. La matrice va aggiornata senza rinumerare gli ID.
