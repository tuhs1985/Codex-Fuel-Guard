# 0.8.7 reliability qualification

December 20, 2026. Local beta candidate based on 7516e4c. The active Desktop installation remained 0.8.4. No native 0.8.7 evidence, publication or live upgrade.

## Coverage

- Windows x64 Node 24.17.0 passed 200 functional, 21 stress and 17 isolated first-use tests with two platform skips. The installed fixture verified the packaged version, aggregate counters, explicit diagnostics activation and clearing. The 48-contender test retained 5,000 sessions and used a simulated 1,400 ms refresh. It reported zero failures, p95 2,081 ms and maximum 2,087 ms. This is one observation above the future 1,980 ms goal. It does not replace the matched performance study.
- Linux x64 Node 24.24.0 in an offline unprivileged container passed 200 functional and 21 stress tests with two platform skips. The extracted picker passed the isolated Codex CLI 0.179.0 rehearsal. Temporary CODEX_HOME prevented PATH alias creation. All three handlers executed.
- Both runs passed 35 registered checks, 11 isolated mutations, generated histories, simulated year and device handoff stress. Historical Windows upgrade, early reset, rollback and all four platform picker checksum checks passed.
- A separate disposable Windows rehearsal used a fake app-server transport with a stalled quota RPC between good reads. The real timer rejected the call at 1,706 ms. Opted-in diagnostics identified the quota stage, recorded one recovery and emitted no transient notices. This does not diagnose the earlier live timeout.

## Interpretation

Counters measure hook refreshes. Missing metrics during a kill or storage failure cannot be reconstructed. A separate best-effort SQLite file isolates metrics writes from the accounting lock. No historical events from 0.8.4 were imported. Diagnostic history is local, explicitly enabled, capped at 100 and expires after one hour. See [diagnostics](diagnostics.md).

RC and stable remain blocked. The [field gate](qualification.md) needs reviewed native evidence per frozen picker with at least 100 refreshes over two active local days, 99 percent success, zero missed refresh writes and no continuing outage. These are provisional acceptance criteria. No synthetic run satisfies this gate.
