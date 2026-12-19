---
name: fuel-override
description: Apply or revoke a temporary thread or shared daily extension only when the user explicitly specifies spending authorization.
---

# Fuel Override

Check the active installation with status --profile --read-only before granting or revoking. Do not substitute a sibling directory if identity is uncertain.

On Windows set `$node = Join-Path $env:ProgramFiles 'nodejs\node.exe'`. Set `$entry` to the absolute path of [the packaged CLI](../../plugin.mjs), relative to this installed skill directory. Resolve from the installed plugin, never the user's project. Use the current Codex profile. If Node.js 24 is unavailable, report the prerequisite.

Read `& $node $entry status --profile --read-only`. Require fresh verified daily accounting, the main chat’s real CODEX_THREAD_ID and explicit user direction. Ask about unclear scope or amount. Preserve independent spending instructions.

Honor existing applicable user or ledger waivers without asking again. Check scope, current time, expiry and withdrawal. A local zero balance alone cannot invalidate external authorization.

For a new daily waiver only, use `& $node $entry preview-waiver --profile SCOPE VALUE` with thread (issuing main chat only) or shared (this profile including workers). Use a UTC YYYY-MM-DDTHH:mm:ssZ expiry through the end of the current local day or withdraw for the issuer to remove it. Show the local and UTC expiry, scope, usage and revision. Only the user may submit the exact waive or withdraw line alone in this main chat within five minutes. Never emulate consent. Recheck daily.waivers and policyRevision after submission. Usage still counts. Never infer grants from missing evidence.

Use `& $node $entry preview-override --profile SCOPE VALUE`. Choose thread or shared. VALUE is a new daily total above the base through 100, floor=N for a weekly percentage floor converted once using the current minimum, or revoke. Only the issuer can replace or revoke a grant. If account evidence is missing, stop. Do not fall back to a direct write.

Show scope, grant, effective total, floor, remaining points, local expiry and revision. Other grants may mask this change. Offer cancellation. Only the user may submit the exact generated grant or revoke line alone here within five minutes. Never send it yourself or emulate a hook. After submission or lost response verify daily.policyRevision, threadGrant or sharedGrant, limit, floor and left with read-only status before offering any new preview. Never retry automatically.
