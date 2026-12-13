# Proposal

## Why

Fuel Guard 0.3.3 relies on local build paths and trusted hooks. Before offering it for free, users need a repeatable install and evidence of when a warning can actually reach a long-running GPT-6.3 Astra task in Persistent Mode.

## What Changes

- Prepare a Windows desktop v0.7.0 alpha. Test direct archive import first and document a verified fallback if the UI cannot install complete plugins with hooks.
- Make daily limits opt-in for new profiles. Preserve existing daily spending, permissions and limits on upgrade.
- Qualify Persistent Mode separately from ordinary sessions. Measure silent intervals, missed thresholds and receipt timing. Keep guidance advisory and describe supported native controls independently.
- Prepare review materials for community distribution without submitting or publishing.

## Capabilities

### New Capabilities

- `plugin-distribution` covers portable setup, configuration and safe upgrades.
- `persistent-mode-monitoring` covers long-run monitoring, evidence and degraded operation.

### Modified Capabilities

None. This is the first OpenSpec change in this checkout.

## Impact

Future work affects package generation, hook diagnostics, local allowance policy, skills, documentation and isolated test fixtures. Keep the installed 0.3.3 profile and existing spending authorizations unchanged. No new service or monitoring turns.
