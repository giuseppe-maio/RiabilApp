"""Opt-in Docker integration test. Everything runs in a new, isolated Compose project."""
import json
from pathlib import Path
import subprocess as sp
import sys
import tempfile
import tarfile
import time
from unittest import mock
import uuid

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import aruba
import send

ROOT = Path(__file__).resolve().parents[3]
CADDY = "caddy:2.11.9-alpine@sha256:003a97808e781aa9f7e75cc2f43d34d461099031faf5e20faefb9f61126836f0"


def fixture(run, initial):
    config = json.loads(aruba.docker("compose", "-f", str(ROOT / "infra/compose/compose.yaml"),
                                      "config", "--format", "json"))
    services = config["services"]
    for service in services.values():
        service["profiles"] = ["demo"]
    for name in ("app", "migrate"):
        services[name]["image"] = run.ref
    for key in ("build", "ports", "healthcheck"):
        services["app"].pop(key, None)
    db = services["db"]
    db["environment"]["POSTGRES_USER"] = "fixture_owner"
    db["volumes"][0]["source"] = "dati"
    caddy = run.root / "caddy"
    caddy.mkdir()
    (caddy / "Caddyfile").write_text(":80 {\n reverse_proxy app:8080\n}\n")
    services["caddy"] = {
        "image": CADDY, "volumes": [
            {"type": "bind", "source": str(caddy), "target": "/etc/caddy", "read_only": True},
            "certificati:/data", "caddy_config:/config"
        ]
    }
    run.compose.write_text(json.dumps({"services": services, "volumes": {
        "dati": {}, "certificati": {}, "caddy_config": {}
    }}))
    (run.root / ".env").write_text("# Test only\n")
    aruba.docker("tag", initial, run.ref)
    sp.run(["docker", *run.dc, "up", "-d", "--no-build"], check=True)
    for _ in range(60):
        try:
            run.layout()
            run.fetch("/actuator/health")
            return
        except RuntimeError:
            time.sleep(2)
    raise RuntimeError("Test services did not become ready.")


def expect_failure(message, call):
    try:
        call()
    except RuntimeError as err:
        if message in str(err):
            print("Expected failure:", err)
            return
        raise
    raise AssertionError("Unexpected success: " + message)


def exercise(run):
    with aruba.locked(run.root):
        try:
            run.run("Status")
            raise AssertionError("Concurrent access should fail.")
        except OSError:
            print("Concurrent access blocked.")
    run.run("Status")
    run.run("Check")
    old = run.running()["Image"]
    old_db = run.db_id(run.database)
    current = aruba.manifest(run.running()["Id"], run.work)
    target = json.loads((run.work / "release.json").read_text())
    migrating = run.migration_plan(current, target)
    if migrating:
        with mock.patch.object(aruba, "REVIEWED", {}):
            expect_failure("Unreviewed SQL migration", lambda: run.migration_plan(current, target))
    before = {name: v["Id"] for name, v in run.peers.items()}
    snapshot = lambda: {p: p.read_bytes() for p in (run.compose, run.root / ".env", run.root / "caddy/Caddyfile")}
    files = snapshot()
    app_id = run.running()["Id"]
    with mock.patch.object(run, "backup", side_effect=RuntimeError("injected backup failure")):
        expect_failure("injected backup failure", lambda: run.run("Update"))
    assert app_id == run.running()["Id"] and not run.pending.exists()
    sql = lambda query: run.pg("psql", "-XAt", "-v", "ON_ERROR_STOP=1", "-c", query).strip()
    def check_schema_markers(release):
        # A V14 rollback keeps recovery windows. Only V15 introduces operational records.
        markers = {"14": ("recovery_window",), "15": ("manual_contact", "recovery_period", "recovery_waiver")}
        for version, tables in markers.items():
            for table in tables:
                present = sql(f"SELECT to_regclass('riabil.{table}') IS NOT NULL") == b"t"
                assert present == (version in release["history"]), f"Unexpected {table} state for V{len(release['history'])}"

    check_schema_markers(current)
    sql("CREATE TABLE public.deployment_test (marker int); INSERT INTO public.deployment_test VALUES (101)")
    if migrating:
        with mock.patch.object(run, "migrate_copy", side_effect=RuntimeError("injected migration failure")):
            expect_failure("injected migration failure", lambda: run.run("Update"))
        assert app_id == run.running()["Id"] and not run.pending.exists()
        assert sql("SELECT count(*) FROM pg_database WHERE datname LIKE 'riabil_hold_%'") == b"0"
        # Simulate a write after staging and check the connection limit during
        # the final comparison and after recovery of the original release.
        stop = run.stop_app
        fingerprint = run.fingerprint
        def late_write():
            stop()
            sql("UPDATE public.deployment_test SET marker=303")

        def check_limit(database):
            if run.pending.exists():
                assert sql("SELECT datconnlimit FROM pg_database WHERE datname=current_database()") == b"0"
            return fingerprint(database)

        with mock.patch.object(run, "stop_app", late_write), mock.patch.object(run, "fingerprint", check_limit):
            expect_failure("Records changed", lambda: run.run("Update"))
        assert run.running()["Image"] == old and run.db_id(run.database) == old_db
        assert not run.pending.exists() and sql("SELECT marker FROM public.deployment_test") == b"303"
        assert sql("SELECT datconnlimit FROM pg_database WHERE datname=current_database()") == b"-1"
        sql("UPDATE public.deployment_test SET marker=101")
    run.run("Update")
    new = run.running()["Image"]
    assert old != new and sql("SELECT marker FROM public.deployment_test") == b"101"
    first = run.state / run.previous.read_text()
    if migrating:
        assert old_db != run.db_id(run.database)
        run.verify_schema(target)
        check_schema_markers(target)
        assert sql(f"SELECT datallowconn FROM pg_database WHERE oid={old_db}") == b"f"
        assert sql("SELECT count(*) FROM pg_db_role_setting WHERE setdatabase=(SELECT oid FROM pg_database WHERE datname=current_database())") == b"2"
    with (first / "database.dump").open("rb") as dump:
        sql("CREATE DATABASE restore_check")
        aruba.docker("exec", "-i", run.db, "pg_restore", "-U", run.user, "-d", "restore_check",
                     "--exit-on-error", source=dump)
    restored = aruba.text("exec", run.db, "psql", "-U", run.user, "-d", "restore_check",
                           "-XAtc", "SELECT marker FROM public.deployment_test")
    assert restored == "101"
    print("Isolated PostgreSQL restore verified.")
    app = run.running()["Id"]
    run.run("Update")
    assert app == run.running()["Id"]
    sql("UPDATE public.deployment_test SET marker=202")
    cross_version = (first / "swap.json").exists()
    if cross_version:
        expect_failure("Records changed", lambda: run.run("Rollback"))
        assert run.running()["Id"] == app and sql("SELECT marker FROM public.deployment_test") == b"202"
        sql("UPDATE public.deployment_test SET marker=101")
    aruba.docker("stop", app)
    run.run("Rollback")
    assert run.running()["Image"] == old and run.db_id(run.database) == old_db
    if cross_version:
        assert sql("SELECT marker FROM public.deployment_test") == b"101"
        check_schema_markers(current)
        sql("UPDATE public.deployment_test SET marker=202")
    assert sql("SELECT marker FROM public.deployment_test") == b"202"

    # Fail after replacement, then require a real recreation of the prior container.
    switch = run.switch
    def reject_candidate(image, target):
        switch(image, target)
        if image == new:
            raise RuntimeError("injected post-switch failure")

    with mock.patch.object(run, "switch", reject_candidate):
        expect_failure("injected post-switch failure", lambda: run.run("Update"))
    assert run.running()["Image"] == old and not run.pending.exists()
    assert run.db_id(run.database) == old_db
    run.verify_schema(current)
    assert sql("SELECT marker FROM public.deployment_test") == b"202"
    assert before == {name: v["Id"] for name, v in run.peers.items()} and files == snapshot()
    # Simulate a changed migration without modifying the project sources.
    path = run.work / "release.json"
    original = path.read_bytes()
    try:
        release = json.loads(original)
        release["schema"][next(iter(release["schema"]))] = "0"*64
        path.write_text(json.dumps(release))
        expect_failure("SQL migrations changed", lambda: run.run("Update"))
    finally:
        path.write_bytes(original)
    assert run.running()["Image"] == old
    # A recorded switch that lost its connection can be recovered without a healthy app.
    if migrating:
        # Interrupt after a real exchange, before any candidate container starts.
        plan = json.loads((first / "swap.json").read_text())
        sql("UPDATE public.deployment_test SET marker=101")
        run.stop_app()
        run.exchange(plan)
    run.pending.write_text(first.name)
    aruba.docker("tag", new, run.ref)
    expect_failure("Interrupted deployment", lambda: run.run("Update"))
    run.run("Rollback")
    assert run.running()["Image"] == old and not run.pending.exists()
    assert run.db_id(run.database) == old_db
    run.verify_schema(current)
    assert sql("SELECT marker FROM public.deployment_test") == (b"101" if migrating else b"202")
    assert before == {name: v["Id"] for name, v in run.peers.items()} and files == snapshot()
    print("PASS: check, backup, restore, update, no-op, rollback, failure recovery, schema guard and isolation")


def main():
    if len(sys.argv) != 3:
        raise SystemExit("Usage: python -B test_aruba.py SOURCE_ARCHIVE PREVIOUS_IMAGE")
    source, initial = sys.argv[1:]
    project = "riabilapp-test-" + uuid.uuid4().hex[:12]
    with tempfile.TemporaryDirectory(prefix=project) as tmp:
        root = Path(tmp)
        run = aruba.Deployment(root, root, root / "backups", project)
        send.build(Path(source), root, "test", True)
        transfer = send.payload("Update", root)
        with tarfile.open(transfer, "r:gz") as archive:
            assert sorted(archive.getnames()) == ["aruba.py", "image.tar", "release.json"]
            for name in archive.getnames():
                import hashlib
                with archive.extractfile(name) as part:
                    digest = hashlib.file_digest(part, "sha256").hexdigest()
                assert digest == aruba.sha(Path(aruba.__file__) if name == "aruba.py" else root / name)
        print("Update transport archive verified.")
        try:
            fixture(run, initial)
            exercise(run)
        finally:
            if run.compose.exists():
                sp.run(["docker", *run.dc, "down", "-v"], check=True)
                aruba.docker("image", "rm", run.ref)


if __name__ == "__main__":
    main()
