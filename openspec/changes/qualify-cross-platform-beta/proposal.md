# Proposal

## Why

Fuel Guard 0.7.9 runs on Windows with a standard Node 24 installation. A tester moving among Apple Silicon, Windows and Linux needs a predictable setup and an honest account of what each device can observe.

## What Changes

- **0.7.10** Separate OS launchers and discovery from the shared JavaScript core. Exercise restricted profiles with no personal instructions, prior approvals or writable plugin data from the sandbox.
- **0.7.11** Qualify runtime choices per target. Prefer a supported host runtime, evaluate private runtime bundles, and retain an explicit external Node fallback.
- **0.7.12** Provide guided setup, confirmed temporary overrides, a targeted delivery check and an opt-in report safe to share.
- **0.7.13** Honor existing spending authority and support time-limited daily waivers without losing consumption or requesting duplicate approval.
- **0.8.0** Run a private beta on independent Windows, Apple Silicon and Linux machines. Gate each support claim separately, including persistence behavior.
- **0.8.1** Reconcile shared allowance manually across devices without transferring secrets or creating a second daily budget.

## Capabilities

### New Capabilities

- `platform-runtime` covers platform selection, safe execution and runtime distribution.
- `guided-onboarding` covers restricted setup, consent, verification and private diagnostics.
- `desktop-qualification` covers native beta acceptance and rollback evidence.
- `device-accounting` covers opt-in, conservative cross-device reconciliation.

### Modified Capabilities

None. The main spec inventory is empty. Preserve the pending plugin-distribution and persistent-mode-monitoring contracts in prepare-public-distribution.

## Impact

Changes will affect build and audit scripts, launchers, discovery, skills, diagnostics, confirmations, accounting, recovery and tests. Existing Windows installations retain their plugin identity, thresholds and ledger. No auto-upgrade, public release, centralized service, credential export or background inference is proposed. This change starts from 18aba83. Planning leaves the installed 0.7.9 and its trust decisions intact.
