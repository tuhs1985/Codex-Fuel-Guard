# Spec Delta

## Purpose

Reconcile multiple local views of one shared weekly allowance without duplicating spend or silently relaxing limits.

## ADDED Requirements

### Requirement: Portable accounting evidence
Fuel Guard SHALL offer explicit, local export, preview and confirmation of a minimal accounting record for a shared account. It SHALL distinguish device-only estimates from reconciled snapshots.

#### Scenario: Second device
- **WHEN** a verified 80 percent baseline is imported on a device first observed at 74 percent with the same day, reset, bucket and 15-point policy
- **THEN** show at least six points consumed and a floor of 65 percent for that period, with no independent fresh allowance

#### Scenario: Sensitive information
- **WHEN** a user exports a handoff
- **THEN** exclude credentials, raw account and thread identifiers, project data, grants, settings and database files. Identify the record as sensitive and never upload it automatically

### Requirement: Conservative merge
Reconciliation SHALL be atomic and idempotent, preserve the stricter observed balance, and prevent double counting overlapping observations. It SHALL NOT confer authority or refund recorded spending.

#### Scenario: Overlap and replay
- **WHEN** two devices observe declines from 80 to 74 and 80 to 72 and exchange duplicate records in either order
- **THEN** both converge on eight points used for that interval, with seven left under a 15-point limit

#### Scenario: Concurrent local work
- **WHEN** the local minimum changes after preview or the save response is lost
- **THEN** reject a stale preview or verify a committed result before retry, with no duplicate consumption or grant

#### Scenario: Weekly reset
- **WHEN** the reset changes within the agreed day
- **THEN** retain verified prior-period spending once and count subsequent declines separately. Require reconciliation if the period sequence is incomplete

### Requirement: Identity and calendar conflicts
Fuel Guard SHALL refuse uncertain or incompatible merges and keep authority local to its issuing profile.

#### Scenario: Mismatch
- **WHEN** account evidence is missing or inconsistent, dates or zones disagree, policies differ, or an import is malformed or from the future
- **THEN** leave the local ledger untouched, identify the uncertainty and require compatible evidence before stating a shared balance

#### Scenario: Offline use
- **WHEN** a device continues after the last handoff
- **THEN** show the last reconciliation time and device-local changes without claiming real-time synchronization or spending enforcement
