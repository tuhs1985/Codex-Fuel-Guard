# 0.8.4 confirmation patch

Daniel reported that ChatGPT Desktop on Apple Silicon delivered a single trailing LF with otherwise exact confirmation lines. His repaired 0.8.2 installation successfully delivered a standard synthetic warning and accepted daily setup and reconciliation. This is independent evidence for that modified installation only. SessionStart, live enumeration, packaged 0.8.4 and native gap delivery still require verification.

Version 0.8.4 normalizes one LF or CRLF before parsing and comparing save and test prompts. All bodies still pass through the existing preview and exact comparison. We extended the original proposed scope to include credit intervals, thresholds and combinations because the setup guide saves dailyLimit=off and creditStep=5 together. Temporary permissions, device transfer and pause policy have no changes.

Six end-to-end fixture checks failed before the fix. All 26 sandbox tests passed afterward, including combined saves, ledger reconciliation, replay, wrong profile, wrong recipient, expiry, extra text, repeated endings and single delivery. Windows and offline Linux x64 each passed 199 tests with two opposite-platform skips. All 17 Windows first-use tests and the Linux isolated CLI rehearsal passed. Both packaged tests send a combined save with LF and a gap confirmation with CRLF. The Linux CLI warned about PATH aliases under the disposable temporary home.

For native retest update the existing test source, review hooks and use fresh previews. Confirm the combined setup in a disposable profile, verify readback and observe the gap warning once. Check a second project and restart for duplicates. Keep personal settings, codes and balances private.
