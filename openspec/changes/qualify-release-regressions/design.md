# Design
## Context
Existing fixtures and process stress tests exercise different parts of the release.
## Goals / Non-Goals
Combine those checks with seeded histories, preserving independent desktop testing. No installation or publication.
## Decisions
Use Node's built-in runner, temporary copies and synthetic data. Reduce generated failures by deleting actions while retaining the failing invariant. Bind evidence to artifact hashes.
## Risks / Trade-offs
Synthetic dates and host runners cannot establish Desktop behavior. Missing evidence blocks promotion. Source mutations require maintenance when code changes.
