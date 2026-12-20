# 0.9.0 private freeze · December 20, 2026

**Hold promotion.** Source 179b81d3df8f16d54378fd936002a252964fe934. The [clean Windows gate report and picker hashes](qualification-0.9.0.json) bind the evidence to this revision. Subsequent documentation changes do not update the frozen artifacts. No live upgrade or publication. Use external Node 24 with SQLite on all targets. The [Windows runtime lab](validation-0.8.8.md) remains private.

## Local evidence

- Full Windows x64 npm run qualify -- --require=rc passed beta, returned blocked for RC and stable. Windows Node 24.17.0, 204 functional passes, two OS skips, all 35 incident checks, 21 stress, 11/11 mutations, handoff, packaging, upgrade, reset, 19 first-use cases. Negative tests rejected missing checklist items, wrong version or digest, simulation, incomplete review, dirty builds and invalid field data.
- Local Windows portable CI with packaging from an independent git archive extraction matched all five ZIPs byte for byte. Verified all four private kit ZIPs against the distribution copies, sidecars, manifest version, developer and rollback guide. Keep the original dist/private-0.9.0 folders and use each exact picker. The Windows catalog is separate.
- Linux x64 offline Node 24.24.0 container passed portable alpha with matching functional, stress, mutation and handoff counts. Extracted picker and CLI 0.179.0 passed registration, restricted read, preview, manual callbacks, consent, gap, recovery and removal. Temporary CLI home alias warnings occurred. No GUI evidence. Hosted CI and macOS portable run remain outstanding.
- No new critical failure observed locally. Independent critical defect count unknown. The [performance margin](validation-0.8.9.md) remains unmet. Do not classify a clean local run as release approval.

## Outstanding evidence

Windows x64 needs an independent Desktop tester. Apple Silicon requires a new native run even though earlier builds were tested. Only an x64 Linux container is available here, with no Linux Desktop GUI or arm64 host. Neither Linux route is qualified. No reviewed submissions for these frozen hashes. Leave the earlier cross-platform tasks 4.2–4.5 and regression 2.3 open. Do not count the running 0.8.7 profile toward 0.9.0.

For each target use START-HERE.md and EVIDENCE.md in the matching kit. Verify separate ordinary and persistent synthetic tests, receipt and decision, single source, rollback and removal. Keep [private observation records](private-evidence.md) separate from independent review. For each target collect at least 100 real refresh attempts over at least two active local dates, 99% success, no ongoing failures or missed writes. Do not generate monitoring turns. Follow [qualification](qualification.md) on the frozen revision and verify all four hashes again before reassessment. A changed archive needs fresh evidence.
