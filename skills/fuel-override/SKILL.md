---
name: fuel-override
description: Apply or revoke a temporary thread or shared daily extension only when the user explicitly specifies spending authorization.
---

# Fuel Override

Check the active installation with status --profile --read-only before granting or revoking. Do not substitute a sibling directory if identity is uncertain.

On Windows set `$node = Join-Path $env:ProgramFiles 'nodejs\node.exe'`. Set `$entry` to the absolute path of [the packaged CLI](../../plugin.mjs), relative to this installed skill directory. Resolve from the installed plugin, never the user's project. Use the current Codex profile. If Node.js 24 is unavailable, report the prerequisite.

Read `& $node $entry status --profile --read-only`. The save confirmation flow excludes grants and revocations. Writes require normal permissions. Require fresh active or limit-reached daily accounting and the granting thread's real CODEX_THREAD_ID. Never guess an ID. Keep independent budget instructions in force. Require an explicit amount or floor, scope and user authorization. Ask if ambiguous. Do not extend another worker's scope.

Use `& $node $entry override --profile DATE SCOPE VALUE --user-authorized` with the effective date from daily.date. SCOPE is thread or shared. VALUE is a total daily limit above the base through 100, floor=N for a weekly floor in whole percentage points, or revoke for the selected scope. A floor converts once to a daily total using the recorded minimum. Re-read status and report the effective limit, expiry and remaining shared allowance. Never spend or start other work merely to check the result.
