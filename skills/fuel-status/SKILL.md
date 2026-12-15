---
name: fuel-status
description: Check shared Codex usage, weekly and short-window allowance, credits, current daily budget or monitoring freshness. Read only.
---

# Fuel Status

On Windows set `$node = Join-Path $env:ProgramFiles 'nodejs\node.exe'`. Set `$entry` to the absolute path of [the packaged CLI](../../plugin.mjs), relative to this installed skill directory. Resolve from the installed plugin, never the user's project. Use the current Codex profile. If Node.js 24 is unavailable, report the prerequisite.

Run `& $node $entry status --profile --read-only`. Check the returned installation identity. If ambiguous, stop without guessing a profile. Report only requested figures with the sample age, local day and coverage. Missing or stale data is unknown. A shared reading cannot establish task consumption or cost. The effective daily limit includes applicable grants. Disabled daily guidance grants no authority to ignore existing instructions. If the reader or this recipient is stale, report the last observation separately and suggest fuel-doctor.
