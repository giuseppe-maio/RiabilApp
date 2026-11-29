# Collaudo dei piloti e distribuzione della demo locale

## Preparare una sessione

Usa PowerShell 7.3 o successivo e un motore Docker attivo con Compose e container Linux. Dalla radice del checkout esegui i comandi seguenti. Copia le schede in una nuova cartella locale per ogni sessione.

```powershell
$prova = ./scripts/avvia-prova.ps1
$prova | Format-List
$prova.Scenari | Format-List
$schede = New-Item -ItemType Directory -Path (Join-Path 'piloti-locali' $prova.Progetto) -Force
Copy-Item docs/piloti/*.md -Destination $schede.FullName
```

Apri l’URL della prova. Nella versione locale 0.11.0 **SettimanaAgenda** indica il lunedì dei 12 pazienti prenotati per organizzazione. **GiornoVisite** è ieri nel fuso Europe/Rome, **MesePosturale** è il mese successivo. Per i casi della singola giornata scegli **Agenda → Giornaliera**. Ogni esecuzione prepara due organizzazioni sintetiche, un progetto Compose e un volume propri. Per ricominciare ripeti il comando e usa il nuovo URL. Per sospendere e riprendere gli stessi dati usa `docker compose -p $prova.Progetto -f infra/compose/compose.yaml stop` e poi `docker compose -p $prova.Progetto -f infra/compose/compose.yaml start`. Recupera l’indirizzo con `docker compose -p $prova.Progetto -f infra/compose/compose.yaml port app 8080`.

| Chi partecipa | Punto di partenza | Evidenza da raccogliere |
| --- | --- | --- |
| Professionista domiciliare | [Scheda studio](piloti/STUDIO.md). Alba è in agenda alle 09:15 | Tempo e passaggi per verificare trasferimenti, registrare il lavoro svolto, riconciliare incassi e gestire un cambio di programma |
| Amministrazione e terapista | [Scheda centro](piloti/CENTRO.md). Celeste è in agenda alle 09:00. Il gruppo ordinario ha due posti occupati e quello di recupero un posto libero | Conflitti di risorse, ultimo posto, tempi e interventi nei recuperi, errori di contatto, annullamento e quota |

Prima della sessione concordare condizioni iniziali e soglie. Usare gli stessi casi sintetici nella procedura abituale e nella demo. Annotare anche i tentativi incompleti e raccogliere separatamente le valutazioni di chi svolge il lavoro. Le schede compilate si conservano in `piloti-locali/`, esclusa da Git. RF-DEMO-006 e DEC-022 richiedono queste rilevazioni per valutare l’utilità dei due percorsi.

## Conservare lo stato e provarne il ripristino

Da una demo in esecuzione crea un archivio locale con un nome nuovo. Lo script accetta anche il progetto principale `riabilapp-demo`. Conserva archivio e impronta per la verifica successiva.

```powershell
$file = Join-Path $env:TEMP ("riabilapp-" + [guid]::NewGuid() + ".dump")
$copia = ./scripts/backup-demo.ps1 -Progetto $prova.Progetto -Archivio $file
$copia | Format-List
$ripristino = ./scripts/avvia-prova.ps1 -Archivio $copia.Archivio -SHA256 $copia.SHA256
$ripristino | Format-List
```

Usa una copia prodotta dalla demo di provenienza nota. Il ripristino controlla SHA-256 prima di creare il progetto, importa lo schema applicativo in una singola transazione su un database vuoto e verifica accessi e isolamento dei profili. Apri la giornata, il mese e i registri usati prima della copia. Per verificare un recupero controlla il diritto, la proposta, l’esito e il posto assegnato. Per un annullamento controlla anche il registro originario e l’aggiuntiva.

**Prova tecnica del 28 novembre 2026.** Copia logica con PostgreSQL 18.7 e ripristino su un volume separato in 31,2 secondi con immagini disponibili in locale. Conteggi e impronte del contenuto di tutte le 34 tabelle, inclusa la storia Flyway, e valore della sequenza identici prima e dopo. In Chrome sono stati riletti proposte accettate, autorizzazioni e contatti simulati. La suite Maven ha superato un test dei confini modulari e 37 test d’integrazione, inclusi conflitti, concorrenza e isolamento. La misura di ripristino appartiene a questo ambiente Windows e a questo dataset.

Per una prova di interruzione, il referente registra le operazioni pendenti con identificativi sintetici. Alla riapertura verifica prima lo stato di ciascuna operazione nell’agenda o nel registro e reinserisce solo quelle mancanti. I piloti devono concordare responsabili, procedura durante il fermo, frequenza delle copie, perdita massima di dati e tempo massimo di ripresa (DEC-017/018).

## Cosa trova un valutatore

| Obiettivo | Evidenza riproducibile |
| --- | --- |
| Avvio, scenari e ripetizione · RF-DEMO-001/002/003, RT-DEM-001 | README, script di avvio della prova, migrazioni e scenari sintetici |
| Comunicazioni simulate · RF-DEMO-004 | [Regole e comunicazioni](REGOLE_COMUNICAZIONI.md), [recuperi](RECUPERI.md) e suite HTTP del centro |
| Risultati tecnici · RF-DEMO-005, RT-DEM-002, RT-TST-004 | [Workflow del repository](../.github/workflows/demo.yml), rapporti dei test e distinte delle dipendenze associati al commit |
| Continuità · RF-OPS-001, RT-OPS-004 | Copia, ripristino e rilettura descritti sopra. Backup pianificati, ripristino a un istante preciso e obiettivi operativi richiedono il progetto d’esercizio |
| Riscontro umano · RF-DEMO-006, DEC-022 | Due schede con procedura abituale, tempi, passaggi, errori, interventi ed esito firmato dai ruoli coinvolti |

La pubblicazione riguarda il codice e il kit di prova sintetico nel repository GitHub. L’app espone la porta sul loopback del computer che esegue Docker. Il simulatore registra i contatti nel database locale. Il profilo demo offre ingressi predefiniti per le due organizzazioni. Un servizio Internet o l’impiego di dati personali richiedono una destinazione, un’identità operativa, ruoli, protezione e conservazione dei dati concordati (DEC-001/017/018/019/021). La scelta di una licenza rimane aperta. DEC-008 e DEC-012 sono confermate. Per DEC-011 i termini applicabili restano da concordare.
