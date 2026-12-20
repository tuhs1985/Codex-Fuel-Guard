# Spec Delta
## Purpose
Make installation, sustained operation and qualification reproducible on each claimed desktop target.

## ADDED Requirements
### Requirement: Supported runtime selection
The installer SHALL identify a compatible runtime and SQLite support for the host OS and CPU. A package advertised as self-contained MUST run without system Node. Hooks MUST NOT download code, use private host internals or execute a project-supplied binary.

#### Scenario: No system Node
- **WHEN** a tester starts a qualified self-contained package with Node absent from PATH and standard locations
- **THEN** all three handlers and all four skills work with the approved runtime

#### Scenario: Runtime blocked or incompatible
- **WHEN** integrity, architecture, execution permission or SQLite checks fail
- **THEN** the unsafe candidate is rejected and setup explains the verified alternative without changing permissions or silently installing dependencies

### Requirement: Guided profile setup
Setup SHALL distinguish import, installation, hook trust, observed activity and confirmed settings. It SHALL preserve existing identity, daily usage and overrides unless the user explicitly authorizes a change.

#### Scenario: First use without privileged access
- **WHEN** a user with no project instructions opens the installed plugin
- **THEN** guidance identifies the next action, offers a read-only check and allows cancellation before any settings change

#### Scenario: Existing profile
- **WHEN** an upgrade encounters an older active source or sandbox-denied storage
- **THEN** it explains the conflict or access limitation, avoids duplicate hooks and preserves the old profile until a verified switch or rollback

#### Scenario: Settings confirmation
- **WHEN** an authorized user saves a preference in the main chat
- **THEN** the next status check shows the persisted value and unchanged ledger history, while worker, expired and cross-profile confirmations remain invalid

### Requirement: Bounded concurrent monitoring
The guard SHALL retain the 2,200 ms internal hook budget, shared refresh, durable accounting, recipient isolation and inference-free monitoring under the documented contention workload.

#### Scenario: Contended refresh
- **WHEN** 48 contenders access 5,000 retained sessions with a 1,400 ms simulated reader delay
- **THEN** the run records one read, zero failed hooks, one expected warning per eligible recipient and no missing or duplicated spend

#### Scenario: Reader or writer stalls
- **WHEN** a dependency exceeds the remaining budget
- **THEN** the hook returns within the documented timeout tolerance, reports the failure locally and preserves committed observations for a later eligible callback

### Requirement: Private qualification evidence
The evidence tool SHALL generate a local, user-reviewed, allowlisted record tied to version, archive digest, host and evidence type. It MUST NOT upload reports or infer model receipt, user decisions or trust from callback output.

#### Scenario: Sensitive fixture
- **WHEN** paths, IDs, prompts, balances, secrets or unrecognized fields occur in diagnostics
- **THEN** none appear in the export and unknown checks remain unverified

#### Scenario: Incomplete independent evidence
- **WHEN** a report is simulated, unreviewed, for a different hash or missing an observation
- **THEN** the affected native gate remains open and the report explains which proof is missing

### Requirement: Candidate promotion
The release process SHALL require the complete target matrix and existing qualification gates for RC. Stable additionally requires zero unresolved critical defects. A blocked target SHALL remain visible.

#### Scenario: Partial platform success
- **WHEN** one target passes but another lacks independent Desktop evidence
- **THEN** the release remains a prerelease and the passing target retains its own results

#### Scenario: Candidate rebuilt
- **WHEN** a picker changes after testing
- **THEN** only evidence matching its new hash can satisfy that target's native checks

### Requirement: Local release reliability
Fuel Guard SHALL count actual hook refresh outcomes separately from cached calls, summarize the most recent 30 local dates and preserve the accounting deadline. Detailed diagnostic events MUST be opt-in, bounded, local and excluded from support exports.

#### Scenario: Transient timeout
- **WHEN** a single refresh times out with recent usable coverage and then succeeds
- **THEN** diagnostics count a failure and recovery without sending chat notices or treating stale data as fresh

#### Scenario: Sustained outage
- **WHEN** actual reads fail repeatedly
- **THEN** affected recipients receive one warning and one restoration after recovery, with no repeats on cache hits

#### Scenario: Consent expires
- **WHEN** troubleshooting expires or is disabled
- **THEN** details are unavailable, collection stops and the next metrics write removes retained events while aggregates continue

#### Scenario: Missing field record
- **WHEN** native evidence lacks reviewed reliability for the exact candidate
- **THEN** automated success alone cannot satisfy the RC gate
