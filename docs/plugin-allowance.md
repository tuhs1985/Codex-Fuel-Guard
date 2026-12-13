# Historical policy for 0.3.3

For the private alpha use [settings and migration](settings.md). The original build paths, defaults and sample commands below apply only to the v0.3.3 tag.

This branch uses local calendar days and one shared SQLite record in the Codex profile's PLUGIN_DATA directory. This is a local monitor. Other devices and other Codex profiles do not share its lock or overrides. Observed declines include every consumer of the same weekly allowance. They cannot establish task costs.

## Build and verify

Run from the plugin checkout with Node 24 on Windows.

    node --test test/*.test.mjs
    node scripts/probe-plugin.mjs
    node scripts/probe-plugin.mjs --advisories

The probes build separate .local/rc-0.3.3-shadow and .local/rc-0.3.3-advisories marketplaces and install into throwaway profiles. Neither writes the 0.2.2 .local/plugin-market source. Both use the same plugin ID. Never point the probe at a signed-in profile. The shadow build records warnings silently except for explicitly armed tests. The advisory build emits context only at existing hook boundaries and retries a failed output write on a later eligible event. A successful stdout write cannot prove model consumption. The plugin is the current monitor. Keep your independent spending ledger for verification.

## What the plugin monitors

- Read planType for the Codex bucket. Pro and prolite use weekly pacing advice. A single weekly window on recognized Pro maps the absent five-hour window to not-applicable. An actual five-hour window always takes precedence. Plus and unknown plans retain conservative checks. Plan names do not establish a price or a billing tier.
- Quota warnings retain the 20%, 10%, 5% stages, coalescing and recovery logic. Short windows prioritize completing work. Pro weekly advice prioritizes pacing, then completion and handoff. Credit warnings remain independent at 25-credit boundaries. No credit reading authorizes additional daily spending.
- After initial reconciliation or a verified date change, the first fresh weekly observation at UserPromptSubmit or PostToolUse starts the day. SessionStart alone does not establish a baseline. The host's local time zone determines midnight, including daylight-saving changes. If the zone changes, the previous budget remains until both calendars advance. This can extend a day during travel. Doctor shows the effective date and zone.
- Start with 15 weekly percentage points. Use the lowest remaining reading since baseline to prevent refunds on upward jitter. Preserve prior consumption across a weekly reset and count new-period usage from 100%. Treat reset times within 60 seconds as the same period. Missing reset IDs, stale data, detected account switches or inconsistent reset changes make available daily points unknown. Account switches can only be recognized when identity is supplied.
- Once per recipient and applicable policy revision, warn at 5 points left, request a checkpoint at 2, and ask for explicit additional authorization at 0. A jump produces the most urgent warning. Boundary delays, missing events and concurrent work can cause overshoot. This does not interrupt a turn or enforce a provider-level spending cap.

## Outages and recovery

Advisory hooks report a failed quota read, missing required coverage or uncertain daily accounting once per recipient. A ledger import requirement can add one specific follow-up. The first healthy observation for that recipient reports recovery. Shadow events never acknowledge live alerts. Submission failures roll back SQLite receipts. No warning is guaranteed when hooks never fire, identity is invalid, output is blocked, the process is killed or the directory cannot store even a small deduplication marker. Check doctor and the last hook timestamp independently in those cases.

The daily-recovery.json file in PLUGIN_DATA holds the day's counters, account binding, grant history and a snapshot of daily receipts. It contains local thread identifiers and should stay private. Each changed accounting record is flushed to a temporary file and renamed under the SQLite writer lock before commit. Receipt-only changes remain in SQLite until the next accounting change. A lost database can therefore cause repeated warnings. SHA-256 checks detect accidental changes. They cannot detect an intentional rewrite or a rollback of both files together.

- Missing SQLite with a valid recovery file requires a new quota read. A bound account must match before spending is known. A confirmed switch makes the day uncertain.
- With neither usable copy, the first work day is provisional, including on a new installation. Doctor shows ledger-required and no spendable balance. Reconcile explicitly below or wait for a genuine new local day. Overrides cannot unlock a provisional day.
- A valid primary repairs a missing or damaged backup. Conflicting valid copies, unreadable SQLite and unsafe storage require manual review. Preserve both files and the WAL, pause hooks, compare against the independent ledger, then restore a verified consistent set. If uncertain, preserve the originals separately, start with empty plugin data and reconcile using verified usage. Never restore an old grant without checking revocations.
- Recovery does not reconstruct missed samples, per-thread delivery history or activity on other devices. A hook cannot prevent overshoot between boundaries.

## Commands

Use the installed plugin entry point for live data and a separate data directory for development. Use the actual granting thread's CODEX_THREAD_ID. Commands never infer identity from a directory. The examples use a hypothetical date and require explicit authorization for the chosen scope.

    node src/plugin.mjs doctor DATA_DIR
    node src/plugin.mjs override DATA_DIR 2026-12-13 thread 20 --user-authorized
    node src/plugin.mjs override DATA_DIR 2026-12-13 shared floor=50 --user-authorized
    node src/plugin.mjs override DATA_DIR 2026-12-13 thread revoke --user-authorized
    node src/plugin.mjs override DATA_DIR 2026-12-13 shared revoke --user-authorized

Use the date shown by doctor. A numeric override is the total for that day (16–100), never an increment. A weekly floor converts to a total using measured spending and the lowest remaining reading. The larger of the applicable limits wins. Revoke a scope to remove its extension. Thread permissions do not follow independent worker IDs. All participants see the same spent points. Additional spending by an authorized thread can leave others at zero. Overrides expire with the current budget day. The current day's log records the issuer, scope, amount and time. The flag records an operator decision and cannot authenticate user intent.

## Midday migration

Before relying on a new monitor, compare its baseline and current usage with the existing ledger. A fresh database cannot infer earlier spending. After the first observation, carry forward the verified baseline, total spent and current weekly reset from the ledger. For example, a 69% start with 5 points consumed would use

    node src/plugin.mjs reconcile DATA_DIR 2026-12-13 69 5 1797655045 --from-ledger

This requires a fresh reading, matching date and reset, and cannot reduce recorded usage or clear existing overrides. Reapply only still-valid explicit permissions from an external ledger in the proper scope. The plugin never parses prompts or edits Obsidian. No migration has been applied to the installed profile.

## Controlled upgrade checklist

1. Run the full suite and both probes. For the 0.3.0 rehearsal run `node scripts/rehearse-plugin.mjs ABSOLUTE_SQLITE_PATH` away from midnight or a weekly reset. The source opens read-only. SQLite backup creates a temporary private copy, substitutes a fixture account binding and simulates migration, loss and a different account. The temporary copy is removed on exit.
2. Preserve your independent ledger. If upgrading from the original daemon, retire its startup and hooks after confirming plugin delivery. Record the live baseline, spent points, reset and valid grants. Pause preview hooks, back up SQLite consistently using its backup API and retain the exact old package. Never mix writers from both plugin versions.
3. Install the staged advisory build only during the approved window. Review trust for all three handlers. Check that doctor reports backed-up after a real work event, verify the ledger and both project receipts, and confirm one targeted synthetic receipt with another recipient silent. Check again after a restart and local midnight.
4. Roll back if identity, accounting, health or delivery differs. Pause preview activity, preserve the entire candidate data directory separately, and restore the prior build with the matching pre-upgrade SQLite backup in a clean preview data directory. Reconcile intervening usage and permissions against the independent ledger before relying on it.

## Earlier validation (0.3.0 development)

87 tests passed on Windows. Fixtures exercised Berlin and New York midnights, daylight-saving boundaries, travel, reset jitter, missing telemetry, concurrent sessions, scoped grants, revocation, migration and warning delivery failure. Isolated PowerShell probes validated both packaging modes. The read-only live sample reported prolite with weekly and credit data and no five-hour window. Plus is fixture-tested. See the [release validation](plugin-stress.md) for subsequent live results.
