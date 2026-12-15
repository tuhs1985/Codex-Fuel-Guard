# Fuel Guard 0.7.9 · Windows hook diagnostics

The installed 0.7.8 desktop upload remained active throughout testing. A read-only check using candidate diagnostic code against its actual installation identity found three saved trust records in both environments. Sandbox app-server startup disconnected. On ordinary Windows, CLI 0.177.3 returned no matching source from hooks/list. Neither result establishes desktop trust. The config state keys follow the [Codex configuration schema](https://github.com/openai/codex/blob/main/codex-rs/core/config.schema.json). Treat that schema and the canonical state table layout as version-sensitive.

The candidate reports each saved decision and current-chat execution separately. Older data has no per-handler timestamps. See [diagnostics](diagnostics.md) for field meanings and limits.

- 114 unit and 21 stress tests passed. Coverage includes cross-source isolation, stale versions, malformed records, future timestamps and precedence of live disabled rows.
- All 15 Windows first-use tests passed with temporary profiles. A synthetic picker prompt produced a fresh receipt alongside an unverified live registration. Missing executable detection, denied writes, recovery and rollback to 0.7.8 passed.
- Clean Windows ZIP probe passed on CLI 0.177.3. Explicitly untrusted local handlers were visible. Simulated crossings used manual invocations only.

For desktop qualification update the existing upload, review trust in Settings and start a fresh main chat. Use Fuel Doctor with --hooks after prompt and tool activity. Check all three timestamps against that chat. Confirm another new chat starts with its own receipts. Do not grant trust based on saved records or timestamps. No installed replacement was attempted here.

Picker SHA-256 `e056e28c396d2bb5b34241fce2460ec889419a858642a53ad37834bb330bdb9f`

Windows SHA-256 `d3f43ef01e8a1e140875c0cbfc3cc5311c250bf3f5745e69ee24eec40f6e4551`
