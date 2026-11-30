# Changelog
## V0.0 — 2026-12-01
- Documented high tower, permanent progression, build-centric design.
- Added AI collaboration rules, architecture, combat, skill, talent, loot, tower, balance, save and UI specs.
- Recorded provisional design choices and V0.1 acceptance gates.
- Documentation only: no runtime code, tests or deployment.
- Added mandatory per-push development log and actionable development plan (LOG-0002), with AI session handoff and future CI validation.

## V0.1 — 2026-12-01 (in development)
- Added pure TypeScript core workspace, seeded RNG, fixed clock, modifier algebra and 8 passing local tests.
- Confirmed Phaser 4.2.1 candidate; npm registry DNS failure prevents dependency install/lockfile and runtime validation. No playable game or deployment yet.
- Added single-hit damage resolution with five damage types, one-pass conversion, critical hits, armor/resistance/penetration, shield/life and basic ordered hit events. 17 total local tests pass. Full event context, cast validation, ailments, triggers and world integration pending. npm DNS retry still failed.
- Added StableIds, contextualized combat events and bounded deterministic trigger-intent scheduler, with 12 additional tests (29 total pass). Cooldown, ancestry allowlist, cycle/depth/root/tick safeguards. Actual casts, world integration, checkpoints and ailments remain pending. npm DNS retry still failed.
