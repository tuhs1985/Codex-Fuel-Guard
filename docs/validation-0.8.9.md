# 0.8.9 · Local trials, December 20, 2026

Run node scripts/benchmark.mjs baseline then node scripts/benchmark.mjs candidate serially on the same storage on Windows x64 with Node 24.17.0. The baseline extracts 07bcc63. Both use the same stress fixture and instrument disposable copies only. One warm-up (row zero) and ten measured runs per build, 5,000 retained sessions, 48 separate processes per run and a 1,400 ms mock read. [Run data](benchmark-0.8.9.json) arrays contain nearest-rank p50, p95 and maximum in ms. The table uses the lower median of the ten run percentiles and the worst individual time.

| Build | Wall p50 | Wall p95 | Wall max | Internal p95 | Internal max | Lock p95 |
|---|---:|---:|---:|---:|---:|---:|
| 0.8.6 | 1829 | 2142 | 2230 | 1985.61 | 2003.03 | 1944.51 |
| 0.8.9 | 1819 | 2112 | 2181 | 1983.84 | 1998.73 | 1948.20 |

Wall includes process startup and exit. Internal wraps observe. Lock includes acquisition retries, read includes the synthetic stall, SQL covers selected database/statement calls except BEGIN and PRAGMA, recovery wraps checkpoint work including its SQL callback, output wraps delivery, other is internal less lock, read, recovery and output. These diagnostic measurements overlap. Each burst made one refresh and delivered exactly once per recipient (480/480 per build). No failed callbacks, 2,200 ms internal misses or 3,000 ms outer misses.

**The 1,980 ms margin goal is unmet.** All ten wall p95s missed on both builds. Seven baseline and nine candidate internal p95s missed. Reader serialization dominates, with startup and commit delays adding tail latency. Staggered asynchronous retries remove synchronous SQLite sleeps but do not clearly reduce lock wait. No causal speedup claim. Keep both durable phases, revalidation and existing budgets. Repeat before changing thresholds.

The Windows beta suite passed 204 functional tests (two platform skips), 21 stress, 11/11 mutations, handoff, packaging, upgrade, reset and 19 first-use cases. Cold and cached waves, stalled delivery, exit mid-refresh, competing grants, resets and recovery run offline. [Private observations](private-evidence.md) have separate consent, schema, redaction, replay and conflict tests. No independent Desktop results inferred.
Offline Linux x64 portable alpha passed the same functional, stress, mutation and handoff counts. Extracted Linux x64 picker passed CLI rehearsal, with temporary-directory alias warnings.
