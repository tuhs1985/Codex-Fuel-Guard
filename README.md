# Codex Fuel Guard 0.3.3

Fuel Guard is a Windows-first Codex plugin. It checks account quota at existing session, prompt and tool boundaries. It uses the installed Codex app-server and local SQLite storage without a background daemon, additional API key or monitoring turns.

**Current release** · [v0.3.3](https://github.com/tuhs1985/Codex-Fuel-Guard/releases/tag/v0.3.3)

**Retired Windows daemon** · [Original source and installers](https://github.com/tuhs1985/Codex-Fuel-Guard/tree/archive/original-daemon)

## Install on Windows

Use Node.js 24, PowerShell and a signed-in Codex App with local marketplace and command hook support. Tested with Codex CLI 0.167.0-alpha.3.2. Extract the release source to a stable directory. Run these commands there for a new installation. If Codex is absent from PATH, invoke the installed codex.exe by its full path.

```powershell
node scripts/build-plugin.mjs --advisories
codex plugin marketplace add (Resolve-Path .local/rc-0.3.3-advisories).Path
codex plugin add fuel-guard-preview@fuel-guard-lab
```

The local build records your Node executable path. Keep the generated marketplace in place. The plugin retains its original preview identifier for data continuity. In Codex Settings → Hooks, review and trust SessionStart, UserPromptSubmit and PostToolUse. Use a normal task to check that hooks run automatically. No attach command is needed.

Already installed? Back up the database and follow the [upgrade checklist](docs/plugin-allowance.md#controlled-upgrade-checklist) before changing versions. Avoid two writers on the same database. If moving from the archived daemon, verify the plugin first and check the old uninstall manifest for prior hook and startup entries before restoring shared files.

## Verify the allowance

```powershell
$homeDir = if ($env:CODEX_HOME) { $env:CODEX_HOME } else { "$HOME\.codex" }
$entry = "$homeDir\plugins\cache\fuel-guard-lab\fuel-guard-preview\0.3.3\plugin.mjs"
$data = "$homeDir\plugins\data\fuel-guard-preview-fuel-guard-lab"
node $entry doctor $data
```

Look for a recent hook in advisories mode, fresh weekly coverage and a backed-up daily record. If a sandbox reports storage-unavailable, retry the same read-only command in ordinary Windows PowerShell. If hooks never run, check trust and the recorded Node path.

- Included allowance warnings fire at 20%, 10% and 5% for reported five-hour and weekly windows. Recognized weekly-only Pro plans use weekly pacing guidance. Credit notices follow 25-credit steps.
- The default shared daily allowance is 15 weekly percentage points across the profile, with notices at 5, 2 and 0 points left. The host's local calendar controls rollover. These are shared observations, not per-task costs.
- A new profile or loss of both accounting copies requires [ledger reconciliation](docs/plugin-allowance.md#midday-migration) or a new local day. Never infer a fresh budget from missing data. See [overrides and recovery](docs/plugin-allowance.md) for explicit grants and revocation.
- Monitoring is advisory. Long model requests can overshoot thresholds before the next hook. A disabled hook cannot report its own outage.

## Development

Run `node --test test/*.test.mjs test/stress/*.mjs` from the checkout. The [validation record](docs/plugin-stress.md) covers contention, data loss, recovery and live delivery. Use isolated profiles for package probes. Keep live databases, receipts and local backups out of Git.
