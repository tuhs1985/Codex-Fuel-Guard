# Simulated first Windows installation

From the plugin checkout in ordinary Windows PowerShell run

```powershell
npm.cmd run test:first-use
```

Equivalent command with no npm dependency

```powershell
node --test scripts/first-use.mjs
```

Use trusted local builds only. The suite executes installed commands from the package. It expects Windows PowerShell, Node 24 in Program Files, the desktop Codex CLI, Git for Windows, tag v0.3.3, revision 18aba83 and local dist/fuel-guard-{version}-windows.zip files with adjacent .sha256 files for the current version and 0.8.0. The archives are ignored by Git. Rebuild missing archives with node scripts/package.mjs --advisories from the corresponding revision (13dccb9 for 0.7.0, 429997a for 0.7.1, d818f9c for 0.7.2, 0389e64 for 0.7.3, 8c3d96d for 0.7.4, cd6f219 for 0.7.5, 667cb3c for 0.7.6, 0947e52 for 0.7.7, c57cb54 for 0.7.8, 18aba83 for 0.7.9, 1ca60dd for 0.7.10, f01d01a for 0.7.11, e9031b8 for 0.7.12, 7e3b864 for 0.7.13, ff79b2f for 0.8.0). A matching adjacent checksum confirms consistency, not publisher identity.

Each run creates a unique ignored .local/onboarding-* folder and reports its location. Child processes receive a temporary Codex home, fictional Unicode profile and AppData directories, limited PATH and no inherited account credentials. The actual Windows user and installed executables remain the same. The suite manually invokes resolved handlers with fixture events, synthetic quota and preloaded observations. No desktop hook trust changes, model turns, production database copies or account sign-in are required. Keep fixture state private. The probe temporarily denies file and directory creation only on disposable fixture directories, one empty and one populated with synthetic data and removes the rule in finally. A canary must fail before the permission test can pass. The Codex sandbox allowed this write, so run in ordinary Windows. Do not run individual tests by name because installation, migration and removal share state.

## Private beta

Build with `node scripts/package-all.mjs` first. The first-use suite checks the Windows private kit against the picker, then rehearses setup, opt-in gap, status, private report and isolated removal. The 0.8.1 tests also exercise export, preview, explicit apply and replay through the packaged commands with synthetic signed-in evidence. Run `node scripts/stress-handoff.mjs` separately for multiple processes and abrupt exits. See the [private qualification matrix](beta-qualification.md) for the evidence boundaries.

## 0.7.1 results · December 13, 2026

Windows 11 Home, Codex CLI 0.177.3, Node 24.17.0. Archive SHA-256 `9bd8d240443e14ffaea3727b39a3e230f275df7ee9d77c4d0b1d467a6ed43415`. Ordinary Windows completed 14 tests in 12.69 seconds with zero failures or skips.

- Verified checksum, allowlist, README commands, installed file hashes and initially empty Codex home. Reinstall retained three untrusted handlers and four skills in each of two projects.
- Exercised early configuration, absent legacy AppData, PATH-only CLI, absent CLI, missing Node, disabled node:sqlite and denied storage writes. Disabled SQLite simulates an incompatible runtime feature without installing older Node.
- Verified manual warning output, recipient isolation and duplicate suppression across processes. Checked Berlin and New York local midnights after DST changes and Kathmandu's fractional offset.
- Reopened synthetic data after primary loss and after loss of both copies. Confirmed ledger warnings in both chats. Migrated synthetic 0.3.3 accounting through the installed candidate and checked rollback and re-upgrade. Separately installed 0.7.0, 0.7.1 and 0.7.0 in sequence and read a restored policy snapshot.
- Removal preserved an unrelated AGENTS.md. Codex retained private accounting data after removal.

## Historical 0.7.1 diagnostic gaps

Functional assertions check failure behavior. The 0.7.1 runner printed DIAGNOSTIC GAP for two user experience issues that do not fail these assertions.

1. With write access denied on an empty directory, SessionStart warns and subsequent tool calls stay quiet. Read-only status says unobserved. It cannot confirm writability. Add a separate explicit write probe with a unique temporary file and cleanup before claiming storage readiness.
2. Missing Node produces useful installation guidance. Disabling SQLite produces a raw node:sqlite error. Give unsupported runtimes an actionable prerequisite message before module loading.

This qualifies local mechanics only. Native trust, automatic receipt by a signed-in model, reboot and a pristine OS remain outside this suite.
