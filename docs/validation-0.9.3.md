# 0.9.3 local authorization

## Incident review

On December 27 the installed 0.9.0 prompt hook recorded activity inside the five-minute confirmation lifetime. Both profile status and the Windows doctor showed policy revision zero and no waiver. The local session archive available for review ended before the incident. No retained evidence identified the input bytes or a specific rejection branch. The shared ledger recorded the user's authorization separately.

Before changing code, the sandbox regression suite reproduced rejection of a single LF or CRLF on temporary permissions, and rollback when output fails. Context drift (including account, session, version and revision) can also invalidate a preview. A newline remains a hypothesis. Do not replay the user's token or claim that monitoring health proves a write succeeded.

## Tests and boundaries

- `test/multiday.test.mjs` covers DST, two local midnights, skipped days, a narrower overlapping waiver, issuer-only withdrawal, identity gaps and exact expiry. `test/sandbox.test.mjs` adds SQLite recovery, duplicate submissions after missing output, process errors, stale decisions and fabricated hook messages.
- The approval tests substitute the child process result. The Windows preflight loaded PresentationFramework and resolved System.Windows.MessageBox without showing a prompt. Neither result proves human interaction.
- The existing FG1 implementation satisfies the 0.9.3 reconciliation design without a new transfer format. The storage and handoff suites check private input, compatibility, duplicate and lost responses, crash recovery, transactional revalidation and synthetic three-device convergence. The transfer tests now also exclude multi-day authority. No transfer to another device was performed.
- Use `npm run qualify -- --variant=universal --require=alpha` from the clean candidate commit. The full Windows runner includes upgrade and rollback with the 0.9.2 universal ZIP. Keep native Desktop testing separate.

## Native checklist (open)

In an isolated installed profile with fresh verified daily accounting, request a shared waiver ending after the next local midnight. Verify the local date, zone, UTC expiry, scope and requesting thread. Decline, close and time out separate requests and check for an unchanged policy revision each time. Approve one request yourself. Read back the revision and expiry, restart, check a second chat, then withdraw from the original thread. Repeat with a thread-only waiver and confirm that another thread receives no permission. Keep normal usage and quota warnings enabled. Record OS, plugin digest, outcome and failure category only. Do not share account data, prompts or raw logs.

## Original Windows x64 qualification before issue 5

Clean implementation commit `2f0deb92c932539a09ef7104a03e7efcc617c867`, Node 24.17.0. The universal alpha gate passed. SHA-256 of `fuel-guard-0.9.3-universal-picker.zip` is `ba698a101bf05e3d947dcf6247492658096926034aae442b37570cf838b4b366`.

231 functional passes, 2 expected Unix skips, 44 tracked incidents, 21 stress passes, 11 of 11 mutations detected and 23 first-use passes. The 48-recipient burst delivered once to every recipient with no lock or quota timeout and a maximum of 1,898 ms. Handoff replay covered 160 ledgers, 960 orders and 5,760 previews. All five packages built. Reset and upgrade probes passed. The first development run exposed an obsolete incident label and an archive check requiring a new module in pre-0.9 versions. Both were corrected before clean qualification.

A separate Windows CLI probe (0.180.0-alpha.5.1) saw three untrusted hooks and four skills twice. Read-only status, doctor binding and three PowerShell echo launches passed in a disposable profile. Codex skipped PATH alias creation under the temporary directory. No live upgrade or trust changes. No independent Desktop or non-Windows native result is claimed.

## Issue 5 replacement candidate

Windows x64, Node 24.17.0, clean implementation commit `f41123172ee2ecf7783f898fe5531299efac0bff`. The replacement `fuel-guard-0.9.3-universal-picker.zip` has SHA-256 `510060474f4dbb56cd10229f3e099078d0b7593323400be094b49b1a5c65d935`. The earlier 0.9.3 candidate above is superseded.

[Dan's issue #5](https://github.com/tuhs1985/Codex-Fuel-Guard/issues/5) was reproduced against both extracted universal packages with synthetic snapshots. The old minimum rise of three points was impossible from 98% or 99%. Both openings previously returned unknown then uninitialized. The corrected package returned active on both days for 98%, 99% and the unchanged 97% control. For the small rise only, two exact full readings must corroborate the new reset against an identified opening. Missing historical evidence cannot be inferred from a later decline.

The full universal alpha battery passed with 237 functional passes, 2 Unix-only skips, 45 tracked incidents, 21 stress passes, 11/11 mutations detected, 23 first-use passes, all five package builds, handoff, upgrade and reset probes. All 48 recipients received one warning with no lock or quota timeouts (maximum 1,833 ms). The isolated Codex CLI probe also passed with the same temporary PATH alias warning as before. No new native macOS, Linux or live Desktop results are claimed. The independent [0.9.2 results](https://github.com/tuhs1985/Codex-Fuel-Guard/pull/3#issuecomment-8120227544) apply only to the older digest.

## Provisional accounting candidate · 2026-12-27

Supersedes the candidates above, including their same-day active result. Clean Windows x64 build `cfd62288256a595dd13fb59fe8b27296cb3cda52`, Node 24.17.0, universal picker SHA-256 `d98662b4a1797b92b5096ba4da01fb174f8bd750934bc735561689ef00ecc528`.

The first run on 084cf0d exposed a scheduled deadline following a retracted date change. The corrected build counts the new period's 91 points and keeps the gap visible. When the displaced date persists across the deadline, it preserves the original alert receipt and counts 26 to 9 to 8 as 18 points once. A separate temporary-directory experiment placed test executables in the project, triggering the project exclusion in three discovery cases. All passed with ordinary isolated fixtures.

- `npm run qualify -- --variant=universal --require=alpha` passed. 245 functional passes, two Unix-specific skips, all 47 incident checks, 22 stress tests, 13/13 mutations caught, handoff, upgrade, reset, 23 first-use tests and five package builds passed. All 48 concurrent recipients received one alert each. Maximum latency 1,819 ms with zero errors, lock timeouts or quota timeouts.
- All 389 offline simulations passed in qualification and again using the extracted universal ZIP as the module directory. All 17 early-reset tests passed against that ZIP too. The 360-case matrix confirmed 6/180 actual resets and 0/180 date-only moves by the second callback. Every fresh displaced observation retained weekly visibility and withheld same-day headroom. Hidden totals of 6, 10 and 22 all yielded 6 observed points. Reconciliation approval and cancellation used a mocked dialog.
- These deterministic provider simulations qualify the rare crossing cases instead of waiting for natural events. Counts describe the chosen grid only. Native Windows Codex CLI 0.180.0-alpha.5.1 listed three untrusted hooks and four skills in a disposable profile. Read-only status and three shell echo launches passed despite the temporary PATH alias warning. No native macOS, Linux, live Desktop receipt or field reliability qualification is inferred. Installed 0.9.0 was left in service.
