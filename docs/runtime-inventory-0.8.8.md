# 0.8.8 runtime inventory · task 1B.1

Checked December 20, 2026 against the four retained 0.7.11 lab archives. These results apply only to those prototypes. The installed 0.8.7 and its released packaging strategy remain unchanged.

## Host and distribution contracts

The [hook reference](https://developers.openai.com/codex/hooks) and [plugin packaging guide](https://developers.openai.com/plugins/build/plugins) document PLUGIN_ROOT and PLUGIN_DATA for locating plugin code and writable data. I found no guaranteed host Node executable, version, SQLite module or common runtime path for both hooks and skills. Use the external Node 24 builds as controls. Never select private application internals, a project executable or a downloaded hook-time dependency.

The [manual ZIP workflow](https://help.openai.com/en/articles/20001256-plugins-in-chatgpt) describes personal import and creator updates. The earlier 780 MB chooser label only describes the selection UI. No bundled-runtime acceptance, extraction modes or launch permissions were verified on that route. Personal import of the small external-runtime Windows picker does not qualify these larger archives.

For the [submission portal](https://developers.openai.com/plugins/deploy/submission-errors), use the conservative 100,000,000-byte compressed ceiling, 104,857,600 bytes per member, 536,870,912 bytes expanded and 5,000 entries. Require a readable unencrypted ZIP, relative slash-separated paths, at most 20 segments and no ambiguous, conflicting or duplicate names after normalization. Expect regular files and directories only. Before submission verify current path length and compression support on the intended route. The local inventory checks a subset of these rules for the existing file-only archives. It cannot simulate portal acceptance.

## Rechecked Node 24.24.0 prototypes

| Target | ZIP bytes | Expanded bytes | Node bytes | File mode in ZIP | Numeric portal result |
|---|---:|---:|---:|---|---|
| Windows x64 | 37,223,742 | 91,384,316 | 91,081,032 | 0644 | Within limits |
| Apple Silicon | 41,968,551 | 123,142,349 | 122,846,176 | 0755 | Member exceeds cap by 17,988,576 bytes |
| Linux x64 | 47,908,910 | 127,251,106 | 126,954,960 | 0755 | Member exceeds cap by 22,097,360 bytes |
| Linux arm64 | 47,252,621 | 123,752,752 | 123,456,600 | 0755 | Member exceeds cap by 18,599,000 bytes |

The [machine-readable inventory](runtime-inventory-0.8.8.json) records the ZIP, input archive, embedded runtime and runtime license SHA-256 values. All four Node archives, binaries and licenses matched [the pins](../scripts/runtime-pins.json). The ZIP hashes are a fresh baseline. See [prior provenance checks](runtime-0.7.11.md) for the historical signer verification. Hash comparison here does not repeat signature validation or establish current patch suitability.

## Reproduction and unresolved checks

Run `python -I scripts/inventory-runtimes.py .local/runtime-0711/lab-lLbopQ` from this checkout or supply an equivalent retained lab folder with the pinned input archives in its parent. Compare the parsed JSON to the inventory. This offline inspection does not extract, install or launch any runtime.

- Windows uses the standard Program Files Node installation. Before considering the embedded candidate, verify extracted bytes, actual Desktop upload, signature, application control, restart and both skill and hook execution without system Node.
- Apple Silicon uses native Node from the supported Homebrew or /usr/local paths. Verify extracted mode, architecture, signing, quarantine and Gatekeeper on an actual Mac.
- Linux uses /usr/local/bin/node or /usr/bin/node. Verify architecture, loader and libc compatibility, executable permissions and mount policy independently on x64 and arm64.
- The current Unix launcher runs through /bin/sh and needs read permission. A bundled interpreter needs execution permission. ZIP modes alone cannot establish either client behavior. Keep OS protections intact and reject incompatible packages.

Proceed to 1B.2 for the distribution and maintenance decision. A new runtime or changed package requires a fresh inventory. Do not split or conceal oversized members.
