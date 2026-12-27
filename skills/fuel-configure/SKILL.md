---
name: fuel-configure
description: Set up Fuel Guard, check prerequisites, test delivery or configure Fuel Guard profile-wide thresholds, credit intervals or optional daily limits at the user’s explicit request. Excludes temporary grants.
---

# Fuel Guard Settings

On Windows set `$node = Join-Path $env:ProgramFiles 'nodejs\node.exe'`. Set `$entry` to the absolute path of [the packaged CLI](../../plugin.mjs), relative to this installed skill directory. Resolve from the installed plugin, never the user's project. Use the current Codex profile. If Node.js 24 is unavailable, report the prerequisite.

To increase or disable an existing daily limit, handle that change separately using `& $node $entry request-limit --profile VALUE` with 1 to 100 or off. Only the user can approve in the local desktop dialog. Never interact with that dialog, use authorization flags or retry automatically. Verify saved settings with read-only status.

Run `& $node $entry setup --profile` for onboarding. Show runtime source, Node and CLI versions, health, recovery, each handler’s live trust, saved decision and activity separately. If the CLI omits this source, live trust is unverified. Ask the user to review desktop hooks. Never grant trust or seek elevation. Show plan and coverage, available credits, local day and settings. Mark missing readings or unreconciled spending unknown. Offer keep, edit, cancel and optional delivery test. Verify installation.id and version. If identity or current values are uncertain, stop and explain how to run Fuel Doctor. Never substitute another installation.

## Open settings

When the user opens setup or asks to review settings, show one compact table in chat. Show actual stored values first. Distinguish a new unconfigured profile from an explicit off choice. Offer one or more edits by number or name, or keep everything. Use choice controls if available and accept custom values in chat. The user can paste a single confirmation in chat.

| Setting | How to display it | Choices |
|---|---|---|
| 1. Five-hour warnings | settings.thresholds as remaining percentages | 20, 10, 5 by default or custom |
| 2. Weekly warnings | settings.weeklyThresholds if present, otherwise linked to row 1 | Link to row 1 or enter separate percentages |
| 3. Daily allowance | settings.dailyLimit and daily.status, with daily.timeZone | 1–100 weekly percentage points per local day or off |
| 4. Credit alerts | settings.creditStep | Every 25 credits by default or a custom positive integer up to 1,000,000 |

If five-hour coverage is not applicable, label row 1 as the base list. Only weekly warnings fire on a weekly-only plan. Explain that linked lists change together. When changing only five-hour warnings on a linked profile, pin the old weekly list in the same update. These are advisory preferences. They do not alter the provider's allowance. Never infer a spending grant or reset a verified baseline.

A device handoff is a separate private terminal operation. Never ask for an FG1 record in chat or treat it as a settings or ledger confirmation. Refer to PRIVATE-HANDOFF.md in the 0.9.3 tester kit.

## Save changes

Preview changed rows with old and new values and ask for confirmation before saving menu edits. Cancel, keep, or simply viewing settings must never write. For a direct explicit request change only the requested settings. Require the actual CODEX_THREAD_ID, a fresh weekly reading, a current work date and explicit authorization. Recheck before saving. If the date or affected values changed, refresh the preview and ask again.

Generate a read-only preview with `& $node $entry preview --profile 'KEY=VALUE'` using one argument per edit. Quote comma lists in PowerShell. Only use validated integers. Supported keys are thresholds, weeklyThresholds, creditStep and dailyLimit. Percentage lists contain 1–10 distinct integers from 1 to 99. Use weeklyThresholds=inherit to link and dailyLimit=off to disable. Never revoke an active extension automatically. Re-read status, verify each change and report any failure.

If the first day is unverified, request independent current-day evidence before using `& $node $entry preview --profile reconcile baseline=N used=N reset=N low=N` as a separate preview. Use Unix reset seconds and the minimum for that weekly period. Never invent earlier spending. Otherwise wait for the next verified local day. Re-read status and report the resulting policy and any uncertainty.

Show before and after, including the ledger numbers for reconciliation. Present the entire generated confirmation as one copyable line. Only the user should submit it alone in this same main chat within five minutes. Never submit it yourself, emulate a hook, or run it in a shell. The trusted UserPromptSubmit hook saves changes. After submission always verify with `& $node $entry status --profile --read-only`. A missing response or acknowledgement alone cannot establish success. If unchanged, check trust and freshness before offering a new preview. Avoid repeated permission requests. If unavailable, explain the ordinary PowerShell option. Never use this flow for temporary grants.

## Optional delivery test

Only on request run `& $node $entry preview-test --profile`. For the optional 21% to 4% silent-gap scenario use `& $node $entry preview-test --profile gap` instead. It simulates elapsed time locally. Show the line for the user alone to submit in this main chat. Never simulate consent. Within five minutes of preview use the ordinary read-only status check as the next tool boundary. If the hook actually delivered the synthetic warning, echo the receipt code in this chat so the tester can confirm receipt. Never invent one or include it in the support report. Do not treat a test as a request to extend spending. Recheck deliveryTest after the boundary. Written output alone leaves receipt unverified. Never start a turn or poll for delivery.
