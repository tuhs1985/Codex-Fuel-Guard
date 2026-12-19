"""Builder only. Preserve executable mode in Unix ZIP metadata and verify every byte."""
import hashlib
import json
from pathlib import Path
import sys
import zipfile

source, target = map(Path, sys.argv[1:])
expected = json.load(sys.stdin)
with zipfile.ZipFile(target, "x") as out:
    for name in sorted(expected):
        file = source / name
        if file.is_symlink() or not file.resolve().is_relative_to(source.resolve()):
            raise ValueError(name)
        info = zipfile.ZipInfo(name, (2000, 1, 1, 0, 0, 0))
        info.create_system = 3
        info.external_attr = (0o100755 if name == "runtime/node" else 0o100644) << 16
        out.writestr(info, file.read_bytes(), zipfile.ZIP_DEFLATED, compresslevel=3)
with zipfile.ZipFile(target) as archive:
    if sorted(archive.namelist()) != sorted(expected):
        raise ValueError("unexpected package members")
    for name, digest in expected.items():
        if hashlib.sha256(archive.read(name)).hexdigest() != digest:
            raise ValueError(name)
        if name == "runtime/node" and archive.getinfo(name).external_attr >> 16 != 0o100755:
            raise ValueError("incorrect Node mode")

# Numeric portal limits only. A local desktop import is a separate test.
with zipfile.ZipFile(target) as archive:
    files = archive.infolist()
    issues = []
    if target.stat().st_size > 100_000_000:
        issues.append("archive_too_large")
    if len(files) > 5000:
        issues.append("archive_too_many_entries")
    if sum(f.file_size for f in files) > 512 * 1024**2:
        issues.append("archive_uncompressed_too_large")
    issues.extend("archive_member_too_large " + f.filename for f in files if f.file_size > 100 * 1024**2)
    print("portal size preflight:", ", ".join(issues) if issues else "within limits, acceptance unverified")
