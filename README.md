# Fuel Guard 0.9.3 · Development build

![Fuel Guard](assets/icon.png)

Fuel Guard adds quota warnings to ongoing Codex tasks. It observes the signed-in account at session start, prompt submission and tool completion. A tool-free stretch can pass a threshold before there is an opportunity to warn. No daemon, monitoring inference or separate API key is required.

**[Download the 0.9.2 prerelease](https://github.com/tuhs1985/Codex-Fuel-Guard/releases/tag/v0.9.2-beta)** · [MIT license](LICENSE) · [Roadmap through 1.0.0](https://github.com/tuhs1985/Codex-Fuel-Guard/blob/master/openspec/changes/qualify-platforms-through-1-0-0/tasks.md)

The 0.9.3 development build adds [multi-day waivers and local approval](docs/settings.md#daily-waivers). The 0.9.2 prerelease provides one experimental picker for Windows x64, Apple Silicon and Linux x64/ARM64. Build `dist/fuel-guard-0.9.3-universal-picker.zip` with `npm run package:universal` on Windows. The plain 0.9.1 picker is Windows-only. See [qualification](docs/qualification.md) for platform evidence requirements. The historical installation examples below use 0.9.0. The default branch tracks plugin development. Use the tagged downloads and matching checksums for testing. The [0.3.3 release](https://github.com/tuhs1985/Codex-Fuel-Guard/releases/tag/v0.3.3) remains available separately. The original daemon is archived.

## Local reliability in 0.9.0

Fuel Doctor shows today's actual refresh attempts, failure categories and recoveries. Cached callbacks do not count as reads. A first timeout with recent usable coverage stays quiet. Repeated failures still warn. See [local diagnostics](docs/diagnostics.md) for the 30-day history and optional one-hour troubleshooting mode. No automatic upload or background polling.

## Accounting during delivery failures

Since 0.8.6, Fuel Guard commits quota readings and daily usage before sending advice. If output fails, the next eligible hook checks which warnings still apply to its recipient. A reset can retire an old warning while daily usage carries forward. A pipe failure or crash after output but before acknowledgement can cause a repeat. A successful write cannot establish that a model read the message.

## Release checks

Developers can run `npm run qualify` in the source checkout. See docs/qualification.md in the repository for gate definitions and independent native checks.

## Desktop confirmation fix

Thanks to Daniel for isolating the Mac newline issue and contributing the original fix and test cases. Version 0.9.0 accepts one final LF or CRLF on settings, ledger reconciliation and synthetic tests. This also covers the combined first-use save. Temporary spending permissions still require exact text. See [confirmation rules](docs/settings.md).

## Early weekly resets

Version 0.9.0 checks for a sustained refill if the weekly reset moves forward ahead of schedule. Expect temporarily unavailable weekly coverage until a second eligible observation. Automatic recovery preserves earlier daily usage and existing user limits. No additional monitoring turns are scheduled. See [diagnostics](docs/diagnostics.md) for the evidence required and the limits of detection.

## Testing the beta

Follow the [tester checklist](https://github.com/tuhs1985/Codex-Fuel-Guard/blob/master/docs/beta-checklist.md) and [feedback form](https://github.com/tuhs1985/Codex-Fuel-Guard/blob/master/docs/beta-evidence.md). Private kits include these as **START-HERE.md** and **EVIDENCE.md**. Run on one device at a time. The **EVIDENCE.md** form distinguishes hook output from confirmed receipt. Use **Fuel Configure** to request a silent-gap test. It simulates the 21% to 4% drop in memory without waiting or draining real quota. An actual tool-free task can still run out before the next boundary. See [qualification evidence](docs/compatibility.md).

## First chat after installation and hook review

> Set up Fuel Guard using Fuel Configure. Show health, coverage and current settings before changing anything. Offer a delivery test and let me choose whether to enable daily pacing.

If only Fuel Status or Fuel Doctor appears, ask either to open its sibling Fuel Configure instructions. If none appear, verify installation and reopen Codex. Never run setup from a repository copy. See [confirmation and testing](docs/settings.md) and [private reporting](PRIVACY.md).

## 0.9.0 test packages

Use a disposable profile and external Node 24 with SQLite. Runtime bundles are private qualification builds only. No system runtime is installed by the plugin. Back up the closed data directory before upgrading an existing installation. Each picker contains one plugin.

| Target | Picker ZIP | Evidence |
|---|---|---|
| Windows x64 | fuel-guard-0.9.0-picker.zip | Automated tests and local Desktop upgrade, independent review pending |
| Apple Silicon | fuel-guard-0.9.0-macos-arm64-picker.zip | Experimental, awaiting native 0.9.0 testing |
| Linux x64 | fuel-guard-0.9.0-linux-x64-picker.zip | Offline CLI fixture, desktop unverified |
| Linux ARM64 | fuel-guard-0.9.0-linux-arm64-picker.zip | Experimental, awaiting an ARM64 host |

Check [platform prerequisites](docs/compatibility.md). Match OS and Node architecture. Verify the supplied checksum. Where available, upload the picker, install and review its three hooks. Open a fresh chat and ask “Run Fuel Doctor with hook diagnostics and report the version and each handler's activity. Leave my settings unchanged.” Report missing client features without relaxing OS protections.

Daily history stays local. Keep daily guidance off on secondary devices until usage is reconciled. To reproduce the published files check out v0.9.0-beta first. Build all pickers on Windows with `node scripts/package-all.mjs`. Each folder in `dist/private-0.9.0` contains one picker, its checksum, instructions, a blank evidence form and a private handoff guide. Only the picker is a plugin archive. Preserve previous kits separately before rebuilding changed packages.

## Optional device handoff

The 0.9.0 candidate can reconcile two local observations manually. Use the [private handoff guide](docs/device-handoff.md) supplied as **PRIVATE-HANDOFF.md** in the tester kit. A disconnected device may miss usage. The destination compares the account, current local day, time zone, baseline, daily policy and weekly resets. Review the result in your own terminal and confirm it explicitly. Never paste the sensitive record into a chat or support report. The estimate cannot establish billing cost or authorize more work. An incomplete 0.7.9 day stays local.

## Windows requirements

- Windows 11 x64, standard Node.js 24 under Program Files and the Codex desktop app signed in.
- Minimum supported Codex CLI for this alpha is **0.167.0-alpha.3.2**. Run `codex --version` or use the full path to the executable. This is the CLI version, separate from the desktop app version.
- **Check the reader before relying on warnings.** The reader prefers the desktop CLI on PATH, then the per-user App installation, then other absolute PATH entries. After setup, use **fuel-doctor** to confirm a fresh quota reading.

## Choose the archive

The Windows ZIP is the tested local marketplace route below. The picker ZIP is a single plugin for manual desktop import testing. Use one route only. Verify all three hooks are available and trusted before relying on automatic alerts.

## Install from the Windows ZIP

1. Check the Windows requirements above. Review [privacy](PRIVACY.md) before installation.
2. Compare `Get-FileHash .\fuel-guard-0.9.0-windows.zip -Algorithm SHA256` with your trusted copy of the supplied checksum. Extract the whole archive into a permanent local folder. Open PowerShell there.
3. Register the extracted directory and install the plugin. If Codex is absent from PATH use the call operator with its full executable path.

```powershell
codex plugin marketplace add (Resolve-Path .).Path
codex plugin add fuel-guard-preview@fuel-guard-lab
```

4. In Settings → Hooks review SessionStart, UserPromptSubmit and PostToolUse for Fuel Guard. Each runs the packaged plugin.mjs through the standard Node.js installation. Approve only the expected commands. Start a new task and use **fuel-status**. Use **fuel-doctor** if handlers are missing or data is stale.

The package retains the preview identity for upgrade continuity. Do not register two marketplaces with the same ID. The manifest lists Chaosbrand Workshop as the developer. Independent Desktop qualification remains open for all four targets. See the [0.9.0 results](https://github.com/tuhs1985/Codex-Fuel-Guard/blob/master/docs/validation-0.9.0.md). [Switch sources safely](docs/settings.md#switching-installation-sources) before using another archive. The [tested installation and removal guide](docs/distribution.md) explains the local catalog approach.

## Fuel Guard Settings

Choose setup after installation if your client offers it, or select **Fuel Guard Settings** (fuel-configure) from the skill picker. Review the current values in chat, select settings to edit and confirm the changes. In 0.9.0 paste the generated confirmation alone in the same chat within five minutes. The trusted prompt hook saves it. Verify with Fuel Status. This workflow requires no global AGENTS.md. The weekly list follows the five-hour list until you choose separate values. You can link them again. Daily guidance is optional.

## Choose your policy

- Included five-hour and weekly windows use 20%, 10% and 5% warnings by default. Recognized weekly-only Pro accounts receive weekly guidance. Credit notifications follow 25-credit steps.
- Shared daily guidance is optional. An unconfigured profile reports degraded health until you explicitly select a daily limit or confirm off. Use **fuel-configure** to change thresholds or enable a local-day limit. A new or lost profile cannot infer earlier spending. Reconcile with independent evidence before relying on today's budget.
- Existing user authorization already covers the daily cap within its scope and lifetime. Check it before asking again. Fuel Guard keeps counting usage during a waiver.
- Use **fuel-override** for new time-limited daily waivers or explicit, temporary shared or thread extensions. Quota is shared across consumers. These readings cannot establish how much one task cost.
- Warnings are advisory. [Persistent Mode delivery](docs/compatibility.md) requires separate qualification. A silent hook cannot warn about its own absence.

See [settings and migration](docs/settings.md), [diagnostics](docs/diagnostics.md), [notices](NOTICES.md) and the [MIT license](LICENSE).

## Source checkout

Run `node --test test/*.test.mjs test/stress/*.mjs`, `node scripts/stress-handoff.mjs` and `node scripts/package-all.mjs` on Windows. Test the resulting archive with `node scripts/probe-plugin.mjs --advisories --package dist/fuel-guard-0.9.3-windows.zip`. Disposable profiles use synthetic data. The Windows ZIP includes the local catalog and documentation. The picker ZIP contains a single plugin.

## First launch checklist

Import the single picker ZIP for your CPU, then choose Install and enable one source. A catalog listing alone does not activate hooks. Before granting trust, check the checksum and review all three hook commands. Restart Desktop after changing prerequisites. If a skill cannot start, check Node 24 and SQLite from a terminal with `node -e "require('node:sqlite'); console.log(process.version, process.arch)"` and check the Codex executable with --version.

- Windows x64 — check the standard Program Files Node installation and the Desktop CLI or CLI on PATH.
- Apple Silicon — use arm64 Node in the supported fixed locations. Check the ChatGPT or Codex application bundle.
- Linux x64 and arm64 — match x64 or arm64 to the picker. Check the installed CLI, Node and launcher permissions in the desktop environment.

Open a fresh chat and use Fuel Doctor after an ordinary tool action. Follow nextAction. A cached copy alone does not show a second active source. Back up the database and recovery file together with activity paused. If usage changed, preserve the latest pair and reconcile before resuming an older build.
