# Design
## Context
The 0.8.5 fault rehearsal found that a failed output rolled back the last sample. [The regression record](../../../docs/validation-0.8.6.md) describes the reproductions and local qualification at 07bcc63.

## Goals / Non-Goals
Protect accepted observations and preserve existing consent and recipient boundaries. The guard cannot prove model receipt or recover telemetry it never observed.

## Decisions
Commit fresh accounting, baseline changes and recipient binding under the SQLite writer lock before delivery. Reacquire within the original deadline and reload the current state so an intervening hook cannot be overwritten. Check binding again. Keep confirmations, warning history and acknowledgements in the output transaction. An unchanged cached reading can reuse committed accounting.

Keep the recipient's pending backup flag across a failed output. Flush the daily receipt after a successful retry, even on a cache hit. Retain one-shot claims for synthetic tests. No queue of raw prompts or additional model calls.

## Risks / Trade-offs
Two transactions increase writer contention. The slowest Windows stress callback took 2,073 ms of 2,200 ms. A crash after output but before commit or late completion after timeout can repeat a warning. Divergent recovery copies require reconciliation. Do not infer native acceptance from the offline replay.
