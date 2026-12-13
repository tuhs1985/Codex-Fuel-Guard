# Spec Delta

## Purpose

Let Windows users install, configure and remove Fuel Guard independently of the author's computer and personal spending ledger.

## ADDED Requirements

### Requirement: Verify the installation path
Distribution instructions SHALL describe a tested installation path and disclose prerequisites and trust prompts.

#### Scenario: Archive import is incomplete
- **WHEN** the desktop client rejects an archive or omits lifecycle hooks
- **THEN** the release reports the limitation and excludes direct import from supported paths until verified

#### Scenario: First installation
- **WHEN** a clean Windows user installs the package and approves its hooks
- **THEN** an existing task can receive a targeted test warning without building code, registering a daemon or editing project files

### Requirement: Preserve user policy
Fuel Guard SHALL keep daily limits optional for new users and preserve configured limits and spending across upgrades.

#### Scenario: Existing account upgrades
- **WHEN** the user migrates an active day with scoped grants and revocations
- **THEN** the same budget and permissions apply without a fresh grant or duplicate monitoring

#### Scenario: Unknown state
- **WHEN** existing accounting cannot be recovered
- **THEN** show uncertainty and require reconciliation or a verified rollover before granting additional budget

### Requirement: Independent removal
Uninstall SHALL leave unrelated automation and user instructions intact.

#### Scenario: Other plugins share the profile
- **WHEN** Fuel Guard is removed
- **THEN** its callbacks cease while other plugins remain configured and the user can identify retained accounting files
