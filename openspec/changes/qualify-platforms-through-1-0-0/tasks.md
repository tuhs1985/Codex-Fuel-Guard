# Tasks

Follow [design](design.md) and [target promotion](specs/target-promotion/spec.md). Keep 0.9.0 operational. Use disposable profiles. At each milestone retain failures, verify regression fixes, update documentation and commit separately. Leave unavailable native proof open and continue independent work. No publishing, live changes or trust edits.

## 1. 0.9.1 — Reliability and per-target qualification

- [x] 1.1 Reproduce the frozen 0.9.0 baseline with one warm-up and ten serial runs. Record p50, p95, max, deadline misses, reads and recipient counts for cold, cached and delayed bursts.
- [x] 1.2 Separate refresh failures by stage and build in local summaries. Test mixed-version days, cache exclusion, 30-day retention, diagnostic expiry and redaction.
- [x] 1.3 Fix measured timeout causes and rerun the matched benchmark. Report the 1,980 ms goal separately from 2,200 and 3,000 ms deadlines. Verify stalled output, process death, recovery and 48 unique deliveries per slow burst.
- [x] 1.4 Split common checks from target checks in gates and qualification CLI. Verify explicit selection, unknown target rejection, compatibility of the unscoped aggregate and machine-readable blockers.
- [x] 1.5 Bind reviewed evidence to exact target and artifact. Test mixed maturity, missing CI, stale digests, shared and isolated defects, self-approval, 98/100 versus 99/100 and invalid dates.
- [x] 1.6 Update CI and qualification guide. Run Windows and portable suites, retain a sample four-row decision report and verify no automatic publication.

## 2. 0.9.2 — Setup and upgrades

- [ ] 2.1 Guide users through prerequisites, import versus installation, active source and trust. Test missing Node, CLI changes, unlisted hooks and duplicate sources without global instructions.
- [ ] 2.2 Simplify profile-relative configuration. Verify preview, cancellation, consent, readback, denied storage and prompt counts in two disposable projects.
- [ ] 2.3 Rehearse upgrades from 0.9.0 and 0.9.1, interrupted activation, rollback after usage and uninstall. Compare settings, grants, ledger, recovery and unrelated plugins.
- [ ] 2.4 Update picker guides and run platform fixture and regression suites. Record simulated and actual Desktop observations separately.
- [x] 2.5 Integrate the universal picker, reject relative launcher roots, bind hook diagnostics to the installed command and source, and exercise Windows rollback from the universal build to both previous pickers.
- [ ] 2.6 Collect independent Desktop results for the universal digest separately for each target.

- [x] 2.7 Record independent isolated 0.9.2 launcher evidence separately from Desktop qualification.

### 0.9.2 independent isolated results

[LynxTWO's PR #3 report](https://github.com/tuhs1985/Codex-Fuel-Guard/pull/3#issuecomment-8120227544) on 2026-12-27 covers the single v0.9.2-beta universal picker, SHA-256 `0f3a45dfc37f04b9cc00818b231953f56928f8f63cbb492dd260f3bfcaafcac5`. The tester verified both the approved and GitHub asset digests.

| Host | Node | Codex CLI | Isolated result |
|---|---|---|---|
| Apple Silicon macOS | 24.21.0 | 0.180.0-alpha.5.1 | Pass |
| Windows 11 x64 | 24.13.0 | 0.180.0-alpha.5.1 | Pass |
| Ubuntu x64 | 24.21.0 | 0.179.0-alpha.5.1 | Pass |

Two disposable app-server starts per host listed four skills and three untrusted hooks with the expected ID, commands and three-second timeout. Read-only status identified version and architecture. Synthetic echo checks rejected 9/9 relative roots and accepted 9/9 absolute roots with stdin, advisory flag and data path intact. No Desktop import, trust change, live warning, restart persistence, cross-device accounting or Linux ARM64 result. This evidence applies only to the specified digest.

## 3. 0.9.3 — Local approvals and same-account reconciliation

- [x] 3.1 Define a bounded transfer format and compatibility rules. Test prior records, incompatible identity, zone, clock, policy, reset chain and malformed input.
- [x] 3.2 Implement private preview and explicit save with transactional revalidation. Verify no automatic transfer, raw record in logs or transfer of grants.
- [x] 3.3 Replay two- and three-device overlap, disjoint resets, offline gaps, stale previews, duplicate submissions, lost responses and restart. Check convergence or explicit refusal with no refund.
- [x] 3.4 Update handoff guide, verify cancellation and recovery instructions and rerun handoff, mutation and full qualification suites.
- [x] 3.5 Investigate the failed 0.9.0 confirmation and document observed evidence versus reproducible failure paths.
- [x] 3.6 Carry verified local waivers across days with exact expiry, withdrawal, scope, recovery, metering and identity tests.
- [x] 3.7 Replace temporary permission tokens with explicit desktop approval. Reject fake hook input, flags, stale decisions and cancellation. Update packaged guidance and qualify the universal build.
- [ ] 3.8 Independently verify native desktop approval, decline and timeout on each supported OS.

- [x] 3.9 Reproduce issue #5, confirm identified near-full refills conservatively, diagnose ambiguous evidence and rerun qualification.

- [x] 3.10 Keep quota alerts live during uncertain resets, require explicit daily reconciliation and qualify rare cases by simulation. See docs/validation-0.9.3.md for the 389-run packaged replay.

## 4. 0.9.4 — Predictive warnings

- [ ] 4.1 Add opt-in local runway estimates. Test sample sufficiency, units, binding constraint, credit-only cases and reset horizon.
- [ ] 4.2 Test invalidation on flat or stale readings, imports, reset, refill, account changes and scoped override expiry. Verify unknown instead of invented precision.
- [ ] 4.3 Test optional alerts, coalescing, hysteresis, restart and quiet monitoring. Verify zero additional quota reads or model calls.
- [ ] 4.4 Document limitations, backtest held-out histories and report error, false alerts and lead time. Keep alerts off by default and rerun qualification.

## 5. 0.9.5 — Worker observation

- [ ] 5.1 Inspect installed schemas and reproduce runtime visibility with disposable workers. Record supported identity, context, routing and unsupported operations by client.
- [ ] 5.2 Implement optional per-task reporting. Test concurrent workers, shared IDs, changed directories, absent metrics, cache accounting, retries and 132770 cumulative appearances without false context alerts.
- [ ] 5.3 Exercise external 40k, 50k and 60k advisory crossings, skipped levels, overrides and restart. Verify exact recipient, delay, overshoot and no new monitoring turns.
- [ ] 5.4 Test durable handoff fields and reconcile pending external jobs after lost responses. Verify no cancellation or duplicate submission.
- [ ] 5.5 Prove any enabled delivery route in a disposable worker and unrelated control. Document unavailable paths, keep unproven routes disabled and rerun privacy and qualification suites.

## 6. 1.0.0 — Selective stable release

- [ ] 6.1 Freeze clean source, verify applicable CI, package manifests, permissions, notices and checksums. Rebuild and compare each proposed artifact independently.
- [ ] 6.2 Prepare target kits with rollback, privacy and independent review forms. Verify exact picker bytes and separate catalog eligibility.
- [ ] 6.3 Assess Windows x64 against the checklist below and retain the signed-off decision or explicit blockers.
- [ ] 6.4 Assess macOS arm64 separately, including executable permissions, quarantine and native launch. Record reviewed results or blockers.
- [ ] 6.5 Assess Linux x64 separately, including GUI availability, launcher and mount permissions. Record reviewed results or blockers.
- [ ] 6.6 Assess Linux arm64 independently of x64. Record reviewed native results or blockers.
- [ ] 6.7 Rehearse withdrawal, selective requalification and rollback. Confirm shared failures block all affected targets and changed hashes lose prior approval.
- [ ] 6.8 Generate the public matrix, known issues and release notes. Test stable asset filtering and fail closed when no target qualifies. Obtain explicit maintainer sign-off for each stable artifact before recommending release.

### Native checklist for each proposed stable artifact

Use the [Desktop checklist](../../../docs/beta-checklist.md) and [evidence form](../../../docs/beta-evidence.md). Require independent native installation, trust and execution of all three hooks, four skills, settings, quota comparison, permissions, second project, restart, upgrade, paired rollback and removal. Verify ordinary and persistent synthetic warning receipt, duplicate suppression, extension request and decision separately. Require at least 100 normal refreshes over two or more active local dates, at least 99% success, no current outage and zero missed writes. Do not manufacture traffic. A documented blocker completes only the assessment, never the missing proof. Carry outstanding target evidence forward explicitly.
