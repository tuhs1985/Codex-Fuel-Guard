# Check monitoring without spending quota

## Early weekly reset · 0.9.3

If the provider moves the reset forward more than one minute before the old period ends, one observation cannot distinguish a refill from bad telemetry. A plausible future weekly timestamp must be within seven days plus one minute. For the explicit Codex weekly bucket, require a rise of at least three percentage points to 90% or more, or a rise of at least 20 points. The sole smaller-rise exception requires an identified, complete 98% or 99% opening followed by two exact 100% readings. A flat 100%, a partial opening or a decline cannot establish that exception. Compare both samples against the last accepted reading. The same signed-in account and exact new reset must appear on two complete readings at least 15 seconds and at most one hour apart. No extra polling or model turns are added. Malformed or missing evidence, outages and inconsistent samples interrupt confirmation.

Fuel Doctor reports `daily.resetCheck` as `insufficient-increase` when a weekly reading arrived but the rise was too small, `unverified-opening` when a full top-up lacks a verified opening, or `awaiting-confirmation` after the first qualifying sample. A failed reader breaks the sequence. Let ordinary callbacks supply the second reading, even across midnight. Previously discarded readings cannot be reconstructed from a later decline. If the old version never recorded enough evidence, wait for independently valid evidence or the normal reset. Do not run the legacy same-day repair against this case. Fresh, identified readings against a verified opening continue weekly coverage and downward alerts immediately. Tentative rises cannot rearm alerts. Five-hour and credit checks continue independently. If a refill is small, the reset moves backwards, account evidence is unavailable or the timestamp keeps changing, use independent evidence. Do not clear storage or assume a new budget.

With daily pacing enabled, a plausible displaced reading marks the day **provisional**. Doctor reports degraded health even when weekly coverage is fresh. The weekly window and daily.observedReset reflect the latest observation. Daily.reset remains the accepted anchor. Daily.used tracks observed declines against the low water mark. It can miss spending between readings. Both left and floor are null. Neither a date change nor two full readings establish an exact daily total.

On confirmation weekly warnings rearm. For an existing accounting day the conservative daily total includes earlier usage plus the decline from 100 to the lower observed post-reset percentage. A weekly reset does not authorize extra daily spending. Existing grants and waivers still apply. The previous advertised reset and minimum appear in daily.earlyReset. Device exchange is unavailable for a day with overlapping reset dates because FG1 cannot represent this history. Retain independent records until a complete new day. A fresh accepted opening on a new day resumes ordinary pacing. A still-displaced opening stays provisional and tracks that day's declines.

If you have independent evidence for today's total, run the installed plugin entry with `request-reconcile --profile TOTAL` from the requesting chat (integer points used, at least observed usage, maximum 200). Review the weekly reading, reset and resulting budget in the desktop dialog. Approval accepts that epoch locally and counts future declines from the accepted reading for a displaced window. A new sample, policy change, timeout or cancellation invalidates the request. Verify read-only status afterwards. Never estimate missing usage from a weekly increase. Without evidence keep the day provisional.


For 0.8.1 check daily.accounting separately from reader health. A healthy local reader can still have provisional cross-device history. Incomplete account or weekly evidence, a changed base policy or an old ledger without periods can prevent a [private handoff](device-handoff.md). A recovery conflict withholds the daily balance. Preserve both files and use independently verified history.

Check runtime.source and runtime.version before troubleshooting. With an external picker, install compatible Node.js 24 with SQLite at a documented platform location. With a private lab picker, missing or modified runtime files, execution restrictions and integrity failures require replacing the artifact or choosing the ordinary picker. Never change system protections to make a lab build run.

The installed skills are fuel-status, fuel-doctor, fuel-configure and fuel-override. Invoke them from the skill picker. Configuration and temporary extensions require explicit requests. Review executable hook commands separately in Settings → Hooks. Trust the intended installation only.

A verified-copy read means SQLite could not open the live store directly. Fuel Guard read a temporary copy including committed WAL changes and checked matching source hashes before and after. This requires readable source files, writable private temp space, no rollback journal and at most 32 MiB of inputs. Changes during capture can prevent the check. This does not verify hook write access. Use --hooks separately when checking registration.

On Unix call `/bin/sh "$entry" status --profile --read-only` with the absolute installed launch.sh path. Add --hooks for registration. Never escalate merely to repeat an inconclusive registration check.

On Windows use the paths in [settings](settings.md) and run the following from the affected project.

```powershell
node $entry status --profile --read-only
node $entry status --profile --read-only --hooks
```

For an initialized profile, storage.databaseBytes and storage.walBytes report main SQLite and write-ahead log file sizes separately. storage.retainedSessions counts stored chat and worker records, including inactive recipients retained for up to 30 days before pruning on refresh. SQLite can reuse free space. No automatic VACUUM runs.

At most once per local day on an uncached refresh, Fuel Guard attempts to remove completed synthetic receipts at least 24 hours old. The sweep is time-limited. Unreadable or malformed files are left alone. An unused request expires after five minutes and the next request replaces it.

With --profile, check installation.id and installation.version first. With --hooks, installation.otherCached lists sibling versions or sources, including disabled rollback copies. A null list means scanning failed. hooks.otherEnabled lists other Fuel Guard sources with enabled registrations in this CLI view. They may still require trust. A remote desktop source can be absent from hooks/list even while running. Missing from that view means unverified. Check Settings → Hooks and this chat's observation timestamps. An entry mismatch means a command points elsewhere. Do not assume another source's trust applies here.

When the data directory exists without a database, failure record or recovery file, status and doctor briefly create and remove an exclusive, empty .fuel-guard-check-* file to test write access. A writable result still requires a first hook. A missing directory stays unverified. Add --read-only to skip the probe. Existing database checks remain read-only. A successful directory check cannot guarantee future SQLite writes.

The second command asks a short-lived local Codex app-server for hooks/list. It does not start a turn or change trust. In the user interface make sure the selected project and profile match. The more detailed `doctor --profile` output can contain local grant history and thread identifiers. Do not post raw output to a public issue.

| Symptom | Next step |
|---|---|
| codex-not-found | Check Get-Command codex.exe, the desktop app and PATH. Restart Codex after fixing PATH. Use --hooks to check the reader CLI version. |
| unconfigured | Verify prior spending and settings, then explicitly enable daily guidance or confirm off. |
| uninitialized | Wait for a prompt or tool hook with a weekly reset time. Session start alone does not open a spending day. |
| invalid-data-path | Check that the plugin data path is a writable directory. Preserve conflicting files for review. If storage cannot hold receipts, only SessionStart issues the fallback alert. |
| hooks missing, duplicate, disabled or review-required | Inspect this profile's installations and Settings → Hooks. Enable only the intended version. |
| hooks unverified | Check the evidence below and desktop Settings → Hooks. A remote source omitted by a local CLI is not evidence of removal. |
| storage-unavailable with access-or-open-denied | Offer an ordinary Windows read-only check once. SQLite may need WAL sidecars even on reads. Never start a second monitor. |
| probe-cleanup-failed | Check directory delete permissions. A zero-byte .fuel-guard-check-* file may remain. Preserve other files. |
| Node.js 24 or SQLite error | Install the standard Node.js 24 Windows build. Check NODE_OPTIONS for --no-experimental-sqlite and restart Codex after correcting the runtime. |
| busy | Retry after the current operation. Preserve SQLite and both sidecars. |
| invalid-data, conflict or unreadable | Stop writes and preserve the profile. Review the independent ledger and [recovery procedure](settings.md). |
| unobserved | Confirm profile and trust. Use a normal task and check the next hook. Running doctor alone cannot create an observation. |
| fresh observation, unavailable reader | Check sign-in and quota access. A later successful hook can report recovery. |
| stale observation, healthy account | This thread may be idle or have no eligible events, while another refreshed the account. Confirm using the affected thread. |
| recovery pending | A verified work event is needed to establish the daily recovery file. |

## When live enumeration fails

The app-server-start reason covers startup or initialization failure. hooks-read means the query or response failed. source-not-listed means the CLI returned no matching plugin ID. Only a live listing with matching source, handler and entry can establish trusted status. Partial listings, disabled handlers, duplicate handlers and modified commands take precedence over fallback evidence.

With --hooks, the fallback recognizes the canonical Codex-generated hooks.state tables in the selected config.toml only. It checks the exact source, event and handler indices. savedTrust=recorded means both saved hashes were present, possibly from an older version. It says nothing about current enablement or whether the hashes still match. not-found means no matching pair was recognized. Unsupported syntax, multiline strings, ambiguous records, unreadable or oversized files can leave the result unknown. No trust changes are made.

Starting in 0.7.9 each successful advisory handler transaction records its time for this recipient, installation and version. activity=fresh covers the last 90 seconds. A stale SessionStart is normal between restarts. No activity can be inferred from older data. Manual invocations can also produce timestamps. Use the desktop hook settings for final verification if the CLI lacks the source.

The maximum observed gap includes idle time. The runtime mode stays unknown on this build. A written output is not proof of receipt. Sandbox tests cover access error classification, real SQLite contention and corrupt data. Disposable profile tests exercise the installed commands without model calls. No automated test grants trust or infers conversational authorization.

## Reliability since 0.8.7

Run the installed entry with `doctor --profile --read-only` for up to 30 local calendar days. Status shows today only. Attempts count automatic uncached quota refreshes, including failed reads. Incomplete required windows count as coverage failures. A cached result, explicit diagnostics and manual device transfers are excluded. Output, lock timeout, storage and exhausted-before-read counts are separate from the refresh denominator. A missing or inaccessible metrics store means unknown history.

One timeout stays quiet when the previous required windows are still fresh and unexpired. This does not authorize spending. Status remains unavailable until a successful read. Repeated failed reads, missing coverage and other errors warn immediately on an eligible advisory hook. Only warned recipients receive a restoration message. No polling is added.

Latency measures the refresh path, including reader setup and response processing. p95UpperMs is a histogram upper bound. An outage starts at the first failed refresh and ends at the next good reading. Duration includes idle gaps. Recoveries and longest completed outage count on the recovery day. Open outages have a separate duration. This estimates observed availability, not provider uptime.

Metrics are best effort. A blocked metrics store cannot block daily accounting. missedRefreshWrites indicates incomplete refresh statistics. A process killed before logging, or an inaccessible profile, can leave events unobserved. A version change starts a new series. Personal support exports omit these records.

### Temporary troubleshooting

Use the same installed launcher as above. Only with the user's explicit consent run `diagnostics --profile on` in an initialized profile. For the next hour, inspect `doctor --profile --read-only --details` locally. The newest 100 events can show discovery, app-server connection and quota RPC times when available. A timed-out stage may have only the total time. No raw error or response is retained. Run `diagnostics --profile off` to clear early. Expiration stops access and collection immediately. The next metrics write removes expired details.
