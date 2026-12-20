# Design
## Context
Start from [0.8.6](../../../docs/validation-0.8.6.md). Keep [runtime and Desktop gates](../qualify-cross-platform-beta/tasks.md) and [independent review](../qualify-release-regressions/tasks.md) open until their evidence exists. The previous Apple Silicon retest covers only selected 0.8.4 behavior.

## Goals / Non-Goals
Reduce installation friction and timeouts while preserving local-only monitoring, explicit authority, supported discovery and user control. No daemon, automatic trust, global instruction dependency, background model calls, live migration, publication or automatic promotion.

## Decisions
### 0.8.7 — Reliability before bundling
Count hook refreshes, never cache hits, in 30 local calendar days of aggregates. Track outcomes, coarse latency distribution, failures by cause, lock contention, output failures, last success, consecutive failures, outage duration and recoveries. Isolate metrics from the accounting writer so lock timeouts remain measurable. Health counters are best effort and confer no spending authority.

Suppress only the first timeout with recent usable coverage. Repeated failed reads or absent coverage warrant one warning per affected recipient. Recoveries notify only recipients previously warned. Keep detailed local stage timing behind explicit consent, capped at 100 events and one hour. Exclude details from support reports. No polling or hosted calls.

Proposed RC floor per frozen picker is at least 100 hook refreshes over two active local days with at least 99% success, no ongoing outage and independent review on the native target. Use real work only. Version changes restart the series. Missing or simulated evidence keeps the gate open. Reassess thresholds from field measurements before changing them.

### 0.8.8 — Runtime feasibility and packaging
Recheck the current supported host runtime contract and uploader constraints. The [0.7.11 record](../../../docs/runtime-0.7.11.md) found three oversized runtime members. Windows x64 passed numeric checks only. Evaluate a documented host runtime first, then an official, pinned runtime in a platform-specific picker. Keep external Node 24 with SQLite as the control and explicit fallback. Record a go, blocked or rejected decision separately for Windows x64, macOS arm64, Linux x64 and Linux arm64.

Require verified provenance, notices, signature and checksum checks, patch ownership, archive limits, executable permissions after extraction, native OS policy and an actual GUI launch before advertising bundled support. Never split binaries to bypass limits, modify signed applications or fetch dependencies during hooks. If none qualify, continue the roadmap with external Node.

### 0.8.8 — First use and upgrades
Use existing skills and supported UI surfaces. Start with a short next action, then expandable detail. Distinguish missing CLI, incompatible Node, unavailable storage, stale telemetry, duplicate registration and live trust enumeration unavailable. A saved trust record and a recent callback are separate signals. Provide a pre-install guide for failures that prevent any plugin code from launching.

Use disposable clean and upgraded profiles. Exercise plan-aware status, optional daily pacing in the local zone, credit intervals, warnings and consent. Back up and verify the database and recovery pair before switching sources. Roll back to the previous verified package and matched data only after reconciling intervening spend. Preserve unrelated plugins and avoid silently restoring expired grants.

### 0.8.9 — Contention and private evidence
Measure lock wait, read, SQLite work, recovery flush, output and total wall time separately. Compare 0.8.6 and candidate on the same host and storage with a warm-up and ten measured runs per build, serially. Keep the existing 48-writer workload and add cold start, cached burst, stalled pipe, reset and process death cases. Record p50, p95, maximum, misses, refresh count and deliveries. Target p95 at or below 1,980 ms on the slow-reader workload with every successful callback inside 2,200 ms. This is a proposed 10% margin. Preserve the separate 3,000 ms outer handler deadline. Explain misses and retain failed results. Optimize measured bottlenecks only, preserving both commits and revalidation.

Extend [the qualification runner](../../../docs/qualification.md) with an opt-in offline export and strict schema. Allow only version, verified package SHA-256, target, OS and tool versions, evidence class, coarse timing, counts and enumerated outcomes. No free text, paths, user or session identifiers, prompts, raw logs, configuration values or account telemetry. Preview locally, cancel without writing, export only on consent. Keep independent review separate from generated fields. Missing and blocked remain distinct from failure. Reject malformed, mismatched and conflicting reports. Deduplicate repeated submissions without overwriting evidence.

### 0.9.0 — Frozen candidate and independent qualification
Build once from a clean revision and retain the hashes, CI results, manifests and rollback instructions. Use the exact candidate in every tester kit. Test ordinary and persistent work in disposable profiles with a synthetic gap. Have a human separately confirm receipt, duplicate suppression, any extension request and explicit decision. No quota burn to force a crossing.

Cross-reference the same reviewed evidence in both earlier changes. Leave historical results intact. Continue independent work when a target is unavailable. Report CLI, container, simulated and native Desktop results separately. A blocked bundle is compatible with an external-runtime candidate. Missing required Desktop evidence blocks RC across the existing four targets. If external evidence is delayed, keep 0.9.0 at prerelease readiness.

## Risks / Trade-offs
Runtime size and security maintenance can outweigh setup convenience. More processes can hide timing regressions, so keep benchmark runs isolated. Hash matching binds a report to a build but cannot establish tester independence. Retain manual review. A changed artifact invalidates its own prior evidence. Preserve the last verified package and paired backup for rollback.
