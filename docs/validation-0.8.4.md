# 0.8.4 confirmation patch

Daniel reported that ChatGPT Desktop on Apple Silicon delivered a single trailing LF with otherwise exact confirmation lines. His repaired 0.8.2 installation successfully delivered a standard synthetic warning and accepted daily setup and reconciliation. This is independent evidence for that modified installation only.

Version 0.8.4 normalizes one LF or CRLF before parsing and comparing save and test prompts. All bodies still pass through the existing preview and exact comparison. We extended the original proposed scope to include credit intervals, thresholds and combinations because the setup guide saves dailyLimit=off and creditStep=5 together. Temporary permissions, device transfer and pause policy have no changes.

Six end-to-end fixture checks failed before the fix. All 26 sandbox tests passed afterward, including combined saves, ledger reconciliation, replay, wrong profile, wrong recipient, expiry, extra text, repeated endings and single delivery. Windows and offline Linux x64 each passed 199 tests with two opposite-platform skips. All 17 Windows first-use tests and the Linux isolated CLI rehearsal passed. Both packaged tests send a combined save with LF and a gap confirmation with CRLF. The Linux CLI warned about PATH aliases under the disposable temporary home.

## Independent Apple Silicon retest · December 20, 2026

[Daniel (LynxTWO) reported both checks passed](https://github.com/tuhs1985/Codex-Fuel-Guard/issues/1#issuecomment-7889400754) on the [0.8.4 Mac beta](https://github.com/tuhs1985/Codex-Fuel-Guard/releases/tag/v0.8.4-mac-beta). GitHub issue #1 was closed as completed.

| Check | Native observation |
|---|---|
| Synthetic gap | A simulated drop from 21% to 4% produced one 5% checkpoint warning in chat. The receipt arrived and the follow-up check produced no duplicate. |
| Daily limit | Fuel Guard accepted the confirmation. Read-only status showed the saved limit was active. |

This is partial native evidence for 0.8.4 only. The retest did not establish the exact line ending, combined setup, reconciliation, SessionStart, live trust enumeration, clean install, cross-project isolation, restart persistence or uninstall. Archive hash and runtime versions were not reported in the retest. Keep full qualification open and collect separate evidence for 0.8.5.
