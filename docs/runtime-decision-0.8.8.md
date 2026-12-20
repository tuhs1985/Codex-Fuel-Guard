# Runtime release decision · 0.8.8

**Default on all four targets: external Node 24 with node:sqlite.** Keep bundled artifacts private. The release maintainer at Chaosbrand Workshop owns the runtime checklist and withdrawal decision. A named maintainer must accept ongoing binary patch duty before any bundle is distributed. The owner of a system Node installation applies its patches. Fuel Guard never replaces the system runtime.

| Target | Candidate and decision | Evidence still required |
|---|---|---|
| Windows x64 | Pinned OpenJS Windows x64 archive is eligible for a private experiment only | Desktop upload, extraction, OS application policy and normal-user launch on a machine without Node |
| macOS arm64 | Reject current bundle for portal distribution, oversized member | Compatible smaller artifact, signing, notarization, quarantine, executable mode and native testing |
| Linux x64 | Reject current bundle for portal distribution, oversized member | Supported smaller runtime, libc and mount compatibility, native GUI |
| Linux arm64 | Same size rejection, no inference from x64 | ARM64 architecture, same launch and native tests |

The [inventory](runtime-inventory-0.8.8.md) distinguishes personal upload from the portal. Do not split or disguise binaries. Reject undocumented host interpreters, PATH-only discovery, hook-time downloads and silently substituting an interpreter after a failed integrity check. The separate external picker is an explicit recovery choice.

## Trust and notices

1. Start with [upstream release archives](https://nodejs.org/en/download/archive/v24.24.0) and independently reviewed [Node release keys](https://github.com/nodejs/release-keys). Verify the signed sums, exact signer, source archive, executable and complete license against [pins](../scripts/runtime-pins.json). On December 20, 2026 the retained signed sums verified again with fingerprint 5BE8A3F6C8A5C01D106C0AD820B1A390B168D356. Windows Authenticode verified OpenJS Foundation. This verifies provenance against the retained keyring, not current security suitability.
2. Keep Fuel Guard's MIT license separate. For bundles retain runtime/LICENSE byte-for-byte including all [third-party notices and terms](https://github.com/nodejs/node/blob/v24.24.0/LICENSE). Review any changed component obligations and source requirements before redistribution. External pickers ship no Node binary. Review notices and license scope again if that changes.
3. Verify archive hashes independently of the launcher. Check extracted runtime identity, regular file status, OS policy and SQLite before use. Require matching native evidence and an assigned maintainer per build.

## Patch and withdrawal procedure

Check [Node security releases](https://nodejs.org/en/blog/vulnerability) before each candidate and on advisory notification. If a runtime is affected, unverifiable or unsupported, the release maintainer suspends promotion, identifies affected target/version/digests and with publication authority withdraws affected downloads and posts a version-specific warning. Existing installed copies may still execute. Tell users to disable affected hooks, retain their private ledger and use a separately verified external build with a patched runtime. Never disable OS protections or restore an obsolete daily allowance.

Require independent review of replacement keys, pinned files and notices. Rebuild with a new version and checksums. Repeat integrity, tamper, permission, absent-PATH, migration and native checks before restoring availability. Record owner, advisory, decision, affected hashes and replacement build in the release record.
