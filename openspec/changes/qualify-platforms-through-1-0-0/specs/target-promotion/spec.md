# Spec Delta

## Purpose

Qualify each Desktop package independently while protecting every target from shared defects.

## ADDED Requirements

### Requirement: Independent eligibility

Qualification SHALL report experimental, beta, RC or stable eligibility and blockers separately for each OS, architecture, version, package variant and digest. Missing artifacts MUST be unavailable. Shared regressions and applicable critical defects SHALL block promotion across affected targets.

#### Scenario: Mixed support
- **WHEN** Windows x64 satisfies stable criteria, Apple Silicon meets beta only and both Linux builds lack native proof
- **THEN** Windows may graduate, Mac remains beta and neither Linux build can reach RC

#### Scenario: Shared incident
- **WHEN** accounting integrity fails on a shared path or defect scope is unknown
- **THEN** all potentially affected targets are blocked until reviewed

#### Scenario: Isolated failure
- **WHEN** only Linux arm64 fails its launcher check
- **THEN** other targets retain their independent eligibility

### Requirement: Native proof

RC and stable SHALL require green shared and applicable target checks on clean frozen source, independent review of the complete Desktop checklist and at least 100 real refresh attempts over two or more distinct active local days with at least 99% success, zero consecutive failures at review and zero missed refresh writes. Missing, mixed, simulated or self-approved evidence MUST fail closed.

#### Scenario: Threshold boundary
- **WHEN** 99 of 100 attempts succeeded over two days, the last succeeded and all other RC checks pass
- **THEN** the field gate passes but 98 successes or only one active day fails

#### Scenario: Different artifact
- **WHEN** the digest changes or an alternate package uses the same version
- **THEN** new artifact evidence is required and unaffected rows remain unchanged

### Requirement: Explicit release

Stable SHALL require documented maintainer approval, no unresolved critical issues, a tested rollback and a public support matrix. A stable distribution MUST contain only approved artifacts. Qualification MUST NOT publish or install.

#### Scenario: No eligible targets
- **WHEN** all rows are below stable
- **THEN** stable release remains blocked

#### Scenario: Withdrawal
- **WHEN** a target develops a critical regression
- **THEN** withdraw its eligibility and identify the verified fallback and affected digests
