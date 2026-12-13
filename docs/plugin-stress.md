# Shared allowance stress battery

Run `npm run test:stress` from this checkout with Node 24. Run `node --test test/*.test.mjs test/stress/allowance.mjs` to include regressions. The stress suite creates temporary SQLite databases, supplies synthetic readings and clocks, and uses local Node processes. It needs no model calls, signed-in account, production data, hook installation or trust changes.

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
