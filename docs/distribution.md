# Windows installation evidence

On Windows 11 with the Codex desktop package 26.1209.4107.0 and CLI 0.167.0-alpha.3.2 the isolated installer accepted an extracted catalog directory. Passing the ZIP to plugin add failed because a marketplace selector is required. Marketplace add rejected the file because it expects a directory. The generated PluginInstallParams schema has a plugin name and local or remote marketplace selection, with no archive parameter. The desktop archive picker found the nested manifest in 0.7.3 and rejected its missing interface.developerName. In 0.7.4 the package check requires Chaosbrand Workshop in that field. End-to-end desktop upload remains unverified.

## Desktop archive test

In 0.7.4 the picker rejected an omitted category. Version 0.7.5 explicitly sets Other, provides author.name and interface.developerName, and ships a separate picker ZIP rooted at .codex-plugin/plugin.json. The picker archive retains the hooks and four skills. Do not register both archives. Use the Windows ZIP for the local marketplace.

The [published package checks](https://developers.openai.com/plugins/deploy/submission-errors) inform local validation. Desktop picker acceptance and automatic delivery remain unverified. [OpenAI's submission guidance](https://developers.openai.com/plugins/deploy/submission) currently excludes lifecycle hooks from public directory submissions. Removing hooks would disable automatic warnings.

## Verified fallback

Install standard Node.js 24 for Windows under Program Files and sign in to Codex desktop. Check the ZIP checksum against the supplied SHA-256 file. Extract the complete ZIP into a stable local folder and keep its hidden .agents directory. From that folder in ordinary PowerShell with Codex CLI on PATH run

```powershell
codex plugin marketplace add (Resolve-Path .).Path
codex plugin add fuel-guard-preview@fuel-guard-lab
```

If necessary replace codex with the call operator and quoted full path to your installed codex.exe. Use only one source for this identity. Existing preview users should follow the migration guide first. Review the three commands in Settings → Hooks. Trust only the expected handlers and open a new session. Approval stays with the user. No hosted catalog, build or project edits are required.

To remove the plugin, run `codex plugin remove fuel-guard-preview@fuel-guard-lab`. Remove the dedicated source with `codex plugin marketplace remove fuel-guard-lab` only if nothing else uses it. Inspect the profile's plugins/data/fuel-guard-preview-fuel-guard-lab folder for retained private accounting. Preserve it before any cleanup.

## Reproduction

Run `node scripts/probe-plugin.mjs --advisories --archive` and `node scripts/probe-plugin.mjs --advisories --git` from the source checkout. The second uses a file-only Git fixture and process-scoped URL mapping. It verifies Git acquisition without remote hosting. Both profiles validate two working directories, hook registration, independent hook retention, targeted synthetic output, missing Node diagnostics and removal. Manual handler invocation does not prove automatic desktop trust or model receipt. Tests never grant trust. A shell sandbox can deny Git for Windows shared objects. Use ordinary Windows for that probe.
