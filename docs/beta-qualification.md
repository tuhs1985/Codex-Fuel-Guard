# Private qualification matrix

**0.8.0 · 2026-12-19 · local candidates only.** No desktop target is qualified. A successful CLI check cannot establish that a desktop app imports a picker, routes trusted hooks, exposes skills in a particular chat or delivers a warning to a model.

## Desktop gates

| Target | Native desktop | Isolated CLI | Simulation and packaging |
|---|---|---|---|
| Windows x64 | Blocked on independent tester. Existing 0.7.9 installation excluded. | Passed with CLI 0.179.0-alpha.5.1 and Node 24.17.0 | Passed registered commands, picker layout, two projects, restart, upgrade, rollback and removal |
| Apple Silicon | Blocked on independent GUI launch, compatible Node, command paths, OS policy and upload | Untested | macOS ARM64 picker built and inspected. Wrong-host launch rejected. No Mac execution |
| Linux x64 | Untested. Confirm actual tester CPU, native app and archive support first | Passed in offline unprivileged Linux x64 container with CLI 0.179.0 and Node 24.24.0 | Passed restricted use, kit, manual callbacks and removal. No desktop inference |
| Linux ARM64 | Untested. Same client and CPU questions | Untested | ARM64 picker built and inspected. Wrong-host launch rejected. No ARM host |

All four native columns below await independent evidence. Record each step in a separate copy of [the tester form](beta-evidence.md) for each build, including failed steps.

| Desktop check | Windows | Mac | Linux x64 | Linux ARM64 |
|---|---|---|---|---|
| First import and installation | Blocked | Blocked | Untested | Untested |
| Review, trust and automatic SessionStart | Untested | Untested | Untested | Untested |
| UserPromptSubmit and PostToolUse | Untested | Untested | Untested | Untested |
| Configure, Doctor, Override, Status | Untested | Untested | Untested | Untested |
| Preference save and permission prompts | Untested | Untested | Untested | Untested |
| Second project and app restart | Untested | Untested | Untested | Untested |
| Ordinary and persistent receipt, decision | Untested | Untested | Untested | Untested |
| Upgrade, single source and paired rollback | Untested | Untested | Untested | Untested |
| Removal, data recovery and plugin isolation | Untested | Untested | Untested | Untested |

Test Windows first, then Apple Silicon, then a confirmed Linux target. Use one device at a time and avoid granting duplicate daily budgets. Keep runtime prototypes excluded under the [runtime decision](runtime-0.7.11.md). Do not install a second copy on a working profile.

## What actually ran

- Built all five ZIPs twice with `node scripts/package-all.mjs`. Compared extracted members, picker digests, accompanying checksums and the corresponding START-HERE files. Use only the matched directory under `dist/private-0.8.0`. Keep the digest from a trusted channel. The kit builder refuses unrelated files, altered notes and checksum mismatch.
- On Windows and Linux x64 the regression and stress suites each passed 163 tests with two opposite-platform skips. The 5,000-recipient, 48-contender slow refresh test recorded zero failed deliveries with maxima of 2,119 ms on Windows and 1,588 ms on Linux. These are individual synthetic runs, not a deadline guarantee.
- All 16 [Windows first-use tests](first-use.md) passed. The clean package probe verified registration without changing trust. Tests used real CLI registry operations, mocked quota and manually invoked handlers. Separate Windows picker fixtures used a clean simulated cache and the existing-source template, saved preferences and confirmed a single targeted gap output. The upgrade fixture used 0.7.13 and a paired backup.
- The Linux harness used an extracted picker and an isolated local catalog. The three manual handler calls took 56, 89 and 57 ms in one warm-cache run. Temporary-home CLI PATH alias warnings were expected. Restricted read, negative write canary, prompt save and recovery succeeded on both hosts.
- After CLI removal, a fresh app-server found no matching callback or enabled skill in either Windows test project or the Linux project. The cache entry was absent. Byte checks on SQLite and the recovery copy showed no loss. Windows also reread saved settings and protected unrelated instructions. No claim is made about automatic desktop removal.
- Real elapsed time was unnecessary for the silent interval. The 24-hour fixture verified stale coverage, zero intermediate reads, a single 5% recommendation at 4% and no duplicate. The kit uses an isolated two-minute simulation at one real tool boundary with default thresholds. Both leave runtime mode unknown. Output was written, recipient action and receipt remain unverified. No extension request, user decision, model turn or automatic trust was manufactured.

## Rehearsal

Build from a Windows checkout. Keep the prior tested catalog for rollback. Run the commands in the README and [first-use guide](first-use.md). For Linux, run `node scripts/first-use-unix.mjs /absolute/extracted-picker /absolute/codex` in a disposable, non-root environment with the expected CLI location. Never substitute personal data, credentials, private ledger records or a live plugin directory. Use the [checklist](beta-checklist.md) for native testing. The generated kit adds target-specific prerequisites, digest and verification command.
