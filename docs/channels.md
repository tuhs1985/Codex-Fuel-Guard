# Distribution review · private alpha

| Channel | Review and installation | Decision |
|---|---|---|
| Extracted local ZIP | Verify checksum and hook commands. Native Codex manages its own source, cache and profile entries. | First evaluation path. No public listing needed. |
| Git-backed source | The same catalog can be cloned by Codex. The file-only fixture exercised a Git snapshot. | Possible fallback. Review a pinned revision before trusting commands. No public candidate branch is required for this test. |
| [OpenAI community repository](https://github.com/openai/community-plugins/blob/main/CONTRIBUTING.md) | External fork and PR, contributor agreement, maintainers and required checks. Its [checklist](https://github.com/openai/community-plugins/blob/main/docs/review-and-publish.md) covers execution and hook permissions. | Ask about product fit and lifecycle hook eligibility before preparing an external contribution. No acceptance assumed. |
| [Independent Codex Marketplace](https://www.codex-marketplace.com/docs) | GitHub submissions, automated review and manual escalation. Its installer can provision plugin cache and configuration. Standalone hook installation also touches shared hooks. | Consider discovery only until installer, ownership and update behavior have been reviewed. Do not recommend piping an unverified installer into a shell. |
| [CodexStacks](https://codexstacks.com/about/) | Independent listing and indexing. Editorial inclusion does not establish code safety. | Potential discovery link back to verified sources. |
| [OpenAI public directory](https://developers.openai.com/plugins/build/plugins) | The packaging guide excludes lifecycle hook plugins from public directory publication. | Ineligible under the reviewed guidance. Retain the monitoring hooks. |

Proposed display name is Fuel Guard. Suggested subtitle is “Local Codex quota warnings”. Describe optional pacing, Windows and Node prerequisites, local storage, provider communication, advisory behavior and installation limitations in any future listing. Use the supplied gauge artwork. Review package notices and obtain explicit owner approval before choosing a license, signing a CLA, submitting or publishing. No submission or external contact was made.
