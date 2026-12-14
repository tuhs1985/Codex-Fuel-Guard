# Settings and migration

Use the packaged plugin.mjs with Node.js 24. In ordinary PowerShell, set the following variables to the current installed version and profile. For a disposable profile, set CODEX_HOME before running the commands.

```powershell
$base = if ($env:CODEX_HOME) { $env:CODEX_HOME } else { "$HOME\.codex" }
$entry = "$base\plugins\cache\fuel-guard-lab\fuel-guard-preview\0.7.2\plugin.mjs"
$data = "$base\plugins\data\fuel-guard-preview-fuel-guard-lab"
node $entry doctor $data
```

Run commands that change settings from the granting Codex thread with its actual CODEX_THREAD_ID. Never invent an identity. Wait for a fresh weekly reading at a prompt or tool event. Use the local date in doctor. All changes require explicit user direction. These flags record operator intent and cannot authenticate consent. Do not run all examples as a batch.

| Example arguments after plugin.mjs | Meaning |
|---|---|
| `configure DATA DATE --user-authorized thresholds=20,10,5 creditStep=25` | Shared included-window and credit settings |
| `configure DATA DATE --user-authorized dailyLimit=12` | Enable a shared 12-point limit |
| `configure DATA DATE --user-authorized dailyLimit=off` | Disable daily guidance without erasing usage |
| `reconcile DATA DATE 69 9 RESET --low=60 --from-ledger` | Import an independently verified 69% baseline, 9 spent and 60% minimum for this weekly reset |
| `override DATA DATE thread 18 --user-authorized` | This thread can spend up to a total of 18 shared points today |
| `override DATA DATE shared floor=50 --user-authorized` | Convert an explicit weekly floor into a shared daily total |
| `override DATA DATE thread revoke --user-authorized` | Withdraw this thread's extension |

Substitute the absolute data path, effective date and weekly reset in Unix seconds. Read resetsAt from the fresh codex window with minutes equal to 10080. Do not use example values as evidence. Use one to ten distinct whole percentage thresholds from 1 through 99. Credit steps are whole numbers from 1 through 1,000,000 measured from zero. A change rebases on the last known balance. After primary loss the first fresh credit sample establishes a new reference.

New profiles report unconfigured until you explicitly choose a daily policy. Use dailyLimit=off to acknowledge no daily limit. Each chat gets one reminder while unconfigured. Settings require a successful work hook and a weekly sample with a valid reset no more than 90 seconds old. An empty profile can also indicate complete data loss. Verify prior restrictions independently. Enabling daily guidance on the first day needs ledger reconciliation or a verified next local day. If no earlier work occurred, explicitly confirm the starting balance and zero spent. Never assume zero. Existing 0.3.3 accounting retains 15 points, grants, revocations and spending. A daily limit is 1–100 points. Revoke active extensions before changing it. An override increases the day's total up to 100 and expires on local rollover. The largest applicable total wins. Overrides do not transfer to child identities. No credit balance supersedes the user's limits.

## Upgrade and rollback

1. Record the effective date, reset, baseline, current-period minimum, total used, settings and authorized grants. Stop all writers before copying. Make a SQLite backup using the backup API plus daily-recovery.json in a private folder. Retain the exact older package.
2. Keep the same plugin and source IDs. Refresh the dedicated source in place and re-add the package using the documented selector. Never run old and new hooks together. Recheck trust, one handler per event and real health. Verify balances against independent evidence before relying on the upgrade.
3. If rolling back, pause hooks, preserve newer state separately and restore the matching earlier package and backup together. Reconcile intervening usage and reapply only valid grants. Older 0.3.3 cannot represent custom preferences or import a lower minimum after upward jitter. Keep the independent ledger authoritative and retain the stricter spending decision. On return to this alpha supply the verified current-period minimum with --low if it predates the restored snapshot. Never import a minimum from an earlier weekly period.
4. Run `node scripts/probe-upgrade.mjs` from a Git checkout with tag v0.3.3 for the disposable accounting rehearsal. It uses synthetic readings and sequential writers and never changes trust. Test actual desktop replacement separately.
