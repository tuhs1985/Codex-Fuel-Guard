# Fuel Guard release qualification

Run from a clean source checkout with Node 24. Use one invocation at a time. The runner never installs a live plugin or changes hook trust. Use disposable profiles only.

## Universal candidate

Run `npm run qualify -- --variant=universal --require=alpha` on Windows. Include the historical Windows 0.9.0 and 0.9.1 picker ZIPs, the universal 0.9.2 picker ZIP and their .sha256 sidecars in dist alongside the older rollback fixtures. The upgrade exercise switches the same disposable profile to the universal build and back after additional usage. Run `node scripts/probe-universal.mjs <absolute-codex-executable>` separately to check native command selection, untrusted registration and skills in an empty profile.

The universal picker shares a digest across four independent platform rows. Keep native picker and universal evidence separate. Only packaging is credited automatically for the universal rows. Require Desktop evidence on each target for warning delivery, restart and live accounting. Windows requires drive-absolute plugin and Program Files paths. UNC roots are unsupported. Missing source attribution or a different hook command cannot establish live trust.

| Command | Intended coverage |
|---|---|
| `npm run qualify -- --portable` | Functional and regression tests, simulated stress, handoff races and mutation checks on this host |
| `npm run qualify -- --portable --package` | Also build and verify archives on Windows |
| `npm run qualify -- --target=windows-x64 --require=beta` | Windows picker with historical upgrade, early reset, disposable first-use and rollback checks |
| `npm run qualify -- --require=alpha` | On Windows build every picker and run Windows checks, retaining the full matrix. Other hosts run portable checks |
| `npm run qualify` | Unscoped Windows beta requires fixture evidence for every target. Other hosts default to portable alpha |
| `npm run qualify -- --require=rc --evidence=review.json` | Full Windows run with reviewed desktop results |
| `npm run qualify -- --require=stable --evidence=review.json` | Also require zero open critical issues |

The full Windows run needs PowerShell, Git history including v0.3.3 and 18aba83, discoverable Codex CLI, and the original 0.8.0, 0.8.4 and 0.8.6 Windows archives and checksums under dist. Use ordinary Windows permissions for ACL tests. Missing prerequisites fail the corresponding gate. Keep old tester kits intact. Use a clean worktree if a different build already occupies the same version.

Read .local/qualification/report.json for host, source revision, counts, skipped platform cases, active gates and archive hashes. Only a finished report counts. Local logs can contain paths. Do not publish them. CI runs portable checks on Windows, Linux and macOS, plus Windows packaging. Read the reported CPU architecture before claiming ARM coverage. A runner pass does not establish native Desktop compatibility.

## Fix policy

1. Give each escaped bug a stable ID in scripts/incidents.json and a unique passing test title prefix. Capture the symptom, platform and expected behavior. Reproduce against the affected revision in a disposable checkout before fixing where possible. Record native-only unknowns explicitly.
2. Remove personal identifiers, absolute profile paths, auth data, actual prompts and account values. Keep the shape and event ordering. See test/fixtures/reset-replay.json for a synthetic reconstruction and real-0.153.4.json for the redacted client shape.
3. Fix the issue and test adjacent cases such as changed identity, missing telemetry, double delivery and restart. Run qualification and keep the regression. A missing or skipped incident fails development.
4. For generated failures keep the seed and reduced actions. Copy a reviewed seed-N.json from .local/qualification into test/fixtures/histories and rerun `node --test test/histories.test.mjs`. The reducer removes chunks down to single actions while preserving the assertion label. It does not guarantee a globally shortest history.
5. Review changed mutation anchors. A baseline failure, timeout, missing assertion or surviving mutation fails the run. The score covers only the enumerated faults in scripts/mutations.mjs.

## Promotion

Development requires functional and incident passes. Alpha adds the full offline stress, generated histories, fault and mutation checks. Beta adds packaging, launcher, first use, upgrade, reset and rollback checks per target. Each requested step must pass even when requesting a lower gate. Gates describe this host and run. Review all CI hosts separately before distribution.

From 0.9.1, select --target=windows-x64, macos-arm64, linux-x64 or linux-arm64 on the Windows packaging host. Default variant is picker. Use --target=windows-x64 --variant=catalog for separate catalog review. Unscoped checks require every picker for the requested grade. An unavailable row means this run has no artifact for that target. CI portable jobs only establish shared results. A missing unrelated row cannot veto a selected target. Run one selector at a time and preserve reports before starting another run.

The matrix lists blockers through stable even when beta has passed. The Windows historical first-use fixture installs via the local catalog. Actual picker import remains an independent Desktop check. For other platforms supply verified fixture results in the exact target review row (launcher, firstUse, upgrade, reset, rollback). A failing local test cannot be overridden by an attestation. Set shared openCritical for shared or uncertain scope, and set each row's openCritical for isolated issues. Positive critical counts block even beta. Withhold distribution for any failed safety checks.

RC also requires a clean checkout, applicable green CI (ci set to pass), zero reviewed critical counts, selfApproved explicitly false and independent native Desktop results for each selected artifact. Stable also needs maintainerApproved and supportReviewed true after sign-off on the exact artifact, support scope, known issues and rollback. These fields are manual review decisions. Never infer them from exported observations or automatically publish. Include only approved artifacts in a stable release. Withdraw eligibility and identify the fallback when a regression emerges.

Use the version, target, variant and hash together. Never transfer a result between variants or rebuilt ZIPs. Give each tester their own private kit with EVIDENCE.md. Review their redacted record against docs/beta-checklist.md and docs/beta-evidence.md. Copy evidence-template.json to a private review.json outside the checkout. Keep the verified version and exact artifact hashes. Mark kind as native-desktop, independent and reviewed as true only when established. Enter pass for each successful check. Trust requires human review, execution requires observed hooks, and warningOnce requires exactly one targeted synthetic delivery with no repeat after restart or in another project. Missing, blocked and simulated checks remain unqualified. Record the reviewed openCritical count for stable. Treat data loss, unauthorized spending changes, misrouting and silent monitoring failures as blockers until assessed. The file represents manual attestations and cannot authenticate a tester. Nothing publishes automatically.

## Native reliability gate from 0.8.7

Each reviewed target entry must also contain a field record for the same version and picker hash. Use only independent normal Desktop use of that frozen build, never synthetic tests, CLI rehearsals or deliberately generated traffic. Start with a clean measurement profile. Reject mixed builds, incomplete history or unresolved outages. The reviewer checks the archive and source of observations. The gate does not authenticate self-reported evidence.

Set field.source to native-workload and field.reviewed to true after review. Enter zero for consecutiveFailures and missedRefreshWrites only when verified. For field.days copy just date (YYYY-MM-DD), attempts and successes from each active local date in the measurement period, at most 30. Do not copy raw diagnostics. Include all failed reads. Require at least two distinct active days, 100 total attempts and at least 99 percent success across attempts. This is an initial release criterion, not an uptime guarantee. Missing evidence blocks RC and stable, without blocking offline beta qualification.

See [offline private observations](private-evidence.md). The desktop review separately requires GUI import, each callback, each skill, permission review, upgrade, paired rollback, ordinary and persistent receipt, persistent duplicate suppression, extension request and explicit user decision. Never infer these from the ordinary warning result.

## CI diagnostics and replay

In the Actions summary look for the failing fixture and assertion line. Use the matching checkout when resolving those lines. The uploaded report retains only limited failure metadata, including source locations, selected numeric assertion values and known error codes. Raw TAP stays local. For the slow burst compare p50Ms, p95Ms and maxMs (spawn through exit), workerMaxMs (process lifetime at output), refreshMaxMs, lockTimeouts, quotaTimeouts, errors and deliveredOnce. Missing metrics are unknown. Keep separate suites serial on shared runners while preserving the 48-process burst.

Run node scripts/benchmark.mjs baseline and then node scripts/benchmark.mjs candidate in separate passes on the same host. The former extracts frozen 179b81d. Keep row zero as warm-up only. See validation-0.9.1.md for the results.

## Offline quota simulator

Run `npm run simulate` with Node 24 from the repository. For machine-readable output use `node scripts/simulate-quota.mjs test/fixtures/unseen-refill.json --json`. Omit the filename to replay the six built-in cases. Simulated time advances immediately. Each scenario gets a new disposable ledger under .local. The real observe and doctor functions run with a synthetic weekly provider and captured output. No Codex subprocess, live account, hook registration, desktop action or model request is involved.

Set opening to whole weekly percentage points, start to an ISO instant, and events to an ordered list of arrays. The initial reset is five days away. Each array starts with elapsed seconds.

- `[0,"hook"]` triggers a tool boundary. Optional third field names a recipient such as `"sim-peer"`.
- `[60,"reset"]` restores 100% and schedules a reset seven days later. `"reschedule"` moves only the timestamp.
- `[61,"spend",6]` consumes six points, even with no hook.
- `"offline"` and `"online"` change provider availability. Schedule explicit resets at deadlines.

Use unique hook times, at most 500 events and up to 30 days. The host time zone defines midnight. A null reading indicates no provider call. A null measuredDaily means unverified accounting. actualDaily counts simulated spending since the start of the scenario on that local day. Only simulated readings are supplied to Fuel Guard. Two identical reading sequences can conceal different spending. Never use simulator output to change a real allowance.

### Sparse reset experiment

Run `npm run test:quota` for 389 deterministic offline scenarios. A `[61,"misreport",100]` event substitutes 100% on the next successful uncached read while leaving the simulated provider balance unchanged.

The main UTC matrix covers 98% and 99% openings, resets and date-only shifts, 0/1/2/6/20/79 points spent before observation, 0/1/5 between observations and gaps of 5/15/60/3600/3601 seconds. It checks the real 0.9.3 candidate and scores alternative rules offline using only the readings delivered to it. A matched pair requires two fresh readings 15–3,600 seconds apart. Outcomes count decisions by the second hook after the event. This deliberately difficult grid does not measure field probabilities.

| Rule | Detected of 180 resets | False positives of 180 date changes |
|---|---:|---:|
| Candidate | 6 | 0 |
| First full, then same reset | 18 | 0 |
| First higher than opening, then same reset | 27 | 0 |
| Two matching changed dates | 108 | 108 |
| First changed date | 180 | 180 |

Separate scenarios exercise hidden spending, equivalent telemetry, reader outages, midnight, scheduled resets, extra reads and faulty balances. A synthetic hook 15 seconds after a full reading improved confirmation from 1/8 to 4/8 at the cost of eight extra reads. A single faulty 100% reading fooled both relaxed balance rules. Spending 0, 4 or 16 points just before a hidden refill and 6 afterward produced identical readings. The candidate reported 6 observed points for all three, with daily headroom and floor withheld. The full qualification command requires these 389 simulations as the acceptance evidence for sparse reset crossings. No corresponding natural crossing is required. Separate live integration checks still apply. A confirmed reset alone cannot verify total spending. Keep unexplained intervals visible as provisional and avoid granting additional spending from an inferred balance.
