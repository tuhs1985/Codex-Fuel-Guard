# Proposal
## Why
Fault testing in 0.8.5 showed that failed warning output could discard the last observed weekly low before a reset. This retrospective records the implemented 0.8.6 fix at commit 07bcc63.

## What Changes
- Persist accepted quota readings and the daily ledger before advisory output.
- Recheck recipient state before sending. Keep confirmation edits and acknowledgements conditional on successful output.
- Preserve the daily receipt when a cached retry succeeds before primary storage loss.

## Capabilities
### New Capabilities
- durable-quota-accounting covers recovery and retry semantics across hook failures.

### Modified Capabilities
None in the archived spec set.

## Impact
The plugin, recovery copy, diagnostics and regression suite changed. No daemon, extra model call or live installation change. See [validation](../../../docs/validation-0.8.6.md).
