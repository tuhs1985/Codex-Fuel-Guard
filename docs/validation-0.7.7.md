# Fuel Guard 0.7.7 · settings and licensing

December 14, 2026. Private Windows qualification on CLI 0.177.3. MIT copyright attribution uses the publisher name Chaosbrand Workshop.

## User experience

The [OpenAI plugin packaging guide](https://developers.openai.com/plugins/build/plugins) describes an onboarding skill that runs in a conversation. The [Codex compatibility manifest example](https://developers.openai.com/plugins/deploy/submission) places onboardingSkill under extensions.com.openai. Both archives point to the bundled fuel-configure skill. The skill picker is the fallback. No custom fields in the host application's general Settings panel are assumed.

Users can review the current profile, choose settings, preview changed rows and confirm in chat. The CLI persists approved values. Existing weekly warnings follow the base list until explicitly overridden. The new list represents weekly remaining percentages, not a provider quota change or a spending grant. See [configuration and rollback](settings.md).

## Tested

- 106 regression tests, 21 stress tests and 15 isolated Windows first-use tests passed. The separate packaged manual hook probe also passed. Reproduce with the [first-use procedure](first-use.md) and the source checkout commands in the README.
- Independent weekly crossings, relinking, inherited values, invalid input, backup recovery and preservation of five-hour settings passed. The disposable picker setup saved weekly values of 35, 15 and 5 alongside a base list of 20, 10 and 5. This used fixture data only.
- Both archive licenses matched the source license. Two builds produced identical hashes. The picker ZIP has 22 files and SHA-256 dc4a819c7acac2c8e7f1d8ca060cb3fe49151c47718245f2d3e09fe93cb0fd3e. The Windows ZIP has 30 files and SHA-256 bdb17d12ea57e3a661fab35b31bbaf1818cb66491deb6cbf6ba23d9e4d1c09bb.

## Live qualification still needed

Verify whether the desktop shows setup. Open the menu, cancel once, check preferences stayed unchanged, then approve one edit and verify it survives restart. Confirm separate threshold delivery and do not activate two installations at once. No live changes or publication were made. Verify asset and notice provenance before public distribution.
