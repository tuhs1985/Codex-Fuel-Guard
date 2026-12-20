# Offline observation records

Run from the source root after Windows qualification. Keep .local private. Use the same verified picker as the tester. The commands require the matching local qualification report, private kit ZIP and checksum. Do not paste diagnostic output into a form.

```powershell
node scripts/evidence.mjs template windows-x64 > .local/observations.json
node scripts/evidence.mjs preview windows-x64 .local/observations.json
node scripts/evidence.mjs cancel windows-x64 .local/observations.json
```

Use UTF-8. Fill the template locally before preview. Cancel leaves the input untouched and creates no record. Enter kind as simulation, cli or native-desktop. Use numeric dotted versions or null, prompt count or null, latency under-1s, 1-2s, 2-3s, over-3s or null, and pass, fail, blocked or untested per check. Record actual observations only. Confirm that no sensitive material appears. To save only the validated fields locally after reviewing the preview, use

```powershell
node scripts/evidence.mjs export windows-x64 .local/observations.json --confirm
```

Nothing is sent. For a separately obtained private record, preview it first, then substitute import for export and provide that record's path. Each command stores one canonical file per version, target, digest and kind below .local/evidence in its own subdirectory. Identical replay is harmless. Conflicts require manual review and never overwrite a record. Compare new records separately when multiple testers contribute.

Neither a successful import nor a pass value establishes independent review. Hashes verify consistency with local archives, not provenance. Review the native checklist and normal workload separately under [qualification](qualification.md). Never promote template, CLI, simulated, partial or self-approved evidence.
