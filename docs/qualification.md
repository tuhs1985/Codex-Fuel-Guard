# Fuel Guard release qualification

Run from a clean source checkout with Node 24. Use one invocation at a time. The runner never installs a live plugin or changes hook trust. Use disposable profiles only.

| Command | Intended coverage |
|---|---|
| `npm run qualify -- --portable` | Functional and regression tests, simulated stress, handoff races and mutation checks on this host |
| `npm run qualify -- --portable --package` | Also build and verify archives on Windows |
| `npm run qualify` | On Windows also run historical upgrade, early reset, real CLI disposable first-use and rollback tests. Else portable only |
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

Development requires functional and incident passes. Alpha adds the full offline stress, generated histories, fault and mutation checks. Beta adds Windows packaging, first use, upgrade and rollback. Each requested step must pass even when requesting a lower gate. Gates describe this host and run. Review all CI hosts separately before distribution.

RC also requires clean source and independent native Desktop results for every target in scripts/targets.mjs. Give each tester their own private kit with EVIDENCE.md. Review their redacted record against docs/beta-checklist.md and docs/beta-evidence.md. Copy evidence-template.json to a private review.json outside the checkout. Keep the verified version and exact picker hashes. Mark kind as native-desktop, independent and reviewed as true only when established. Enter pass for each successful check. Trust requires human review, execution requires observed hooks, and warningOnce requires exactly one targeted synthetic delivery with no repeat after restart or in another project. Missing, blocked and simulated checks remain unqualified. Record the reviewed openCritical count for stable. Treat data loss, unauthorized spending changes, misrouting and silent monitoring failures as blockers until assessed. The file represents manual attestations and cannot authenticate a tester. Nothing publishes automatically.

## Native reliability gate from 0.8.7

Each reviewed target entry must also contain a field record for the same version and picker hash. Use only independent normal Desktop use of that frozen build, never synthetic tests, CLI rehearsals or deliberately generated traffic. Start with a clean measurement profile. Reject mixed builds, incomplete history or unresolved outages. The reviewer checks the archive and source of observations. The gate does not authenticate self-reported evidence.

Set field.source to native-workload and field.reviewed to true after review. Enter zero for consecutiveFailures and missedRefreshWrites only when verified. For field.days copy just date (YYYY-MM-DD), attempts and successes from each active local date in the measurement period, at most 30. Do not copy raw diagnostics. Include all failed reads. Require at least two distinct active days, 100 total attempts and at least 99 percent success across attempts. This is an initial release criterion, not an uptime guarantee. Missing evidence blocks RC and stable, without blocking offline beta qualification.

See [offline private observations](private-evidence.md). The desktop review separately requires GUI import, each callback, each skill, permission review, upgrade, paired rollback, ordinary and persistent receipt, persistent duplicate suppression, extension request and explicit user decision. Never infer these from the ordinary warning result.
