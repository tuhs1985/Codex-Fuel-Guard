# Fuel Guard 0.2.2 shadow trial

Historical trial record. For the current branch use [0.3.0 allowance and isolated packaging instructions](plugin-allowance.md). Current build scripts leave the registered 0.2.2 marketplace untouched.

This package records advisory decisions locally. Real crossings and failures stay silent. A single explicitly armed synthetic test can emit additional context on PostToolUse. There is no switch to enable production delivery. Keep the Windows daemon, startup entry, global instructions and original trusted handlers enabled.

## Reproduce in isolation

Use ordinary Windows PowerShell from the plugin worktree with Node 24 and the App-managed Codex executable.

    node --test test/plugin.test.mjs
    node scripts/probe-plugin.mjs
    node scripts/benchmark-plugin.mjs

The probe builds .local/plugin-market and installs into a fresh ignored .local/isolated-* profile. It lists handlers from two directories and runs the commands returned by hooks/list through PowerShell with synthetic inputs. The benchmark uses ordinary Windows sign-in for one short-lived stdio account/rateLimits/read and checks the second process hits the cache. It prints a private test data path for doctor. Neither script changes trust or starts model turns. Test directories contain private quota data. Keep them out of Git.

## Live trial procedure

The following commands are for the separate live trial. The lab probe above already built the marketplace. Keep the worktree in place while installed. Use the signed-in Windows profile, without an isolated CODEX_HOME override.

    Set-Location 'C:\AI\Projects\codex-fuel-guard-plugin'
    $codexExe = Get-ChildItem "$env:LOCALAPPDATA\OpenAI\Codex\bin\*\codex.exe" | Sort-Object LastWriteTime -Descending | Select-Object -First 1 -ExpandProperty FullName
    & $codexExe plugin marketplace add .\.local\plugin-market --json
    & $codexExe plugin add fuel-guard-preview@fuel-guard-lab --json

Check that the installed version is 0.2.2. Review SessionStart, UserPromptSubmit and PostToolUse under Fuel Guard preview (shadow) in Codex Hooks settings. Trust only the reviewed definitions. Observe two normal projects during existing work. Verify the original guard remains ready and only its production warnings can reach the model.

## Read-only diagnostics

Pass the directory Codex provides as PLUGIN_DATA to the preview. To locate it after the first hook, look for shadow.sqlite or shadow-failure.json under the active Codex profile. Exclude lab and benchmark directories. From this checkout run

    node src/plugin.mjs doctor 'C:\path\to\plugin-data'

Compare counts and timestamps before and after real events. Check last.event, recipient fingerprint, cached flag, elapsedMs and history for duplicate decisions. The last 64 would-be warnings retain threshold, bucket key, event, time and hashed recipient. The private Guard state contains actual session IDs for deduplication. No prompts, tool results or project paths are stored. Keep this database separate from the earlier preview.sqlite and production state.

Health distinguishes unobserved, healthy, degraded, unavailable, stale and storage-unavailable. Missing five-hour data alone degrades coverage even when weekly and credits are fresh. Compare fresh readings to Windows fuel-guard status. Last failure retains a sanitized category and time after recovery. Missing files can also mean untrusted hooks, missing PLUGIN_DATA or unwritable storage. Verify hook trust before assuming healthy silence.

## Time and failure behavior

The process reserves about 800 ms of the three-second hook timeout for launch, cleanup and scheduling. Input, lock retries and quota refresh share a 2,200 ms process-relative budget. SQLite retries asynchronously. The reader receives at most 1,700 ms of remaining time and abort closes its child. A failed refresh suppresses decisions for the 15-second cache interval. Storage failures and timeouts let Codex continue. Synchronous filesystem stalls and Windows scheduling can still exceed the outer limit. No polling occurs between hooks. A long tool-free interval can delay detection. A single SQLite row still rewrites session state. Measure scaling and account changes before any cutover.

## Evidence and rollback

On 2026-12-13 all 74 branch tests passed. Eight simultaneous processes shared one synthetic read across four recipients. A simulated 350 ms lock followed by a stalled read ended in about 660 ms with a 650 ms test budget. The isolated installed handlers recorded one 10% decision each and emitted nothing on initial or repeat calls. Windows took 635 ms cold and 54 ms cached. Weekly and credit readings matched the independent guard. Five-hour data was unavailable. Discovery in both lab directories showed untrusted handlers. Automatic execution and cross-project sharing in the signed-in App remain unverified.

To remove just this trial, remove the preview plugin and then its dedicated marketplace if unused. Verify original hook settings and daemon status. No startup changes are required.

    & $codexExe plugin remove fuel-guard-preview@fuel-guard-lab
    & $codexExe plugin marketplace remove fuel-guard-lab
The original 0.2.0 test bypassed the shell and missed a PowerShell parser error. The 0.2.1 probe reproduced that failure before the fix and verified all three commands after adding the call operator. Recheck trust after upgrading. Automatic execution still requires a fresh record in the actual profile.

## One-time delivery check

From the intended root chat, run the installed 0.2.2 plugin.mjs with arguments arm-test and the absolute preview data directory. The command uses CODEX_THREAD_ID. Never supply a guessed ID. The next matching root PostToolUse within five minutes simulates a 21% to 20% crossing in a separate in-memory Guard. Other threads and workers cannot claim it. The output is fixed test text with a random 16-character lowercase hex receipt. No real threshold or balance is changed.

To prove delivery, compare SHA-256 of the receipt seen in model context to digest in delivery-test.json. The file alone proves only issuance. The hook claims its random nonce before output to prevent duplicate attempts. If delivery is lost, the test requires explicit rearming. A small delivery-*.claim file remains per test in the private plugin directory. Use scripts/probe-plugin.mjs to exercise the isolated installed command without relying on the live profile.
