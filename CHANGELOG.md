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
- Added minimal synchronous CombatWorld, actual single-target cast/trigger execution with mana and cooldowns, duplicate-kill protection, transactional tick rollback and deterministic replay. All 40 local tests pass (29 regression + 11 new). Added scheduler fork and observational snapshot; persistent restore, DOT, movement/AI, performance tests and browser runtime remain pending. npm DNS retry failed again.
- Integrated six ailments, DOT, capped life/mana regeneration, freeze recovery and conversion rounding guard. 52 local tests passed (40 regression + 12 new). Provisional global ailment cap and damage tuning; no persistent checkpoint or browser runtime yet.
- Added committed-tick JSON checkpoint schema v1 and fresh-world restore with content/version, bounds, cooldown, reference, ancestry and ID checks. Verified 40-tick deterministic replay and 64 total local tests (52 regression +12 new). Owner approved core-first execution order; browser/tooling gates deferred, not waived. Permanent profile storage and migration pending.

## V0.2 (in development)
- Added TalentTree graph validation, atomic allocation/refund/reset, trusted point budgets, versioned JSON and Modifier integration, plus 19-node starter graph (18 allocatable). 12 targeted tests pass; isolated strict typecheck passes. Prior 64 tests not rerun this batch. Keystone rules, content expansion, full regression and Build compilation pending.
- Added dependency-free documentation range guard and optional local pre-push hook with 10 passing tests, including real local Git push rejection and success. Reran 12 talent tests and isolated typecheck; prior 64 core tests not rerun. Per-clone installation required; server CI remains deferred.
- Expanded prototype tree to 60 allocatable nodes plus origin, six keystone nodes, alternate paths and cross-region bridges. Preserved starter-v1. Added declarative keystone policies, five pure transformations and explicit capability requirement for summon death (not implemented). CombatWorld integration pending. 24 talent/policy +10 tooling tests passed; prior 64 combat tests not rerun.
- Owner-approved combat-first design and pack-clearing acceptance criteria. Added 2 active/3 behavior support gem definitions, socket link compilation, color/level validation, duplicate selection and required spatial capabilities. 12 targeted tests and isolated typecheck passed; 98 prior cases not rerun. No spatial arena execution yet.
- Added nine-slot equipment catalog/inventory, nine prototype bases, 12 weighted affix templates, deterministic feasible affix rolls, atomic equipment and socket changes with gem ownership conservation. 15 equipment and 12 gem regression tests passed; partial typecheck passed. Other 98 cases not rerun. Legendary effects, base stats, durable storage and unified compiler pending.
- Added unified Build compiler, typed precompiled HitInput, candidate equipment swap/compile and explicit runtime capability requirements/deferred modifiers. Verified actual damage resolver mitigation without duplicate damage application. 11 new +51 existing core tests and 10 tooling tests passed; partial typecheck passed. Earlier 64 combat tests not rerun. Spatial runtime remains pending.

## V0.3 (in development)
- Added static PackArena consuming compiled builds, fixed-tick projectile travel, swept collisions, scatter/pierce/chain, once-per-cast cost and hit dedupe with existing damage resolution. 12 new +62 existing core +10 tooling tests passed, partial typecheck passed; older 64 not rerun. Prior interrupted commit and source/test hashes verified. Movement, AI, unified combat state/events, persistence and performance pending.
- Added analog/diagonal player movement, optional melee enemy pursuit/windup, range-based dodge, shared incoming mitigation, and terminal defeat to PackArena. 10 new +74 existing core +10 tooling tests passed; partial typecheck passed; older 64 not rerun. No body collision/navigation, unified events/restore, performance or browser validation yet.
- Default grid broad phase for projectile/chain queries with exact geometry retained; cast Map and hit Set; four scan-equivalence tests and reproducible headless benchmark. 98 local tests passed (partial typecheck), earlier 64 not rerun. Dense-pack smoothness is release requirement; renderer, full runtime, device FPS and memory soak remain pending.
