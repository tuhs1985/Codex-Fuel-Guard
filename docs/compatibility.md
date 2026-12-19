# Platform compatibility and delivery evidence

## 0.7.11 runtime policy

Ordinary packages require external Node.js 24 with SQLite. No runtime is downloaded or installed by Fuel Guard. Inspect runtime.source, runtime.version, runtime.platform and runtime.arch in a profile status check to see which interpreter ran the check. These fields describe that process only. A manually chosen interpreter can differ from the hook's. Private runtime experiments are excluded from standard distribution and have no desktop upload qualification.

## Target inventory

The [Codex hook contract](https://developers.openai.com/codex/hooks) describes PLUGIN_ROOT, PLUGIN_DATA and plugin trust. Review SessionStart, UserPromptSubmit and PostToolUse. Handlers use hook_event_name, session_id and optional agent_id. Confirmation requires prompt. No separate daemon or global instructions are required.

| Target | Hook and Node 24 | Codex candidates | Evidence |
|---|---|---|---|
| Windows x64 | PowerShell, standard Program Files Node | WindowsApps CLI on PATH, per-user OpenAI/Codex/bin builds, absolute PATH | 0.7.9 desktop upload, 0.7.10 isolated tests |
| macOS arm64 | /bin/sh with /opt/homebrew/opt/node@24/bin/node, /opt/homebrew/bin/node or /usr/local/bin/node | ChatGPT.app and Codex.app bundles, /opt/homebrew/bin/codex, then common Unix locations | Proposed paths. Shell, import and permissions need a Mac |
| Linux x64 | /bin/sh with /usr/local/bin/node or /usr/bin/node | Common Unix locations | CLI fixture only. Desktop upload and execution unverified |
| Linux arm64 | Same as Linux x64 | Common Unix locations | Package only. Tester's CPU unknown |

In 0.8.2 macOS checks /Applications first and then ~/Applications. Within each directory it prefers ChatGPT.app then Codex.app. Inside Contents/Resources it tries codex-cli/CodexCLI.app/Contents/MacOS/codex before codex. Both layouts were [reported upstream](https://github.com/openai/codex/issues/46623). The 0.8.1 Mac tester found Node 24 with SQLite and a working ChatGPT CLI 0.177.4 but stopped before installation. The precise layout and live operation remain unverified. The first eligible executable wins. No public path override, fallback on RPC failure or extra CLI installation is assumed. Check the extracted picker before trusting hooks using `/bin/sh "$PWD/launch.sh" check-cli`. This only reports local discovery.

Common Unix locations in order are /usr/local/bin/codex, /usr/bin/codex and $HOME/.local/bin/codex. Node and Codex must be executable. The Unix launcher is read by /bin/sh and needs no execute bit. Skills use the same absolute launch.sh. A shell-only version manager may be unavailable to the GUI. Report missing prerequisites once. Never escalate solely to retry hook enumeration.

Record OS, CPU, client, upload availability, resolved hook shell, substitution, sandbox access and actual execution separately before claiming native support. Windows remains the ZIP build host. Runtime bundling and cross-device exchange are outside 0.7.10.

## CLI support policy

The private alpha support floor is Codex CLI 0.167.0-alpha.3.2, the oldest build qualified here for reader testing. Earlier versions are untested. This is a documented prerequisite without a runtime version gate.

In 0.7.0 the 0.177.3 desktop-bundled CLI installed the plugin and enumerated its hooks and skills in a disposable profile. With no per-user Codex bin tree the reader failed before launching that CLI. In 0.7.1 both readers use the same resolver. It checks the bundled desktop CLI on PATH, then the current LocalAppData installation, then other absolute PATH entries. An empty or relative PATH entry cannot select a project executable. Qualify reader and installation separately when multiple executables are present.

## Qualification matrix

Windows 11 x64, desktop 26.1209.4107.0, CLI 0.167.0-alpha.3.2, Node 24.17.0. Rows distinguish observation from inference. The target is [GPT-6.3 Astra Persistent Mode](https://openai.com/index/introducing-gpt-6-3-astra/). The request to use that mode is not proof that the client selected it.

| Run | Hook invocation | Output | Confirmed agent receipt | Checkpoint or stop |
|---|---|---|---|---|
| Earlier installed 0.3.3, mode and model unknown | Automatic prompt and tool events | Synthetic crossing | Matching receipt before and after daemon retirement | Test only |
| Private alpha, ordinary disposable profile | Registered commands invoked manually | Target matched, peer quiet | Unverified | Unverified |
| Private alpha, controlled 24-hour gap | Simulated tool events | One urgent advisory, delayed sink | Unverified | Unverified |
| Private alpha, confirmed Astra Persistent Mode | No verified session | Unknown | Unknown | Unknown |

## Runtime boundary

The local experimental app-server JSON schemas were regenerated in a disposable CODEX_HOME. HookStartedNotification identifies the thread, turn and hook run. TurnStartParams allows an open-ended effort string. Persistent approval and persistent thread fields describe other features. No verified Persistent Mode signal was found for the three subscribed hooks. The redacted fixture comparison exercises session_id, optional agent_id and hook_event_name with and without model and effort hints. Unknown stays unknown. No raw prompt, tool payload or entire hook event belongs in evidence.

| Interface | Available to | Limit |
|---|---|---|
| account/rateLimits/read | Signed-in local account reader | Shared balance only |
| ThreadGoalSetParams.tokenBudget | Authorized client with a thread ID | Goal tokens, no verified weekly floor or wall-time budget |
| TurnSteerParams | Client addressing a loaded thread and expected active turn | No established link from this helper to the desktop turn |
| TurnInterruptParams | Authorized client with thread and turn IDs | No verified plugin authority or cancellation of external jobs |
| ThreadCompactStartParams | Client requesting context compaction | No durable handoff guarantee |
| PreModelRequest and PostModelRequest | Diagnostic hooks | [Hook documentation](https://learn.chatgpt.com/docs/hooks) excludes blocking or context injection |

The package uses no goal mutations, steering, interruption or monitoring turns. No enforced spending or time limit is claimed. A user may request a durable handoff. Preserve task requirements, branch and commit, relevant source hashes, candidates, check results, native task IDs and independently running operations. Reconcile these operations before any retry.

## Measurements and repeat procedure

Run `node --test test/persistence.test.mjs`. Fake time advances 86,400,000 ms between samples. A 21% to 4% jump skips two stages and ends one shared point below 5%. The sink waits 25 ms. Timing of the actual crossing inside the gap is unknown. A separate targeted synthetic fixture produces a digest at 42,000 ms, suppresses peer and duplicate attempts and expires after five minutes. This measures fixture issuance, not a model response. A second case reopens SQLite, interleaves worker and parent readings across reset and local midnight, and checks that compaction events trigger no polling.

For live qualification, use an authorized task on a disposable profile in each mode. Record explicit client selection, build, model, pseudonymous recipient, hook count and timestamps. Use the same synthetic crossing and an unrelated control. Compare the code acknowledged in the intended chat with the stored digest locally. Record acknowledgement time minus arming time, observed action, pending operations and observed shared threshold undershoot separately. Never force a real drop. Leave a missing measurement unknown. Do not label a mode supported based on a successful handler exit.

Doctor's observation is recipient-specific. It shows elapsed gaps between committed hooks including idle periods. Sample gaps reflect readings seen by that recipient. No bound exists for unobserved intervals. A healthy shared reader cannot establish another thread's hook activity. A handler write may be retried after a crash before commit.
