# Shared allowance stress battery

Run `npm run test:stress` from this checkout with Node 24. Run `node --test test/*.test.mjs test/stress/*.mjs` to include regressions. The stress suite creates temporary SQLite databases, supplies synthetic readings and clocks, and uses local Node processes. It needs no model calls, signed-in account, production data, hook installation or trust changes.

## 0.3.3 live cutover, December 13

On Windows with Codex CLI 0.167.0-alpha.3.2, all three plugin hooks were trusted and enabled across two checked directories. An automatic prompt event and tool events were recorded. A targeted synthetic 21% to 20% warning reached the intended chat before and after daemon retirement. Both receipt hashes matched. Weekly readings agreed and the shared baseline, spending and floor survived migration. Only the three plugin handlers remained, with no old process, listener or startup entry. A reboot was not tested for this release.

The test totals below include the retired daemon suites at the time of testing. All 99 retained tests passed in the release tree. The isolated advisory package probe passed, and all seven runtime modules matched the installed files byte for byte.

## 0.3.3 pre-release checks, December 13

119 tests passed, including eleven dedicated outage and recovery cases. Both packaged PowerShell probes passed in isolated profiles. Manual invocation verified the advisory failure, ledger requirement and recovery sequence, silent shadow handling and targeted synthetic delivery. The isolated handlers were untrusted. Automatic 0.3.3 execution, actual runtime delivery and reboot remain live acceptance steps.

Repeated runs initially exposed a lock timeout under the 48-writer load. The candidate checkpoints accounting changes independently of receipt-only writes and yields without an extra timer sleep in the final 180 ms of lock contention. This can use additional CPU briefly under extreme contention. Five consecutive bursts and the full run delivered 288 of 288 expected notices with a worst process time of 2,097 ms. The hook budget remains 2,200 ms inside Node. PowerShell startup and real provider latency remain separate risks.

A temporary SQLite backup of 0.3.0 migrated 26 recipients. With simulated matching account readings, migration and subsequent primary loss preserved baseline 69, consumption 7, available 8 and floor 54. A different account received no verified balance. Tests also cover missing identity, a revoked grant, invalid backup data, damaged SQLite, conflicting copies, total loss, retry after failed delivery, concurrent deduplication and the local date change. See [upgrade and recovery](plugin-allowance.md).

## 0.3.2 branch results, December 13

The expanded suite passed 108 tests, comprising 87 normal checks and 21 stress and fault cases. Both isolated PowerShell package probes passed. The live profile remained on 0.3.0.

The previous branch timed out 14 of 48 competing writers with 5,000 retained sessions and one simulated 1,400 ms refresh. With separate recipient rows, cached calendar formatters, bulk migration and shorter lock handoffs, three repeated bursts plus the combined run delivered all 192 expected warnings. The combined run measured 2,105 ms p95 and 2,151 ms maximum. Burst times include local Node process launch. They exclude PowerShell startup and real provider delays. This is a measured operating point, not a guaranteed limit.

The fault suite checks premature and missing reset IDs, valid data after reset noise, cache expiry during a weekly rollover, future samples after clock rollback, partial account changes, separate shadow and live receipts, output stalls, invalid spending counters, overlapping grants and migration failure. A stalled output releases the transaction and allows retry. A write already in progress can still finish late, so duplicate output is possible after a timeout or process loss. When a known account changes during the day the budget stays unknown. Identity changes without provider identifiers cannot be established.

## Storage upgrade and rollback

Before deploying, pause preview activity and make a consistent SQLite backup using the SQLite backup API. Keep the prior package and a record of the current daily usage and grants. The first successful hook migrates embedded session records to the recipients table in the same transaction as the new observation. A rollback during migration leaves the embedded map available for retry. Shared quota and daily state stay in the cache row. Do not run different versions against the same data directory concurrently.

For downgrade, pause hooks, preserve the newer database separately and restore the pre-upgrade backup alongside the old package. Older versions cannot read the new recipient table. Reconcile the current day's actual spending and confirmed grants before relying on the restored ledger. Never use an older snapshot to recover allowance.

## Checks and acceptance criteria

- Replay 10,080 one-minute samples across seven days, 32 recipients, upward jitter and a weekly reset. Compare against independent daily low-water accounting and notice stages for every sample.
- Launch four bursts of 24 processes across 12 identities. Check 5, 2 and 0 points left, duplicate suppression, one refresh per burst, repeated override idempotence and isolation.
- Terminate a writer mid-refresh. Reopen and confirm the pre-crash baseline survives.
- Hold a database reader across warning delivery. Require one output over two calls. Hold a reader during journal conversion and require bounded failure before output, then recovery with existing grants intact.
- Seed 1,000 retained sessions. Fire 32 processes with 16 distinct recipients and require one refresh and 16 warnings. Both burst tests enforce a three-second wall-clock target including Node launch. The synthetic refresh takes 350 ms.
- Test six zones on six dates around clock changes and verify local day boundaries. Exercise a cache spanning midnight with thread and shared overrides.
- Cross both quota windows, a fractional credit boundary and the daily limit together. Require one combined output and no repeat after reopening the database.

## Windows evidence, 2026-12-13

The live App listed all three 0.3.0 handlers enabled and trusted. This chat generated a matching UserPromptSubmit and subsequent PostToolUse records in advisory mode. Six threads active after reconciliation matched three directories in the original guard. The plugin, ledger and independent Windows guard agreed on 69% starting, 63% remaining, 6 shared points used, 9 left and a 54% floor. No live threshold crossing was required.

An isolated copy of the six installed modules passed 7/9 stress cases. A 150 ms reader caused a warning to be emitted twice because the acknowledgement commit failed. A busy rollback journal also produced an immediate SQLite error instead of bounded recovery. These are controlled reproductions. Frequency in the live profile is unknown.

Branch 0.3.1 uses SQLite write-ahead logging and stages state before writing output. Conversion happens during normal lock acquisition and respects the remaining hook budget. Keep the database on local storage and use SQLite-aware backups that include outstanding WAL transactions. No live database conversion was performed.

The branch passed 87 regression and 9 stress tests. The week replay produced 649 expected simulated recipient notices. In the combined run the slowest 24-process burst participant took 1,137 ms. With 1,000 retained sessions the 32-process burst reached 931 ms at p95 and 1,041 ms maximum. The isolated installed-package PowerShell probe also passed all three handler paths. Timings are observations on this host. The bursts exclude PowerShell startup, provider delays and model inference. Process death after stdout succeeds but before commit can still cause a retry. Neither a successful commit nor these tests prove a model read every warning.
