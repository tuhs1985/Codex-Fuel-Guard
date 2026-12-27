# Proposal

## Why

The frozen 0.9.0 beta passed local checks but a single missing Desktop target blocks every release. Users need a reliable warning on their own platform, clearer upgrades and useful estimates without surrendering control of their allowance.

## What Changes

- **0.9.1** Diagnose real timeouts and split qualification reports by target.
- **0.9.2** Simplify installation, settings, upgrades and rollback.
- **0.9.3** Use deterministic simulation to qualify provisional daily accounting for sparse observations. Recover corroborated small weekly refills across midnight. Add locally approved multi-day waivers and temporary budget changes without pasted tokens. Preserve same-account reconciliation as a separate workstream and keep spending authority device-local.
- **0.9.4** Offer conservative estimates of time remaining at recent shared consumption rates.
- **0.9.5** Add optional external worker observation and checkpoint advice where supported.
- **1.0.0** Qualify each OS and architecture independently. Publish a support matrix and restrict stable assets to qualifying builds.

## Capabilities

### New Capabilities

- `target-promotion` governs release decisions and withdrawal per artifact.
- `monitoring-continuity` covers reliability, setup and recovery across versions.
- `cross-device-reconciliation` governs repeated private transfers and conflicting histories.
- `allowance-forecasting` governs evidence quality and advisory timing.
- `worker-observation` governs worker identity, usage and checkpoint delivery.

### Modified Capabilities

None in the archived spec set. This successor changes future promotion policy while preserving the [0.9.0 decision](../../../docs/validation-0.9.0.md) and outstanding evidence.

## Impact

Affects hook timing, local storage, settings, skills, packaging, test kits, qualification scripts and CI. Keep external Node 24, local-only operation and existing permissions. No live upgrade, trust change, publication or automatic enforcement is authorized by this plan.
