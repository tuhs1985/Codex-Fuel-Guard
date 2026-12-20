"""Read-only inventory of retained 0.7.11 lab ZIPs. No extraction or execution."""
import hashlib
import json
from pathlib import Path
import stat
import sys
import unicodedata
import zipfile

ROOT = Path(__file__).resolve().parents[1]
PINS = json.loads((ROOT / "scripts/runtime-pins.json").read_text())
MIB = 1024**2


def digest(stream):
    sha = hashlib.sha256()
    while chunk := stream.read(MIB):
        sha.update(chunk)
    return sha.hexdigest()


def file_hash(file):
    with file.open("rb") as stream:
        return digest(stream)


def inspect(folder, target):
    pin = PINS[target]
    archive = folder / f"fuel-guard-0.7.11-{target}-lab.zip"
    source = folder.parent / pin["archive"]
    if file_hash(source) != pin["archiveHash"]:
        raise ValueError(f"{target}: Node input hash mismatch")
    win = target == "windows-x64"
    binary = "runtime/node.exe" if win else "runtime/node"
    with zipfile.ZipFile(archive) as bundle:
        entries = bundle.infolist()
        total = sum(i.file_size for i in entries)
        if len(entries) > 5000 or total > 512 * MIB:
            raise ValueError(f"{target}: entry count or extracted size exceeded")
        names = set()
        problems = []
        if archive.stat().st_size > 100_000_000:
            problems.append("archive_too_large")
        for item in entries:
            name = item.filename
            parts = name.split("/")
            key = unicodedata.normalize("NFC", name).casefold()
            if (name != name.strip() or "\\" in name or ":" in name or len(parts) > 20
                    or any(p in ("", ".", "..") for p in parts) or key in names
                    or not stat.S_ISREG(item.external_attr >> 16) or item.flag_bits & 1):
                raise ValueError(f"{target}: unexpected archive entry {name!r}")
            names.add(key)
            if item.file_size > 100 * MIB:
                problems.append("archive_member_too_large " + name)
        if bundle.testzip() is not None:
            raise ValueError(f"{target}: CRC failure")
        meta = json.loads(bundle.read(".codex-plugin/plugin.json"))
        if (meta["version"], meta["name"]) != ("0.7.11", "fuel-guard-preview"):
            raise ValueError(f"{target}: unexpected plugin")
        for name, field in [(binary, "binary"), ("runtime/LICENSE", "license")]:
            with bundle.open(name) as stream:
                if digest(stream) != pin[field]:
                    raise ValueError(f"{target}: {name} hash mismatch")
        info = bundle.getinfo(binary)
        return dict(labZip=archive.name, sha256=file_hash(archive), bytes=archive.stat().st_size,
                    entries=len(entries), extractedBytes=total, runtimeBytes=info.file_size,
                    runtimeMode=oct(stat.S_IMODE(info.external_attr >> 16)),
                    nodeInput=pin["archive"], nodeInputSha256=pin["archiveHash"],
                    runtimeSha256=pin["binary"], licenseSha256=pin["license"],
                    numericPortalIssues=problems)


if __name__ == "__main__":
    if len(sys.argv) != 2:
        raise SystemExit("Supply the 0.7.11 lab directory inside the runtime input directory")
    print(json.dumps({t: inspect(Path(sys.argv[1]), t) for t in sorted(PINS)}, indent=2))
