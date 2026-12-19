# Guided setup qualification · 0.7.12

The [first chat](../README.md#first-chat-after-installation-and-hook-review), [policy examples](settings.md) and [report guide](../PRIVACY.md) cover the tester workflow. Use a disposable profile. Existing 0.7.9 installations remain in place.

| Local check | Result |
|---|---|
| Windows x64 Node tests including stress | 153 passed, two Unix-only skips |
| Offline Linux x64 Node 24.24.0, unprivileged | 153 passed, two Windows-only skips |
| Windows first-use suite, Codex CLI 0.179.0-alpha.5.1 | 15 passed including denied directory writes, picker fallback links, upgrade from and rollback to 0.7.11 |
| Clean Windows package probe | Four skills and three initially untrusted hooks registered. Manual handlers produced one targeted synthetic crossing. |
| Linux picker, CLI 0.179.0 | Registration, restricted setup, report and previews, three handlers, save and recovery passed. CLI warned about temporary profile PATH aliases. |
| Packaging | Five ZIPs built and checked against adjacent SHA-256 files. External Node required. |

Reproduce with the [first-use harness](first-use.md), Node tests and package probe in the README. Run scripts/first-use-unix.mjs with an extracted target picker and absolute CLI path on an isolated non-root host.

The grant and revoke tests use synthetic account evidence and the packaged hook function under a writable hook identity after restricted previews. Missing current account evidence disables this flow. Desktop accountId availability remains unverified. The partial picker test checks that either visible read-only skill can resolve the installed sibling instructions. Actual skill selection needs a tester.

No live prompts, trust approvals or model turns were used to test delivery. An output claim prevents duplicate test attempts after a lost response. It cannot establish human or model receipt. Native macOS, Linux ARM64, desktop upload and actual desktop permission behavior still need qualification.
