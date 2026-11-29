# Credit balance implementation plan

**Goal:** Implement the user's approved 25-credit boundaries and deploy locally once verified. Commits were held through review; the user subsequently authorized commit and push on November 29, 2026.

**Architecture:** Add one credit record per returned account bucket, independent of allowance windows. Existing pending/acknowledge and hook/steer transports deliver advisory notices. No model calls, currency conversion, or session stop parser.

**Specification:** Baseline silently; fire at downward crossings of nonnegative multiples of 25, including zero. Coalesce large drops. Preserve exact decimal balance strings and compare without floating-point rounding. Suppress noisy repeat crossings until recovery by a full 25-credit band for two samples. Persist across restart. Unknown and unlimited balances do not trigger numeric notices. Report balances in status. “Go until 250” is a user instruction acted upon when the 250 notice arrives, not a new watchdog hard stop.

**Files:** src/credits.mjs (decimal parsing and balance state), src/core.mjs (snapshot/state/pending integration), src/daemon.mjs and src/cli.mjs (status and scoped synthetic credit test), src/install.mjs (owned-module uninstall list), test/credits.test.mjs and test/daemon.test.mjs, docs/credit-balance.md, README.md, scripts/update-credit-balance.mjs (verified Windows deployment with rollback).

**Review focus:** fractional boundaries, missing windows/balances, top-up noise, multi-bucket/session isolation, persisted acknowledgements, old-state migration, actual provider failures, preserved trusted integration and one Windows daemon.

- [x] Verify installed version/schema and read-only balance.
- [x] Write and run failing tests for independent credit parsing, decimal boundaries, persistence, recovery and notices.
- [x] Implement credit state and route through existing pending/acknowledgement; test full suite (67 pass).
- [x] Add fake IPC coverage and credit-specific synthetic receipt without altering real credit state.
- [x] Document behavior/limits; deployment script includes protected integration checks and module restoration. Preflight failed safely without stopping the old daemon; actual deployment remains pending the user's ordinary Windows command.
- [x] User deployed from ordinary Windows. Confirmed healthy PID 50280, fresh real credit status, an exact-ID synthetic 250-credit receipt, and a natural 475-credit notice in this existing task. Source was held uncommitted until the user's later explicit commit/push authorization.

Execution is inline in this existing workspace to preserve the earlier uncommitted advisory repair. User explicitly requested implementation and live rollout; no additional design or commit approval is inferred.
