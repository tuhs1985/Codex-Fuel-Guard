# Spec Delta

## Purpose

Help users judge how reliably Fuel Guard can warn them during persistent reasoning and identify periods when the plugin has no opportunity to observe quota.

## ADDED Requirements

### Requirement: Identify mode from evidence
Fuel Guard SHALL distinguish confirmed Persistent Mode, ordinary mode and unknown runtime mode using supported evidence.

#### Scenario: Missing mode field
- **WHEN** a long GPT-6.3 Astra request provides no explicit mode signal
- **THEN** report unknown mode and retain normal monitoring without inferring persistence from duration, model or effort

### Requirement: Observe without spending
Monitoring SHALL use existing execution boundaries without recurring inference, transcript polling or additional model turns.

#### Scenario: No hook for an extended interval
- **WHEN** a request outlasts the freshness window without emitting hooks
- **THEN** diagnostics mark old samples stale and make no claim that the intervening period was monitored continuously

#### Scenario: Several thresholds crossed during silence
- **WHEN** a synthetic five-hour reading falls from 21% to 4% between eligible observations
- **THEN** the next fresh observation offers the 5% checkpoint advisory once to the intended recipient and repeated readings do not replay prior warnings

### Requirement: Preserve accounting during extended execution
Monitoring SHALL preserve shared spending and scoped permissions across pauses, restarts, concurrent workers and time boundaries.

#### Scenario: Weekly reset during a task
- **WHEN** a weekly reset occurs before local midnight
- **THEN** retain earlier daily consumption and account for subsequent usage without attributing shared declines to one task

#### Scenario: Local date advances during a task
- **WHEN** the first eligible work event arrives after a verified local day change
- **THEN** refresh quota before calculating the new day's balance and expire prior daily overrides without authorizing new work

### Requirement: Report delivery and enforcement separately
Compatibility claims SHALL distinguish hook invocation, output, confirmed recipient receipt and observed response. The plugin SHALL remain advisory and preserve explicit user decisions and independent spending limits.

#### Scenario: Delivery without confirmation
- **WHEN** a handler writes successfully without an independent receipt
- **THEN** record receipt as unverified and make no claim that the model checkpointed or stopped

#### Scenario: Runtime has no verified enforcement path
- **WHEN** a low balance is observed in Persistent Mode
- **THEN** offer appropriate guidance without automatically interrupting, changing models, purchasing capacity or claiming a hard cap

### Requirement: Qualify each supported runtime
The release SHALL document versioned test evidence, observation gaps, warning delay and possible overshoot without claiming unsupported guarantees.

#### Scenario: Only simulated coverage
- **WHEN** a confirmed persistent run cannot be tested safely
- **THEN** mark live Persistent Mode compatibility unverified and distinguish simulated evidence from live evidence
