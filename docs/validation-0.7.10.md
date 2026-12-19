# 0.7.10 compatibility evidence

## 0.7.9 Windows control

At 18aba83 plus the planning commit, Node 24.17.0 and Codex CLI 0.179.0-alpha.5.1 on Windows x64 passed 135 unit and stress checks, 15 first-use checks and the clean package probe. The three manually invoked handlers emitted the fixture 10% crossing once each. The targeted simulated warning stayed scoped. The ledger reconciliation, restarts across New York, Berlin and Kathmandu, recovery from missing SQLite, quarantine after total policy loss, prior-version rollback and uninstall checks passed. The Windows control used the existing ZIPs with disposable homes. No live profile replacement.

## 0.7.10 results

| Environment | Unit and stress | Installation checks |
|---|---|---|
| Windows x64, Node 24.17.0, Codex 0.179.0-alpha.5.1 | 144 passed, one Unix permission check skipped | All 15 first-use tests and clean package probe passed |
| Offline Linux x64 container, Node 24.24.0, Codex CLI 0.179.0 | 143 passed, two Windows discovery checks skipped | Local catalog from extracted picker registered three untrusted commands and four skills |
| macOS arm64 and Linux arm64 | Generated launcher syntax, metadata, foreign architecture rejection and simulated discovery only | No native hardware test or desktop qualification |

Windows matched the 0.7.9 advisory, recovery and restart control, including old-to-new-to-old accounting fixtures. Both systems used disposable homes with no user AGENTS.md or saved command approvals for the restricted preview. The denied-write canary failed as required. Preview used the verified copy and left the source SQLite hash unchanged. A subsequent manually invoked prompt handler saved the confirmed settings after write permissions were restored. Trust was never granted. The tests exercise filesystem restrictions without simulating every desktop permission decision.

The Linux CLI warned that it would omit PATH aliases because its profile was temporary. Discovery resolved the CLI without those aliases. Running the registered commands manually via /bin/sh in a Unicode path took 62 ms for SessionStart, 53 ms for PostToolUse and 54 ms for UserPromptSubmit in the final isolated run. Those are cached synthetic observations, not provider latency or automatic desktop delivery. No test initiated a hosted turn.

Each ZIP was re-extracted at build time and compared with its audited member hashes. All five outputs passed an independent SHA-256 and manifest, handler, timeout, advisory flag, skill path and Unix line-ending check. The Windows catalog is separate from the four picker archives.

## Repeatable checks

On Windows use Node 24 and the existing 0.7.9 rollback ZIP. Run from the repository root.

```powershell
node scripts/package-all.mjs
node --test test/*.test.mjs test/stress/*.mjs
node --test scripts/first-use.mjs
node scripts/probe-plugin.mjs --clean --advisories --package dist/fuel-guard-0.7.10-windows.zip
```

On a Unix host run the same unit and stress command, then extract the matching picker to an empty directory. Use a dedicated non-root test environment with a discoverable CLI. Supply absolute paths. The harness creates its own home and temporary local catalog. Only use a reviewed package since the test manually invokes its commands.

```sh
node scripts/first-use-unix.mjs "/absolute/path/to/extracted-picker" "/usr/local/bin/codex"
```

The Linux run used Docker with the official node:24-bookworm-slim image, no network, an unprivileged user, dropped capabilities, read-only inputs and disposable writable temporary space. Never mount the real profile. Desktop upload, actual hook shell and permissions, persistent mode, signed-in quota and user-confirmed delivery remain 0.8.0 gates. No runtime binaries ship here. The tester's Linux architecture is unconfirmed so both Linux packages are experimental.

## Archive SHA-256

```text
cb0bb6628c823097382400c7cc806d3d49cecbbbd2300666cf26a9f8652943bd  fuel-guard-0.7.10-linux-arm64-picker.zip
a5195b63bb8ce5d5b0ee31a43b6b5faf45566bed472824d3e753d9d718bcbddb  fuel-guard-0.7.10-linux-x64-picker.zip
3ca04fd795cb555a2b8b6abe74a75687bf15b2ce7d9cfa7de30fd76c862f6df5  fuel-guard-0.7.10-macos-arm64-picker.zip
fa75859197167399f91bed4b663fb40102721d2499e901facef9087263ec5c1c  fuel-guard-0.7.10-picker.zip
f723ab5188d88d55ed56c317f87e5ed5231f337c107b33a2ce76ed0ac3d1a98f  fuel-guard-0.7.10-windows.zip
```
