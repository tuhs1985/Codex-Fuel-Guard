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
