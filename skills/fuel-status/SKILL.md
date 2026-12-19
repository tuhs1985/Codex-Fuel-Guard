---
name: fuel-status
description: Check shared Codex usage, weekly and short-window allowance, credits, current daily budget or monitoring freshness. Read only.
---

# Fuel Status

On Windows set `$node = Join-Path $env:ProgramFiles 'nodejs\node.exe'`. Set `$entry` to the absolute path of [the packaged CLI](../../plugin.mjs), relative to this installed skill directory. Resolve from the installed plugin, never the user's project. Use the current Codex profile. If Node.js 24 is unavailable, report the prerequisite.

Run `& $node $entry status --profile --read-only`. Check the returned installation identity. If ambiguous, stop without guessing a profile. Report only requested figures with the sample age, local day and coverage. Missing or stale data is unknown. A shared reading cannot establish task consumption or cost. The effective daily limit includes applicable grants. For waived status report scope and expiry from daily.waivers (until in Unix milliseconds). The underlying balance continues to count down. Honor existing user waivers within scope and time even if the local plugin has no waiver record. Ask only when authority is insufficient. Disabled daily guidance grants no authority to ignore existing instructions. If the reader or this recipient is stale, report the last observation separately and suggest fuel-doctor.

Use daily.accounting.scope to distinguish provisional, device-local and reconciled-snapshot estimates. Report lastReconciledAt, sourceObservedAt and additionalUsed if relevant. These timestamps are Unix milliseconds. Offline spending elsewhere can be missing. For cross-device reconciliation direct the user to PRIVATE-HANDOFF.md in the matching tester kit. Never request, paste, export, preview or apply a private transfer in chat. If asked, identify only this installed launcher for the user's own terminal.

If asked for setup or a delivery test, follow [Fuel Configure](../fuel-configure/SKILL.md) from this same installation even if its picker entry is absent. For a requested temporary change follow [Fuel Override](../fuel-override/SKILL.md). If the file is unavailable, stop without guessing.
