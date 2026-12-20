# 0.8.6 accounting and delivery

## Regression

The 0.8.5 transaction wrote hook output before committing its reading. Against that source the synthetic 100% to 13% weekly decline followed by a rejected write showed zero points used instead of 87. A child exiting inside output and a timed-out writer each left zero instead of 15. All three cases failed before the change.

## Persistence contract

The advisory hook commits a successful fresh reading, daily accounting and recipient binding before attempting output. This also covers the first work baseline from a cached SessionStart reading. A cached call with unchanged accounting needs no extra commit. The hook reacquires the writer within its original time budget, reloads current state and checks the recipient binding again. That prevents an intervening hook's receipt or policy change from being overwritten.

The output transaction contains confirmation edits, warning history and acknowledgements. A failed write rolls it back. On a later eligible hook, the guard evaluates the latest windows and current policy again. It retries still-relevant guidance without adding an extra model turn. A weekly refill retires the old quota warning while preserving the day's prior spend. No raw prompt or delivery queue is stored. Synthetic tests retain their separate one-shot claim.

A recipient flag carries the obligation to back up a daily receipt across failed output and cached retry. Without it a successful retry followed by loss of the primary database repeated the daily alert. First observation failures leave readable accounting and degraded diagnostics. Failed authorization output cannot commit a grant.

## Limits

No hook can guarantee exactly-once model receipt. A process can die after the host receives output but before the receipt commits. A timed-out write may complete late. Missing readings, storage failures and crashes before the accounting commit remain possible. A mismatch between the recovery file and SQLite still requires reconciliation. No live state migration or hook trust changes are required for these offline tests.

## Local qualification · 2026-12-20

- Windows x64, Node 24.17.0. Full npm run qualify passed beta. 192 functional, 21 stress and 17 first-use passes. Two platform skips. Historical upgrade, reset recovery, packaging and rollback passed. With 5,000 retained sessions and a simulated 1.4 second read, all 48 contenders passed. The slowest took 2,073 ms of the 2,200 ms budget. Heavier loads may still time out.
- Linux x64, unprivileged network-disabled container. Portable alpha passed with 192 functional and 21 stress passes, two platform skips. Extracted Linux picker passed the isolated CLI rehearsal with Node 24.24.0 and Codex CLI 0.179.0. The CLI warned it could not create PATH aliases under temporary CODEX_HOME.
- Both runs passed all 28 registered checks, 2,048 generated histories, the simulated year, handoff stress and all nine mutation checks. Windows built Windows x64, macOS ARM64 and Linux x64 and ARM64 kits.
- No independent native Desktop qualification for 0.8.6. RC and stable remain blocked. No publication or live upgrade.
