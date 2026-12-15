# Check monitoring without spending quota

The installed skills are fuel-status, fuel-doctor, fuel-configure and fuel-override. Invoke them from the skill picker. Configuration and temporary extensions require explicit requests. Review executable hook commands separately in Settings → Hooks. Trust the intended installation only.

A verified-copy read means SQLite could not open the live store directly. Fuel Guard read a temporary copy including committed WAL changes and checked matching source hashes before and after. This requires readable source files, writable private temp space, no rollback journal and at most 32 MiB of inputs. Changes during capture can prevent the check. This does not verify hook write access. Use --hooks separately when checking registration.

For a direct check use the paths in [settings](settings.md) and run the following from the affected project.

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
| hooks unverified | Check the installed Codex App location and normal local permissions. No assumption about trust is possible. |
| storage-unavailable with access-or-open-denied | Offer an ordinary Windows read-only check once. SQLite may need WAL sidecars even on reads. Never start a second monitor. |
| probe-cleanup-failed | Check directory delete permissions. A zero-byte .fuel-guard-check-* file may remain. Preserve other files. |
| Node.js 24 or SQLite error | Install the standard Node.js 24 Windows build. Check NODE_OPTIONS for --no-experimental-sqlite and restart Codex after correcting the runtime. |
| busy | Retry after the current operation. Preserve SQLite and both sidecars. |
| invalid-data, conflict or unreadable | Stop writes and preserve the profile. Review the independent ledger and [recovery procedure](settings.md). |
| unobserved | Confirm profile and trust. Use a normal task and check the next hook. Running doctor alone cannot create an observation. |
| fresh observation, unavailable reader | Check sign-in and quota access. A later successful hook can report recovery. |
| stale observation, healthy account | This thread may be idle or have no eligible events, while another refreshed the account. Confirm using the affected thread. |
| recovery pending | A verified work event is needed to establish the daily recovery file. |

The maximum observed gap includes idle time. The runtime mode stays unknown on this build. A written output is not proof of receipt. Sandbox tests cover access error classification, real SQLite contention and corrupt data. Disposable profile tests exercise the installed commands without model calls. No automated test grants trust or infers conversational authorization.
