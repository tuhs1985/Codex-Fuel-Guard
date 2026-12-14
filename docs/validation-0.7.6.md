# Fuel Guard 0.7.6 · private release candidate

December 14, 2026. Windows 11, Node.js 24, Codex CLI 0.177.3.

## Changes and evidence

- The installed entry path, selected Codex home, cache source, manifest name and version determine the profile for all CLI operations. A conflicting PLUGIN_DATA stops profile resolution. The runtime hook continues to use the data directory supplied by Codex. No automatic database migration occurs.
- CLI diagnostics separate matching handlers, other enabled sources, cached versions and per-chat activity. Hook labels include the package version. A local app-server may omit remote handlers. Trust remains unverified in that case.
- Setup preserves user preferences. A clean profile starts with 20%, 10% and 5% warnings, a 25-credit interval and an unconfigured daily policy. See [switching sources](settings.md#switching-installation-sources).
- 104 regression tests, 21 stress tests and 15 Windows first-use tests passed. The prior 48-contender timeout did not recur in this run. Timing depends on host load. The packaged command probe passed in two disposable projects.
- The picker ZIP was extracted into a simulated created-by-me-remote cache alongside a CLI-installed copy. Configuration, reconciliation, grants, revocation, diagnostics and a synthetic test request targeted the picker. The other database, recovery copy and receipt remained byte-identical. A conflicting environment was rejected. The Windows upgrade probe exercised 0.7.5 to 0.7.6 and back.
- The new resolver also identified the existing desktop 0.7.5 entry during a read-only check. It found the retained 0.3.3 cache without treating it as an enabled registration. No live install or trust edits were performed.

## Reproduction

Run from this branch with trusted 0.7.5 archives, checksums and the v0.3.3 tag available.

```powershell
node --test test/*.test.mjs
node --test test/stress/*.mjs
node scripts/package.mjs --advisories
node --test scripts/first-use.mjs
node scripts/probe-plugin.mjs --clean --advisories --package dist/fuel-guard-0.7.6-windows.zip
```

Two builds matched. The 21-file picker SHA-256 is `3c149b7d5fc03b0416ce2685ec8d4b2a10a1486dae1d110ddc0200d9e73d757d`. The 29-file Windows catalog SHA-256 is `dcf5498e4577df1b996a590450495e31fc14e455f2afd4f20255d542050a9f98`.

## Before public release

1. Confirm distribution terms, asset ownership and notices. The current [notices](../NOTICES.md) reserve the private build for evaluation.
2. Qualify a real picker upgrade with the old profile backed up. Verify the new version, pinned instructions, three trusted handlers, balances, existing credit interval and no duplicate events. Exercise automatic targeted receipt and deduplication in two chats after restart and reboot. Observe several days of normal usage.
3. Review any timeouts, then prepare public instructions and release notes. Avoid publishing or tagging automatically. Keep the previous package and paired backup for rollback.
