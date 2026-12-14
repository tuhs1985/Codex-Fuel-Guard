# 0.7.3 Windows live qualification candidate

Windows 11 Home, Node 24.17.0 and Codex CLI 0.177.3. Two builds produced the same 29-file ZIP with SHA-256 `37bf93fe602a3390dd4a49e0d5f3d88206c3dd59800044f25bc293873a1326c9`.

## Evidence before deployment

- 99 regression tests, 21 stress tests and 14 disposable Windows first-use tests passed. The packaged probe verified synthetic warnings, isolation, ledger recovery and uninstall through manually invoked handlers. The upgrade tests used synthetic 0.3.3 accounting and a 0.7.2 to 0.7.3 to 0.7.2 package cycle.
- Cleanup targets completed test receipts at least 24 hours old once per local day on an uncached refresh. A fresh request, unrelated files and malformed claims survived. Diagnostics report database and WAL byte counts and retained recipient count. See [diagnostics](diagnostics.md).
- Run the [first-use suite](first-use.md) with 0.7.2 and 0.7.3 artifacts. For the delivery probe run `node scripts/probe-plugin.mjs --advisories --clean --package dist/fuel-guard-0.7.3-windows.zip`.

## Live qualification checklist · pending authorization

1. Verify the candidate checksum. Record installed source, version, trust, current daily baseline, weekly reset, low-water mark, usage, grants and ledger evidence. Pause writers. Follow the [backup and rollback procedure](settings.md#upgrade-and-rollback) including the original package, SQLite backup and recovery file.
2. Upgrade the single dedicated source in place. Verify all global instruction paths that name the installed version. Never run both versions concurrently. Review the new Node prerequisite check and request user trust for the three handlers.
3. In two ongoing projects check one handler per event and four skills. Compare the signed-in reading and migrated allowance to independent evidence. Confirm fresh automatic observations in both chats. With authorization, target one existing chat for a synthetic warning, confirm the receipt there, silence in the peer and no repeat. No new model turns solely for monitoring.
4. Verify persistence after Codex restart and a coordinated Windows reboot, then observe normal use. Record automatic receipt separately from command output. Stop qualification on duplicate delivery, missing quota, grant changes or accounting divergence. Preserve evidence and roll back to the paired version and data backup, reconciling intervening usage before relying on the allowance.
