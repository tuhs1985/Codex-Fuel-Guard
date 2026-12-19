# Runtime decision for Fuel Guard 0.7.11

## Host runtime review

The [hook documentation](https://developers.openai.com/codex/hooks) describes PLUGIN_ROOT and PLUGIN_DATA. The [plugin packaging guide](https://developers.openai.com/plugins/build/plugins) covers scripts and skills. Neither documents a stable host Node executable path, SQLite version or availability to both hook and skill processes on Windows x64, macOS arm64 or Linux x64/arm64. [Desktop-only MCP guidance](https://developers.openai.com/plugins/deploy/desktop-only) does not establish that contract either. Reject private Codex runtime paths and shell PATH guesses on all four targets. Re-evaluate only with a documented entry point and tests in both contexts.

## Decision

Keep the ordinary picker ZIPs on external Node 24 with built-in SQLite. Use the platform paths in [compatibility](compatibility.md). Maintain private prototypes separately. No release may claim self-contained operation until real import, restart, all hook and skill paths, security and maintenance gates pass on that target. If a private bundle is damaged or blocked, stop its launcher and offer the ordinary package explicitly. Never fetch or replace a runtime during a hook.

## Release gates

| Target | ZIP bytes | Runtime bytes | Portal size check | Current delivery |
|---|---:|---:|---|---|
| Windows x64 | 37,223,742 | 91,081,032 | Within limits | External Node in Program Files. Bundle stays in private testing |
| macOS arm64 | 41,968,551 | 122,846,176 | Member too large | External native Node through Homebrew or /usr/local. Experimental |
| Linux x64 | 47,908,910 | 126,954,960 | Member too large | External Node in /usr/local/bin or /usr/bin. CLI tested |
| Linux arm64 | 47,252,621 | 123,456,600 | Member too large | Same external locations. Experimental |

The [submission portal limits](https://developers.openai.com/plugins/deploy/submission-errors) include 100 MB compressed, 100 MiB per file, 512 MiB extracted and 5,000 members. The builder checks all four. A small ZIP does not solve the individual file limit. Do not split or hide executables to bypass validation. The personal desktop uploader is a separate route. Acceptance there is unknown. No upload, publication, installation into the real profile or trust change was authorized for this experiment.

### Origin and maintenance

The input is [official Node 24.24.0 LTS](https://nodejs.org/en/download/archive/v24.24.0). scripts/prepare-runtimes.ps1 verifies the [signed sums](https://nodejs.org/dist/v24.24.0/SHASUMS256.txt.asc) with [Node release keys](https://github.com/nodejs/release-keys), an explicit signer fingerprint and pinned archive hashes. The verified release signer was 5BE8A3F6C8A5C01D106C0AD820B1A390B168D356. Windows Authenticode reported Valid for OpenJS Foundation. The separate scripts/runtime-pins.json pins each extracted binary and exact LICENSE. Only those two runtime files enter a lab build. Keep the entire [Node license and third-party notices](https://github.com/nodejs/node/blob/v24.24.0/LICENSE) with the runtime, including copyright, permission text and component conditions. Fuel Guard's MIT license applies to its own code. Recheck updated notices and compliance before distributing any binary.

The proposed patch owner is the Chaosbrand Workshop release maintainer. Require an identified maintainer before distribution. Review Node security advisories before every release and on notification, pause affected builds, rotate version, keys and pins through reviewed changes and repeat all tests before replacement. No runtime self-updater. An embedded digest detects corruption against the reviewed launcher. It cannot authenticate a replacement of both code and binary. Review package provenance separately.

On Windows the launcher checks the pinned file with .NET SHA-256 under terminating error handling before starting the interpreter. On POSIX the launcher checks for a regular executable, refuses symlinks, verifies SHA-256 via an absolute utility path and starts the exact file. Mac uses /usr/bin/shasum and Linux uses /usr/bin/sha256sum. A trusted launcher cannot guarantee the OS will allow execution. The lab ZIP uses Unix mode 0755 for runtime/node. Confirm actual extraction, executable bits, Windows application control, macOS signing, notarization and quarantine, Linux mount policy and libc compatibility on the intended client. Never disable security controls. No native ARM64 validation was possible on this host.

## Reproduction

From a Windows checkout with build Node 24, Python 3, tar, Git for Windows and a reviewed gpgv path, run these explicit build operations.

```powershell
.\scripts\prepare-runtimes.ps1 -Gpgv 'C:\Program Files\Git\usr\bin\gpgv.exe'
node scripts/prototype-runtimes.mjs
```

The first step fetches public release files. The second verifies cached input pins and writes only to ignored .local storage. The first output line identifies the lab folder. The ordinary package-all command never embeds a runtime. Extract one matching lab ZIP to a clean private folder with a mode-preserving extractor. Run `node scripts/probe-bundle.mjs <absolute-extracted-folder> <absolute-codex-executable>` from the checkout. Test only reviewed local artifacts. The harness uses a new temporary catalog and profile, invokes resolved handlers manually and corrupts only a disposable installed copy. A separate unsigned-in CLI process exercises a cold first observation. For the Linux no-Node check run the probe itself using the verified extracted runtime in an offline non-root Debian container with no node command. A build Python dependency is unnecessary for users.

## Measured results

| Fixture | Cold signed-out SessionStart | Six SQLite writers | Fresh process handlers with cached reading |
|---|---:|---:|---:|
| Windows x64 CLI 0.179.0-alpha.5.1 | 738 ms | 307 ms | 512–542 ms |
| Linux x64 CLI 0.179.0 | 327 ms | 158 ms | 286–300 ms |

These are single-run measurements with 3,000 ms handler deadlines. Both imported a local catalog generated from the picker and restarted interpreter processes with retained SQLite evidence. Windows hid system Node from the child PATH and redirected Program Files. Linux used node-free Debian bookworm-slim. Cold checks observed the expected signed-out reader failure. Six workers shared one simulated quota read, three callbacks persisted receipts and later processes verified recovery. Altered and missing runtimes failed closed. Linux also rejected denied execution. Native desktop restart, signed-in response latency, the personal uploader and ARM64 execution remain untested.

The standard external builds passed 146 unit and stress tests per OS with two platform-specific skips each, all 15 Windows first-use tests including 0.7.10 rollback, the Windows clean package probe and the Linux x64 CLI restricted profile probe. A Codex warning about PATH aliases under temporary homes was expected. Neither probe auto-trusted hooks or started a model turn.
