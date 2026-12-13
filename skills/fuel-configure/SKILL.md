---
name: fuel-configure
description: Configure Fuel Guard profile-wide thresholds, credit intervals or optional daily limits at the user’s explicit request. Excludes temporary grants.
---

# Fuel Configure

On Windows set `$node = Join-Path $env:ProgramFiles 'nodejs\node.exe'`. Set `$entry` to the absolute path of [the packaged CLI](../../plugin.mjs), relative to this installed skill directory. Resolve from the installed plugin, never the user's project. Use the current Codex profile. If Node.js 24 is unavailable, report the prerequisite.

Run `& $node $entry status --profile`. Require the actual CODEX_THREAD_ID, a fresh account reading, a current work date and explicit user authorization for each change. If the intended scope or value is unclear ask. These settings affect the entire profile. Never infer permission from a quota warning.

Use `& $node $entry configure --profile DATE --user-authorized KEY=VALUE`. Substitute the date from daily.date. Supply only requested changes as separate arguments. Quote comma lists in PowerShell. Supported settings are thresholds (1 to 10 distinct integers from 1 to 99, comma-separated), creditStep (1 to 1000000) and dailyLimit (1 to 100 or off). Active grants must be revoked by their authorized scope before changing the daily limit.

If the first day is unverified, request independent current-day evidence before using `& $node $entry reconcile --profile DATE BASELINE USED RESET --low=LOW --from-ledger`. Use Unix reset seconds and the minimum for that weekly period. Never invent earlier spending. Otherwise wait for the next verified local day. Re-read status and report the resulting policy and any uncertainty.
