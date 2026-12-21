# 0.9.1 qualification

## Reproductions

Hosted qualification runs below use disposable synthetic data. Read failures in the context of the exact test revision. Assertions and deadlines were retained. No installed hooks or live spending were used for the workload.

- [Original master](https://github.com/tuhs1985/Codex-Fuel-Guard/actions/runs/50722224877) retained counts only. [Diagnostic reproduction](https://github.com/tuhs1985/Codex-Fuel-Guard/actions/runs/50723020487) showed a Windows 3,000 ms spawn-to-exit overrun after all recipients were served. macOS failed three assertions. A fixture falsely treated every fixed CLI location as present, a canonical executable path was checked against an aliased project directory, and Node resolved parent aliases before ESM entry comparison. Test fixed precedence separately from executable and symlink checks. Preserve the original profile identity when launching through an aliased directory.
- [Mac functional recovery](https://github.com/tuhs1985/Codex-Fuel-Guard/actions/runs/50723362379) passed all functional checks. The 48-process test remained intermittent. [Ubuntu timing miss](https://github.com/tuhs1985/Codex-Fuel-Guard/actions/runs/50723762007) occurred at the shared stalled-reader deadline check. Serialize independent test files, retain concurrent children and avoid starting the test framework in each child.
- [Mac slow read](https://github.com/tuhs1985/Codex-Fuel-Guard/actions/runs/50724105212) timed out after 1,117 ms with no deliveries. [Follow-up](https://github.com/tuhs1985/Codex-Fuel-Guard/actions/runs/50724340096) completed the read but recorded one lock timeout. Begin I/O before migrating old recipients under the same transaction, avoid parsing 5,000 records in JS, bound lock retries and reuse the calendar formatter. [All runners passed](https://github.com/tuhs1985/Codex-Fuel-Guard/actions/runs/50724556631) before final Windows tuning. These observations cannot identify the original runner's exact failure from counts alone.

- [Another Mac burst](https://github.com/tuhs1985/Codex-Fuel-Guard/actions/runs/50724850665) had two lock timeouts. Reduce calendar initialization cost on each invocation. Use process-local date components for the active zone and ICU for foreign zones and system zone detection. Verify parity across a year, including DST and non-whole-hour offsets. The stress fixture sets an explicit UTC zone. Timing may differ with the native Desktop environment.

## Windows timing

[Measurements](benchmark-0.9.1.json) use Node 24.17.0 on the same Windows host, with one warm-up (row zero) and ten serial measured runs per build per workload. Each launches 48 independent processes with 5,000 retained sessions. Cached runs seed a current reading before launching workers. Arrays give p50, p95 and max in milliseconds. The table reports the lower median of each run percentile and worst wall time, including process startup and exit. Timing probes in the disposable source copies overlap.

| Burst | 0.9.0 p50 / p95 / max | 0.9.1 p50 / p95 / max | Reads per measured series | Single deliveries per series |
| --- | --- | --- | --- | --- |
| 1,400 ms reader | 1813 / 2110 / 2153 | 1790 / 2084 / 2149 | 10 | 480 |
| Cold | 265 / 672 / 786 | 259 / 600 / 740 | 10 | 480 |
| Cached | 248 / 547 / 713 | 243 / 545 / 652 | 0 | 480 |

Zero 2,200 ms internal or 3,000 ms outer misses in either final series. The 1,980 ms wall p95 goal remains unmet. Cached p95 differed by only 2 ms. An intermediate Windows run without calendar warm-up regressed cached p95 to 753 ms. After restoring Windows warm-up, one intermediate cached burst had an unclassified error and only 47 deliveries. Preserve that row separately. The harness now fails incomplete runs. A separate deterministic regression verifies retry of extended SQLite BUSY during WAL recovery. The earlier unclassified failure cannot be attributed to that code with certainty.

## Decision

[Hosted run on 87d12f6](https://github.com/tuhs1985/Codex-Fuel-Guard/actions/runs/50725174090) passed on Windows, macOS and Ubuntu. Windows recorded p95 2,644 ms and max 2,729 ms. Mac recorded p95 1,629 ms and max 1,680 ms. Both recorded 48 single deliveries and no quota or lock timeouts. The [intermediate error row](benchmark-0.9.1-intermediate.json) remains a regression risk. Hosted wall times vary with scheduler and startup load. A green run cannot guarantee zero future misses.

[Clean Windows report and four-target matrix](qualification-0.9.1.json) from npm run qualify -- --require=alpha includes the full Windows suite and all four packages. 209 functional passes, two OS skips, 41 tracked incidents, 21 stress tests, handoff, 11/11 mutation detections, 19 first-use tests, upgrade and reset passed. The Windows picker row meets automated beta. The other three rows remain experimental pending complete target-specific fixtures. Overall beta is false by design. Independent native Desktop evidence and release approval remain outstanding. Nothing was published or installed.

The runner reports a local version and date partition, with prior aggregate days retained and diagnostic consent reset on build changes. Use a separate clean measurement profile per exact artifact. A version alone cannot identify a repacked ZIP. Previous undated missed writes cannot reliably be attributed retroactively. Keep detailed timings private and opt-in.

## PR #4 Windows writer follow-up

The measurements and artifact hashes above predate the writer fix. [PR qualification on ba67db6](https://github.com/tuhs1985/Codex-Fuel-Guard/actions/runs/50726179097) first missed the 3,000 ms ceiling by 17 ms. The next attempt missed the shared lock and quota deadline test. On the third attempt 16 of 48 hooks timed out acquiring the writer, and the stalled-output test timed out reacquiring the writer. The runner logs do not establish the cause of each delay.

On Windows with four logical processors available to the fixture, cached transactions often held the writer for 3–4 ms but started roughly 16 ms apart. An isolated 120 ms lock test counted 7,796 acquisition attempts under the old near-deadline spin loop. A first experiment waking all waiters repeatedly still lost three of 48 deliveries in one run.

Contended Windows hooks now listen temporarily for changes to `shadow.sqlite-wal` in the plugin data directory. A change permits one earlier retry. The hook closes the watcher and staggers rearming across processes. Missed events, denied watches, rollbacks and watcher errors fall back to bounded timer retries. Only a successful SQLite transaction grants access. Both acquisition phases share the original deadline. The 2,200 ms hook budget, 1,700 ms quota cap, durable accounting before output, receipt rules and 3,000 ms process ceiling remain in place.

To repeat on Windows, run `node --test test/plugin.test.mjs` and `node --test --test-name-pattern "5,000 retained" test/stress/allowance.mjs`. Eight consecutive runs of the latter with four logical processors (affinity mask 85 on the test host) delivered 384/384 synthetic warnings with one read per burst, no lock or quota timeouts and a worst wall time of 1,991 ms. The fixture uses 5,000 retained sessions and a 1,400 ms simulated read. These are local results. Slow storage, scheduling stalls or a writer held beyond the deadline can still prevent delivery.

### Recovery copy under contention

At `70dd563` the [PR checks](https://github.com/tuhs1985/Codex-Fuel-Guard/actions/runs/50728582119) passed, while the [branch run](https://github.com/tuhs1985/Codex-Fuel-Guard/actions/runs/50728579815) failed the 24-process Windows fixture. Its redacted log did not identify the error. Ordinary Windows reproduced intermittent `EPERM` replacing the daily recovery copy in the 32- and 48-process fixtures. Two observed failures cleared within a millisecond in an instrumented copy. The process holding the file was not identified.

Windows now retries only an atomic rename denied with `EPERM` or `EBUSY`, at most twice with short waits within the hook deadline. The same flushed temporary file and writer transaction stay in use. A lasting denial fails the transaction and preserves the prior recovery file. A failure after output can still leave uncertain delivery. Tests cover both durable phases, permanent denial, unrelated errors and expired deadlines. Six consecutive ordinary Windows runs of the 24-, 32- and 48-process fixtures passed after the retry change. The largest burst delivered 288/288 warnings across those runs, with a maximum wall time of 1,883 ms.
