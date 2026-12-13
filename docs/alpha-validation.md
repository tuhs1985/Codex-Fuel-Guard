# Private alpha 0.7.0 verification · 2026-12-13

Branch `codex/public-marketplace`. Base tag `v0.3.3`. Windows 11 x64, Node 24.17.0, Git 2.50.0.windows.1 and Codex CLI 0.167.0-alpha.3.2. Results apply to the private candidate only.

## Artifact

`dist/fuel-guard-0.7.0-windows.zip` contains 29 allowlisted files, including the local catalog, packaged handlers, four skills, two icons and user documentation. Two Windows builds produced 74,197 bytes and SHA-256 `74c6eb6d12f09b5c5513129fa36f9173f5f9ba765e50a97a130e65d50d3bc419`. Compare against the adjacent .sha256 before extraction. The output directory is ignored by Git. No tag or public release is created by packaging.

## Results

| Check | Evidence |
|---|---|
| Full retained suite | 111 passed, zero skipped, zero failed. Includes the seven-day replay, 24-hour gap, overlapping workers, stale observations, injected faults and authorization checks. |
| Stress | 5,000 retained sessions and 48 contenders with one 1.4 second simulated quota read delivered all expected outputs. p95 2,092 ms, max 2,097 ms including Node launch. No real provider or outer shell latency included. |
| ZIP | Both direct CLI file attempts rejected on this build. The extracted final ZIP installed in a disposable profile. Re-extracted member hashes matched staged files. Scanner negative controls rejected unexpected paths, fixture credentials and user identifiers. This is a packaging check, not an independent security audit. |
| Git | Separate disposable file-only Git fixture passed acquisition, registration, execution and uninstall. No external publication or third-party installer. |
| Desktop commands | hooks/list returned the three expected handlers in both projects, untrusted by default. skills/list discovered all four skills. Manual PowerShell invocation verified one targeted synthetic output, peer silence, repeat suppression and reader recovery. CLI checks covered missing authorization, settings, status, diagnosis, grant and revoke. Unrelated hooks survived uninstall. |
| Restart and upgrade | Separate processes reopened SQLite. Old code extracted from v0.3.3 with synthetic inputs passed primary loss, rollback, lower-bound reconciliation and re-upgrade. No simultaneous profile writers from different versions. |
| Boundaries | No actual Windows reboot, signed-in desktop restart, direct picker upload or confirmed Persistent Mode session for this candidate. No conversational skill run or live model response was inferred from a local receipt. See [compatibility](compatibility.md). |

## Reproduce from source

```powershell
node --test test/*.test.mjs test/stress/*.mjs
node scripts/probe-upgrade.mjs
node scripts/package.mjs --advisories
node scripts/probe-plugin.mjs --advisories --package dist/fuel-guard-0.7.0-windows.zip
node scripts/probe-plugin.mjs --advisories --git
openspec validate prepare-public-distribution --strict
```

The Alpha remains private. Before public distribution, review the owner license decision, [channel restrictions](channels.md), onboarding on a second Windows machine and supported mode evidence. Use separate approval for any live upgrade. Keep the currently installed release and its independent ledger until then.
