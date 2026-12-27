# Design

## Context

[0.9.0](../../../docs/validation-0.9.0.md) is a published prerelease. The qualification runner currently reduces all missing targets to one RC decision. Its beta prerequisites include Windows-specific checks. Current reliability history can span an upgrade. Existing handoff is manual, local and restricted to compatible accounts and periods. See the [proposal](proposal.md).

## Goals / Non-Goals

Keep normal monitoring inference-free. Improve readiness independently for Windows x64, macOS arm64, Linux x64 and Linux arm64. Protect durable usage, permissions and explicit user decisions. Exclude cloud sync, account switching, new daemons, automatic purchases, forced pauses, automatic worker interruption and automated publication.

## Decisions

### 0.9.1 — Establish comparable measurements and separate release decisions

Start with the [0.8.9 benchmark](../../../docs/validation-0.8.9.md). Compare frozen 0.9.0 with each proposed fix on the same host and storage. Measure startup, discovery, RPC, lock wait, database work, recovery, delivery and total separately. Preserve the 2,200 ms hook budget and 3,000 ms outer timeout. Investigate missed 1,980 ms p95 margin as a performance goal. Never buy margin by dropping a receipt, skipping revalidation or extending deadlines. Track real refresh attempts by build and local date. If an exact artifact cannot be established, use an isolated clean measurement profile with reviewer-verified installation and reject mixed history.

Extend scripts/gates.mjs and scripts/qualify.mjs with an explicit target selector and a complete result matrix. Keep the unscoped all-target check conservative for existing automation. From 0.9.1 apply the [release qualification](../qualify-release-regressions/specs/release-qualification/spec.md) and [Desktop](../prepare-0-9-0-desktop-qualification/specs/desktop-readiness/spec.md) evidence rules to each selected target. Never relabel historical binaries. Separate shared regression checks from OS-specific packaging, first use and rollback tests. A Windows-only harness cannot qualify or veto a Mac artifact by itself.

| Highest eligible label | Required evidence, cumulative |
| --- | --- |
| Experimental | Identified artifact and limitations. Missing or failed safety checks withhold distribution. |
| Beta | Shared incident, stress, handoff and mutation suites pass. Target archive audit, checksum, launcher, first use, upgrade, reset and rollback fixtures pass. Explicitly label simulations. |
| RC | Clean frozen revision, applicable CI green, exact native Desktop checklist independently reviewed, field gate passed, no unresolved critical defect affecting target. |
| Stable | RC plus explicit maintainer sign-off on support scope, evidence, known issues and tested rollback for this exact artifact. |

A missing artifact is unavailable. Report blockers separately from maturity. Retain evidence per version, OS, architecture, artifact variant and SHA-256. Never borrow a picker result for a catalog or a bundled runtime. Unknown defect scope blocks all until triage. Missing Mac hardware alone cannot block Windows. One reviewer independent of implementation may cover several systems with separate records. Do not count the author's Windows smoke test as independent review.

### 0.9.2 — Make first use reversible

Keep the external Node 24 and SQLite prerequisite until a bundled option passes its separate native gate. Prefer installed profile resolution over hardcoded version paths. Guide the user through prerequisite checks, import, enablement, trust, preview and readback. A missing live listing is inconclusive. Provide one actionable fallback when a sandbox blocks storage. Never require global instructions, new blanket permissions or silent trust. Quiesce writers before a paired backup and verify recovery before switching.

### 0.9.3 small early refills

[Issue 5](https://github.com/tuhs1985/Codex-Fuel-Guard/issues/5) showed a blind spot at the top of the weekly range. Keep the ordinary three-point and twenty-point tests. For a verified 98% or 99% opening only, require repeated exact 100% observations of the same identified weekly bucket and plausible new reset, separated by 15 seconds to one hour. Never infer a refill from a decline. Keep blocked evidence distinct from reader failures. Use the ordinary early-reset accounting and preserve daily minima, carry and policy. No manual balance injection.

### 0.9.3 waiver authorization

A request can come from an agent. Only an affirmative local desktop decision on a fixed summary can authorize a temporary policy change. Deny on timeout, headless operation, drift or missing evidence. No prompt text, transport checksum, CLI switch or worker message is approval. Keep the UI outside hooks and SQLite transactions. Revalidate scope, issuer, account, date, policy revision, reset, expiry and relevant balances before the atomic save. Continue accounting at midnight and carry only still-active waivers for the same verified account and time zone. Absolute UTC expiry is exclusive, including across DST. Retain only local evidence and never export waivers. Protect against agent commands through supported interfaces. A same-user process with arbitrary file writes or desktop control is outside this trust boundary.

### 0.9.3 — Reconcile without a server

Extend the [private handoff](../../../docs/device-handoff.md) with a versioned, bounded record and a local preview of matching periods, overlap and gaps. Compare compatible cumulative observations per reset interval. Preserve the earliest verified opening balance and lowest verified remainder within a common interval. Sum only disjoint verified periods. Require a fresh account reading and matching identity, local date, zone, policy and reset chain. Reject ambiguous or divergent histories rather than choosing the larger budget. Revalidate under the writer lock before an idempotent save. Keep grants and waivers local. No background cross-device communication.

### 0.9.4 — Estimate shared runway

Opt in separately. Begin with three or more distinct fresh readings over at least two minutes in one verified period with two decreases. Compare recent and full-span rates, report a rounded range of remaining headroom divided by positive rate. Evaluate daily points, weekly and five-hour windows separately. Only forecast credits from direct balance observations when applicable. Never add unlike units or extend an estimate past reset. Suppress insufficient or discontinuous series. Backtest error, false alerts and lead time against held-out synthetic histories before enabling any alert. Coalesce state changes with existing warnings and preserve exact thresholds and user overrides.

### 0.9.5 — Observe workers externally

Verify the installed runtime schema, event scope and identity in disposable sessions first. Use attributable runtime events only. If hooks expose no cross-worker visibility, report unavailable and allow explicit supervisor-provided native event records for offline reporting. Avoid building a second orchestration service. Use the latest request input as a labeled proxy only when validated. Keep cumulative appearances separate. Deliver advisory requests only through proven recipient-bound existing boundaries. Diagnostic events alone confer no blocking authority. Preserve parent decisions, reconcile external operations by native ID and never resubmit on timeout.

### 1.0.0 — Release only the qualified subset

Freeze one reviewed source revision and immutable assets. Emit the support matrix in the release notes, kits and diagnostics. A stable release needs at least one approved stable target. Keep other artifacts on explicitly separate prereleases. Publish only on a separate user instruction. Revoke affected eligibility immediately when evidence is invalidated and retain a known-good rollback path.

## Risks / Trade-offs

- Sparse telemetry → show unknown and keep absolute warnings available.
- Shared code defects → quarantine every affected artifact and repeat review on corrected hashes.
- Offline overlap or lost responses → retain private records, reject uncertainty and reconcile before retry.
- Idle hooks and long model calls → disclose boundary delay and possible overshoot. Never promise a hard spending cap.
- Limited tester availability → leave absent evidence open and continue unrelated work.

## Migration Plan

Keep 0.9.0 installed during development. Use disposable profiles and synthetic fixtures. Migrate versioned state transactionally after validating the current ledger and recovery pair. Keep prior readers safe by isolating optional state. On rollback preserve the latest matched pair, reconcile subsequent spending, and withhold an uncertain balance until verified. Never restore a stale budget or rewrite hook trust. Require separate approval for live changes.

### Sparse observations in 0.9.3

Keep the accepted weekly anchor separate from a fresh displaced reading. Use the latter for alerts without rearming on tentative rises. Track observed usage through the gap. Even corroboration cannot reveal spend before the first refill sample. Withhold daily headroom until explicit local reconciliation or a new day with a verified opening. Accept deterministic provider simulations in place of collecting rare live crossings. Native installation and hook execution retain their own gates.
