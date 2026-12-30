# Environment and verification of first increment

**November 23, 2026  –  Windows x64  –  RiabilApp 0.1.0.** The demo starts from PowerShell with Docker Desktop. It exhibits a UI and an API on the same origin at `127.0.0.1:18080`. The PostgreSQL scheme and the catalogs of the two profiles survive the re-creation of the containers.

## Initial assessment

The initial inspection of the RiabilApp folder used `Get-ChildItem -Force`, `rg --files --hidden -g '!.git'`, `git rev-parse --show-toplevel` and `git status --short --branch`. It found specifications, catalogs and placeholder folders. Neither the folder nor its ancestors contained a Git repository. Before any changes, `Get-FileHash -Algorithm SHA256` verified the 25 checksums in `docs/manifesto.json`. The manifest describes the original package. See the three TXT files, the JSON catalogs and the original PDFs (AF p. 1, AT p. 3 and MR p. 2). The repository was initialized with `git init -b main`.

| Component | Relief Command | Reconnaissance on the workstation |
| --- | --- | --- |
| System and shell | `$PSVersionTable`, Windows registry NT CurrentVersion, `RuntimeInformation.OSArchitecture` | Windows 11 Pro 26H2, build 26300.9974, x64. Native PowerShell Core 7.6.3. Reading CIM from the sandbox returned access denied. |
| Git | `git --version`, `git remote -v` | 2.50.1.windows.1, repository on main, no remotes. The first commit is waiting for the issue key required by the global hook. |
| Java on PATH | `Get-Command java,javac -All`, `java -version`, `javac -version` | The Oracle launcher runs JRE 1.8.0_511. The compiler is Temurin 17.0.17. Also present is JDK 11 and 17 in other folders. JAVA_HOME initially absent. |
| System Maven | `mvn.cmd -version` | 3.6.3, started with Java 8. Wrapper is used for the project. |
| System nodes and npm | `node --version`, `npm --version`, `npm.cmd --version` | Node 26.12.1 and npm 11.11.0. The.cmd invocation also works independently of the PowerShell script. |
| Docker and Compose Client | `docker --version`, `docker compose version`, `docker context show` | CLI 29.5.3, Compose v5.1.4, desktop-linux context. |
| Docker Engine | `docker version`, Node container startup and Compose services | The sandbox denied access to the named pipe. In the authorized Windows context the server responded: Docker Desktop 4.78.0, Engine 29.5.3, API 1.54, linux/amd64. |
| PostgreSQL Client | `Get-Command psql`, `docker compose … exec -T db psql` | psql absent from the PATH Windows, available in the demo container. |

## Adopted versions and compatibility

| Part | Selected versions | Source official and reproducible reference |
| --- | --- | --- |
| Java and Spring | Temurin 25.0.5.1+2 LTS, Boot 4.2.0, Modulith 2.2.0 in tests | Boot declares Java 17–27 and Maven from 3.6.3. Module testing also passed on the JDK 25. [Adoptium](https://adoptium.net/support), [Boot Requirements](https://docs.spring.io/spring-boot/system-requirements.html), [GA release](https://spring.io/blog/2026/11/19/spring-boot-4-2-0-available-now/), [Modulith](https://docs.spring.io/spring-modulith/reference/). |
| Maven | Apache 3.3.4 bin wrapper, 3.10.2 distribution | Script and JAR under `backend/`. SHA-256 of the distribution and wrapper in `backend/.mvn/wrapper/maven-wrapper.properties`. ZIP Maven also verified with SHA-512 Apache. [Wrapper](https://maven.apache.org/wrapper/), [Maven distributions](https://maven.apache.org/download.cgi). |
| Data and tests | PostgreSQL 18.7 Bookworm, Flyway 12.11.0, pgJDBC 42.7.14, Testcontainers 2.0.5 | Adapter Flyway PostgreSQL and drivers present in the JAR, versions from the BOM. Test with the same digest as the demo database. [PostgreSQL Support](https://www.postgresql.org/support/versioning/), [databases verified by Flyway](https://documentation.red-gate.com/fd/postgresql-database-277579325.html), [BOM Boot](https://repo.maven.apache.org/maven2/org/springframework/boot/spring-boot-dependencies/4.2.0/spring-boot-dependencies-4.2.0.pom), [PostgreSQL Testcontainers](https://java.testcontainers.org/modules/databases/postgres/). |
| UI | React and React DOM 19.3.1, TypeScript 7.0.2, Vite 8.3.8, types React/DOM 19.3.0 | Patches resolved by the npm registry, saved in `frontend/package.json` and `package-lock.json` v3. Vite accepts Node 20.19+ of line 20 or 22.12+. [React](https://react.dev/versions), [TypeScript 7](https://devblogs.microsoft.com/typescript/announcing-typescript-7-0/), [Vite](https://vite.dev/guide/). |
| Build UI | Node 26.13.1 LTS, npm 11.20.0 | Versions tested in the image and fixed in `frontend/.node-version` and `package.json`. [Release Node](https://nodejs.org/en/blog/release/v26.13.1). |

The full digests of the official Node, JDK, JRE and PostgreSQL images are in their respective [Dockerfile](../infra/compose/Dockerfile) and [Compose](../infra/compose/compose.yaml). Verified via the Docker Hub register. The main choices of the AT are compatible; the [Bootstrap Decision](adr/0001-build-and-demo-identity.md) documents the choice of wrapper and the separation of credentials.

## Commands and Results

PowerShell commands from the root. `--wait` options await health checks. Native Maven builds were launched from the `backend` folder; npm builds from the `frontend` folder.

| Test | Command or procedure executed | Observed outcome |
| --- | --- | --- |
| Versions and locks | Querying of Adoptium, Docker Hub, npm register and Maven Central with `Invoke-RestMethod`. In the image Fixed Node, `npm --version` and `npm install --package-lock-only --ignore-scripts --no-fund --no-audit` | Published patches and lockfiles generated with npm 11.20.0. |
| Native Frontend | With temporary 26.13.1 Node, `npm.cmd ci --no-audit --no-fund` and `npm.cmd run build` from frontend | TypeScript and Vite completed on Windows. Also verified the local Vine server with proxy for API and form: login, catalog and profile change in the two viewports. |
| Java Build and Test | `.\mvnw.cmd -v`, `.\mvnw.cmd -B -ntp package`, then `.\mvnw.cmd -B -ntp verify` with temporary JDK 25 | A Modulith test and four JUnit integration tests passed, zero failures, errors or tests skipped. Failsafe starts a new PostgreSQL, applies V1 and V2, validates checksums and verifies zero migrations on the second step. |
| Privileges and competition | `OrganizationIsolationIT` in `mvnw.cmd verify` | Without context the readings return zero lines, even after commit or rollback on the same connection. Two synchronized transactions see 1 and 2 performance at the same time. The runtime has read only, the owner subject to RLS receives SQLSTATE 42501 for out-of-organization writing. |
| Package and startup | `docker compose -f infra/compose/compose.yaml config --quiet`, `pull db`, `up --build --wait`, `ps -a` | Multi-stage build with `npm ci`, TypeScript, Vite and `sh mvnw -B -ntp package`. Starting on empty volume, Flyway exits with code 0, app and database healthy. UID application 10001. |
| Session and API | `.\scripts\verify-demo.ps1` | Two verified identities from login to logout, 401 on the anonymous catalog, 403 on the form without CSRF tokens. The practice sees one service and one therapist. The center sees two services, four therapists and one administrator. |
| Browser | Headless Chrome via Playwright, viewport 1280 × 800 and 360 × 800, both identities in succession | Displayed organization name and expected lines, working profile change, no JavaScript error or horizontal scrolling in the two viewports. |
| Database failure | `docker compose -f infra/compose/compose.yaml stop db`, request to `/actuator/health` | The app still active responds HTTP 503 with DOWN status. |
| Persistence | `up --build --force-recreate --wait` on the same volume, `psql` query before/after and new smoke test | Identical system_identifier 7711377659218993195, identical checksums and installation moments of both migrations. After recreation the HTTP control is UP and the two catalogs are again available. |
| Copy clean | `git checkout-index --all --prefix=…`, Compose with project name, image tag and separate port, `up --build --wait`, then smoke test from copy | Build from indexed files only, migrations to new volume and two successful logins. The Docker resources of this second trial have been removed. The main demo remains available on port 18080. |
| Local repository | `git add` of project files, `git update-index --chmod=+x backend/mvnw`, `git commit -m 'Avvia la fondazione locale di RiabilApp dalla baseline v1.2'`, `git config --show-origin --get core.hooksPath` | The global commit-msg hook rejected the message without issue key. The baseline does not indicate a ticket assigned to this increment. The main branch is initialized, with the files in the index and zero commit. |

To repeat native tests with temporary copies of the session, select them only in the current PowerShell window:

```powershell
$env:JAVA_HOME = Join-Path $env:TEMP 'riabilapp-jdk-bootstrap/jdk-25.0.5.1+2'
$nodeDir = Join-Path $env:TEMP 'riabilapp-node-bootstrap/node-v26.13.1-win-x64'
$env:Path = "$env:JAVA_HOME\bin;$nodeDir;$env:Path"
```

Temporary archives can be removed from the system. If this happens, you need an JDK 25 for `mvnw.cmd verify` and the Node/npm versions indicated for the native build from the lockfile. The Compose demo brings these toolchains with it. The first download requires network to Docker Hub, Maven Central and the npm registry.

### Bootstrap verified fixes

- The initial variant of the wrapper selected tar.gz on the unzip-free Linux builder, causing the ZIP checksum to be rejected. The binary variant checks the same ZIP in the two environments.
- Testcontainers 2.0.5 rejected the reference composed of tags and digests. Using `postgres@sha256:…` the test started the same 18.7 image as the demo.
- The final JRE is curl-free. The Compose probe uses bash to send the HTTP request and verify the 200 status. Tried both the `--wait` boot and the database failure.
- Maven received HTTP 401 for optional metadata of two feeds indicated by Flyway dependencies during the first Linux build. The required dependencies were resolved and the build ended successfully.

## Progress matrix for 0.1.0

This view accompanies D/S/V reports of the v1.2 matrix. The outcomes relate to the operations described in the center column.

| RF and RT of the baseline | Evidence available | Next Check |
| --- | --- | --- |
| RF-DEMO-001 · RT-OPS-001, RT-ARC-001, RT-DAT-001 | Local startup, migrations, UI from the same source and smoke testing of catalogs | Booking scenario to be completed in the calendar |
| RF-DEMO-002, RF-ORG-001, RF-PRE-001 · RT-DEM-001, RT-DAT-006 | Fixtures of the two profiles, distinct organics and individual/group classification | Capabilities and Constraints of Future Writing Operations |
| RF-ORG-002 · RT-SEC-002, RT-SEC-003, RT-DAT-001, RT-TST-001 | Server-Verified Membership, Transactional Context, RLS, DB Roles, Competing Catalog Verification | Isolation of patients, allocations and jobs when introduced |
| RF-DEMO-005 · RT-DEM-002, RT-ARC-002, RT-API-001 | README executable, ADR, HTTP contract and module testing | Evidence of subsequent routes and pilot testing |

The next increment is individual booking on the calendar. Conflicts on the same resource will require competing writing evidence. Real-world adapters and the operational service still require their respective verifications. DEC-008 and DEC-012 remain confirmed. DEC-011 remains open on the applicable terms. Profile fixtures do not set travel times, collection conditions, pilot capabilities or deadlines.
