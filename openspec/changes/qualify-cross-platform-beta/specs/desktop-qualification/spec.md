# Spec Delta

## Purpose

Limit private beta claims to the operating systems and desktop behaviors supported by reproducible evidence.

## ADDED Requirements

### Requirement: Independent target evidence
Each claimed target SHALL have native results for a first installation, ordinary use, update and removal. Simulations SHALL be identified separately.

#### Scenario: Native control
- **WHEN** an independent tester installs on Windows, then on Apple Silicon and Linux where available
- **THEN** record each OS, architecture, client and package version with separate pass, fail or untested results for trust, three callbacks, four skills, configuration, restart and isolation

#### Scenario: Unavailable client
- **WHEN** a native desktop client or hook mechanism cannot be verified on one system
- **THEN** keep that target experimental and separate CLI evidence from desktop results

#### Scenario: Rollback
- **WHEN** a candidate is replaced or removed
- **THEN** preserve the ledger, permissions and unrelated instructions, stop obsolete callbacks and verify one active source after rollback

### Requirement: Persistent execution
The beta SHALL test ordinary and persistent sessions at existing hook boundaries with no recurring inference. Evidence SHALL distinguish a threshold crossing, output, receipt and user authorization.

#### Scenario: Long gap
- **WHEN** a simulated interval without hooks spans the 20, 10 and 5 percent thresholds
- **THEN** report stale during the gap and offer the strongest relevant warning once at the next fresh observation

#### Scenario: Extension request
- **WHEN** a persistent agent receives an advisory and asks for more allowance
- **THEN** record the response separately from receipt and preserve the existing limit until the user explicitly grants more

#### Scenario: Mode unavailable
- **WHEN** the runtime exposes no supported persistence indicator
- **THEN** label runtime mode unknown and retain any tester-reported mode separately
