# Spec Delta

## Purpose

Give supervisors attributable worker usage and advisory checkpoints when the runtime supports them.

## ADDED Requirements

### Requirement: Native identity and accounting

Observation SHALL require verified root, worker and task correlation. Report model and reasoning when available, elapsed time, context peak, cumulative input appearances, cached subset, output, interventions, retries and outcome separately. Allow a supervisor-supplied work measure. Missing telemetry MUST remain unknown.

#### Scenario: Inherited identity
- **WHEN** a worker shares a parent ID and changes directories without a distinct native worker record
- **THEN** do not infer identity from paths or route a warning to either session on that basis

#### Scenario: Cumulative input
- **WHEN** a worker accumulates 132770 input appearances with no current context measurement
- **THEN** show cumulative usage, never infer a context crossing or add cached tokens again

### Requirement: External advisory checkpoints

The supervisor SHALL evaluate configurable initial 40k warning, 50k checkpoint and 60k urgent checkpoint levels from verified current context externally. Respect explicit overrides. Delivery MUST use proven recipient-specific boundaries, persist deduplication across restarts and expose unavailable delivery and overshoot. No forced interruption, external cancellation or automatic resubmission is allowed.

#### Scenario: Skipped levels
- **WHEN** a worker jumps from 39k to 63k before its next tool boundary
- **THEN** request only the highest applicable checkpoint once and record the delay and overshoot

#### Scenario: Checkpoint content
- **WHEN** an authorized worker writes a handoff
- **THEN** include requirements, source hashes, candidate state, check results, pending operations and native task and session IDs

#### Scenario: Outstanding job
- **WHEN** worker telemetry disappears during compilation
- **THEN** leave the job independent and reconcile its native status before any retry
