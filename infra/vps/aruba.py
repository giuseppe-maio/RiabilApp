"""Single-project Aruba deployment with staged PostgreSQL migrations."""
import contextlib
import hashlib
import json
import os
from pathlib import Path
import re
import shutil
import signal
import subprocess as sp
import sys
import time
import tempfile
import uuid
import zipfile
import zlib
from datetime import datetime, timezone

ACTIONS = ("Status", "Check", "Backup", "Update", "Rollback")
ROOT = Path("/opt/riabilapp-demo")
STATE = Path("/var/backups/riabilapp-demo")
PROJECT = "riabilapp-demo"
# Register only reviewed, tested, database-local migrations. Normalize CRLF as in manifest().
REVIEWED = {
    "V14__recovery_eligibility.sql": "649a49e0665b8cd0e234e67e7338ab6c3fbc39493ab479ddfceed7cd696a5f2c",
    "V15__recovery_operations.sql": "488ede34e0b65b68375918c95bfa8affd6b6c8b5b178131906b09d45ed7290ca",
}


def require(condition, message):
    if not condition:
        raise RuntimeError(message)


def sha(path):
    digest = hashlib.sha256()
    with path.open("rb") as stream:
        for chunk in iter(lambda: stream.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def docker(*args, output=None, source=None, env=None):
    # Keep configuration, passwords, SQL output and Docker error details out of the log.
    result = sp.run(["docker", *args], stdout=output or sp.PIPE, stdin=source or sp.DEVNULL,
                    stderr=sp.PIPE, env=env)
    require(result.returncode == 0, f"Docker {args[0]} failed ({result.returncode}).")
    if output is None:
        return result.stdout


def text(*args):
    return docker(*args).decode().strip()


def inspect(ref, kind="container"):
    return json.loads(docker("inspect", "--type", kind, ref))[0]


def manifest(container, work):
    jar = work / "inspect.jar"
    docker("cp", container + ":/app/app.jar", str(jar))
    try:
        with zipfile.ZipFile(jar) as package:
            schema, history = {}, {}
            for name in package.namelist():
                if name.startswith("BOOT-INF/classes/db/") and name.endswith(".sql"):
                    sql = package.read(name).replace(b"\r\n", b"\n")
                    script = Path(name).name
                    match = re.fullmatch(r"V([1-9][0-9]*)__[A-Za-z0-9_]+\.sql", script)
                    require(match and name not in schema and match[1] not in history, "Unexpected migration file.")
                    schema[name] = hashlib.sha256(sql).hexdigest()
                    crc = zlib.crc32(b"".join(sql.removeprefix(b"\xef\xbb\xbf").split(b"\n")))
                    history[match[1]] = [script, crc if crc < 2**31 else crc - 2**32]
            public = "BOOT-INF/classes/static"
            html = package.read(public + "/index.html").decode()
            assets = re.findall(r'(?:src|href)="(/assets/[\w./-]+\.(?:js|css))"', html)
            require(schema and assets, "Missing migrations or UI assets in application JAR.")
            files = {path: hashlib.sha256(package.read(public + path)).hexdigest()
                     for path in ["/index.html", *assets]}
            require(set(history) == {str(i + 1) for i in range(len(history))}, "Non-contiguous migrations.")
            return {"jar": sha(jar), "schema": schema, "history": history, "files": files}
    finally:
        jar.unlink(missing_ok=True)


def image_manifest(image, work):
    container = text("create", "--network", "none", image)
    try:
        return manifest(container, work)
    finally:
        docker("rm", container)


@contextlib.contextmanager
def locked(directory):
    if os.name == "nt":  # Disposable Windows integration projects.
        import msvcrt
        with (directory / ".test.lock").open("a+b") as lock:
            msvcrt.locking(lock.fileno(), msvcrt.LK_NBLCK, 1)
            yield
    else:
        import fcntl
        with (directory / "compose.yaml").open("rb") as lock:
            fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
            yield


class Deployment:
    def __init__(self, work, root=ROOT, state=STATE, project=PROJECT):
        self.work, self.root, self.state, self.project = work, root, state, project
        self.compose = root / "compose.yaml"
        self.dc = ("compose", "--profile", "demo", "-p", project, "-f", str(self.compose))
        self.pending = state / "pending"
        self.previous = state / "previous"
        self.ref = project + ":1"

    def service(self, name):
        cid = text(*self.dc, "ps", "-aq", name)
        require(re.fullmatch(r"[a-f0-9]{12,64}", cid), f"Expected exactly one {name} container.")
        info = inspect(cid)
        labels = info["Config"]["Labels"]
        require(labels["com.docker.compose.project"] == self.project and
                labels["com.docker.compose.service"] == name and
                Path(labels["com.docker.compose.project.config_files"]) == self.compose,
                f"Unexpected Compose ownership for {name}.")
        return info

    def layout(self):
        require(self.compose.is_file() and (self.root / ".env").is_file(), "Missing compose.yaml or .env.")
        config = json.loads(docker(*self.dc, "config", "--format", "json"))["services"]
        require(set(config) == {"app", "db", "caddy", "migrate"}, "Unexpected Compose services.")
        app = config["app"]
        require(app["image"] == config["migrate"]["image"] == self.ref and
                not app.get("ports") and not app.get("volumes") and
                app["environment"].get("SPRING_PROFILES_ACTIVE") == "demo",
                "Unexpected application image, mounts, published ports or profile.")
        self.app_env = app["environment"]
        self.migrate = config["migrate"]
        self.peers = {name: self.service(name) for name in ("db", "caddy", "migrate")}
        db = self.peers["db"]
        require(db["State"].get("Health", {}).get("Status") == "healthy" and
                self.peers["caddy"]["State"]["Running"] and
                self.peers["migrate"]["State"]["Status"] == "exited" and
                self.peers["migrate"]["State"]["ExitCode"] == 0,
                "Check PostgreSQL, Caddy and the last migration.")
        volumes = [m.get("Name") for m in db["Mounts"] if m["Destination"] == "/var/lib/postgresql"]
        require(volumes == [self.project + "_dati"], "Unexpected PostgreSQL data volume.")
        env = dict(item.split("=", 1) for item in db["Config"]["Env"])
        self.user = env.get("POSTGRES_USER", "postgres")
        self.database = env.get("POSTGRES_DB", self.user)
        url = self.app_env.get("DB_URL", "").split("?")[0]
        require(url in (f"jdbc:postgresql://db:5432/{self.database}", f"jdbc:postgresql://db/{self.database}"),
                "App and backup database targets differ.")
        self.db = db["Id"]
        self.caddy = self.peers["caddy"]["Id"]
        self.networks = set(db["NetworkSettings"]["Networks"])

    def pg(self, command, *args, output=None, database=None, source=None):
        # The server's DB and admin names can differ from the development defaults.
        return docker("exec", *(["-i"] if source else []), self.db, "sh", "-ec",
                      'export PGPASSWORD="$POSTGRES_PASSWORD"; exec "$@"', "sh",
                      command, "-w", "-U", self.user, "-d", database or self.database, *args, output=output, source=source)

    def sql(self, query, database=None):
        return self.pg("psql", "-XAt", "-v", "ON_ERROR_STOP=1", "-c", query, database=database).decode().strip()

    def verify_schema(self, release, database=None):
        rows = self.sql("SELECT installed_rank,version,script,checksum,success "
                        "FROM riabil.flyway_schema_history ORDER BY installed_rank", database)
        history = release["history"]
        expected = [f"{i}|{i}|{history[str(i)][0]}|{history[str(i)][1]}|t" for i in range(1, len(history)+1)]
        require(rows.splitlines() == expected, "Unexpected Flyway history or checksum.")
        print(f"Verified {len(expected)} migrations against PostgreSQL.")

    def migration_plan(self, current, target):
        old, new = current["schema"], target["schema"]
        require(old.items() <= new.items() and current["history"].items() <= target["history"].items()
                and len(new) == len(target["history"]), "SQL migrations changed or removed. Refusing deployment.")
        if old == new:
            return False
        for path in new.keys() - old.keys():
            require(REVIEWED.get(Path(path).name) == new[path], "Unreviewed SQL migration. Test and register its digest first.")
        require(re.fullmatch(r"[a-z][a-z0-9_]{0,62}", self.database) and self.database != "postgres",
                "Unsupported deployment database name.")
        env = self.migrate["environment"]
        require(self.migrate.get("command") == ["migrate-demo"] and not self.migrate.get("entrypoint") and
                env.get("DB_URL") == self.app_env["DB_URL"] == f"jdbc:postgresql://db:5432/{self.database}" and
                env.get("DB_USER") == "riabil_migrator" and env.get("DB_PASSWORD") and
                self.app_env.get("DB_USER") == "riabil_runtime" and len(self.networks) == 1,
                "Unexpected migration settings or database network.")
        # Support the observed single-cluster setup only. Database-specific ACLs
        # and per-role search paths are not included in a restore without -C.
        require(self.sql("""
            SELECT d.datdba=(SELECT oid FROM pg_roles WHERE rolname=current_user AND rolsuper)
                AND d.datconnlimit=-1 AND d.dattablespace=t.dattablespace
                AND NOT EXISTS (SELECT FROM pg_roles WHERE rolname IN ('riabil_runtime','riabil_migrator') AND rolsuper)
                AND (d.encoding,d.datlocprovider,d.datcollate,d.datctype)=(t.encoding,t.datlocprovider,t.datcollate,t.datctype)
                AND d.datlocprovider='c' AND NOT EXISTS (SELECT FROM pg_subscription WHERE subdbid=d.oid)
                AND NOT EXISTS (SELECT FROM pg_publication) AND NOT EXISTS (SELECT FROM pg_replication_slots WHERE datoid=d.oid)
                AND NOT EXISTS (SELECT FROM pg_db_role_setting WHERE setdatabase=d.oid
                    AND (setrole=0 OR setconfig<>ARRAY['search_path=riabil, public']))
                AND NOT EXISTS (SELECT FROM aclexplode(d.datacl) WHERE grantor<>d.datdba OR is_grantable)
            FROM pg_database d, pg_database t WHERE d.datname=current_database() AND t.datname='template0'
        """) == "t", "Unsupported database owner, settings, privileges or replication.")
        size = int(self.sql("SELECT pg_database_size(current_database())"))
        free = int(text("exec", self.db, "df", "-Pk", "/var/lib/postgresql").splitlines()[-1].split()[3])*1024
        require(free > 4*size + 512*1024**2, "Insufficient PostgreSQL storage for a migration copy.")
        print(f"Reviewed migration V{len(old)} to V{len(new)}. A restored copy will be migrated before cutover.")
        return True

    def fingerprint(self, database):
        # Restoring can change pg_dump's dependency order for related tables.
        # Digest each complete COPY block (including its table/columns) and then
        # sort the digests. Keep sequences and all other SQL, excluding only
        # comments, blank lines and pg_dump 18's per-run psql restrict tokens.
        blocks = []
        block = None
        with tempfile.TemporaryFile(dir=self.work) as data:
            self.pg("pg_dump", "--data-only", database=database, output=data)
            data.seek(0)
            for line in data:
                if block is not None:
                    block.update(line)
                    if line == b"\\.\n":
                        blocks.append(block.digest())
                        block = None
                elif line.startswith(b"COPY "):
                    block = hashlib.sha256(line)
                elif line.strip() and not line.startswith((b"--", b"\\restrict ", b"\\unrestrict ")):
                    blocks.append(hashlib.sha256(line).digest())
        require(block is None and blocks, "Incomplete PostgreSQL data comparison.")
        return hashlib.sha256(b"".join(sorted(blocks))).hexdigest()

    def db_id(self, name):
        require(re.fullmatch(r"[a-z][a-z0-9_]{0,62}", name), "Unexpected database identifier.")
        return int(self.sql(f"SELECT oid FROM pg_database WHERE datname='{name}'", "postgres"))

    def db_config(self, name):
        # Generate grants on the server with quoted identifiers, never from user input.
        return self.sql(f"""
            SELECT format('GRANT %s ON DATABASE "{name}" TO %s;', privilege_type,
                           CASE WHEN grantee=0 THEN 'PUBLIC' ELSE quote_ident(pg_get_userbyid(grantee)) END)
            FROM pg_database d CROSS JOIN LATERAL aclexplode(coalesce(d.datacl,acldefault('d',d.datdba)))
            WHERE d.datname=current_database() AND grantee<>d.datdba
            UNION ALL
            SELECT format('ALTER ROLE %I IN DATABASE "{name}" SET search_path=riabil, public;',pg_get_userbyid(setrole))
            FROM pg_db_role_setting s JOIN pg_database d ON d.oid=s.setdatabase WHERE d.datname=current_database()
        """)

    def migrate_copy(self, image, name):
        env = {**os.environ, "DB_URL": f"jdbc:postgresql://db:5432/{name}"}
        for key in ("DB_USER", "DB_PASSWORD"):
            env[key] = self.migrate["environment"][key]
        # Pin the tested image by ID. Only the DB network is attached, with
        # the same non-admin login as the Compose migrator and no host mounts.
        docker("run", "--rm", "--pull", "never", "--network", next(iter(self.networks)),
               "-e", "DB_URL", "-e", "DB_USER", "-e", "DB_PASSWORD", image, "migrate-demo", env=env)

    def stage(self, folder, image, current, target):
        name = "riabil_hold_" + uuid.uuid4().hex
        original = self.db_id(self.database)
        grants = self.db_config(name)
        self.sql(f'CREATE DATABASE "{name}" TEMPLATE template0 ALLOW_CONNECTIONS false', "postgres")
        copy = self.db_id(name)
        try:
            self.sql(f'REVOKE ALL ON DATABASE "{name}" FROM PUBLIC; {grants} '
                     f'ALTER DATABASE "{name}" ALLOW_CONNECTIONS true', "postgres")
            with (folder / "database.dump").open("rb") as stream:
                self.pg("pg_restore", "--single-transaction", "--exit-on-error", database=name, source=stream)
            self.verify_schema(current, name)
            source_hash = self.fingerprint(name)
            require(self.fingerprint(self.database) == source_hash, "Database changed or backup restore differs. Retry Update.")
            print("Isolated restore verified. Running Flyway on the copy.")
            self.migrate_copy(image, name)
            self.verify_schema(target, name)
            migrated_hash = self.fingerprint(name)
            self.sql(f'ALTER DATABASE "{name}" ALLOW_CONNECTIONS false', "postgres")
            return {"spare": name, "before": original, "after": copy,
                    "before_hash": source_hash, "after_hash": migrated_hash}
        except BaseException:
            # Only discard our never-promoted copy. Never drop a live or retained database.
            if self.db_id(name) == copy and self.db_id(self.database) == original:
                self.sql(f'DROP DATABASE "{name}"', "postgres")
            raise

    @staticmethod
    def reverse(plan):
        return {"spare": plan["spare"], "before": plan["after"], "after": plan["before"],
                "before_hash": plan["after_hash"], "after_hash": plan["before_hash"]}

    def exchange(self, plan):
        live, spare = self.database, plan["spare"]
        require(re.fullmatch(r"riabil_hold_[0-9a-f]{32}", spare) and
                self.db_id(live) == plan["before"] and self.db_id(spare) == plan["after"],
                "Database identity changed. Refusing cutover.")
        require(self.sql(f"SELECT NOT datallowconn AND datconnlimit=-1 FROM pg_database WHERE datname='{spare}'",
                         "postgres") == "t", "Retained database must be offline.")
        # Block new non-admin clients before checking existing sessions. The
        # cluster owner can still run the final dump. Pending recovery lifts
        # the limit if the process exits before the transaction commits.
        self.sql(f'ALTER DATABASE "{live}" CONNECTION LIMIT 0', "postgres")
        require(self.sql(f"""
            SELECT NOT EXISTS (SELECT FROM pg_stat_activity WHERE datname IN ('{live}','{spare}'))
               AND NOT EXISTS (SELECT FROM pg_prepared_xacts WHERE database IN ('{live}','{spare}'))
        """, "postgres") == "t", "Other database sessions or prepared transactions are active.")
        require(self.fingerprint(live) == plan["before_hash"],
                "Records changed since the snapshot. Refusing to replace newer data.")
        temp = "riabil_switch_" + uuid.uuid4().hex
        # One PostgreSQL transaction preserves both databases even on disconnect.
        self.sql(f"""
            BEGIN;
            ALTER DATABASE "{live}" ALLOW_CONNECTIONS false CONNECTION LIMIT -1;
            ALTER DATABASE "{live}" RENAME TO "{temp}";
            ALTER DATABASE "{spare}" RENAME TO "{live}";
            ALTER DATABASE "{temp}" RENAME TO "{spare}";
            ALTER DATABASE "{live}" ALLOW_CONNECTIONS true;
            COMMIT;
        """, "postgres")
        require(self.db_id(live) == plan["after"] and self.db_id(spare) == plan["before"]
                and self.fingerprint(live) == plan["after_hash"], "Database cutover verification failed.")
        print(f"Database switch verified. Previous database retained offline as {spare}.")

    def running(self, allow_stopped=False):
        app = self.service("app")
        require((allow_stopped or app["State"]["Running"]) and app["Config"]["Image"] == self.ref and
                app["Image"] == inspect(self.ref, "image")["Id"], "Running app and release tag differ.")
        env = dict(item.split("=", 1) for item in app["Config"]["Env"])
        require(all(env.get(k) == v for k, v in self.app_env.items()), "Application environment drift.")
        expected = text(*self.dc, "config", "--hash", "app").split()[-1]
        require(app["Config"]["Labels"].get("com.docker.compose.config-hash") == expected,
                "The running application differs from the Compose file.")
        return app

    def fetch(self, path):
        return docker("exec", self.caddy, "wget", "-q", "-T", "6", "-O", "-", "http://app:8080" + path)

    def health(self, release):
        require(json.loads(self.fetch("/actuator/health"))["status"] == "UP", "App health is not UP.")
        for path, digest in release["files"].items():
            data = self.fetch("/" if path == "/index.html" else path)
            require(hashlib.sha256(data).hexdigest() == digest, f"Unexpected response for {path}.")
        for name, peer in self.peers.items():
            require(self.service(name)["Id"] == peer["Id"], f"{name} container changed.")
        print("Health and UI assets verified from the Caddy container.")

    def backup(self, image, current):
        self.state.mkdir(mode=0o700, parents=True, exist_ok=True)
        require(not self.state.is_symlink() and (os.name == "nt" or
                (self.state.stat().st_uid == 0 and not self.state.stat().st_mode & 0o077)),
                "Backup directory must be private and root-owned.")
        folder = self.state / datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%S.%fZ")
        folder.mkdir(mode=0o700)
        size = int(self.pg("psql", "-XAtc", "SELECT pg_database_size(current_database())"))
        require(shutil.disk_usage(folder).free > size + inspect(image, "image")["Size"] + 512 * 1024**2,
                "Insufficient space for backup.")
        dump = folder / "database.dump"
        with dump.open("xb") as stream:
            self.pg("pg_dump", "--format=custom", output=stream)
        with dump.open("rb") as stream:
            docker("exec", "-i", self.db, "pg_restore", "--file=/dev/null", source=stream)
        for file in ("compose.yaml", ".env"):
            shutil.copyfile(self.root / file, folder / file)
        with (folder / "caddy.tar").open("xb") as stream:
            docker("cp", self.caddy + ":/etc/caddy/.", "-", output=stream)
        retained = "riabilapp-history:" + image.split(":")[1]
        docker("tag", image, retained)
        docker("save", "-o", str(folder / "image.tar"), retained)
        (folder / "release.json").write_text(json.dumps({"image": image, **current}))
        self.seal(folder)
        print(f"Verified backup {folder}")
        return folder

    @staticmethod
    def seal(folder):
        files = sorted(file for file in folder.iterdir() if file.name != "SHA256SUMS")
        checksums = {file.name: sha(file) for file in files}
        (folder / "SHA256SUMS").write_text("".join(f"{h}  {n}\n" for n, h in checksums.items()), newline="\n")
        require(all(file.stat().st_size and sha(file) == checksums[file.name] for file in files),
                "Backup verification failed.")

    def saved(self, pointer):
        require(pointer.is_file(), "No previous deployment is recorded.")
        name = pointer.read_text().strip()
        require(re.fullmatch(r"\d{8}T\d{6}\.\d{6}Z", name), "Invalid backup pointer.")
        directory = self.state / name
        sums = {n: h for h, n in (line.split("  ") for line in (directory / "SHA256SUMS").read_text().splitlines())}
        require(sha(directory / "release.json") == sums["release.json"], "Backup manifest mismatch.")
        saved = json.loads((directory / "release.json").read_text())
        image = saved["image"]
        require(re.fullmatch("sha256:[0-9a-f]{64}", image), "Invalid previous image ID.")
        if not text("image", "ls", "-q", "--no-trunc", "--filter", "reference=riabilapp-history:" + image[7:]):
            archive = directory / "image.tar"
            require(sha(archive) == sums["image.tar"], "Backup image checksum mismatch.")
            docker("load", "-i", str(archive))
        actual = image_manifest(image, self.work)
        require(actual["jar"] == saved["jar"], "Previous JAR mismatch.")
        require(actual["schema"] == saved["schema"] and actual["files"] == saved["files"], "Backup manifest mismatch.")
        for name in ("database.dump", "compose.yaml", ".env", "caddy.tar"):
            require(sha(directory / name) == sums[name], "Backup file mismatch.")
        swap = directory / "swap.json"
        if swap.exists() or "swap.json" in sums:
            require(sha(swap) == sums["swap.json"], "Backup swap metadata mismatch.")
            actual["swap"] = json.loads(swap.read_text())
        return {"image": image, **actual}

    def switch(self, image, target):
        docker("tag", image, self.ref)
        docker(*self.dc, "up", "-d", "--no-deps", "--no-build", "--pull", "never",
               "--force-recreate", "--wait", "--wait-timeout", "120", "app")
        require(self.running()["Image"] == image, "Unexpected running image.")
        deadline = time.monotonic() + 90
        while True:
            try:
                self.health(target)
                return
            except (RuntimeError, ValueError):
                if time.monotonic() >= deadline:
                    raise
                time.sleep(2)

    def restore(self, saved):
        plan = saved.get("swap")
        if plan and self.db_id(self.database) != plan["before"]:
            require(self.db_id(self.database) == plan["after"], "Unrecognized deployment database.")
            self.stop_app()
            self.exchange(self.reverse(plan))
        if plan:
            require(self.db_id(self.database) == plan["before"], "Unexpected recovery database.")
            self.sql(f'ALTER DATABASE "{self.database}" CONNECTION LIMIT -1', "postgres")
        self.verify_schema(saved)
        self.switch(saved["image"], saved)
        self.pending.unlink()

    def stop_app(self):
        docker(*self.dc, "stop", "-t", "45", "app")

    def perform(self, action):
        self.layout()
        if self.pending.exists():
            if action == "Status":
                print("Interrupted deployment. Inspect the backup and use Rollback to recover.")
                return
            require(action == "Rollback", "Interrupted deployment. Run Rollback first.")
            self.restore(self.saved(self.pending))
            print("Recovered interrupted deployment.")
            return

        live = self.running(allow_stopped=action == "Rollback")
        current = manifest(live["Id"], self.work)
        image = live["Image"]
        print(f"{self.project} | current image {image} | JAR {current['jar']}")
        self.verify_schema(current)
        if action != "Rollback":
            self.health(current)
        if action == "Status":
            print("Previous image available." if self.previous.is_file() else "No recorded rollback yet.")
            return
        if action == "Backup":
            self.backup(image, current)
            return
        plan = None
        migrate = False
        if action == "Rollback":
            target = self.saved(self.previous)
            candidate = target["image"]
            if current["schema"] != target["schema"]:
                require("swap" in target, "Missing database rollback metadata.")
                plan = self.reverse(target["swap"])
                require(self.db_id(self.database) == plan["before"] and
                        self.db_id(plan["spare"]) == plan["after"], "Rollback database identity mismatch.")
                require(self.fingerprint(self.database) == plan["before_hash"],
                        "Records changed since the migration. Keep the current database and roll forward.")
        else:
            target = json.loads((self.work / "release.json").read_text())
            require(re.fullmatch("riabilapp-upload:[a-f0-9]{64}", target["tag"]), "Invalid release tag.")
            print(f"Candidate revision {target['revision']} | JAR {target['jar']}")
            migrate = self.migration_plan(current, target)
            if action == "Check":
                print("Preflight passed. No image loaded or service changed.")
                return
            if target["jar"] == current["jar"] and image[7:] == target["tag"].split(":")[1]:
                print("Already running that release.")
                return
            if not text("image", "ls", "-q", "--no-trunc", "--filter", "reference=" + target["tag"]):
                docker("load", "-i", str(self.work / "image.tar"))
            candidate = inspect(target["tag"], "image")["Id"]
            actual = image_manifest(candidate, self.work)
            require(target["tag"].endswith(candidate[7:]) and all(target[k] == v for k, v in actual.items()),
                    "Loaded image does not match the candidate.")
        if candidate == image:
            print("Already running that release.")
            return
        folder = self.backup(image, current)
        if migrate:
            plan = self.stage(folder, candidate, current, target)
        if plan:
            (folder / "swap.json").write_text(json.dumps(plan))
            self.seal(folder)
        require(self.running(allow_stopped=action == "Rollback")["Id"] == live["Id"],
                "Application changed during backup.")
        for name in ("compose.yaml", ".env"):
            require(sha(self.root / name) == sha(folder / name), "Configuration changed during backup.")
        pointer = folder / "pointer.tmp"
        pointer.write_text(folder.name)
        pointer.replace(self.pending)
        try:
            if plan:
                self.stop_app()
                self.exchange(plan)
                self.verify_schema(target)
            self.switch(candidate, target)
            self.pending.replace(self.previous)
        except BaseException:
            print("Switch failed. Checking the original release for rollback.", file=sys.stderr)
            self.restore(self.saved(self.pending))
            print("Automatic rollback verified.", file=sys.stderr)
            raise
        print(f"{action} verified. Previous release retained in {folder}.")

    def run(self, action):
        require(action in ACTIONS, "Unknown deployment action.")
        with locked(self.root):
            self.perform(action)


if __name__ == "__main__":
    os.umask(0o077)
    # A closed SSH session must not interrupt a switch midway through rollback.
    if hasattr(signal, "SIGHUP"):
        signal.signal(signal.SIGHUP, signal.SIG_IGN)
    try:
        Deployment(Path(__file__).resolve().parent).run(sys.argv[1])
    except Exception as error:
        print(f"Deployment stopped: {error}", file=sys.stderr)
        sys.exit(1)
