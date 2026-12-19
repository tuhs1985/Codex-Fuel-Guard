# Early reset hotfix · 0.8.3

The previous guard kept the original weekly reset time until expiry. Repeated early refills left the weekly window unavailable while credit readings could still be fresh. Daily accounting independently rejected the new period. See [diagnostics](diagnostics.md) for the bounded confirmation rule and limitations. The plugin does not read external spending permissions or assume an early refill grants a new daily allowance.

## Tests

- Windows x64 and an offline non-root Linux x64 container each passed 191 tests with two platform skips using Node 24 and `node --test test/*.test.mjs test/stress/*.mjs`. Cases include early and scheduled resets, stale and malformed data, missing identity, account changes, a failed refresh, interrupted storage, concurrent hooks, later declines and independent quota buckets.
- All 17 Windows first-use checks passed with CLI 0.179.0-alpha.5.1 in disposable profiles. Native macOS and Linux desktop behavior is unverified. The five packages built by `node scripts/package-all.mjs` matched their checksums and contained the automatic fix. Neither operator script ships in a plugin archive.
- `node scripts/probe-early-reset.mjs` exercises the separate operator recovery with old 0.7.9 source from 18aba83 and disposable data. It checks rejection, preview, paired backup, subsequent hooks and replay. A live one-time recovery on the older Windows installation restored monitoring. Automatic detection was tested with fixtures only.

## Existing 0.7.9 installations

The one-time tool is **only** for explicit user instructions to track a separate new period with a verified floor matching the configured daily limit. It cannot infer that authority from quota or an allowance reset. Keep the existing ledger, current signed-in identity and independent evidence. Do not use it for ordinary weekly rollover, unknown usage, a different account, active grants or a different budget.

In a private local terminal, use `node scripts/recover-early-reset.mjs DATA_DIR YYYY-MM-DD OLD_RESET NEW_RESET FLOOR LOW --preview`. Use absolute profile data directory, Unix seconds and a verified post-reset minimum remaining percentage. Preview reads two quota samples at least 15 seconds apart. Confirm the old consumption, current balance and applicable floor independently. Only when authorized replace the last flag with `--authorized-separate-period`. The writer checks the current account and rejected window again and saves a matched prior SQLite and recovery pair under before-early-reset-* in the data directory. Treat it as sensitive. A racing refresh can invalidate the attempt. Verify status before retrying. Do not remove the old files or change trust.

If rollback is required, pause all writers, preserve the newer pair and restore the prior SQLite database and daily-recovery.json together without stale WAL sidecars. Restoring old data can restore the original outage. Independently reconcile all intervening spending before relying on the result. This repair does not upgrade installed code. Future automatic detection requires 0.8.3 or later.
