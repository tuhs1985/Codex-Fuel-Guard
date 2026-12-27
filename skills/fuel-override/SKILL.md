---
name: fuel-override
description: Apply or revoke a temporary thread or shared daily extension only when the user explicitly specifies spending authorization.
---

# Fuel Override

Check the active installation with status --profile --read-only before granting or revoking. Do not substitute a sibling directory if identity is uncertain.

On Windows set `$node = Join-Path $env:ProgramFiles 'nodejs\node.exe'`. Set `$entry` to the absolute path of [the packaged CLI](../../plugin.mjs), relative to this installed skill directory. Resolve from the installed plugin, never the user's project. Use the current Codex profile. If Node.js 24 is unavailable, report the prerequisite.

Read `& $node $entry status --profile --read-only`. Require fresh verified daily accounting, the main chat’s real CODEX_THREAD_ID and explicit user direction. Ask about unclear scope or amount. Preserve independent spending instructions.

Honor existing applicable user or ledger waivers without asking again. Check scope, current time, expiry and withdrawal. A local zero balance alone cannot invalidate external authorization.

The local desktop dialog is the only approval path for new temporary changes. Never click, simulate, automate or bypass the user's decision. Never run from a worker, plan mode or unattended job. Do not use pasted tokens or authorization flags.

For a waiver, resolve the exact end date and time using the user's time zone. Clarify ambiguous dates, repeated or nonexistent local times, and unclear scope. Show the local and UTC expiry. Use shared for this profile including workers or thread for this chat alone. Run `& $node $entry request-waiver --profile SCOPE VALUE` with an absolute UTC YYYY-MM-DDTHH:mm:ssZ value (multiple days allowed) or withdraw in the issuing chat.

For a temporary daily total, use `& $node $entry preview-override --profile SCOPE VALUE` to check the effect and `& $node $entry request-override --profile SCOPE VALUE` to show the user the dialog. VALUE is a total above the base through 100, floor=N for a weekly floor, or revoke by the issuer. These grants still end at local midnight.

For daily.status provisional after a reset gap, do not infer spending room. Only if the user provides today's independently verified total, run `& $node $entry request-reconcile --profile TOTAL` with points used (observed usage through 200). Let the user review the latest weekly reading, reset and total. Otherwise wait for a verified opening on a new day. Weekly warnings continue.

After any outcome use read-only status to verify daily.policyRevision, daily.waivers, threadGrant, sharedGrant, floor and usage. If the dialog is unavailable or the decision is uncertain, report once. Never retry automatically. Keep counting usage and honor separate instructions.
