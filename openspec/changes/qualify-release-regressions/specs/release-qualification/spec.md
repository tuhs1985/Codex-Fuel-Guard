# Spec Delta
## Purpose
Make release decisions reproducible.
## ADDED Requirements
### Requirement: Repeatable regressions
Qualification SHALL replay named incidents and generated histories and check sensitivity using isolated mutations.
#### Scenario: Unexpected surviving mutation
- **WHEN** a targeted defect passes the tests
- **THEN** automated qualification fails
### Requirement: Separate native evidence
Qualification SHALL distinguish portable, packaging and native evidence.
#### Scenario: Missing native proof
- **WHEN** a target lacks reviewed native evidence for the candidate archive
- **THEN** release candidate qualification remains blocked
