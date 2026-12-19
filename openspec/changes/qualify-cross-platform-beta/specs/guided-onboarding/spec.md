# Spec Delta

## Purpose

Let a first-time tester establish monitoring, manage preferences and share useful evidence without exposing private data.

## ADDED Requirements

### Requirement: Restricted setup
A supported installation SHALL guide setup from chat after ordinary installation and hook review without global instructions, prior shell approvals or direct sandbox writes to plugin storage.

#### Scenario: First run
- **WHEN** the tester asks to set up Fuel Guard
- **THEN** show prerequisite health, separate trust and activity evidence, plan coverage, credits when available, local day, warning preferences and optional daily guidance before requesting changes

#### Scenario: Unknown history
- **WHEN** a first reading cannot establish earlier spending
- **THEN** mark daily remaining unknown until verified reconciliation or a verified next day

#### Scenario: CLI lacks desktop rows
- **WHEN** the hook list omits the desktop source
- **THEN** show saved trust, per-handler activity and unverified live trust separately without seeking escalation or assuming a missing installation

### Requirement: Explicit temporary authority
Grants and revocations SHALL use a distinct visible confirmation bound to profile, account, local day, scope, issuing main chat and current policy. Settings changes SHALL NOT grant extra spending.

#### Scenario: Approved grant
- **WHEN** the user submits an exact unexpired extension after reviewing amount, floor, scope and expiry
- **THEN** apply once through the trusted prompt hook, verify the stored result and preserve independent user limits

#### Scenario: Unsafe replay
- **WHEN** a confirmation is replayed, edited, expired, submitted by a worker or used after a scope, policy or day change
- **THEN** make no new authorization and offer a fresh preview only after a status check

#### Scenario: Revocation
- **WHEN** the issuer confirms a revocation
- **THEN** remove only that permission and retain consumption and unrelated grants

### Requirement: Daily waiver precedence
Fuel Guard SHALL respect existing applicable user authorization without requiring duplicate confirmation and SHALL preserve independent limits and actual usage.

#### Scenario: Waived daily floor
- **WHEN** an applicable confirmed waiver is active across a daily threshold
- **THEN** announce its expiry once per recipient, continue counting usage, retain quota and credit warnings and avoid repeated approval requests

#### Scenario: Resumed limit
- **WHEN** authority expires, is withdrawn or cannot be verified
- **THEN** stop applying it, retain separate grants and issue applicable daily guidance at the next eligible boundary, conditional on existing user authorization

#### Scenario: Restricted confirmation
- **WHEN** a worker, unrelated issuer or stale confirmation attempts to create or remove authority
- **THEN** reject the change and preserve the current policy

### Requirement: Private verification
Fuel Guard SHALL offer an optional synthetic test and an allowlisted, local, user-reviewed diagnostic report with no automatic submission.

#### Scenario: Delivery test
- **WHEN** the tester explicitly arms a synthetic crossing
- **THEN** use the next eligible boundary in that chat once, preserve accounting and distinguish output from confirmed receipt without starting a model turn

#### Scenario: Shareable report
- **WHEN** a tester requests a report while a private path or tool error is present
- **THEN** include only platform, architecture, versions, runtime source class, health categories, hook evidence and test outcomes. Exclude paths, identifiers, secrets, balances, grants, hashes, prompts, project data and raw errors
