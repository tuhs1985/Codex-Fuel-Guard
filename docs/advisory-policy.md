# Advisory authority repair — review copy

Historical review copy: the user subsequently installed the advisory repair. The November 29 credit-balance rollout also preserves this policy and has confirmed live developer-context delivery; see [credit rollout evidence](credit-balance.md#live-rollout-confirmed). The pre-rollout statements below describe the earlier review checkpoint. The user subsequently approved committing and pushing both updates on November 29, 2026.

## Cause and delivery paths

The original formatter in src/core.mjs selected mandatory language at thresholds of 5% or lower:

> [FUEL GUARD] 5-hour allowance approximately 0% remaining. Stop expanding scope. Finish only immediately completable work and create a durable restart/handoff state before quota exhaustion.

The daemon's hook handler joins pending messages into `hookSpecificOutput.additionalContext`; Codex supplies that as developer context. The optional CLI adapter sends the same messages with `turn/steer`. Developer-level text that commands stopping, without authorizing user discretion, can conflict with a later user request to continue. Changing the user's instruction priority is not a solution. The corrected developer policy itself grants that discretion.

Other audited surfaces: `check` returns the same formatted messages; synthetic warnings previously stored/replayed arbitrary old text; the managed global AGENTS.md section only called warnings “guidance”; quota-reader health and hook-failure systemMessage paths already permit work to continue; hook receipts and registration contain no model-work termination state. The IPC `stop` command shuts down the watchdog when explicitly called; it does not stop a Codex task. No Stop hook, turn interrupt, or automatic handoff/shutdown path exists in this implementation.

## New developer contract

Every allowance notice embeds this exact policy, also used by the installer's managed global instruction block:

> Fuel Guard is advisory. If the user explicitly chooses to continue, use available credits, or ignore this recommendation, proceed normally while execution capacity exists. A handoff does not end authorized work. Low or exhausted included allowance alone does not require stopping. Actual provider/runtime denials and independent platform restrictions still apply.

Example with unknown credits:

> [FUEL GUARD] Included 5-hour allowance approximately 0% remaining (exhausted). Additional execution capacity may still be available. Recommendation: Limiting unnecessary scope expansion and preserving a durable restart/handoff state may be prudent if pausing. Policy: Fuel Guard is advisory. If the user explicitly chooses to continue, use available credits, or ignore this recommendation, proceed normally while execution capacity exists. A handoff does not end authorized work. Low or exhausted included allowance alone does not require stopping. Actual provider/runtime denials and independent platform restrictions still apply.

No separate notification is added at zero: pending notices reflect the current allowance, and the existing configurable thresholds, hysteresis, acknowledgements, and reset behavior remain in effect. This preserves token efficiency. An already-acknowledged 5% notice does not produce an extra zero notice.

## State and credit evidence

- Healthy: no unnecessary warning.
- Warning: low included allowance, advisory recommendations.
- Included allowance exhausted: zero included allowance, still advisory.
- Actual hard execution denial: an independent provider/runtime refusal or mandatory platform restriction. It cannot be authorized away by a Fuel Guard notice. Fuel Guard cannot infer it from this account snapshot and does not fabricate a hard-stop state.

The checked-in installed-build 0.153.4 schema already defines `CreditsSnapshot.hasCredits` and `unlimited`. These booleans now produce per-window creditsAvailable=true, false, or null. Missing/malformed observations remain unknown. No balance, purchasing provenance, reset-credit inventory, or account-plan assumption is used. Even a true credit observation does not guarantee the provider will accept a particular action. False reported credits do not establish that every other execution capacity is absent.

Status explicitly reports `executionAvailability: unknown` and per-window advisory allowanceState. Existing RPC errors continue to reject requests. Neither a provider refusal nor disconnected/unhealthy telemetry produces a model instruction promising that the user can bypass execution impossibility. The watchdog does not execute a model turn, redeem a credit, purchase credits, or choose a paid fallback.

## Tests and controlled continuation demonstration

54 tests pass in approved execution outside the restricted sandbox. The sandbox blocks the local mock sockets and some temporary installer-file renames; its test failures are environmental, and the full unrestricted local suite passes.

The new tests inspect the actual generated developer notice at 0% for each user choice: “Continue anyway”, “Use credits and continue”, and “Ignore the Fuel Guard recommendation for this task”. Every emitted notice includes the same explicit authorization sentence. This tests the contract, not a special-case phrase recognizer. No hosted inference was used, and no claim is made that unit tests prove every future model follows instructions correctly.

The controlled RPC simulation starts with 0% included allowance and reported credits, then simulates a provider denial. `steerPending` propagates that error and retains the unacknowledged warning. Once the mock service accepts the supported request, delivery succeeds. Only turn/steer is called; no turn/start, interruption, model switch, reset-credit operation, or denial bypass occurs. Handoff advice remains present together with the explicit rule that a handoff does not end authorized work.

Additional coverage checks weekly/custom thresholds, unknown/malformed/false/true credit observations, old persisted warning text after restart, the actual daemon hook's injected context, queued legacy synthetic text, and the installer's global advisory policy while preserving original instructions/hooks on uninstall. Existing delivery, session isolation, sandbox access, and threshold tests remain green.

## Review and rollout

These changes are uncommitted for user review. The live Windows daemon, global AGENTS.md, startup, and trusted hook definitions were read but have not been modified by this repair. They continue to use the prior wording until rollout. Replacing the hook payload implementation does not remove older developer context already present in a task's history.

After review, deploy core.mjs and daemon.mjs together, update the installer's runtime copy, replace only the managed global AGENTS.md section with the generated advisory policy, and restart only the authenticated Windows-owned guard from ordinary Windows. Keep quota state and session acknowledgements. Pending quota notices regenerate from current code; synthetic notices ignore their stored text. Hook command definitions need not change, so their trust can remain intact. Use backups and the install manifest; do not overwrite unrelated global instructions or install a second daemon. No automatic live deployment or commit was performed as part of this review copy.
