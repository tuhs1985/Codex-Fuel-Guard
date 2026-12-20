# Proposal
## Why
Installing Fuel Guard still depends on external Node 24 and platform-specific setup. The 0.8.6 stress run left 127 ms of headroom in the slowest hook, and automated tests cannot verify Desktop receipt.

## What Changes
- 0.8.7 adds local daily reliability counters, quiet transient recovery, opt-in diagnostics and an independent field reliability gate.
- 0.8.8 also evaluates a maintained runtime per target and keeps a working external option.
- 0.8.8 simplifies first use, upgrades and recovery for ordinary users.
- 0.8.9 measures and improves contention and adds opt-in, privacy-safe evidence collection.
- 0.9.0 freezes candidate artifacts and evaluates independent Desktop evidence against exact hashes.

## Capabilities
### New Capabilities
- desktop-readiness defines runtime selection, guided setup, performance and evidence requirements.

### Modified Capabilities
None in the archived spec set. Existing cross-platform and regression changes retain their open gates.

## Impact
Planned changes affect packaging, launcher checks, skills, hook persistence, diagnostics, CI and private test kits. Preserve the advisory policy, local calendar, explicit overrides, profile isolation and 0.8.6 accounting guarantees. Publication and live installation require separate user instructions.
