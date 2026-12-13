# Fuel Guard 0.7.1 private Windows validation

December 13, 2026. Windows 11 x64, Node 24.17.0 and Codex CLI 0.177.3. The original 0.3.3 profile stayed healthy. No trust edits or model turns were needed for the probes.

Two builds of the 29-file Windows ZIP produced SHA-256 `9bd8d240443e14ffaea3727b39a3e230f275df7ee9d77c4d0b1d467a6ed43415`.

## Repeat from the branch

```powershell
node --test test/*.test.mjs
node --test test/stress/*.mjs
node scripts/package.mjs --advisories
node scripts/probe-plugin.mjs --advisories --clean --package dist/fuel-guard-0.7.1-windows.zip
```

97 unit and integration tests and 21 stress tests passed. All six initial onboarding cases reproduced failures before the fixes. The seventh checks mixed desktop and redirected AppData discovery. The clean probe expects the desktop CLI on PATH and leaves its disposable profile under ignored .local for inspection.

## Observations

- Extracted with Expand-Archive into a path with spaces, registered the catalog and installed into an empty Codex home with empty LocalAppData. The installed doctor identified CLI 0.177.3 and three handlers awaiting review. The unsigned-in profile correctly showed unavailable quota.
- Separately invoked the extracted snapshot reader with the signed-in Windows account outside the restricted sandbox. It selected 0.177.3 and returned real weekly quota in 545 ms. The sandbox denied normal Codex temporary directory access. No profile credentials were copied.
- The packaged probe enumerated four skills and three hooks in two projects. Manually running resolved handlers produced the synthetic 10% advisory once per recipient. Targeted delivery, outage and recovery, ledger reconciliation, grant and revoke, missing authorization, missing Node and removal isolation passed.
- Before any observations, configuration failed with guidance and left no database. A file blocking the data directory produced a startup warning and invalid-data-path. Missing reset, missing work event and stale observations prevented changes.
- After loss of both accounting copies, each chat receives an unconfigured notice. A day change alone cannot confirm opt-out. Previous settings cannot be reconstructed without independent evidence.

These disposable Windows profiles do not establish fresh VM compatibility, real trust UI behavior, automatic signed-in model receipt, Persistent Mode or reboot reliability. Verify these separately before promotion. No deployment or public release was performed.
