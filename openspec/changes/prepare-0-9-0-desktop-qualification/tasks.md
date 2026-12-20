# Tasks
Use [the design](design.md) for acceptance thresholds and [the gates](../../../docs/qualification.md) at each milestone. Work in order where dependencies exist. Keep unavailable native tasks open, document the blocker and continue independent work. Commit each verified milestone separately.

## 1. 0.8.7 — Release reliability
- [x] 1.1 Record bounded local-day aggregates, categorized failures, latency, contention and outage recovery without counting cache hits.
- [x] 1.2 Keep transient timeouts quiet with usable prior coverage and test recipient-specific degradation and recovery across retries and restarts.
- [x] 1.3 Add local Doctor summaries and explicit temporary stage diagnostics, with privacy and expiry tests.
- [x] 1.4 Implement the independent field gate, test blocked and passing cases, and run automated qualification.
- [ ] 1.5 Collect independent target reliability evidence for the frozen RC under section 4.

See [0.8.7 local results and remaining field checks](../../../docs/validation-0.8.7.md).

## 1B. 0.8.8 — Runtime and distribution
- [x] 1B.1 Inventory the supported runtime contract, current uploader and extraction constraints, and existing prototype hashes for all four targets. [Inventory](../../../docs/runtime-inventory-0.8.8.md)
- [x] 1B.2 Document the trust chain, licenses, notices, patch owner and withdrawal procedure for each viable runtime. Record rejected options and reasons.
- [x] 1B.3 Build isolated candidates for eligible targets alongside external Node 24 controls. Verify architecture, SQLite, absent PATH, tampering, symlinks, missing files and denied execution.
- [ ] 1B.4 Obtain GUI upload, post-extraction permissions and native launch evidence with no system Node before enabling any bundled target. Cross-reference legacy task 2.2.
- [x] 1B.5 Publish a local runtime decision matrix and run automated qualification on the selected variants. Default unresolved targets to external Node.

## 2. 0.8.8 — First use and upgrades
- [x] 2.1 Write platform-specific picker and preflight guidance, including prerequisites when skills cannot launch and import versus installation.
- [x] 2.2 Implement concise next-action diagnostics for dependency, storage, source, trust and activity states. Exercise missing, conflicting and stale evidence.
- [x] 2.3 Verify all four skills and three hooks without global AGENTS.md in disposable profiles. Cover cancel, consent, readback, local-day changes, plan differences and unauthorized workers.
- [x] 2.4 Rehearse upgrade from 0.8.4 and 0.8.6, interrupted switch, duplicate source, rollback after intervening usage and uninstall with unrelated plugins intact.
- [x] 2.5 Run qualification, compare permission prompts and document remaining manual steps and platform gaps.

## 3. 0.8.9 — Performance and private evidence
- [x] 3.1 Add local benchmark instrumentation and capture the 0.8.6 baseline with ten measured runs after warm-up.
- [x] 3.2 Optimize the measured bottleneck and repeat on the same host. Report the 1,980 ms p95 goal, 2,200 ms budget, misses, read count and per-recipient deliveries.
- [x] 3.3 Stress cold and cached bursts, stalled output, process exits, concurrent grants, resets and recovery. Retain reproductions and rerun 0.8.6 mutations.
- [x] 3.4 Implement opt-in preview, cancellation and local export with the design's allowlist. Test seeded secrets, paths, identifiers, prompt text, nested fields and malformed inputs.
- [x] 3.5 Validate private imports against target, version and archive hash. Test replay, conflicts, blocked cases, simulation and attempted self-approval.
- [x] 3.6 Run qualification and keep benchmark and redaction results separate from independent review.

## 4. 0.9.0 — Candidate qualification
- [ ] 4.1 Freeze a clean candidate, verify checksums, rerun full Windows qualification and portable CI, and prepare exact-archive kits with rollback instructions.
- [ ] 4.2 Collect independent Windows x64 Desktop evidence using the shared checklist below.
- [ ] 4.3 Collect independent Apple Silicon Desktop evidence on the frozen candidate. Keep 0.8.4 evidence historical.
- [ ] 4.4 Collect independent Linux x64 Desktop evidence or document the unavailable route.
- [ ] 4.5 Collect independent Linux arm64 Desktop evidence or document the unavailable route.
- [ ] 4.6 Review redacted evidence and reconcile earlier cross-platform tasks 4.2–4.5 and regression task 2.3 only where satisfied.
- [x] 4.7 Verify negative promotion cases and run the RC gate against the frozen hashes. Record blockers, open critical defects and release recommendation. No automatic publication.

[Frozen 0.9.0 results, kit checks and blockers](../../../docs/validation-0.9.0.md).

### Shared Desktop checklist
Use [the tester form](../../../docs/beta-evidence.md) and [checklist](../../../docs/beta-checklist.md) per target. Require clean GUI import and install, explicit trust, observed execution of each handler, all skills, read-only quota comparison, settings readback, permission prompts, second project, restart, upgrade, paired rollback, removal and isolation. Record ordinary and persistent synthetic 21% to 4% tests separately. Confirm one 5% warning per armed test, no duplicates, receipt, extension request and user decision independently. Do not check off a blocked or partially verified target.
