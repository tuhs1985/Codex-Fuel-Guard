# Credit balance notices

Fuel Guard now retains the Codex-reported credit balance and delivers advisory notices at downward crossings of **0, 25, 50, 75, ...** credits. Credit boundaries are independent of 5-hour/weekly percentage thresholds. Monitoring uses the existing local account reader and creates no model turns.

For example, tell a task: **“Continue until Fuel Guard reports 250 credits or less, then checkpoint.”** That is your instruction to the task; Fuel Guard supplies the balance observation and never imposes a hard stop itself. You may explicitly continue afterward. Start with `fuel-guard status` when you need the current balance before choosing a floor. An attach command verifies registration but is not a live balance query when its sandbox fallback is used.

## Boundary semantics

- The first numeric observation establishes a baseline silently. No historical crossings are invented.
- A drop from 504.2 to 500 triggers the 500-credit notice. Repeated readings below 500 do not repeat it. Reaching 475 triggers the next notice.
- A drop from 504.2 to 249.5 produces one latest notice for the 250-credit boundary, rather than eleven separate notices. It reports the actual observed balance, which may already be below your chosen floor.
- Decimal strings are compared exactly, so 250.0000000000000001 is above 250. Balances are not rounded across a boundary.
- Each bucket and session has independent delivery acknowledgement. State and acknowledgement survive daemon restarts. An account change clears prior credit state.
- Noise near a boundary does not re-arm it. Recovery must reach a full 25 credits above the previous lowest band for two consecutive fresh balance samples. Missing full-snapshot observations, unknown balances, or stale gaps interrupt recovery confirmation. A recovered boundary can warn again after a later drop.
- Missing, malformed, negative, unsupported numeric formats, or stale balances cannot generate numeric notices. They are not treated as zero. Unlimited capacity is explicitly identified and has no numeric crossing alerts. Credit-only snapshots work even when no allowance window is returned.

`status` exposes `creditStep: 25` and a `credits` array containing bucket, original decimal balance string, availability booleans, timestamp, and stale status. Full reads invalidate omitted balances; sparse events preserve earlier observations until stale. A null balance is unknown. Status is observation data, not a currency conversion, purchasing provenance, execution guarantee, or per-task spending attribution.

## Protocol evidence

On November 29, 2026, the installed executable reported `codex-cli 0.167.0-alpha.3.2`. Its schema was freshly generated before implementation. `CreditsSnapshot` provides balance as string/null, with hasCredits and unlimited booleans. A bounded signed-in read returned balance `504.2130360000`. Only the credit fields were printed; no credentials or account identifiers were exported. The extracted schema evidence is in `protocol/credit-balance-0.167.0-alpha.3.2.json`.

The same reader that supplies existing allowance telemetry supplies credit observations. No separate API key, billing-page scraper, reset-credit redemption, or account-switching feature was added. Changes between polls may combine purchases and consumption; Fuel Guard cannot determine which task spent credits or estimate an exact per-task burn rate. Provider sampling and hook latency mean it cannot reserve or guarantee a remaining balance.

## Tests and rollout

67 automated tests pass, including exact decimals around 250, every requested 25-credit crossing through zero, skipped bands, duplicate suppression, recovery, missing/stale/unlimited data, persistence, account/bucket/session isolation, actual provider refusals, status/IPC delivery, and a synthetic credit event that leaves real balance state unchanged. A rejected full telemetry response also invalidates old credit evidence instead of silently delivering its pending numeric notice. Existing allowance, registration, sandbox, advisory-policy, installation and uninstall tests pass.

The deployment script `scripts/update-credit-balance.mjs` verifies the authenticated existing daemon's command path, backs up changed runtime modules, updates the existing installation, restarts that daemon, and checks readiness. It verifies unchanged global instructions, hook definitions/bridge, Codex config, startup, IPC token, endpoint, and guard config. Failure restores the previous modules, including removing a newly introduced module, then restarts the old runtime. No commit or push is performed.

Run it from ordinary Windows PowerShell. Its optional `--via-startup` route first probes the existing Windows shell context before touching the running daemon; that probe could not establish a non-task context here, so it correctly left the daemon unchanged. No sandbox denial was bypassed. The user was asked to run the ordinary Windows command for live deployment.

After deployment, inspect fresh credit status and queue one scoped synthetic event:

```powershell
fuel-guard test-warning --thread $env:CODEX_THREAD_ID --credit-boundary 250
```

The next ordinary tool/prompt boundary delivers an explicitly labeled synthetic 250-credit notice to that exact task. It changes no real quota/balance state and starts no model turn. Invalid boundaries and missing explicit IDs are rejected.

Rollback: in ordinary Windows stop the canonical guard, restore the runtime files from the printed `rollbackModules` directory following its rollback.json inventory (remove credits.mjs only if listed as previously absent), then start the canonical guard. Keep state/configuration and trusted integration. The old runtime ignores added persisted credit records.

## Live rollout confirmed

The user ran the ordinary Windows updater successfully. It reported PID 50280, health=ready, creditStep=25, integrationUnchanged=true, and a fresh real balance of `479.9600360000`. Rollback modules are at `C:\AI\Projects\.codex-fuel-guard-rober\backups\credit-balance-1795974398047`.

A subsequent approved status read confirmed the same daemon PID, health=ready, stale=false, and fresh balance `479.0145660000`. Restricted attach correctly verified the recent exact-ID hook receipt without claiming direct socket access. A synthetic 250-credit event addressed to task `01a07a53-c850-7c02-96a0-da0bc4bd62e4` then arrived as PostToolUse developer context in this existing turn, including the explicit advisory continuation policy. It was labeled synthetic and did not change real credit state. No monitoring model turn or intentional quota-burning threshold test was used.

The installation is live. A subsequent natural 475-credit crossing delivered a notice reporting `474.3192460000` credits, confirming real threshold delivery without an intentional quota burn. The user approved committing and pushing the credit feature together with the earlier advisory repair on November 29, 2026.
