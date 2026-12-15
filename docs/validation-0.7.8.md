# Windows sandbox qualification for 0.7.8

December 14, 2026 · Codex CLI 0.177.3 · local candidate

- 111 unit tests and 21 stress tests passed with node --test test/*.test.mjs and node --test test/stress/*.mjs.
- All 15 Windows first-use tests passed. The picker fixture closes a writable connection after checkpointing to remove existing sidecars. A denied-create canary ensures the restriction works. Read-only status reported verified-copy, preview left the database hash unchanged and the packaged prompt handler applied the settings after write access was restored. A separate installation retained its own settings and receipts.
- The clean package probe registered four skills and three untrusted hooks. Manual fixture events exercised warning deduplication, outage, reconciliation, recovery and removal. No real prompt or model turn was submitted.
- The actual restricted shell read the existing 0.7.5 data through the candidate's verified copy. An in-memory preview with a dummy installation identity changed creditStep from 5 to 7 in the preview only. Re-reading returned 5. The existing installation, global instructions and trust were unchanged.
- Simulations rejected expired, modified, replayed, cross-thread and cross-installation lines and ignored worker, plan and tool events. The checksum only checks context. The prompt channel supplies authorization. No temporary extensions are available through this route.

## Still required before declaring live support

In a controlled upgrade, confirm only the intended installation is enabled. Review its hooks. Open a main chat without global setup instructions, use Fuel Status and Fuel Configure, submit one generated line, and verify the stored change from a second chat. Restore the prior value through a new preview. Check that no elevation was requested. Verify how desktop populates agent_id, session_id and prompt. If the event is missing or incompatible, report the limitation and use ordinary PowerShell. Do not relax identity checks or grant automatic trust.

The isolated tests do not prove desktop delivery. No upgrade or rollback of the live profile occurred. See [settings](settings.md) for migration and rollback.

## Tested SHA-256

- Picker ZIP `2567055924e36a2807d1660f623b63eac6694485f4ff68cd3f18be7fb4e1cfe2`
- Windows ZIP `34a33ffaf32205893683ae8c8255d8c746c4926eac19a44c39e4107964a8964f`
