# Spec Delta

## Purpose

Estimate the time until shared account or daily allowance thresholds under sustained usage.

## ADDED Requirements

### Requirement: Bounded predictions

Forecasts SHALL be opt-in, label shared estimates and use fresh observations in compatible units and periods. Missing, stale, flat or insufficient data MUST yield unknown. Estimates MUST NOT infer subscription costs or individual consumption.

#### Scenario: Separate constraints
- **WHEN** weekly and daily point limits have different headroom
- **THEN** show the earliest supported constraint with the range, sample age and other unknown coverage

#### Scenario: Discontinuity
- **WHEN** a reset, credit refill, policy change, device import or account change interrupts the series
- **THEN** invalidate affected estimates until enough new evidence exists

### Requirement: Sparse guidance

Predictions MUST NOT change authorization, suppress threshold warnings, trigger inference or initiate a turn. Alerting SHALL be optional and deduplicated per recipient with recovery before rearming.

#### Scenario: Concurrent crossing
- **WHEN** a forecast and a 5% checkpoint warning become eligible together
- **THEN** deliver a single compact message retaining checkpoint guidance

#### Scenario: Override
- **WHEN** an explicit scoped extension changes daily headroom
- **THEN** respect its scope and expiry without changing unrelated limits
