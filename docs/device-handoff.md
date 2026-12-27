# Private device handoff · 0.9.1

Use one signed-in Codex account and one daily policy. A reading on a second device does not grant another budget. There is no background synchronization. Treat the record as sensitive. Never paste it into Codex, a support report, a project or a public channel.

## Format v1

A handoff is one ASCII line of at most 2,048 bytes. `FG1.` is followed by unpadded base64url of canonical UTF-8 JSON, a period and the first 24 base64url characters of SHA-256 over JSON.stringify(["FG1", payload]). The payload is encoded, not encrypted. The checksum detects accidental corruption. Anyone holding a record can change it and recompute the checksum. Transfer only between your own trusted devices. Verify the amounts against independent evidence before accepting.

| Field, in order | Meaning |
|---|---|
| v | Integer 1 |
| bucket | Only codex:10080 |
| day, zone | Current YYYY-MM-DD and identical resolved IANA time zone |
| match | First 24 base64url characters of SHA-256 over the JSON array of FG1, bucket, day, zone, local account fingerprint and configured base daily limit |
| opened, seen | First work observation and last export observation in Unix milliseconds |
| baseline | First period's starting percentage |
| periods | One through eight ordered objects with reset (Unix seconds), start and low (whole remaining percentages) |

The day-scoped comparison value can link two same-policy exports during that day. It cannot authenticate the sender. Local account fingerprints never enter the payload. Only the base daily points affect accounting compatibility. Thresholds, grants, waivers, preferences, credentials, device, project and thread identifiers are excluded.

Both devices must use the same calendar and reset sequence. Each command needs an explicit fresh Codex weekly reading with account evidence. A cached identity alone is insufficient. Handled reset noise within a device keeps its existing anchor. Handoff anchors must match exactly. The first reset must follow the opening sample. Later periods begin at 100 and can start only after the previous reset. Each weekly period ends within seven days plus one minute of its start. The final period must cover the observation and still be current at use. Unknown history on upgrade, missing identity during the day, future timestamps, gaps, extra fields, unexplained carry and oversized records all prevent transfer. Preserve the local ledger. Do not edit the record to force acceptance.

An early weekly refill can invalidate the prior scheduled end time. Version 0.9.1 retains that day's spending locally and blocks handoff for overlapping periods until a complete new day.

## Before transferring

Use only the same user's approved 0.9.1 installations. Operate in an ordinary private **local terminal**, not an agent tool. Make sure each profile has a normal hook observation today, the same IANA zone and the same explicitly chosen daily limit. Do not change a limit just to force compatibility. Keep the source's independent ledger and backup. A provisional destination may import, but a provisional source cannot establish today's original baseline. A new install needs independent evidence or a complete next day. A same-day migration from 0.7.9 lacks period history.

Use Fuel Status to identify the installed version and source locally. On each device find the installed Fuel Status skill. Its launcher is two directories above the skill's SKILL.md in that same plugin. Never select a different cached version by recency. For example, the default cache layout is `.codex/plugins/cache/SOURCE/fuel-guard-preview/0.9.1` under your home directory. Replace SOURCE with your verified installation source. A custom CODEX_HOME changes this location.

## Terminal steps

On Windows use an ordinary PowerShell window. Set the variables once in each terminal. Replace the placeholder with the full installed path.

```powershell
$node = Join-Path $env:ProgramFiles 'nodejs\node.exe'
$entry = 'FULL INSTALLED PATH TO plugin.mjs'
& $node $entry status --profile --read-only
```

On Mac or Linux use the installed launch.sh. For every command below substitute `/bin/sh "$entry"` for `& $node $entry`.

```sh
entry='/full/installed/path/to/launch.sh'
/bin/sh "$entry" status --profile --read-only
```

1. On the source run `& $node $entry handoff-export --profile`. Carry just the single FG1 line privately to the destination. Keep it out of shell history, shared clipboards, logs, issue reports and chat. Do not use an intermediary service or a live database folder.
2. On the destination run `& $node $entry handoff-preview --profile`. Paste the line when prompted and press Enter. Interactive input is hidden. Ctrl+C cancels. Run without terminal recording. A pipe or temporary file remains your responsibility. This reads a verified temporary copy, including committed WAL frames. Review the day, policy, prior usage, original baseline, reset periods, per-period minimum, resulting used points, left and floor. Figures use the base limit. Independent local grants or restrictions still apply. Cancel by doing nothing. If already covered, stop.
3. Only after independently confirming the same account and numbers, run `& $node $entry handoff-apply --profile --confirm=VALUE` on the destination. Replace VALUE with the exact same-account confirmation from the preview. Paste the same FG1 line at the prompt. The confirmation is valid for at most five minutes, ending earlier at midnight or reset. It binds the installed profile, policy and reviewed spending. This is explicit consent, not user authentication.
4. Recheck `status --profile --read-only`. After a successful apply, expect the preview revision plus one and daily.accounting.lastReconciledAt in Unix milliseconds. If a response disappears, check status and preview the same record again before retrying. An already-covered response requires no save. Never repeat a stale confirmation. Clear the transfer from private temporary storage and terminal scrollback when done.

No additional model turn is necessary. Every transfer command asks the local Codex app-server for a fresh quota reading without sending it the handoff. If a new decline or reset is awaiting a normal observation, defer transfer until the next hook rather than manufacturing a turn. Check the installation and sign-in if the account cannot be verified. A failed validation cannot establish a shared balance. Use the stricter independent ledger while resolving uncertainty.

## What is saved

An earlier verified baseline can replace a later provisional one. Conflicting verified baselines require separate reconciliation. For each matching weekly period use its original start minus the lower of both minima. Add the different periods once. Never add device totals. At 80% then 74% the merged use is six points. Under a 15-point limit the floor is 65%. If another device saw 72%, use is eight with seven left. A higher reading does not refund spending. The floor stays at 65% even after overshoot. For a new period the floor includes earlier spending and stays within 0% to 100%. If the carry alone exhausts the daily limit the new floor is 100%.

Only the destination changes. Its SQLite writer lock covers revalidation, local revision and recovery publication. Keep both files together. An interrupted commit can leave a detectable mismatch between SQLite and daily-recovery.json. On conflict, stop writers, preserve both versions and reconcile from a verified pair and independent evidence. Never guess which copy is current. Do not reuse an older database with a newer recovery file.

Status labels the estimate device-local, provisional or reconciled-snapshot. A snapshot includes the last local application time, the source observation time and additional points measured locally since that merge. A different base limit after a merge leaves the history intact and makes the cross-device estimate provisional until compatible evidence is reviewed again. It cannot observe disconnected work elsewhere. Reconcile again before switching devices. Local grants, waivers, prompts, hook decisions and warning receipts are never imported. A handoff cannot authorize extra spending.

## 0.9.3 local authority

FG1 remains unchanged. Waivers (including multi-day approvals), local override totals and approval decisions stay on the issuing profile. Reconciliation neither grants nor cancels them. Re-preview a pending change after a local policy update. A new work day needs fresh evidence on each device. If the reply is lost, inspect local status and re-preview before applying anything. An already-covered snapshot needs no replay. Cancel before applying to leave both ledgers alone. Preserve recovery files on conflict.
