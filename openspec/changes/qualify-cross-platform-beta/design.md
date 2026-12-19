# Design

## Context

The 0.7.9 build at 18aba83 generates a PowerShell command in scripts/build-plugin.mjs and separate catalog and picker ZIPs in scripts/package.mjs. Skills assume Program Files. src/discovery.mjs recognizes Unix executable names but prioritizes Windows desktop locations. scripts/first-use.mjs relies on Windows permissions. Four skills are packaged even when a session only exposes a subset. The user confirmed all three Windows hook executions in a fresh session and reported an extension request during persistent work. Neither observation establishes portability or guaranteed enforcement.

## Goals / Non-Goals

Preserve one implementation of quota parsing, policy, targeting, SQLite recovery and advisory delivery. Keep existing Windows users working through every gate. Prefer a tester flow requiring only import, installation, hook review and chat. Explicitly disclose any runtime prerequisite. Exclude automatic installation, live profile edits during development, hard stops, account switching, a sync service and automatic telemetry.

## Decisions

### 0.7.10 · Platform boundary

Use build-time targets for Windows x64, macOS arm64 and a Linux architecture confirmed with the tester. Treat Linux desktop client availability as a qualification question. Gather OS version, CPU, desktop build, upload support and shell without collecting identifiers. Hold other architectures until tested. Produce one picker per target from a single commit, retaining the Windows picker and catalog names. Give Mac and Linux picker artifacts OS and architecture suffixes. Keep the manifest name and source binding stable.

Generate each short launcher and skill entry from the same target description. Preserve Windows PowerShell and verify the actual Unix hook shell and path substitution before adopting POSIX syntax. Quote paths, pass input on stdin, propagate output and exit behavior and retain the three-second timeout. Check case sensitivity, executable permission, user home, private temporary files and clean GUI environments. Reuse the existing app-server client. Reject relative or project-controlled candidates. A universal shell command risks failing before platform detection.

Split reusable first-use fixtures from OS-specific permission tests. Run clean profiles with no approvals or global instructions. Verify a negative write canary for the tool context and a successful ordinary hook write. Keep status and preview readable through the verified SQLite copy. Verify stale, missing, corrupt and refused access separately. Report trust evidence without routine escalation. Simulated permission denial alone cannot establish the desktop user experience.

### 0.7.11 · Runtime release decision

For each platform verify a documented plugin-accessible host runtime first. An internal path observed on one workstation is insufficient. Next evaluate a pinned official private Node build with redistribution notices, provenance, checksums, security maintenance owner, binary size, signature and OS policy checks. Qualify archive extraction, executable bits, quarantine, signing and uploader restrictions on the actual platform. Keep an explicit compatible external Node 24 path available. A failed integrity check blocks that candidate. Never fetch executables during hooks or relax OS security.

Probe node:sqlite, WAL, concurrent access, cold startup and skill/handler path agreement. Test with external Node absent and a maliciously named project executable present. If neither self-contained option qualifies, ship only the verified external prerequisite variant and document that decision. Rewriting the core would invalidate the existing recovery and concurrency evidence.

### 0.7.12 · Onboarding and consent

Offer a setup prompt and expose the four skills with a fallback when skill discovery is partial. First show prerequisites and profile health, then actual plan coverage and stored settings. Allow cancellation. Reuse the existing preview and accepted prompt mechanism. Isolate extension and revocation grammar from settings and reconciliation. Bind exact user text, action, scope and amount to installation, version, main thread, account evidence, day, reset and revision for five minutes. Require a fresh eligible sample. Recheck under the writer lock. Record the revision and verify after commit before retrying. Preserve stricter user instructions. No writable project inbox.

Reuse the targeted synthetic crossing at the next boundary. Ask the tester to confirm receipt. Generate a local report from enumerated fields only. Show it before sharing and let the tester copy it. A separate accounting handoff contains sensitive usage information and must never be included.

### 0.7.13 · Daily waiver precedence

A current user authorization already satisfies a daily-cap request. External authorizations stay with the user and their instructions. Never interpret arbitrary notes as executable policy. Without local evidence, make advice conditional on checking existing authorization. Preserve independent constraints.

Use the exact main-chat confirmation mechanism for new thread or shared waivers and separate withdrawal. Bind account, profile, policy, scope, issuer and a UTC instant within the current ledger day. Keep waivers separate from numeric grants. Require fresh matching account evidence. Persist with the day and recovery copy. Continue measuring against the usual limit. Notify each applicable recipient once on activation and restore applicable guidance at the next boundary on expiry or revocation. Never transfer authority via a support report.

### 0.8.0 · Private beta

Start with an independent Windows control, then Apple Silicon, then Linux. Test one device at a time with daily guidance off or a verified common floor until reconciliation is available. Give the tester one matching ZIP, its checksum, prerequisite list, trust steps, setup prompt, test prompt, removal steps and known limits. Avoid deliberate real quota depletion. Record a matrix per target with native desktop, CLI and simulation columns. Require a normal restart, second project, clean upgrade and rollback. Require explicit tester evidence for persistent mode when available. Keep unsupported cases visible. A blocker on one target does not establish failure on another.

### 0.8.1 · Local handoff

Use a versioned, size-limited, user-carried record. Include observation time, agreed IANA day and zone, bucket, initial baseline, ordered reset periods with start and minimum, and a day-scoped account comparison value derived from matching account evidence. Confirm whether fresh account identity is available on each target. src/core.mjs currently fingerprints optional accountId. A cached identity alone cannot prove the current account. With insufficient evidence refuse automated import and keep local guidance visibly provisional. Treat the record as untrusted input. A comparison value or checksum cannot authenticate a sender.

Require aligned policy and user confirmation of the same account, original baseline and period sequence. A later provisional start can adopt an earlier verified baseline. Conflicting verified baselines require independent reconciliation. For each aligned period take the lowest verified remaining value and count its decline from the agreed start once. Retain at least the larger previously verified daily consumption. Refuse unexplained discrepancies. Never sum device totals. Carry prior periods through a weekly reset. Reject gaps, invalid ranges, mixed day boundaries and future records. Preserve local overrides without transferring them. Apply once under a revision check with recovery backup and replay tests. Store last reconciliation time. A disconnected device can miss subsequent spending. Do not sync live SQLite files or claim global enforcement.

## Risks / Trade-offs

- Native shell differences and GUI PATH can break startup. Run cold-start tests on each target and retain the working Windows path.
- Bundles shift patch responsibility to the maintainer. Block outdated or unreviewed artifacts and document replacement.
- A tool-free interval can overshoot a warning. Keep stale status, observed hook time and user-confirmed receipt separate.
- Concurrent updates can invalidate previews. Re-read after missing responses and reject stale policy revisions.
- Cross-device evidence can be incomplete. Surface unknown coverage and never issue additional authority from an import.

## Migration Plan

Use disposable profiles until each candidate passes its release checks. No live upgrade is included in this plan. Before an authorized upgrade record version, policy, minima, grants, reset and source. Stop writers and take a consistent SQLite backup with the paired recovery file. Update the existing source, review hook trust and verify one active installation. Preserve missing legacy period history as unknown. On failure stop writers, retain current evidence, restore the matched package and backup, reconcile subsequent spending and verify isolation before resuming. Keep other projects and unrelated instructions untouched.
