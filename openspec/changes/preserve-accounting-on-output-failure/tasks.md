# Tasks
## 1. Accounting fix delivered in 07bcc63
- [x] 1.1 Reproduce lost quota on output failure, timeout and child exit with synthetic readings.
- [x] 1.2 Commit accepted accounting before advice, reload under the original deadline and keep grant edits and acknowledgements conditional on output.
- [x] 1.3 Preserve daily receipts through cached retry and primary loss, and report degraded first-output failure.

## 2. Regression evidence
- [x] 2.1 Retain early and scheduled reset, concurrent retry, recovery and failed grant cases in test/fault-replay.test.mjs, test/sandbox.test.mjs and scripts/incidents.json.
- [x] 2.2 Verify both targeted mutations and record the Windows beta, Linux portable and isolated CLI results in [validation](../../../docs/validation-0.8.6.md).

Independent Desktop qualification remains under [release gate 2.3](../qualify-release-regressions/tasks.md).
