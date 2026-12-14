# Fuel Guard private alpha · data and permissions

Fuel Guard runs local Node.js commands under your account when the three reviewed hooks fire. The client supplies JSON that may contain project context, prompt text or tool output. The handler parses the input in memory and uses event and session identity for monitoring. It does not archive the prompt, tool payload or transcript. Avoid including private information when sharing diagnostics.

The plugin launches the installed Codex app-server over local standard input and output for account/rateLimits/read. Codex handles authentication and may communicate with OpenAI normally. Explicit hook diagnostics can also query hooks/list for the current directory. Fuel Guard has no separate service, analytics endpoint, credential export or third-party reporting. The plugin does not approve requests or modify your repositories. Its advisory text enters the Codex context and can therefore be processed by the model provider.

Local data resides under the current Codex home in plugins/data/fuel-guard-preview-fuel-guard-lab. SQLite and recovery files include account fingerprint when available, plan, bucket, remaining percentages, reset times, credit balances, timestamps, local zone, policy and minimum balances. Thread and worker IDs are used for receipts and grant scope. A bounded warning history and recent diagnostic reason are stored locally. Recipient rows older than 30 days are pruned during refresh. Daily records roll over at eligible observations. Synthetic test files may remain. Local files are not separately encrypted by Fuel Guard.

Before the first observation, CLI diagnostics can briefly create a random empty file in an existing plugin data directory to verify write access. Use --read-only to skip this check.

Status omits other users' grant logs. Full doctor output can reveal local identifiers. Redact it before sharing. Keep backups private. To remove the plugin, follow the removal guide and stop all writers before deleting only its own data directory and any private backups you control. Deleting the data loses recovery evidence. Maintain an independent record of active limits and authorizations.
