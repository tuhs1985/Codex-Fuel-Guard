# Fuel Guard private alpha · data and permissions

Fuel Guard runs local Node.js commands under your account when the three reviewed hooks fire. The client supplies JSON that may contain project context, prompt text or tool output. The handler parses the input in memory and uses event and session identity for monitoring. It does not archive the prompt, tool payload or transcript. Avoid including private information when sharing diagnostics.

The plugin launches the installed Codex app-server over local standard input and output for account/rateLimits/read. Codex handles authentication and may communicate with OpenAI normally. Explicit --hooks diagnostics query hooks/list for the current directory. When the source cannot be enumerated, the local process reads the profile config.toml in memory to identify saved Fuel Guard hook state. It emits no TOML values or hashes. Per-chat receipts include the latest advisory handler timestamps, plugin ID and version. Fuel Guard has no separate service, analytics endpoint, credential export or third-party reporting. The plugin does not approve requests or modify your repositories. Its advisory text enters the Codex context and can therefore be processed by the model provider.

Local data resides under the current Codex home in plugins/data/fuel-guard-preview-fuel-guard-lab. SQLite and recovery files include account fingerprint when available, plan, bucket, remaining percentages, reset times, credit balances, timestamps, local zone, policy and minimum balances. Thread and worker IDs are used for receipts and grant scope. A bounded warning history and recent diagnostic reason are stored locally. Recipient rows older than 30 days are pruned during refresh. Daily records roll over at eligible observations. Completed synthetic test receipts are eligible for cleanup after 24 hours during an active daily refresh. Unused requests expire after five minutes and are replaced by the next test. Local files are not separately encrypted by Fuel Guard.

A settings confirmation is visible in chat. The prompt handler checks the exact save line and stores the resulting settings or ledger values. Read-only diagnostics and previews may copy the database, WAL, recovery and failure files into a unique local temporary folder. This includes identifiers and policy history. Normal completion removes the copy. After a crash, check your private temporary directory for leftover fuel-read- folders.

Before the first observation, CLI diagnostics can briefly create a random empty file in an existing plugin data directory to verify write access. Use --read-only to skip this check.

For a blocked small weekly refill, the local window retains the rejected reset, timestamp, conflict flag and minima across one midnight. The optional [operator recovery](docs/diagnostics.md#small-refill-recovery) reads independent private evidence and makes two live quota reads per command. Apply leaves a verified SQLite and recovery pair beside the data directory. Keep the evidence, preview, confirmation and rollback files private.

Status omits other users' grant logs. Full doctor output can reveal local identifiers. Redact it before sharing. Keep backups private. To remove the plugin, follow the removal guide and stop all writers before deleting only its own data directory and any private backups you control. Deleting the data loses recovery evidence. Maintain an independent record of active limits and authorizations.

## Optional device handoff

Only an explicit local terminal command exports a private FG1 line. The encoded record is readable and includes percentages, daily period times, time zone and a day-specific account and policy comparison value. It is sensitive. Treat it like a private spending record. Never send it to a model, paste it into support messages or save it in a project. Each transfer operation checks a fresh rate-limit response through the local Codex client. The handoff itself stays local unless you carry it elsewhere. The destination stores merged minima and reconciliation metadata. No raw transfer line is retained by the plugin.

## Local reliability

The plugin stores up to 30 local dates of aggregate refresh and failure statistics in reliability.sqlite in the same private profile. A separate database lets it count a timeout on the accounting database. Aggregates include counters, coarse timing bins, the last successful read and outage timestamps. They contain no quota values, prompts, project paths or account or thread identifiers.

Detailed troubleshooting is off by default. Explicit opt-in stores at most 100 timestamped outcomes with numeric stage durations for one hour. Off clears events. Expired events are hidden immediately and removed on the next metrics write. Aggregate dates also age out on activity. SQLite file deletion and expiry are not secure erasure. No report is sent automatically.

## Sharing diagnostics

Ask Fuel Doctor for a local support report or run `report --profile` from the installed launcher. Review the JSON yourself before copying it. No automatic submission occurs. Only platform, architecture, versions, runtime class, health categories, hook evidence and synthetic output status are included. Receipt remains unverified until confirmed separately. Unknown fields are omitted or classified as unknown. Never attach raw status, setup, doctor, confirmations, grant logs, receipt codes, private backups or accounting handoffs. Grant and revoke prompts are visible in chat. The guided test stores a recipient timestamp and source in SQLite plus a short-lived claim with hashed receipt evidence.
