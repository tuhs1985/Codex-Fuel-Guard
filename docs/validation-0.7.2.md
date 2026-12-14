# 0.7.2 Windows live qualification candidate

Branch codex/public-marketplace. Windows 11 Home, Node 24.17.0, Codex CLI 0.177.3. Two builds produced the same 29-file ZIP with SHA-256 `e9d258f6b4225c5300c6914e8833ca23889f79dee4a7e69452af860dbc7350c6`.

## Evidence before deployment

- The stricter first-use suite failed exactly two tests against 0.7.1. On 0.7.2 all 14 passed in ordinary Windows, including a temporary directory with verified ACL denial, restored permissions, no leftover probe file, passive diagnostics and Node with SQLite disabled. Disabled SQLite simulates a missing runtime feature. We did not install an older Node.
- All 97 regression and 21 stress tests passed. The first-use suite also checked synthetic 0.3.3 migration and a 0.7.1 to 0.7.2 to 0.7.1 installation cycle.
- The separate clean ZIP probe found four skills and three handlers awaiting review in each project. Manual calls emitted one 10% warning per handler, isolated a targeted synthetic receipt, handled an outage and reconciliation, and preserved unrelated hooks on removal. No desktop trust, automatic model receipt or reboot is implied.

Run from the checkout with trusted 0.7.1 and 0.7.2 archives and checksums in dist.

```powershell
node --test test/*.test.mjs
node --test test/stress/*.mjs
node --test scripts/first-use.mjs
node scripts/probe-plugin.mjs --advisories --clean --package dist/fuel-guard-0.7.2-windows.zip
```

## Live qualification checklist · pending authorization

1. Verify the candidate checksum. Record installed source, version, trust, current daily baseline, weekly reset, low-water mark, usage, grants and ledger evidence. Pause writers. Follow the [backup and rollback procedure](settings.md#upgrade-and-rollback) including the original package, SQLite backup and recovery file.
2. Upgrade the single dedicated source in place. Verify all global instruction paths that name the installed version. Never run both versions concurrently. Review the new Node prerequisite check and request user trust for the three handlers.
3. In two ongoing projects check one handler per event and four skills. Compare the signed-in reading and migrated allowance to independent evidence. Confirm fresh automatic observations in both chats. With authorization, target one existing chat for a synthetic warning, confirm the receipt there, silence in the peer and no repeat. No new model turns solely for monitoring.
4. Verify persistence after Codex restart and a coordinated Windows reboot, then observe normal use. Record automatic receipt separately from command output. Stop qualification on duplicate delivery, missing quota, grant changes or accounting divergence. Preserve evidence and roll back to the paired version and data backup, reconciling intervening usage before relying on the allowance.
