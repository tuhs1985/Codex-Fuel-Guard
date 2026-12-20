# Spec Delta

## Purpose

Help one user reconcile shared usage across devices without automatic synchronization.

## ADDED Requirements

### Requirement: Explicit reconciliation

Fuel Guard SHALL keep device data local by default and require a private preview, explicit confirmation, fresh matching account evidence and compatible local dates, zones, policies and continuous reset histories before applying a transfer. It MUST NOT transfer permissions, secrets or grant scope.

#### Scenario: Uncertain identity
- **WHEN** a source is provisional, a reset is missing or accounts differ
- **THEN** refuse without modifying local accounting

#### Scenario: Concurrent edit
- **WHEN** the receiving ledger changes after preview
- **THEN** require a new preview before committing

### Requirement: No duplicate spend

Reconciliation SHALL count overlap once and retain every verified disjoint interval. A repeated record MUST be idempotent, including after restart.

#### Scenario: Overlap
- **WHEN** two matching observations of one interval show 86 to 80 and 82 to 78 percent remaining
- **THEN** the reconciled decline is eight points

#### Scenario: Lost response
- **WHEN** a successful import is retried after a crash
- **THEN** read back the existing result without an additional debit or refund
