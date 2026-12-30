"""Single-project Aruba deployment. This module never starts migrations or restores live data."""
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
import zipfile
from datetime import datetime, timezone

ACTIONS = ("Status", "Check", "Backup", "Update", "Rollback")
ROOT = Path("/opt/riabilapp-demo")
STATE = Path("/var/backups/riabilapp-demo")
PROJECT = "riabilapp-demo"


def require(condition, message):
    if not condition:
        raise RuntimeError(message)


def sha(path):
    digest = hashlib.sha256()
    with path.open("rb") as stream:
        for chunk in iter(lambda: stream.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def docker(*args, output=None, source=None):
    # Keep configuration, passwords, SQL output and Docker error details out of the log.
    result = sp.run(["docker", *args], stdout=output or sp.PIPE, stdin=source or sp.DEVNULL,
                    stderr=sp.PIPE)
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
            schema = {}
            for name in package.namelist():
                if name.startswith("BOOT-INF/classes/db/") and name.endswith(".sql"):
                    sql = package.read(name).replace(b"\r\n", b"\n")
                    schema[name] = hashlib.sha256(sql).hexdigest()
            public = "BOOT-INF/classes/static"
            html = package.read(public + "/index.html").decode()
            assets = re.findall(r'(?:src|href)="(/assets/[\w./-]+\.(?:js|css))"', html)
            require(schema and assets, "Missing migrations or UI assets in application JAR.")
            files = {path: hashlib.sha256(package.read(public + path)).hexdigest()
                     for path in ["/index.html", *assets]}
            return {"jar": sha(jar), "schema": schema, "files": files}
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

    def pg(self, command, *args, output=None):
        # The server's DB and admin names can differ from the development defaults.
        return docker("exec", self.db, "sh", "-ec",
                      'export PGPASSWORD="$POSTGRES_PASSWORD"; exec "$@"', "sh",
                      command, "-w", "-U", self.user, "-d", self.database, *args, output=output)

    def verify_schema(self, current):
        applied = self.pg("psql", "-XAt", "-v", "ON_ERROR_STOP=1", "-c",
                          "SELECT script,success FROM riabil.flyway_schema_history ORDER BY installed_rank")
        expected = sorted(Path(name).name + "|t" for name in current["schema"])
        require(sorted(applied.decode().splitlines()) == expected, "Unexpected Flyway history.")
        print(f"Verified {len(expected)} migrations against PostgreSQL.")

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
        files = sorted(folder.iterdir())
        checksums = {file.name: sha(file) for file in files}
        (folder / "SHA256SUMS").write_text("".join(f"{h}  {n}\n" for n, h in checksums.items()), newline="\n")
        require(all(file.stat().st_size and sha(file) == checksums[file.name] for file in files),
                "Backup verification failed.")
        print(f"Verified backup {folder}")
        return folder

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
        require(image_manifest(image, self.work)["jar"] == saved["jar"], "Previous JAR mismatch.")
        return saved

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

    def perform(self, action):
        self.layout()
        if self.pending.exists():
            if action == "Status":
                print("Interrupted deployment. Inspect the backup and use Rollback to recover.")
                return
            require(action == "Rollback", "Interrupted deployment. Run Rollback first.")
            saved = self.saved(self.pending)
            self.verify_schema(saved)
            self.switch(saved["image"], saved)
            self.pending.unlink()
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
        if action == "Rollback":
            target = self.saved(self.previous)
            candidate = target["image"]
        else:
            target = json.loads((self.work / "release.json").read_text())
            require(re.fullmatch("riabilapp-upload:[a-f0-9]{64}", target["tag"]), "Invalid release tag.")
            print(f"Candidate revision {target['revision']} | JAR {target['jar']}")
        require(current["schema"] == target["schema"],
                f"SQL migrations changed. Current count {len(current['schema'])}, "
                f"candidate count {len(target['schema'])}. No application switch allowed.")
        if action == "Check":
            print("Preflight passed. No image loaded or service changed.")
            return
        if action == "Update":
            if target["jar"] == current["jar"] and image[7:] == target["tag"].split(":")[1]:
                print("Already running that release.")
                return
            docker("load", "-i", str(self.work / "image.tar"))
            candidate = inspect(target["tag"], "image")["Id"]
            actual = image_manifest(candidate, self.work)
            require(all(target[k] == v for k, v in actual.items()), "Loaded image does not match the candidate.")
        if candidate == image:
            print("Already running that release.")
            return
        folder = self.backup(image, current)
        require(self.running(allow_stopped=action == "Rollback")["Id"] == live["Id"],
                "Application changed during backup.")
        for name in ("compose.yaml", ".env"):
            require(sha(self.root / name) == sha(folder / name), "Configuration changed during backup.")
        pointer = folder / "pointer.tmp"
        pointer.write_text(folder.name)
        pointer.replace(self.pending)
        try:
            self.switch(candidate, target)
            self.pending.replace(self.previous)
        except BaseException:
            print("Application switch failed. Restoring the original image.", file=sys.stderr)
            self.switch(image, current)
            self.pending.unlink()
            print("Automatic rollback verified.", file=sys.stderr)
            raise
        print(f"{action} verified. Previous image retained in {folder}.")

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
