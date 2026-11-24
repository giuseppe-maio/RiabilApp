# Ambiente e verifica del primo incremento

**23 novembre 2026 · Windows x64 · RiabilApp 0.1.0.** La demo parte da PowerShell con Docker Desktop. Espone una UI e un'API sulla stessa origine a `127.0.0.1:18080`. Lo schema PostgreSQL e i cataloghi dei due profili sopravvivono alla ricreazione dei container.

## Rilievo iniziale

Cartella aperta: `E:\Progetti\personal\RiabilApp`. `Get-ChildItem -Force`, `rg --files --hidden -g '!.git'`, `git rev-parse --show-toplevel` e `git status --short --branch` hanno rilevato specifiche, cataloghi, cartelle con segnaposto e nessun repository nella cartella o nei suoi antenati. Prima delle modifiche, `Get-FileHash -Algorithm SHA256` ha confermato le 25 impronte di `docs/manifesto.json`. Il manifesto descrive il pacchetto ricevuto. Consultati i tre TXT, i cataloghi JSON e le tavole dei PDF AF p. 1, AT p. 3 e MR p. 2. Eseguito `git init -b main`.

| Componente | Comando di rilievo | Riscontro sulla workstation |
| --- | --- | --- |
| Sistema e shell | `$PSVersionTable`, registro Windows NT CurrentVersion, `RuntimeInformation.OSArchitecture` | Windows 11 Pro 26H2, build 26300.9974, x64. PowerShell Core 7.6.3 nativo. La lettura CIM dalla sandbox ha restituito accesso negato. |
| Git | `git --version`, `git remote -v` | 2.50.1.windows.1, repository su main, nessun remote. Il primo commit è in attesa della chiave issue richiesta dall'hook globale. |
| Java su PATH | `Get-Command java,javac -All`, `java -version`, `javac -version` | Il launcher Oracle esegue JRE 1.8.0_511. Il compilatore è Temurin 17.0.17. Presenti anche JDK 11 e 17 in altre cartelle. JAVA_HOME inizialmente assente. |
| Maven di sistema | `mvn.cmd -version` | 3.6.3, avviato con Java 8. Per il progetto si usa il wrapper. |
| Node e npm di sistema | `node --version`, `npm --version`, `npm.cmd --version` | Node 26.12.1 ed npm 11.11.0. L'invocazione .cmd funziona anche indipendentemente dallo script PowerShell. |
| Client Docker e Compose | `docker --version`, `docker compose version`, `docker context show` | CLI 29.5.3, Compose v5.1.4, contesto desktop-linux. |
| Motore Docker | `docker version`, avvio del container Node e dei servizi Compose | La sandbox ha negato l'accesso alla named pipe. Nel contesto Windows autorizzato il server ha risposto: Docker Desktop 4.78.0, Engine 29.5.3, API 1.54, linux/amd64. |
| Client PostgreSQL | `Get-Command psql`, `docker compose … exec -T db psql` | psql assente dal PATH Windows, disponibile nel container della demo. |

## Versioni adottate e compatibilità

| Parte | Versioni selezionate | Fonte ufficiale e riferimento riproducibile |
| --- | --- | --- |
| Java e Spring | Temurin 25.0.5.1+2 LTS, Boot 4.2.0, Modulith 2.2.0 nei test | Boot dichiara Java 17–27 e Maven da 3.6.3. Anche il test dei moduli è passato sul JDK 25. [Adoptium](https://adoptium.net/support), [requisiti Boot](https://docs.spring.io/spring-boot/system-requirements.html), [release GA](https://spring.io/blog/2026/11/19/spring-boot-4-2-0-available-now/), [Modulith](https://docs.spring.io/spring-modulith/reference/). |
| Maven | Wrapper Apache 3.3.4 bin, distribuzione 3.10.2 | Script e JAR sotto `backend/`. SHA-256 della distribuzione e del wrapper in `backend/.mvn/wrapper/maven-wrapper.properties`. ZIP Maven verificato anche con SHA-512 Apache. [Wrapper](https://maven.apache.org/wrapper/), [distribuzioni Maven](https://maven.apache.org/download.cgi). |
| Dati e test | PostgreSQL 18.7 Bookworm, Flyway 12.11.0, pgJDBC 42.7.14, Testcontainers 2.0.5 | Adapter Flyway PostgreSQL e driver presenti nel JAR, versioni dal BOM. Test con lo stesso digest del database demo. [Supporto PostgreSQL](https://www.postgresql.org/support/versioning/), [database verificati da Flyway](https://documentation.red-gate.com/fd/postgresql-database-277579325.html), [BOM Boot](https://repo.maven.apache.org/maven2/org/springframework/boot/spring-boot-dependencies/4.2.0/spring-boot-dependencies-4.2.0.pom), [Testcontainers PostgreSQL](https://java.testcontainers.org/modules/databases/postgres/). |
| UI | React e React DOM 19.3.1, TypeScript 7.0.2, Vite 8.3.8, tipi React/DOM 19.3.0 | Patch risolte dal registro npm, salvate in `frontend/package.json` e `package-lock.json` v3. Vite accetta Node 20.19+ della linea 20 oppure 22.12+. [React](https://react.dev/versions), [TypeScript 7](https://devblogs.microsoft.com/typescript/announcing-typescript-7-0/), [Vite](https://vite.dev/guide/). |
| Build UI | Node 26.13.1 LTS, npm 11.20.0 | Versioni provate nell'immagine e fissate in `frontend/.node-version` e `package.json`. [Release Node](https://nodejs.org/en/blog/release/v26.13.1). |

I digest completi delle immagini ufficiali Node, JDK, JRE e PostgreSQL sono nei rispettivi [Dockerfile](../infra/compose/Dockerfile) e [Compose](../infra/compose/compose.yaml). Verificati tramite il registro Docker Hub. Le principali scelte dell'AT sono compatibili; la [decisione sul bootstrap](adr/0001-build-e-identita-demo.md) documenta la scelta del wrapper e la separazione delle credenziali.

## Comandi e risultati

Comandi PowerShell dalla radice. Le opzioni `--wait` attendono i controlli di salute. Le build Maven native sono state lanciate dalla cartella `backend`; le build npm dalla cartella `frontend`.

| Prova | Comando o procedura eseguita | Esito osservato |
| --- | --- | --- |
| Versioni e lock | Interrogazione di Adoptium, Docker Hub, registro npm e Maven Central con `Invoke-RestMethod`. Nell'immagine Node fissata, `npm --version` e `npm install --package-lock-only --ignore-scripts --no-fund --no-audit` | Patch pubblicate e lockfile generato con npm 11.20.0. |
| Frontend nativo | Con Node 26.13.1 temporaneo, `npm.cmd ci --no-audit --no-fund` e `npm.cmd run build` da frontend | TypeScript e Vite completati su Windows. Verificato anche il server Vite locale con proxy per API e form: login, catalogo e cambio profilo nei due viewport. |
| Build e test Java | `.\mvnw.cmd -v`, `.\mvnw.cmd -B -ntp package`, quindi `.\mvnw.cmd -B -ntp verify` con JDK 25 temporaneo | Un test Modulith e quattro test JUnit di integrazione superati, zero fallimenti, errori o test saltati. Failsafe avvia un nuovo PostgreSQL, applica V1 e V2, valida i checksum e verifica zero migrazioni al secondo passaggio. |
| Privilegi e concorrenza | `OrganizationIsolationIT` in `mvnw.cmd verify` | Senza contesto le letture restituiscono zero righe, anche dopo commit o rollback sulla stessa connessione. Due transazioni sincronizzate vedono contemporaneamente 1 e 2 prestazioni. Il runtime ha sola lettura, il proprietario soggetto a RLS riceve SQLSTATE 42501 per una scrittura fuori organizzazione. |
| Pacchetto e avvio | `docker compose -f infra/compose/compose.yaml config --quiet`, `pull db`, `up --build --wait`, `ps -a` | Build multi-stage con `npm ci`, TypeScript, Vite e `sh mvnw -B -ntp package`. Avvio su volume vuoto, Flyway esce con codice 0, app e database healthy. UID applicativo 10001. |
| Sessione e API | `.\scripts\verifica-demo.ps1` | Due identità verificate da login a logout, 401 sul catalogo anonimo, 403 sul form privo di token CSRF. Lo studio legge una prestazione con un terapista. Il centro legge due prestazioni con quattro terapisti e un amministratore. |
| Browser | Chrome headless via Playwright, viewport 1280×800 e 360×800, entrambe le identità in successione | Visualizzati nome dell'organizzazione e righe attese, cambio profilo funzionante, nessun errore JavaScript o scorrimento orizzontale nei due viewport. |
| Guasto database | `docker compose -f infra/compose/compose.yaml stop db`, richiesta a `/actuator/health` | L'app ancora attiva risponde HTTP 503 con stato DOWN. |
| Persistenza | `up --build --force-recreate --wait` sullo stesso volume, query `psql` prima/dopo e nuovo smoke test | Identico system_identifier 7711377659218993195, identici checksum e istanti di installazione di entrambe le migrazioni. Dopo la ricreazione il controllo HTTP è UP e i due cataloghi sono di nuovo consultabili. |
| Copia pulita | `git checkout-index --all --prefix=…`, Compose con nome di progetto, tag di immagine e porta separati, `up --build --wait`, poi lo smoke test dalla copia | Build dai soli file indicizzati, migrazioni su volume nuovo e due accessi riusciti. Le risorse Docker di questa seconda prova sono state rimosse. La demo principale resta disponibile sulla porta 18080. |
| Repository locale | `git add` dei file di progetto, `git update-index --chmod=+x backend/mvnw`, `git commit -m 'Avvia la fondazione locale di RiabilApp dalla baseline v1.2'`, `git config --show-origin --get core.hooksPath` | L'hook globale commit-msg ha rifiutato il messaggio privo di chiave issue. La baseline non indica un ticket assegnato a questo incremento. Il ramo main è inizializzato, con i file nell'indice e zero commit. |

Per ripetere i test nativi con le copie temporanee della sessione, selezionarle solo nella finestra PowerShell corrente:

```powershell
$env:JAVA_HOME = Join-Path $env:TEMP 'riabilapp-jdk-bootstrap/jdk-25.0.5.1+2'
$nodeDir = Join-Path $env:TEMP 'riabilapp-node-bootstrap/node-v26.13.1-win-x64'
$env:Path = "$env:JAVA_HOME\bin;$nodeDir;$env:Path"
```

Gli archivi temporanei possono essere rimossi dal sistema. Se ciò accade servono un JDK 25 per `mvnw.cmd verify` e le versioni Node/npm indicate per la build nativa dal lockfile. La demo Compose porta con sé queste toolchain. Il primo download richiede rete verso Docker Hub, Maven Central e il registro npm.

### Correzioni verificate durante il bootstrap

- La variante iniziale del wrapper selezionava tar.gz sul builder Linux privo di unzip, causando il rifiuto del checksum ZIP. La variante binaria verifica il medesimo ZIP nei due ambienti.
- Testcontainers 2.0.5 rifiutava il riferimento composto da tag e digest. Usando `postgres@sha256:…` il test ha avviato la medesima immagine 18.7 prevista dalla demo.
- Il JRE finale è privo di curl. La sonda Compose usa bash per inviare la richiesta HTTP e verificare lo status 200. Provati sia l'avvio con `--wait` sia il guasto del database.
- Maven ha ricevuto HTTP 401 per i metadati opzionali di due feed indicati da dipendenze Flyway durante la prima build Linux. Le dipendenze richieste sono state risolte e la build è terminata con successo.

## Matrice di avanzamento 0.1.0

Questa vista accompagna le relazioni D/S/V della matrice v1.2. Gli esiti riguardano le operazioni descritte nella colonna centrale.

| RF e RT della baseline | Evidenza disponibile | Verifica successiva |
| --- | --- | --- |
| RF-DEMO-001 · RT-OPS-001, RT-ARC-001, RT-DAT-001 | Avvio locale, migrazioni, UI dalla stessa origine e smoke test dei cataloghi | Scenario di prenotazione da completare nell'agenda |
| RF-DEMO-002, RF-ORG-001, RF-PRE-001 · RT-DEM-001, RT-DAT-006 | Fixture dei due profili, organici distinti e classificazione individuale/gruppo | Capacità e vincoli delle future operazioni di scrittura |
| RF-ORG-002 · RT-SEC-002, RT-SEC-003, RT-DAT-001, RT-TST-001 | Membership verificata dal server, contesto transazionale, RLS, ruoli DB, verifica concorrente del catalogo | Isolamento di pazienti, allocazioni e job quando saranno introdotti |
| RF-DEMO-005 · RT-DEM-002, RT-ARC-002, RT-API-001 | README eseguibile, ADR, contratto HTTP e test dei moduli | Evidenze dei percorsi successivi e del collaudo pilota |

Il prossimo incremento riguarda la prenotazione individuale in agenda. I conflitti sulla stessa risorsa richiederanno prove concorrenti di scrittura. Gli adapter reali e il servizio operativo richiedono ancora le rispettive verifiche. DEC-008 e DEC-012 restano confermate. DEC-011 resta aperta sui termini applicabili. Le fixture dei profili non fissano tempi di viaggio, condizioni di incasso, capacità o scadenze dei piloti.
