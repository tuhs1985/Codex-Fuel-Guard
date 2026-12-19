# Spec Delta

## Purpose

Run one advisory policy across supported desktop systems with predictable, reviewable runtime selection.

## ADDED Requirements

### Requirement: Platform-specific installation
Every target SHALL identify its OS, architecture, supported client and prerequisites before setup. Updates SHALL preserve source identity and existing data.

#### Scenario: Correct package
- **WHEN** a compatible Windows x64, macOS arm64 or qualified Linux client installs its matching picker ZIP
- **THEN** all three handlers and four skills resolve the same entry and profile across projects, including paths with spaces and non-ASCII characters

#### Scenario: Wrong target
- **WHEN** an incompatible package or architecture is selected
- **THEN** report the mismatch and correct package without starting incompatible code or altering existing state

### Requirement: Safe runtime selection
Fuel Guard SHALL use a qualified runtime and Codex executable from trusted absolute locations and SHALL disclose the selected runtime source and version.

#### Scenario: Host runtime unavailable
- **WHEN** a supported host runtime cannot be located
- **THEN** use a verified platform bundle or compatible external runtime and ignore project-local executable decoys

#### Scenario: No compatible candidate
- **WHEN** no qualified runtime or Codex client is available
- **THEN** give one actionable prerequisite diagnosis, keep the chat usable and avoid downloads, repeated permission prompts and false healthy status

### Requirement: Self-contained release gate
A package SHALL advertise self-contained operation only after native import, hook and skill execution with external Node unavailable and redistribution review.

#### Scenario: Packaging restriction
- **WHEN** the uploader rejects executable content or the target OS blocks it
- **THEN** withhold the bundled artifact and offer only a tested fallback with its prerequisite identified

#### Scenario: Safety checks
- **WHEN** a bundled executable fails integrity or signing checks
- **THEN** reject that bundle and report the failure without reducing platform protections
