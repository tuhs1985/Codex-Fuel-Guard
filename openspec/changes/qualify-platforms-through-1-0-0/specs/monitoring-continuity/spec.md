# Spec Delta

## Purpose

Keep the local warning path observable and the daily ledger intact across upgrades.

## ADDED Requirements

### Requirement: Comparable reliability

Doctor SHALL distinguish actual reads, cached callbacks, lost writes and outages by build and local day. Detailed timings MUST be opt-in, bounded, expiring, local and excluded from support exports. Existing delivery budgets and durable accounting SHALL be preserved.

#### Scenario: Timeout then recovery
- **WHEN** a transient read fails while prior coverage is usable and the next succeeds
- **THEN** count both attempts and one failure without repeated notifications or synthetic retries

#### Scenario: Build transition
- **WHEN** a profile upgrades mid-day
- **THEN** prior usage is retained but earlier refreshes cannot qualify the new build

### Requirement: Guided upgrade

Setup SHALL identify the active source, prerequisites, storage access, recorded trust, live listing and observed execution separately. Configuration SHALL require explicit consent and verifiable readback. Upgrade and rollback MUST preserve settings, actual usage, valid overrides and unrelated plugins.

#### Scenario: No live enumeration
- **WHEN** the CLI cannot list a Desktop source that executed recently
- **THEN** report unverified live trust and actual activity without requesting repeated approvals

#### Scenario: Interrupted switch
- **WHEN** activation fails after intervening usage
- **THEN** preserve the latest matched ledger and recovery pair and prevent a stale refund

#### Scenario: Cancelled configuration
- **WHEN** a user declines a settings preview
- **THEN** no policy or ledger changes occur

### Requirement: User control of temporary spending
A temporary change MUST require an independent user decision without pasting a confirmation. The plugin MUST deny missing or stale approval and SHALL continue usage accounting through a waiver.

#### Scenario: Agent proposes a change
- **WHEN** a worker, script or prompt supplies an approval string or command flag
- **THEN** it cannot authorize a temporary grant, waiver or revocation

#### Scenario: User approves multiple days
- **WHEN** the same verified account begins work on another local day before the approved expiry
- **THEN** preserve scope, issuer and absolute expiry, start the new day's normal metering and retain quota warnings

#### Scenario: Withdrawal or expiry
- **WHEN** the issuer withdraws with approval or the expiry instant arrives
- **THEN** resume ordinary pacing with all usage retained and respect any other applicable grants

### Requirement: Corroborated small early weekly refill
The guard SHALL recover a verified refill from 98 or 99 percent to full before the prior deadline, preserving all measured spending. Fuel Doctor SHALL distinguish insufficient evidence from a failed read.

#### Scenario: Overnight continuation
- **WHEN** two eligible full samples confirm the same new reset and the next work day starts at 95 percent
- **THEN** the new day starts from 95 without a refund or carry from yesterday

#### Scenario: Uncertain transition
- **WHEN** evidence is incomplete, conflicting or the account changes
- **THEN** the old candidate cannot grant a reset and ordinary accounting requires independent valid evidence

### Requirement: Provisional daily accounting

The guard SHALL continue reporting fresh identified weekly readings and threshold crossings while withholding uncertain daily headroom. Deterministic offline provider replays SHALL qualify rare reset cases without requiring natural crossings.

#### Scenario: Ambiguous or corroborated early refill
- **WHEN** a plausible later weekly expiry appears before the prior deadline
- **THEN** retain observed usage, mark the affected day provisional even after corroboration, and expose no numeric daily floor or remaining budget

#### Scenario: User reconciles observed usage
- **WHEN** the user approves a current same-account total in a local dialog
- **THEN** reject refunds and changed evidence, resume tracking from the approved observation and keep the day out of portable transfers
