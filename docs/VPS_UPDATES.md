# Aruba access and VPS updates

## Current Aruba installation

On December 30, 2026, two read-only SSH sessions confirmed access as `root` and identified a single Docker Compose project, `riabilapp-demo`, using `/opt/riabilapp-demo/compose.yaml`. Docker Compose reported version 5.8.1. After the [SSH setup](#set-up-your-existing-ssh-key-once), run this read-only check from PowerShell.

```powershell
ssh riabilapp-aruba "docker ps -a --filter label=com.docker.compose.project=riabilapp-demo"
```

| Service | Observed state |
| --- | --- |
| `app` | Running `riabilapp-demo:1` on internal port 8080 |
| `migrate` | Same image, exited with code 0 |
| `db` | Running `postgres:18.7-bookworm`, healthy |
| `caddy` | Running `caddy:2.11.9-alpine`, publishing ports 80 and 443 |

The [updater](../scripts/update-vps.ps1) defaults to this installation. It enables the `demo` Compose profile, checks the `riabilapp-demo_dati` database volume and uses the running database's own settings. The `-Pilot` parameter selects a different deployment model and must be omitted for Aruba.

## Publish to Aruba

Use PowerShell 7.3+, Git, OpenSSH, tar, Python 3.11+ on PATH as `python`, and Docker Desktop in Linux container mode. The server uses Linux, Python 3.12, Docker Compose, tar and sha256sum. The [client](../infra/vps/send.py) and [server](../infra/vps/aruba.py) use the Python standard library. The server needs no PowerShell installation.

1. Check `git status -sb` and `git log -1 --oneline`. Use a reviewed checkout that passed the [GitHub checks](https://github.com/giuseppe-maio/RiabilApp/actions/workflows/demo.yml). The build uses files on your PC. To include local source changes, review `git diff HEAD` and new files first, then append `-IncludeChanges` to both Check and Update.
2. Verify the destination. An explicit `-Vps` overrides `RIABIL_VPS`, followed by the ignored `piloti-locali/vps.json` and finally the `riabilapp-aruba` SSH alias. Check the printed host before unlocking your key. Each command uses one SSH connection.
3. Run these checks from the repository root. Status needs no local Docker build. Check builds the Linux image locally and sends a temporary script and manifest. It verifies Compose ownership, the running image, configuration, Flyway ranks, versions, file names, checksums, success flags and SQL file hashes. For a schema upgrade it also checks the reviewed migration list, database configuration, migration account, network and free space. It requests health, HTML and JavaScript/CSS assets from the Caddy container over the internal network. Neither command replaces containers.

```powershell
./scripts/update-vps.ps1 -Action Status
./scripts/update-vps.ps1 -Action Check
```

4. If Check passes, copy the candidate image ID beginning with `sha256:`. Confirm the backup destination has space, arrange a short interruption and ask testers to save their work. Replacing the app ends active sessions. Use the printed ID to guard against a changed build. The optional pin stops a mismatch before upload.

```powershell
$tested = Read-Host 'Paste the candidate image ID from Check'
./scripts/update-vps.ps1 -Action Update -ExpectedImage $tested
```

5. After success, open the usual HTTPS address in a private window, verify the access gate and check **Agenda** for both profiles. The internal checks do not cover public DNS, TLS or the external access gate. Refresh existing tabs with **Ctrl+F5**.

The client sends a compressed [Docker image archive](https://docs.docker.com/reference/cli/docker/image/save/) with SHA-256 verification. The server inspects the candidate JAR before switching. It retains the old image by ID and updates the existing `riabilapp-demo:1` tag so the Compose file stays valid across restarts. [Compose](https://docs.docker.com/reference/cli/docker/compose/up/) recreates only `app` with `--no-deps --no-build --pull never`. The same image is a no-op. The two-pilot installation described later has its own update script and still requires unchanged migrations.

### Database migrations on Aruba

Use the same **Check** and **Update** commands for a release with a database change. Check is read-only on the server. It validates the plan without uploading the image or executing SQL migrations. Update loads the pinned image and verifies the actual JAR before creating a backup. A release with an unchanged schema keeps the current database.

Only consecutive, append-only SQL migrations in the candidate JAR are eligible. The updater rejects removed, edited, renumbered, duplicate and unreviewed migrations. The reviewed migrations include V14 (eligibility) and V15 ([center operations](RECOVERY_OPERATIONS.md)). For a later migration, review its effects and privileges, register the SHA-256 of its LF-normalized SQL in `REVIEWED` in [aruba.py](../infra/vps/aruba.py), then run the integration test below with the current release as the starting image before pushing. Limit these migrations to the application database. Changes to cluster roles, replication, other databases or external services need separate planning.

1. Choose a quiet period. The current demo keeps running during backup and migration. A new write during this period can cancel the switch. Avoid other administrative writes or schema changes until the command finishes.
2. Update restores the verified backup into a new database on the same PostgreSQL server. It copies database access grants and the per-role search paths. It compares all table data and sequence statements to the running database and verifies Flyway history. Only the new database receives migrations. A temporary container uses the exact candidate image, the configured migration login and the database network. The original Compose migrator remains untouched.
3. After successful migration and history checks the copy goes offline. The updater records the two database identities and data fingerprints in the private backup. It records `pending`, stops the app, blocks new non-admin connections, checks for other sessions and prepared transactions, then compares the live data with the restored snapshot again. The database owner retains access for the comparison. Recovery resets the connection limit if interrupted. If data changed, the original app and database remain the release to use. Check Status and retry during a quiet period.
4. A single [PostgreSQL transaction](https://www.postgresql.org/docs/18/sql-alterdatabase.html) exchanges database names. The old database remains offline under a generated `riabil_hold_…` name. The app keeps its original connection URL. The updater verifies the database identity, data and Flyway history, then starts the new app, checks health and verifies asset digests from Caddy. Only then does `pending` become `previous`.

The database container and volume stay in place. Allow space for both databases, temporary dumps and retained images. Keep the offline database referenced by the latest `swap.json`. Check backups and retention requirements before removing older offline copies. Both databases share a failure domain, so maintain a separate protected backup.

### Backup and rollback

Before every image change the updater writes a private timestamped directory under `/var/backups/riabilapp-demo/`. A failed backup stops the switch. Each directory includes a full custom-format [PostgreSQL dump](https://www.postgresql.org/docs/18/app-pgdump.html), the previous Docker image, Compose file, `.env`, Caddy configuration, release metadata and SHA-256 checksums. The updater reads the dump through [pg_restore](https://www.postgresql.org/docs/18/app-pgrestore.html) and verifies file hashes. Use `sha256sum -c SHA256SUMS` inside the backup directory to recheck it.

These backups contain credentials and demo data. Keep them private and maintain a protected off-site copy. They exclude Docker volumes for Caddy certificates and PostgreSQL cluster-wide roles. Backup files and retained images accumulate. Monitor free space and keep the backups referenced by `previous` and `pending`.

```powershell
# Optional standalone snapshot, without an app restart
./scripts/update-vps.ps1 -Action Backup

# Return to the previous release, subject to the data checks below
./scripts/update-vps.ps1 -Action Rollback
```

A failed backup, restore or migration stops the release before the app is stopped. If a switch or health check fails, the updater attempts to restore and verify the prior release. An update that needed automatic rollback reports failure even when recovery succeeds.

- **Same schema.** Rollback restores the previous image and keeps the current database, including new records.
- **Different schemas.** Rollback checks database identities and fingerprints before switching back to the retained database and image. If the new database has received writes, the updater refuses to replace it. Keep the latest data and prepare a forward fix. The comparison is conservative and may also reject changed physical row ordering. Never overwrite newer records from a dump.
- **Interrupted operation.** Run Status first. A pending switch blocks new updates. Use Rollback to recover from its verified backup. The database identities tell the updater whether the exchange already committed. If recovery stops on a mismatch, preserve both databases and the pending backup for investigation. The app may remain stopped until the mismatch is resolved. A successful manual rollback keeps the outgoing release available for another switch.

### Repeat the integration test

The following example assumes the previous V14 app image is already available locally. Substitute the corresponding image on your machine. The test creates a random Compose project, starts PostgreSQL, Caddy, the migrator and the app with synthetic data, then removes only its disposable project and volumes.

```powershell
$previousImage = Read-Host 'Local V14 Docker image ID or tag'
$pkg = ./scripts/update-vps.ps1 -Action Package
python -B infra/vps/tests/test_aruba.py $pkg.Archive $previousImage
```

The [test](../infra/vps/tests/test_aruba.py) covers image packaging, a separate PostgreSQL restore, no-op updates, rollback, schema drift, concurrent operation rejection, backup and migration failure, protection of newer writes, post-switch failure and interrupted database recovery. This verifies aspects of RF-DEMO-001, RF-OPS-001/004 and RT-OPS-001/004/006. DEC-018 remains open for service levels and recovery targets.

## Set up your existing SSH key once

Use the key pair you already use for Aruba. The server must have the **public** key authorized for your account. Keep the **private** key on your PC, outside the project. Never put key contents or passphrases in a script, Git, chat or the deployment package. See [Microsoft's guide to OpenSSH keys](https://learn.microsoft.com/en-us/windows-server/administration/openssh/openssh_keymanagement).

### 1. Check the destination

Confirm the server IP in the Aruba console. Replace both occurrences of `VPS_IP` in the host block and use that address for the first login. The live demo uses port 22. OpenSSH reads your local SSH configuration directly.

### 2. Tell Windows OpenSSH which key to use

If the `riabilapp-aruba` alias already uses your key, skip to step 3. Otherwise, edit [your OpenSSH client configuration](https://learn.microsoft.com/en-us/windows-server/administration/openssh/openssh-server-configuration) in PowerShell.

```powershell
New-Item -ItemType Directory -Force "$HOME\.ssh" | Out-Null
notepad "$HOME\.ssh\config"
```

Save the file as `config` with no `.txt` extension. Add this block before any `Host *` defaults, or edit the existing entry for this address. Keep the rest of the file. The `Host` line matches both the alias and the IP. Replace the example path with the actual path to your private key in OpenSSH format. Use forward slashes and keep the quotes for paths containing spaces.

```sshconfig
Host riabilapp-aruba VPS_IP
    HostName VPS_IP
    User root
    Port 22
    IdentityFile "C:/path/to/your/aruba_private_key"
    IdentitiesOnly yes
    PreferredAuthentications publickey
    ForwardAgent no
```

If you use PuTTY and have only a `.ppk` file, load it in PuTTYgen and select **Conversions → Export OpenSSH key**. Keep the export passphrase-protected and point `IdentityFile` at that file. Keep the original key pair. See [PuTTYgen key export](https://the.earth.li/~sgtatham/putty/latest/htmldoc/Chapter8.html).

[SCP](https://man.openbsd.org/scp) and SSH read the [same host configuration](https://manpages.debian.org/stable/openssh-client/ssh_config.5.en.html).

### 3. Verify the server and test the key

The server's **host key** identifies the machine. Your personal key identifies you. Before accepting a host key for the first time, run this command in the trusted Aruba web console on the server.

```bash
ssh-keygen -lf /etc/ssh/ssh_host_ed25519_key.pub
```

On the PC, the first command below shows the effective settings without connecting. Check the address, user, port and key path. The second command tests a real login using only public-key authentication.

```powershell
ssh -G root@VPS_IP | Select-String '^(hostname|user|port|identityfile|identitiesonly) '
ssh -o HostKeyAlgorithms=ssh-ed25519 -o PreferredAuthentications=publickey root@VPS_IP
```

Accept the server key only if the SHA256 fingerprint matches the console. Stop if it differs or SSH warns that the host key has changed. If prompted for your private key's passphrase, type it in the local terminal. Once logged in, run `exit` to return to PowerShell. After verification, add `StrictHostKeyChecking yes` inside the host block. Future logins can use `ssh riabilapp-aruba` or `ssh root@VPS_IP`.

If you see `Permission denied (publickey)`, check the account and private key path. In the Aruba console, confirm that the matching public key is authorized for that account. If an encrypted key prompts twice per deployment and the Windows OpenSSH agent is already running, use `ssh-add "C:/path/to/your/aruba_private_key"` with your actual path to unlock it for the agent.

## Separate pilot installations only

The rest of this guide applies only to installations created with [start.sh](../infra/vps/start.sh). It does not apply to the current Aruba demo. Run these commands from the project root in PowerShell 7.3 or later. The VPS builds the React UI into the Java image from your local checkout.

### Check the pilot instances

Check the destination before running the script. Supply the pilot server explicitly with `-Vps user@host` or set `RIABIL_VPS`. Both override the Git-excluded file `piloti-locali/vps.json`. Its format is shown below. Never point it at the single-project Aruba demo for these operations.

```json
{"Vps":"root@PILOT_SERVER_IP","SshPort":22}
```

The older `PortaSSH` field still works. Use `-SshPort` to override the port. Use `root@alias` for direct root access via an SSH alias. Other accounts use `sudo -H` by default. Use `-NoSudo` only for an account that owns the state and can run Docker.

```powershell
./scripts/update-vps.ps1 -Pilot both
```

The default action, `Status`, transfers a temporary verification kit without changing the running services. Check the addresses and image IDs before continuing.

| Pilot argument | Server address | Existing state file |
| --- | --- | --- |
| `-Pilot practice` | `127.0.0.1:18101` | `studio.env` |
| `-Pilot center` | `127.0.0.1:18102` | `centro.env` |

Always specify `-Pilot`. Use `-Pilot both` for two instances. Each instance has its own database and contains both Italian demo profiles. If only one instance exists, pass the matching pilot argument to every command.

The VPS needs Linux, Docker with Compose, PowerShell 7.3+, tar, sha256sum and an existing deployment compatible with [start.sh](../infra/vps/start.sh). To inspect an unfamiliar deployment, run these commands as root on the VPS.

```bash
docker compose version
pwsh --version
docker ps --format '{{.Image}} {{.Ports}}'
ls -1 /root/.config/riabilapp-vps/
df -h /var/lib/docker
```

Do not print the contents of the private configuration files. Each pilot needs its existing `.env` and `.pronto` files, a running demo app and PostgreSQL on the correct volume. If these checks fail, confirm the account, installation and port mapping before proceeding. Avoid initializing a new instance over an existing deployment.

### Deploy a pilot update

1. Check `git status -sb` and `git log -1 --oneline`. On a clean `develop` checkout that is behind GitHub, run `git pull --ff-only`. To publish your own changes to GitHub, stage only reviewed files, commit and run `git push origin develop`.
2. Confirm [Verify demo](https://github.com/giuseppe-maio/RiabilApp/actions/workflows/demo.yml) passed for that commit. The deploy command runs independently of CI.
3. Check external backups and disk space. Ask testers to save their work and allow for a short interruption. Restarting the app ends active sessions.
4. Run the following command to update both instances.

```powershell
./scripts/update-vps.ps1 -Pilot both -Action Update
```

For a staged rollout, replace `-Pilot both` with `-Pilot practice`, check the result, then repeat with `-Pilot center`. Each invocation handles only its selected instances.

If the script reports local source changes, review `git status --short`, `git diff HEAD` and any new files. To deploy a tested commit, commit the intended changes and wait for its checks. To deliberately deploy the reviewed working copy, use `./scripts/update-vps.ps1 -Pilot both -Action Update -IncludeChanges`. GitHub checks cover only the pushed commit.

After the command succeeds, open the usual links in a private window. Check the access gate, sign in, open **Agenda** and find a previously saved synthetic appointment. Use **Ctrl+F5** for tabs open before deployment. Check any operation with an uncertain result before submitting it again.

### What changes

- The script packages the Dockerfile inputs and management scripts. It checks the SHA-256 digest and builds one image on the VPS. The remote checkout, credentials, demo scenarios, tunnel and DNS remain unchanged.
- To inspect the archive locally, run `$pkg = ./scripts/update-vps.ps1 -Pilot both -Action Package` and then `tar -tzf $pkg.Archive`. The switch `-IncludeChanges` explicitly includes modified and new source files. Review those files before transferring them.
- The script compares the SQL migrations in the current and candidate JARs and checks which scripts Flyway recorded. If they differ, it stops before changing the app. A schema change requires a migration plan and a separate test on a restored database.
- Before the first replacement, the script stores a dump of the `riabil` schema, its SHA-256 digest and the previous image ID for every affected instance under `~/.config/riabilapp-vps/backup/`. Protect the directory, maintain a private off-site copy and monitor disk usage. [Test restores](PILOTS_AND_DISTRIBUTION.md) on an isolated volume.
- [Docker Compose](https://docs.docker.com/compose/how-tos/production/) recreates only `app` with `--no-deps --no-build --pull never --wait`. The script checks the image, health endpoint, HTML and assets, then exercises both profiles with [verify-demo.ps1](../scripts/verify-demo.ps1). Instances already running that image stay up. Running the bootstrap script again would rebuild from the server checkout.

### Roll back a pilot

If replacement or validation fails, the script attempts to restore the initial images of all instances touched by that invocation. After a successful deployment, use the following command to switch a running practice instance back to its previous image.

```powershell
./scripts/update-vps.ps1 -Action Rollback -Pilot practice
```

Rollback retains the current database. The script checks health and assets for the older image. Verify sign-in in the browser. Using `-Pilot both` swaps the current and previous images for **both** instances.

After a disconnect or failed rollback, check status before retrying. Compare the ID in the session's `.dump.image` file with `docker ps` and `docker inspect --format '{{.Image}}' CONTAINER_NAME`. An app that cannot start needs server-side recovery. Preserve volumes and private files. Avoid `down -v`, image pruning and restoring a dump over a live database.

### Verification and limits

On December 30, 2026, the UI from commit `2201cff` was tested locally on two synthetic projects running 0.11.0 and 0.10.0. The environment used Docker Desktop Linux 29.5.3, Compose 5.1.4 and PowerShell 7.7.0 on Windows. The image uses [Node 26.13.1](https://nodejs.org/en/blog/release/v26.13.1), npm lockfile v3, Temurin 25, [Spring Boot 4.2.0](https://docs.spring.io/spring-boot/system-requirements.html), Maven Wrapper 3.3.4 and Maven 3.10.2.

Chrome opened **Agenda** for both profiles on both ports. Repeating the deployment, rolling back manually and simulating a failure on the second instance preserved the database containers, all 13 migrations and the data fingerprints. A practice dump restored to a third volume showed 12 booked patients per profile for `-CalendarWeek 2026-12-28`. The script rejected missing initialization, competing updates, configuration drift and an older image with nine migrations.

[GitHub verification of the UI](https://github.com/giuseppe-maio/RiabilApp/actions/runs/52703793885) covered backend, browser and restart tests. Pilot deployment tests ran separately on local fixtures. These checks cover aspects of RF-DEMO-001, RF-OPS-001/004 and RT-OPS-001/004/006. DEC-018 remains open for service levels and recovery targets.
