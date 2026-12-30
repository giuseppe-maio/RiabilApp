"""Package a local Linux image and stream one verified archive over OpenSSH."""
import json
from pathlib import Path
import re
import subprocess
import sys
import tarfile
import tempfile

import aruba


def build(source, work, revision, export, expected=None):
    print("Building the Linux image locally...", flush=True)
    with source.open("rb") as stream:
        subprocess.run(["docker", "build", "--platform", "linux/amd64", "--iidfile",
                        str(work / "image.id"), "-f", "infra/compose/Dockerfile", "-"],
                       stdin=stream, check=True)
    image = (work / "image.id").read_text().strip()
    if not re.fullmatch("sha256:[0-9a-f]{64}", image):
        raise SystemExit("Unexpected Docker image ID")
    if expected and expected != image:
        raise SystemExit("Image differs from the tested build. Run Check again before publishing.")
    tag = "riabilapp-upload:" + image[7:]
    subprocess.run(["docker", "tag", image, tag], check=True)
    manifest = aruba.image_manifest(image, work)
    manifest.update(tag=tag, revision=revision)
    (work / "release.json").write_text(json.dumps(manifest), encoding="utf-8")
    print(f"Candidate image {image} | JAR {manifest['jar']}", flush=True)
    if export:
        subprocess.run(["docker", "save", "-o", str(work / "image.tar"), tag], check=True)


def payload(action, work):
    archive = work / "transfer.tar.gz"
    with tarfile.open(archive, "w:gz", compresslevel=2) as tar:
        tar.add(Path(aruba.__file__), arcname="aruba.py")
        if action in ("Check", "Update"):
            tar.add(work / "release.json", arcname="release.json")
        if action == "Update":
            tar.add(work / "image.tar", arcname="image.tar")
    return archive


def send(action, host, port, revision, source, expected=None):
    if action not in aruba.ACTIONS or not re.fullmatch(r"[a-zA-Z0-9_][a-zA-Z0-9_.@-]*", host):
        raise SystemExit("Invalid action or host")
    ssh = ["ssh", "-T", "-o", "StrictHostKeyChecking=yes", "-o", "ConnectTimeout=12",
           "-o", "ServerAliveInterval=20", "-o", "ForwardAgent=no", "-o", "ClearAllForwardings=yes"]
    if port:
        ssh.extend(["-p", str(port)])
    with tempfile.TemporaryDirectory(prefix="riabilapp-release-") as directory:
        work = Path(directory)
        if action in ("Check", "Update"):
            build(source, work, revision, action == "Update", expected)
        archive = payload(action, work)
        digest = aruba.sha(archive)
        print(f"{action} | {host} | {archive.stat().st_size:,} bytes | SHA-256 {digest}", flush=True)
        # SSH reads its passphrase directly from the console. stdin carries only the tarball.
        command = f"""set -eu
umask 077
test "$(id -u)" = 0 || {{ echo 'Aruba requires root.' >&2; exit 1; }}
work=$(mktemp -d)
trap 'rm -rf -- "$work"' EXIT
cd "$work"
cat > transfer.tar.gz
echo '{digest}  transfer.tar.gz' | sha256sum --check --status
tar -xzf transfer.tar.gz
python3 -B -u aruba.py {action}"""
        with archive.open("rb") as stream:
            return subprocess.run([*ssh, host, command], stdin=stream).returncode


if __name__ == "__main__":
    action, host, port, revision, source, *extra = sys.argv[1:]
    sys.exit(send(action, host, int(port), revision, Path(source), *extra))
