# 0.8.1 private qualification record · 2026-12-19

**Local release candidate only. No independent desktop pass.** Keep the working 0.7.9 profile intact. The [0.8.0 matrix](beta-qualification.md) tracks the outstanding desktop checks. Use the matching private kit and its [blank evidence form](beta-evidence.md) on each independent machine. Ordinary builds need external Node.js 24 with SQLite. The [runtime prototype decision](runtime-0.7.11.md) is unchanged.

## Evidence boundaries

| Target | Actual checks | Unresolved |
|---|---|---|
| Windows x64 | Node 24.17.0, CLI 0.179.0-alpha.5.1. Isolated CLI registration, manual hooks, synthetic accounting and local terminal. A separate read-only check obtained the required quota fields from the signed-in Windows client. | Independent desktop install, automatic callbacks, GUI permissions, receipt, restart, update and removal |
| macOS Apple Silicon | Picker integrity, target guard, launcher and skill generation. macOS role in the synthetic exchange. | Actual Mac hardware, native Node and Codex paths, shell, upload, OS security, hooks, account fields and desktop behavior |
| Linux x64 | Offline non-root container, Node 24.24.0 and CLI 0.179.0. Isolated catalog, synthetic quota and terminal. | Native tester hardware, desktop client availability, actual sign-in and native behavior |
| Linux ARM64 | Picker integrity, target guard, launcher and skill generation | Confirm CPU first. No ARM execution, sign-in or desktop qualification |

The locally generated v2 GetAccountRateLimitsResponse schema allows accountId to be absent or null. One signed-in Windows account/rateLimits/read check passed the candidate parser with account evidence, an explicit Codex weekly bucket, a reset and a whole remaining percentage. Only booleans were printed. This establishes availability for that observation only. No live handoff or trust action was performed. Every device must supply its own evidence. If any check fails, keep the existing ledger and use the stricter independently verified balance.

## Accounting, failure and privacy checks

- The [handoff protocol](device-handoff.md) is manual and offline between devices. The local quota check still uses Codex. Nothing monitors other machines in real time.
- A synthetic Windows → Mac → Linux → Windows exchange adopted an 80% baseline at 74%, charged six points once with a 65% floor, then converged on eight used at 72%. A confirming return to the Mac accounted for the final observations. No cross-device grant, waiver or preferences were copied. This was a role simulation using separate data directories.
- The audit exposed a floor calculation that followed extra declines after the budget was spent. At 62%, the 80% baseline and 15-point budget now keep the 65% floor. Earlier-period consumption survives reset. Expiry, waiver and numeric grant checks cover the same calculation. A changed base policy marks earlier reconciliation provisional. Preview validity ends at the earlier of five minutes, local midnight or reset.
- Legacy code from 18aba83 wrote an isolated 0.7.9 pair with a weekly reset. The packaged candidate kept settings, grant and usage, rejected transfer with missing period history and allowed a complete new day. Paired rollback restored eight spent, independently reconciled two intervening points, and verified the next decline on re-upgrade. Preserve both files and all intervening usage on an actual rollback.
- On both tested systems a deterministic simulation exercised 160 accounting cases with one through eight periods, all 960 source orders and 5,760 previews including repeated evidence and upward jitter. The additional short periods are adversarial inputs. They do not represent an observed quota schedule.
- Twelve simultaneous processes raced a single preview. One saved it, eleven rejected the replay. Forced exit before recovery replacement kept the old balance. Exit after replacement and before SQLite commit produced a visible conflict and withheld the balance. A missing reply after commit was recognized without a second charge. Simulated SQL and rename failures left the previous pair intact. No power-loss or filesystem durability guarantee is inferred.
- Preview mismatch, stale consent, concurrent local spending, conflicting resets, wrong identities, provisional export, extra fields, malformed records, oversized input, midnight and DST transitions were tested. Local read-only export and preview retained the original file hashes. The support report excludes reconciliation evidence and the build rejects embedded transfer codes or confirmations.
- A Windows terminal test exposed input echo during preview. The revised private prompt hid a synthetic 491-character line, restored the terminal and handled Ctrl+C on Windows and in a Linux container. The source intentionally prints its export. Treat terminal logs, screen sharing, clipboard history and pipes as sensitive.

## Test runs and reproduction

1. Run `node --test test/*.test.mjs test/stress/*.mjs` on Windows and in an unprivileged Linux environment with Node 24. Both passed 181 of 183 tests, with two opposite-platform skips and zero failures each. The fixture with 5,000 retained sessions, 48 competing processes and a delayed quota read had zero failures. The slowest handler took 2,099 ms on Windows and 1,566 ms in Linux. Three additional Windows repetitions reached 2,077, 2,122 and 2,114 ms. The 2,200 ms internal deadline leaves little margin under this load. No native timing guarantee is implied.
2. Run `node scripts/stress-handoff.mjs` separately on both systems. The seeded cases and real process interruption tests above passed twice on each platform. Run `node scripts/probe-device-upgrade.mjs` from a Git checkout with 18aba83 for the old accounting rehearsal.
3. On Windows run `node scripts/package-all.mjs` twice. All five ZIPs were byte-identical, with matching extracted member hashes and four unchanged kits. Independently checked target guards, three advisory callbacks, four skills, plugin identity and source. Windows picker has 25 entries, Unix pickers 26 including launch.sh and the separate Windows catalog 34. Each private kit holds a picker, checksum, START-HERE.md, EVIDENCE.md and PRIVATE-HANDOFF.md. Use the picker alone for the desktop upload.
4. Run `node scripts/probe-plugin.mjs --clean --advisories --package dist/fuel-guard-0.8.1-windows.zip` and follow the [first-use procedure](first-use.md). Clean Windows CLI registration and all 17 Windows first-use cases passed, including denied writes, separate profiles, previous release switch, settings, removal and a retained data pair. The registered handlers remained untrusted. Tests invoked them manually. A private Windows terminal rehearsal of the packaged command recognized a replay without echoing the synthetic input.
5. For the Linux test, extract the x64 picker, mount the inputs read-only and run `node scripts/first-use-unix.mjs /absolute/extracted-picker /absolute/codex` in a non-root offline container. CLI registration, restricted reads, setup, manual callbacks, synthetic warning, recovery and removal passed. CLI warnings about PATH aliases for the temporary home were expected. The three warm-cache manual commands took 52, 53 and 58 ms. On both systems a temporary test preload substituted quota responses for the packaged handoff commands. These tests exercised standard input and the installed command code, without using real balances, model turns or independent machines.

## Final local artifacts

| File under dist | SHA-256 |
|---|---|
| fuel-guard-0.8.1-picker.zip | `ef8115589fc4454c256a4708b6aa18cde17904d15639b7b0269ce30b55de5648` |
| fuel-guard-0.8.1-macos-arm64-picker.zip | `63b26a357a10d4e44b46737ebb91f5683cfaabdd66cc57f19e686e800265f4ed` |
| fuel-guard-0.8.1-linux-x64-picker.zip | `a7d57b4195d4805d8f0c9254af67f3984a317e563f4cdabb42ee910d777f6d94` |
| fuel-guard-0.8.1-linux-arm64-picker.zip | `f1209f1a60c835ecc5ad6b27a0a684a8ac0a5240d08926c23d2532541c0fc23a` |
| fuel-guard-0.8.1-windows.zip | `e2f62c761fea27f7d714c10b58cba250c2ad18084dd2681f0aee149f563f739d` |

Keep the local packages private. An adjacent checksum alone cannot establish publisher identity. No package was submitted. Native ordinary and persistent receipt, actual extension requests, decisions, unattended desktop startup and a real multi-device handoff still require independent evidence. Use [the checklist](beta-checklist.md) on a separate test setup. Do not displace a working installation.
