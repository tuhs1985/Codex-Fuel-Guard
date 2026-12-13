# Daemonless Fuel Guard feasibility trial

This branch builds a local Windows preview alongside the existing source. Production installation commands still target the original guard. Leave startup and the two existing trusted hooks alone.

## Reproduce from the branch root

Use Windows Node 24 with built-in SQLite and the App-managed Codex executable. No npm packages are needed.

```powershell
node --test test/plugin.test.mjs
node scripts/probe-plugin.mjs
node scripts/benchmark-plugin.mjs
```

The probe builds a local marketplace in ignored .local/plugin-market and installs into a fresh ignored .local/isolated-* profile. It lists handlers from two directories, then invokes the installed script directly with synthetic events and private fixture data. No hook trust decisions are written. The benchmark separately uses ordinary Windows and its existing Codex sign-in. It invokes the built script twice with a new isolated data directory and prints only timing and quota measurements. Lab files include cached balances. Keep .local private. Discard the generated lab directories after testing.

## Approach

SessionStart, UserPromptSubmit and PostToolUse run a short Node command. A shared SQLite transaction under PLUGIN_DATA serializes refresh, warning output and per-recipient acknowledgement. The 15-second cache uses the existing Guard thresholds, credits, recovery and advisory text. On a cold read the command starts a temporary Codex stdio app-server, initializes it, requests account/rateLimits/read and closes it. It never calls Fuel Guard IPC or starts a model turn. No background polling occurs. Prompts, tool content and real project paths are excluded from persisted state.

## Windows results on 2026-12-13

Codex CLI 0.167.0-alpha.3.2 installed the package and listed three enabled, untrusted plugin handlers in both test directories. Each installed handler emitted the synthetic 10% warning once and suppressed a repeat. Eight concurrent processes with four identities shared one simulated 650 ms read and produced four warnings. A 350 ms SQLite lock wait failed this test. A 2,100 ms wait passed.

One real full command pair took 617 ms cold and 54 ms cached. A separate in-process measurement took 902 ms and 3 ms. Weekly and credit readings matched the independent Windows guard. The provider supplied no current five-hour window. The synthetic fixture exercises that window. These small samples establish feasibility only.

## Remaining trials and risks

- Automatic trusted execution, actual PLUGIN_DATA sharing across projects, Windows command quoting in the hook runner and model receipt need a supervised trial. Review the three handlers in a disposable signed-in profile before testing. Use a clearly labelled synthetic event at an existing prompt or tool boundary, confirm receipt in only the intended thread and check repeat suppression. Do not edit trust hashes or run duplicate production handlers.
- Tool-free stretches have no guaranteed warning latency. Measure cold start tails, hook cancellation and parallel load. The 1,700 ms read deadline and lock wait can combine to exceed a three-second hook budget on faults. Busy, unavailable or malformed events fail open and can miss a boundary. The preview lacks user-visible failure diagnostics.
- A completed stdout write cannot prove Codex consumed a warning. A crash before commit can duplicate output. The single SQLite row rewrites session state and needs scaling tests. Validate account switches, ambiguous identities and cache invalidation before sharing real profiles.
- This preview excludes continuous monitoring, worker interruption and production migration. Keep the Windows guard in service pending live acceptance.
