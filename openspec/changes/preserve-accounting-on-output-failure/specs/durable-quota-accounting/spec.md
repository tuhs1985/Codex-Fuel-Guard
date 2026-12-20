# Spec Delta
## Purpose
Keep a failed advisory from refunding observed usage or authorizing extra spending.

## ADDED Requirements
### Requirement: Durable observations
Fuel Guard SHALL persist accepted readings and applicable daily accounting before attempting warning output, including the first work baseline from a cached startup sample.

#### Scenario: Early refill after a lost write
- **WHEN** weekly remaining falls from 100 to 13, delivery fails, and a new period is confirmed at 98 then 99 without retrying the 13 reading
- **THEN** the daily total includes 87 prior points and two new points, with no refund for upward jitter

#### Scenario: Crash before scheduled reset
- **WHEN** a process exits during output at 20 remaining after starting at 35 and the next period reads 99
- **THEN** usage is 16 and the previous period's quota warning is retired

### Requirement: Retry and authorization isolation
The guard SHALL recompute eligible guidance against the current recipient, policy and windows. Failed output SHALL NOT acknowledge a warning, apply a grant or claim successful delivery.

#### Scenario: Concurrent cached retries
- **WHEN** an output times out and two recipients retry concurrently
- **THEN** each eligible recipient gets one successful warning for the crossing and usage is counted once

#### Scenario: Recovery after retry
- **WHEN** a cached retry successfully acknowledges a daily warning before the primary database is lost
- **THEN** recovery from the matching backup preserves the daily receipt and observed spend

#### Scenario: Failed confirmation output
- **WHEN** an otherwise valid grant confirmation fails during output
- **THEN** the reading survives, the prior allowance remains in effect and no new grant is active

#### Scenario: First callback fails
- **WHEN** the first warning cannot be written
- **THEN** read-only diagnostics retain the baseline and show degraded health without recording successful output
