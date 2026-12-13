# Design

## Context

The 0.3.3 plugin checks SessionStart, UserPromptSubmit and PostToolUse. It caches samples for 15 seconds, treats observations older than 90 seconds as stale and budgets 2.2 seconds inside a three-second handler. None of those timers schedules a new hook. A request can continue without a fresh reading. The builder embeds the build machine's Node executable path.

## Goals / Non-Goals

Qualify the Windows desktop experience with repeatable evidence and a self-contained package. Keep the existing local account reader, SQLite recovery and recipient isolation. Exclude automatic interruption, model calls for monitoring, background services, cloud support, external submissions and changes to the operator's live profile.

## Decisions

1. Test the actual archive importer with a disposable profile before choosing distribution. Require full hook registration, trust and targeted receipt. If unavailable, test a Git-backed source with the same package. Avoid operating a marketplace service. Keep one stable identity or provide an explicit migration from the preview identity.
2. Inspect the installed runtime schema and compare redacted hook fields for ordinary and persistent sessions. Treat operator-confirmed settings as test metadata only. Check whether native duration controls, spending limits or individual interruption exist and who can invoke them. Document availability separately from plugin authority. Model selection alone cannot establish mode.
3. Replay controlled events with a fake clock and quota reader. Include a full day of silence, a reset, concurrent recipients and delayed output. Compare with existing authorized work only when a live test is approved. Never consume real allowance just to trigger a warning. A separate polling process would add permissions and still cannot guarantee injection during reasoning.
4. Record build, mode evidence, local timestamps, fresh sample and hook gaps, handler duration, threshold, anonymized recipient, output result and receipt digest in bounded test evidence. Exclude prompts, source, credentials and raw identifiers. Compare synthetic crossing time to receipt time. For real samples report the observation interval, not an invented crossing time. Report observed points below threshold as shared exposure. Unknown gaps have no guaranteed upper bound.
5. Provide local status, configuration, override and recovery workflows. Preserve independent user policies and diagnose sandbox access separately from failed hooks. Distinguish new opt-in setup from lost state. Never silently refund spending.

## Risks / Trade-offs

- Missing runtime signals → keep mode unknown and label any unsupported version explicitly.
- Successful output during context compaction → require matching receipt evidence before claiming delivery. Check checkpoint contents separately.
- UI import drops scripts or a directory disallows hooks → document the verified installation channel and omit unsupported claims.
- Unattended testing approaches its authorized limit → preserve a checkpoint with task, branch, commit, test results, pending operations and next step. Ask before additional spending.

## Migration Plan

Test fresh installation, upgrade and rollback only in disposable profiles. Back up SQLite consistently with its recovery file, verify active grants and stop duplicate writers. Restore the prior package and consistent data together if migration fails, reconciling intervening usage before relying on the balance. Retain 0.3.3 as the published release throughout this plan.
