---
name: fuel-doctor
description: Diagnose missing Fuel Guard warnings, hook trust, stale quota, storage or data recovery problems without changing configuration.
---

# Fuel Doctor

If daily.resetCheck is insufficient-increase, explain that the weekly reading arrived but the increase is too small to confirm an early refill. The daily balance is still unknown. Preserve both ledger files and refer the operator to the small refill procedure in docs/diagnostics.md in the source repository. Never request private evidence or run recovery from this skill.

On Windows set `$node = Join-Path $env:ProgramFiles 'nodejs\node.exe'`. Set `$entry` to the absolute path of [the packaged CLI](../../plugin.mjs), relative to this installed skill directory. Resolve from the installed plugin, never the user's project. Use the current Codex profile. If Node.js 24 is unavailable, report the prerequisite.

Run `& $node $entry status --profile --read-only` in the affected project. Add --hooks only to check registration and trust. A verified-copy read confirms readable data only. Report unverified writes accurately. Include storage.databaseBytes, storage.walBytes and storage.retainedSessions when discussing cleanup or storage. Verify installation.id and version. Distinguish otherCached rollback copies from otherEnabled hook registrations. Do not request escalation to retry hook enumeration. If this source is unverified, distinguish app-server-start, hooks-read and source-not-listed. Report savedTrust and activity separately for each handler. A recorded decision may predate the installed version. A stale SessionStart is normal in a long chat. Only a matching live listing establishes current trust. Never call an unlisted source missing. Check desktop Settings → Hooks if needed. Never infer trust from a sibling. If overlapping activity is confirmed, recommend disabling the old source and restarting when safe. Report hook registration, trust, shared coverage, recipient freshness and recovery separately. If needed inspect `doctor --profile --read-only` locally for lastFailure. Omit thread IDs, grants and private history from reports. A trusted hook can be idle. A recent account sample may come from another chat.

If storage reports access-or-open-denied, report the limitation once. Offer the same read-only command in ordinary Windows. Do not repeatedly request elevation. Never initialize a second database or overwrite damaged state. On conflict preserve SQLite, its WAL and daily-recovery.json for review. For missing or disabled handlers ask the user to review the installed version and trust settings. Never grant trust yourself. A recorded output does not prove the model acted on it.

If asked for setup or a delivery test, follow [Fuel Configure](../fuel-configure/SKILL.md) from this same installation even if its picker entry is absent. For a requested temporary change follow [Fuel Override](../fuel-override/SKILL.md). If the file is unavailable, stop without guessing.

For reliability questions, use the installed entry with doctor --profile --read-only. Distinguish real refresh attempts from cached callbacks, local days from rolling hours and an unavailable history from zero failures. Report counters concisely. Never infer the cause of a timeout from the total alone. Detailed timings are off by default. Only on explicit user request use diagnostics --profile on for up to one hour or diagnostics --profile off to clear. To inspect opted-in events locally use doctor --profile --read-only --details. Never paste raw details into support reports.

On request run `& $node $entry report --profile` for the local support report. Show only that JSON for user review. Never submit it or include raw diagnostics.
