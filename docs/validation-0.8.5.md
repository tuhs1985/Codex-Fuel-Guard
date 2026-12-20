# 0.8.5 qualification record

December 20, 2026. Local working tree, no change to installed 0.8.4. No native Desktop acceptance inferred from this run.

## Portable evidence

Linux x64, Node 24 container, no network, unprivileged, read-only input mounts and disposable working copy. 187 functional passes, two Windows-only skips, 21 stress passes, 22 named regression checks, seven of seven assertion-detected mutations and handoff stress passed. The first quota-only test put a mock executable under the project root. Discovery rejected it. The corrected fixture uses separate project and installation directories.

The histories suite exercises 65,536 generated steps and an additional year of simulated dates in America/New_York with serialized restarts. This tests state transitions, not a year of wall-clock process uptime. The early reset fixture is a synthetic reconstruction. The existing redacted client snapshot is from CLI 0.153.4.

## Failure boundary

A deliberately rejected output callback rolled back its SQLite transaction, including that callback's quota sample. Repeating the sample successfully restored the expected 87 points of observed decline and the subsequent confirmed refill preserved carry. A successful retry is not guaranteed in Desktop. A reset before the next callback could hide that uncommitted decline. Assess persisting observations independently of warning delivery before stable promotion. No production transaction semantics changed in this milestone.

## Outstanding evidence

GitHub-hosted runners, native Desktop installation, human review of hook trust, observed delivery, restart and removal on each target remain independent checks. Keep RC and stable blocked. No evidence from an earlier version transfers to these archive hashes.
## Windows evidence

Windows x64, Node 24.17.0, full npm run qualify. Beta passed with 187 functional passes, two Unix-only skips, 21 stress passes, 17 isolated first-use passes and 22 incident checks. All seven isolated mutations produced assertion failures. Packaging, checksum verification, historical device upgrade, rollback, reset recovery, 960 merge orders, 5,760 previews and 12-process handoff contention passed. The run used the working tree based on 140e6b0. No release was published.
