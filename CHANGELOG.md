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
- Integrated shared CombatEvent and stable root/event IDs in PackArena, including incoming damage, and live nonlethal life costs. External scheduler intent compatibility tested; actual triggered effects pending. Seven new and 12 recovered tests, 117 total local passes; 52 old cases not rerun. Headless performance rerun, no real-device FPS claim.
- Added optional trusted area-trigger catalog and transactional shared scheduler execution to PackArena, including actual on-kill/on-critical area hits, bounded descendants, root lifecycle and suppression summaries. Seven new tests, 124 local passes, 52 older not rerun. Dense event equivalence and headless trigger benchmark; no formal Build-trigger content, DOT/restore or device FPS claim.
- Added shared damage ailment rules to PackArena, per-target poison stacks and strongest ignite/bleed, actual DOT pulses with resistance/shield/life, optional lethal DOT-triggered area poison reapplication and ancestry protection. Eight new tests; 132 local passes, 52 earlier unrun. Headless DOT benchmark, no full stack/device FPS or durable restore claim.
- Added chill, freeze and shock to arena ailment execution, with pursuit/cooldown changes, freeze interruption/recovery and boss conversion, subsequent hit/DOT amplification. Six new tests, 138 local passes, 52 older unrun. Mixed-ailment headless benchmark; no durable restore, summons or device FPS claim.
- Added optional prototype summons, minion stats and autonomous pursuit/attacks, enemy windup target locks, and actual summon-death keystone fire burst. Seven new tests, 145 local passes, 52 older unrun. Mixed headless benchmark; no formal gem, general enemy spawning, restore or device FPS claim.
- Added expanded linked venom/kill nova/critical nova support content, automatic Build-to-arena effect compilation, exact source skill trigger matching and poison reapplication. Ten new tests, 155 local passes, 52 earlier unrun. Linked headless benchmark; no formal summon combination, durable restore or device FPS claim.
- Added equipped summon-wisp and unified mixed-build arena configuration, with once-compiled minion stats and death-burst damage. Seven new tests, 162 local passes, 52 earlier unrun; mixed headless benchmark, no device FPS or persistence claim.
- Completed owner-requested full dependency-free regression: restored and verified the 52 earlier unrun cases unchanged, all 204 core and 10 tooling tests passed, strict typecheck of all14 core TS files passed. Documentation-only baseline; no gameplay change or browser/device/CI acceptance claim.
- Added optional dynamic enemy waves with timed or clear-accelerated ordered admission, bounded capacity and no skipped required enemies, transactional spawn and terminal clear/defeat. Eight new tests; full 222/222 passes and all14 TS typecheck. Static mixed benchmark rerun, no dynamic timing or device FPS claim. Arena restore and tower progression pending.
- Added direct versioned PackArena checkpoint and restore against trusted content, including wave cursor, in-flight casts/roots, summons, statuses and scheduler state. Nine new tests, full231/231 and all14 TS typecheck. Static mixed benchmark rerun; no browser autosave, durable profile/reward transaction, anti-tamper, save latency or device FPS claim.
- Added seeded 20-floor tower prototype and in-memory TowerRun lifecycle with sequential clear, defeat/restart and highest-clear tracking, bounded waves and provisional elite/boss profiles. Nine new tests; full240/240 and all15 TS typecheck. No distinct boss mechanics, permanent profile, reward transaction or device FPS claim.
- Added ranged and dash enemy behaviors with fixed telegraphs, actual dash movement, locked-target dodge/cooldown and interruption, tower-v2 behavior composition, arena checkpoint v2 with narrow compatible melee-only v1 migration. Eight new tests, full248/248 and all15 TS typecheck. Static mixed benchmark rerun, no special-AI timing/device FPS claim or complete boss phases.
- Added guardian and abyss boss rotations, half-life variants, breakable guardian shield, multi-target telegraphed attacks and boss checkpoint schema3. Nine new tests, full257/257 and all15 TS typecheck. Tower-v3; no complete balance, elite abilities, durable tower/profile or device FPS claim.
- Added ward and raider elite kits, safe wave warning/reposition/admission, tower-v4 and conditional arena schema4. Eight new tests; full265/265 and all15 TS typecheck. Static mixed benchmark rerun; no dynamic timing, device FPS, complete balance or durable profile claim.

## 2026-12-01 — LOG-0032 (design only)
Owner approved survival streak rewards, voluntary retreat, optional backtracking and permanent mastery. Added implementation and acceptance requirements; no runtime changes or new test results.

## 2026-12-01 — LOG-0033 (design only)
Approved permanent progression plan 2.0, eleven work packages, four logical save components and economy/playstyle acceptance. No runtime or test changes.

## 2026-12-01 — LOG-0036 (tooling only)
Attempt private-repo core regression workflow to recover testing environment; not a release or tested core change.

## 2026-12-01 — LOG-0037 (tooling only)
Full 265-test baseline recovered on GitHub Actions; stage checkpoint candidate for isolated regression and short-lived private source recovery archive. No runtime changes.

## 2026-12-01 — LOG-0038
- Core: versioned TowerRun checkpoint export/restore for preparation, fighting, floor-cleared, defeated and completed states, using trusted Build and regenerated content; 9 new regression tests.
- Full 274-test candidate gate passed on GitHub Actions; verified blobs integrated. Keep private source recovery archive and core PR verification. Browser storage and reward ledger not implemented.

## 2026-12-01 — LOG-0039 (candidate only)
Stage pure profile/receipt foundation for isolated verification; runtime unchanged pending full gate. Official tower checkpoint 274/274 post-integration regression confirmed.

## 2026-12-01 — LOG-0040
Core: permanent ProfileSave schema1, trusted profile-derived Build, pure revision transactions with combat-derived owner kill, first-clear and death receipts; 10 new tests, full284/284. Transaction acknowledgement, payouts and persistence not yet implemented.

## 2026-12-01 — LOG-0041 (candidate only)
Stage atomic journal and idempotent acknowledgement reference adapter, tighten defeated state; 10 new tests pending. Existing official 284/284 confirmed; runtime unchanged.

## 2026-12-01 — LOG-0042
Core: atomic profile journal, exact-record CAS memory reference, idempotent latest transaction acknowledgement after simulated storage faults, defeated-state validation and second-ascent receipt deduplication; 10 new tests, full294/294. Not durable browser storage or actual loot/XP payouts.

## 2026-12-01 — LOG-0043 (candidate only)
Stage safe character configuration, asset conservation and combat-derived settlement facts plus 12 tests. Official294/294 baseline confirmed; candidate not yet verified or integrated.

## 2026-12-01 — LOG-0044
Core: preparation-only talent/equipment/socket actions, explicit offhand displacement confirmation, asset conservation, combat-derived settlement facts and 12 new tests. Full306/306 regression. Reference transaction performance diagnostic exposes serialization overhead; actual payouts, durable storage, optimized realtime path and device gates remain.

## 2026-12-01 — LOG-0045 (candidate only)
Stage survival frontier/tier, safe retreat and v1-to-v2 profile/journal migration, 12 tests; official 306/306 confirmed. Runtime unchanged pending CI.

## 2026-12-01 — LOG-0046
Core: sequential survival frontier and derived tier, death reset, safe retreat to 1F with fresh run identity and idempotent receipt, profile/journal v2 migration from v1. Twelve new tests, full318/318. Combat extraction, replay, economic effects and durable storage pending.

## 2026-12-01 — LOG-0047 (candidate only)
Stage interruptible combat extraction and tower checkpoint v2 compatibility, 12 tests pending. Official318/318 confirmed; runtime unchanged.

## 2026-12-01 — LOG-0048 (candidate tests only)
Record failed extraction candidate regression (319/320 core, guard not run); correct fixture and add final-tick kill acknowledgement coverage. Runtime unchanged.

## 2026-12-01 — LOG-0049
Core: interruptible combat extraction, provisional 90 ticks, damage/input cancellation, death/clear priority, atomic retreat with final-tick kill retirement and tower v2 compatibility; 13 new tests, full331/331. Replay, economy and durable storage pending.

## 2026-12-01 — LOG-0050 (candidate only)
Stage tower replay lifecycle, encounter identity and v3 migration with 12 tests; official331/331 confirmed. Runtime unchanged pending CI.

## 2026-12-01 — LOG-0051
Core: tower replay, current-ascent frontier, deterministic encounter identities, sequential return, replay-aware receipts and tower v3 compatibility. Twelve new tests, full343/343. Integrated lifecycle acceptance, actual economic payout and durable storage pending.

## 2026-12-01 — LOG-0052 (candidate tests only)
Stage five integrated survival lifecycle acceptance tests. No runtime changes; candidate pending full CI.

## 2026-12-01 — LOG-0053
Tests: five integrated survival lifecycle cases accepted, full348/348. P04-03 pure core complete. No runtime changes; V0.5 progression next.

## 2026-12-01 — LOG-0054 (candidate only)
Stage provisional XP/level/talent rules, same-tick kill-fact evaluation and frozen growth helpers, 10 tests. No runtime payout or schema change.

## 2026-12-01 — LOG-0055
Core: verified provisional experience policy and frozen growth helper, 10 tests, full358/358. Actual profile payout remains pending.

## 2026-12-01 — LOG-0056 (candidate only)
Stage actual kill XP atomic settlement under explicit trusted content, frozen encounter growth, v3 profile/journal compatibility and 10 tests; runtime unchanged pending CI.

## 2026-12-01 — LOG-0057
Core: actual kill XP and atomic permanent growth under trusted rules, frozen encounter Build and compatible v3 profile/journal; ten new tests, full368/368.

## 2026-12-01 — LOG-0058 (candidate tests only)
Stage six cross-lifecycle XP acceptance tests, no runtime changes; full374 verification pending.

## 2026-12-01 — LOG-0059
Tests: six cross-lifecycle XP cases accepted, full374/374. P05-01a pure core complete; first phase handoff to P05-01b. No runtime changes.

## 2026-12-01 — LOG-0060
Infrastructure: prepare authorized checkpoint merge, main/new-feature core CI and narrowly scoped one-time checkpoint tag after successful main tests. Gameplay unchanged; 374/374 prior official baseline confirmed.

## 2026-12-01 — LOG-0061
Infrastructure: verified core checkpoint merged to main, 374/374, tag v0.5-core-checkpoint.1, next-stage branch handoff. No gameplay changes; remove completed one-shot tag job from next branch.

- P05-01b.1: verified 374/374 new branch baseline; staged isolated deterministic loot planning policy and 12 tests, candidate verification pending. No active gameplay, inventory, payout or final economy changes (LOG-0062).

- P05-01b.1: integrated the exact tested deterministic loot planning policy and twelve tests, 386/386 candidate regression, strict typecheck (LOG-0063). No active reward payout or final economy.

- P05-01b.2a: staged isolated equipment instance generation, scoped reversible IDs, catalog feasibility and 12 new tests; official b.1 386/386 verified. No active runtime change; pending candidate CI (LOG-0064).

- P05-01b.2a: integrated exact tested equipment instance generation, profile-scoped reversible IDs, feasible catalog rolls and 12 tests; candidate full398/398 and strict typecheck (LOG-0065). No actual reward payout or ownership.

- P05-01b.2b: staged deterministic socket count, color and link generation and ten new tests; official b.2a full398/398 verified. Candidate only, no active runtime changes (LOG-0066).

- P05-01b.2b: integrated exact tested deterministic socket count/color/link generation with ten new tests; full408/408 candidate regression and strict typecheck. Existing ID/base/affix parity, linked skill compilation and legacy graph acceptance verified (LOG-0067). No actual reward payout.

- P05-01b.2c: staged fixed legendary definitions, boss-only preview eligibility and ten tests; official b.2b 408/408 verified. Preview only, no active legendary item, effect or reward (LOG-0068).

- P05-01b.2c: integrated exact tested legendary definitions and boss eligibility preview after full418/418 candidate regression and strict typecheck (LOG-0069). No enabled legendary item, effect or payout.

- P05-01b.2d.1: staged trusted legendary item validation and local attack volley via existing combat path, ten new tests; official b.2c 418/418 verified. Candidate only, no actual legendary drop (LOG-0070).

- P05-01b.2d.1 candidate correction: preserve canonical skill capability ordering and strengthen scatter/pierce/venom assertions after one failed isolated regression; official 418/418 baseline unchanged (LOG-0071).

- P05-01b.2d.1: integrated exact tested trusted legendary item model and Splitfeather local volley after corrected full428/428 candidate regression. Existing scatter parity, pierce/venom, actual pack clear and checkpoint replay verified (LOG-0072). No legendary reward payout.

- P05-01b.2d.2: staged Rotbreath real poison spread and ten tests; official d.1 428/428 verified. Candidate only, no legendary payout (LOG-0073).

- P05-01b.2d.2 candidate correction: retain cast provenance using typed ArenaDot local before addAilment after isolated TS2353 failure. Official428/428 baseline unchanged; all tests retained, candidate revalidation pending (LOG-0074).

- P05-01b.2d.2: integrated exact tested Rotbreath real poison spread after corrected full438/438 candidate regression. Source/cast provenance, bounded nonrecursive spread, ordinary mitigation, linked effects and checkpoint replay verified (LOG-0075). No legendary payout.

- P05-01b.2d.3: staged Soul Ember natural summon expiry and ten tests; official d.2 438/438 verified. Candidate only, no legendary payout (LOG-0076).

- P05-01b.2d.3 candidate correction: isolate actual minion death by keeping owner alive; strengthen source and last living tick assertions after one failed fixture. Baseline438/438 unchanged; full448 pending (LOG-0077).

- P05-01b.2d.3 candidate second correction: reuse established melee and guardian death fixtures, verify actual death at lifetime boundary, preserve all mutual exclusion checks. Baseline438/438 unchanged; candidate437/438 before correction; full448 pending (LOG-0078).

- P05-01b.2d.3 candidate: correct ordinary melee summary assertion against the existing action contract and add bounded per-tick test diagnostics; preserve death/expiry requirements. Baseline438/438, candidate437/438 before correction; full448 pending (LOG-0079).

- P05-01b.2d.3: integrated exact tested Soul Ember natural expiry after corrected full448/448 candidate regression, six tick traces verify actual death and expiry mutual exclusion; normal expiry and checkpoint replay verified (LOG-0080). No legendary payout.

- P05-01b.2d.4: staged Thunder End real bounded chain finale and ten tests; official d.3 448/448 verified. Candidate only, no legendary generation or payout (LOG-0081).

- P05-01b.2d.4: integrated exact tested Thunder End chain finale after first full458/458 candidate regression. Actual chain endpoint, bounded fresh targets, per-cast dedupe, attribution and checkpoint replay verified (LOG-0082). No legendary generation or payout.

- P05-01b.2d.5a: staged explicit detached legendary generation, unchanged v2 API, winning draw replacement, recomputed record validation and profile asset serialization tests. Official d.4 458/458 verified; candidate only, no payout (LOG-0083).

- P05-01b.2d.5a: integrated exact tested detached legendary generation and asset validation after first full468/468 candidate regression. Existing v2 API and profile asset round-trip preserved; no actual settlement/payout (LOG-0084).

- P05-01b.2d.5b: staged ten generated mixed legendary battle, swap, independent effect and active restore tests. Official d.5a 468/468 verified; test-only candidate, no payout (LOG-0085).

- P05-01b.2d.5b: integrated exact tested generated mixed legendary build tests after first full478/478 candidate regression. Real combined effects, independent removal, swap, ownership events and active restore verified; no actual payout (LOG-0086).

- P05-01b.2e: staged eight equipment acceptance tests across 60 planner contexts; verified official 478 baseline. Pending 486 candidate CI; no runtime or payout change (LOG-0087).

- P05-01b.2e: integrated exact tested full equipment acceptance matrix after 486/486 candidate regression; 60 contexts, 4,788 synthetic kill facts, 1,224 detached items. Owner authorized checkpoint merge pending official integrated CI (LOG-0088). No actual payout.

- P05-01b.1–b.2: PR #3 merged, main 486/486 verified; staged b.3a detached additional reward candidate (LOG-0089).

- P05-01b.3a: 496/496 candidate regression; integrated exact tested detached gem/resource/first-clear reward rules and shared validator. No payout; official CI pending (LOG-0090).

- P05-01b.3b: b.3a official496/496; staged actual combat reward acceptance (8 tests), no payout (LOG-0091).

- P05-01b.3b: 504/504 isolated regression; integrated exact actual combat reward acceptance test. No payout; official CI pending (LOG-0092).

- P05-01b.3 official504/504; staged b.4a detached pending reward version/validation candidate, no payout (LOG-0093).

- P05-01b.4a: 516/516 isolated regression, exact pending contract and tests integrated; official CI pending, no payout (LOG-0094).

- P05-01b.4b: b.4a official516/516; staged pure same-tick reward candidate with receipt coverage, no payout (LOG-0095).

- P05-01b.4b: isolated525/525, exact encounter-reward candidate and tests integrated; official CI pending, no payout (LOG-0096).

- P05-01b.4c: b.4b official525/525; staged atomic reward Journal V4 and migration/CAS tests, no payout (LOG-0097).

- P05-01b.4c: isolated537/537, exact V4 transaction and tests integrated; official CI pending, no payout (LOG-0098).

- P05-01b.4d.1: b.4c official537/537; staged first-clear retention contract, no payout (LOG-0099).

- P05-01b.4d.1: isolated545/545, exact first-clear retention and tests integrated; official CI pending, no payout (LOG-0100).

- P05-01b.4d.2: d.1 official545/545; staged V5 death/restart transaction, no payout (LOG-0101).

- P05-01b.4d.2: isolated553/553; add one lethal same-tick kill case, 554 pending (LOG-0102).

- P05-01b.4d.2: isolated554/554 including same-tick lethal kill; exact V5 runtime/tests integrated, official CI pending, no payout (LOG-0103).

- P05-01b.4d.3: d.2 official554/554; staged retreat and extraction CAS, no payout (LOG-0104).

- P05-01b.4d.3: isolated561/561 including final extraction kill; exact runtime/tests integrated, official CI pending (LOG-0105).

- P05-01b.4d.4: d.3 official561/561; staged floor/configuration guard, no payout (LOG-0106).

- P05-01b.4d.4: isolated567/567; exact guarded floor/configuration runtime/tests integrated, official CI pending; b.5 handoff (LOG-0107).

- LOG-0108: b.5a official 567/567 baseline and exact 79 tracked blobs verified; b.5b isolated terminal lifecycle test candidate staged (expected 569/569, not executed). No ownership or runtime change.

- LOG-0109: b.5b isolated 569/569 passed; exact terminal lifecycle tests integrated. Historical 20F restart and enabled 20F pending guard verified separately. Official integrated CI pending.

- LOG-0110: b.5b official 569/569 verified; stage b.5c isolated natural extraction, clear cancellation and continuous lifecycle test candidate (expected 572/572, unrun). No runtime or ownership changes.

- LOG-0111: b.5c isolated 572/572 passed; exact natural extraction, clear cancellation and continuous lifecycle tests integrated. Official integrated CI pending.

- LOG-0112: b.5c official 572/572 verified; stage b.5d isolated CAS conflict, competing actions and corruption tests (expected 575/575, unrun). No runtime or ownership changes.

- LOG-0113: b.5d isolated 575/575 passed; exact CAS fault/retry, competing combat transactions and 14 corruption rejection tests integrated. Official integrated CI pending.

- LOG-0114: P05-01b staged pure-core acceptance complete, official 575/575; b.5e closeout and P05-01c handoff. Docs only; no pickup, storage or release claim.


## LOG-0115 — c.1 inventory candidate
Main merge a37bb1c45bfa6572e6c7e78b91539e583c1c4165 (PR #4 merged), Actions 46825522790/job143269505334 completed success: exact checkout, strict typecheck, 565 core +10 guard=575/575, zero failed/cancelled/skipped/todo; all 79 logged blobs match tree 2278eceb218a1785db39438e90dc3ea451e6c115 (104 tracked blobs), same tree as accepted d361a153af81f5f2f561151e65bd8e809cc78994; archive15577557269. New feature/v0.5-inventory from verified main. c.1 isolated inventory schema1 candidate plus 10 tests, expected 575 core +10 guard=585. Separate equipment state and overflow stash with global item and socket gem uniqueness; legacy projection without modification; canonical validation/roundtrip; ordered all-or-nothing detached placement, bag first then stash; no implicit equip, total equipment cap10009, gems10000, context stash cap0–10000 provisional safety bounds, not final economy. No actual claim, resource payout, profile/journal mutation, activation, guard change, storage durability or combat integration. Local git ls-remote fails DNS; exact isolated remote candidate required under LOG-0038. Existing tests unchanged. Next verify candidate strict typecheck and full585, exact two candidate blobs, integrate unchanged only if pass, then official CI and c.2. c.3–c.6, P05-02 durability, P05-03 balance and original release gates retained; no main merge.


## LOG-0116 — c.1 inventory acceptance
Actions 46826749101/job143273599258 exact dd56290e29e8eb620047754dc4dfefd3765fa29d completed success: baseline 565 core +10 guard=575/575; isolated strict typecheck and 575 core +10 guard=585/585; both zero failed/cancelled/skipped/todo. Exact checkout and all 79 logged baseline blobs match immutable tree 58b0131c990eb27242806e476b8b0d9e694b5c99; private baseline archive15578274143. All ten new inventory tests passed. Integrate exact tested inventory.ts blob e53032f1afc47692784b597e83691defc5b41b20 and inventory.test.mjs blob 5da5fe911092948a882ccdb96b5b65c4e3cab709 unchanged into packages/core/src and tests. Remove temporary isolated files/step, restore 10-minute official read-only workflow with inventory branch eligibility preserved. Existing tests unchanged. c.1 isolated acceptance complete; official integrated 585/585 still required. Inventory schema1 is detached candidate only; legacy projection, global socket gem/item ownership, bag-first overflow, atomic candidate rejection and canonical roundtrip verified under supplied test contexts; no persistent journal migration, actual pickup, resource payout or ownership commit. Capacity limits provisional, not final balance; no local full regression per LOG-0038. Next c.2 only after official integrated CI: whole receipt bundle candidate from validated active pending/first-clear retention, resource safe integer conservation, explicit claim identity, no duplicate or arbitrary input payout; preserve activation exclusions and guard, c.3 journal/claim coverage, c.4 combat integration, c.5 safe config, c.6 enabled 1–20F, P05-02 IndexedDB, P05-03 economy and original release gates. No main merge.


## LOG-0117 — c.2 reward claim candidate
c.1 official integrated Actions 46829165591/job143281639507 completed success at 22047fdf99700ff1674500d3042ec6062bf54851: strict typecheck, 575 core +10 guard=585/585, zero fail/cancel/skip/todo, all 81 logged blobs match tree eb500d0f5e320b0f5ed3dd190e344105283858ce (106 tracked), both inventory blobs exact, archive15579407267. c.1 staged complete. c.2 isolated reward-claim candidate reads complete validated V5 journal bytes, expected revision and selected receipt IDs only; stable claim-v1 receipt identity across active/archive, sorted bundle placement, item/gem/reward collision rejection, resource safe integer and 128-key limit, entire-batch failure, detached remaining receipt coverage and deterministic replan, no arbitrary grant, XP or journal writes. Uses legacy assets projection only because V5 cannot contain stash or claims; cannot chain candidates, not persistent replay protection. c.3 must atomically consume and persist inventory, balances, coverage and CAS/ack; c.4 phase policy/actual pickup and guard replacement, c.5 safe configuration, c.6 actual full enabled ascent. Ten proposed tests using real V5 floor clear and retreat plus boundary/corruption cases, expected 585 core +10 guard=595. Local checkout unavailable per LOG-0038; isolated validation required before exact integration. Preserve all prior tests, original guards, P05-02 durability, P05-03 balance and original release gates. No main merge.


## LOG-0118 — c.2 resource namespace fixture correction
Actions 46831106918/job143288114377 exact 35577b2aa1ffbbcbf47a358690cfda74d83b7c84 failed isolated candidate: baseline strict typecheck, 575 core +10 guard=585/585, zero fail/cancel/skip/todo; all 81 logged blobs match tree f9d88b5d59c622bd98104bd34c94ac861324ba7d (108 tracked), archive15579448762. Candidate strict typecheck passed; exact source 3c4961572649e82dbdf9e1af7521a2fd9ab90d6d and test feb900e8163d9f91c3268f7d9e6a181acdde08ec; core584/585, fail1, zero cancel/skip/todo; candidate guard not executed because test command failed. Nine of ten new tests passed. Failure at resource namespace test assert.ok(entry): seed42 actual 1F clear has no craft-shard reward, so the capacity check was never reached. Replace only that unintegrated test fixture with guaranteed first-clear gold, validated 128 other keys rejects new gold, 128 keys including gold permits increment, 127 other keys permits adding gold to exactly128. No production/candidate source or old test changes; no capacity relaxation or skipped test. Ten candidate cases still expected 585 core +10 guard=595. Retain isolated CI, verify exact revised test blob and unchanged source; integrate only on full success. c.3–c.6, P05-02/03 and original release gates retained. Local checkout unavailable per LOG-0038; no main merge.


## LOG-0119 — c.2 reward claim acceptance
Actions 46834642234/job143299957743 exact 67a6153bd81af155ef43c1b172b1fc1a36ee0bae completed success: baseline strict typecheck, 575 core +10 guard=585/585; corrected isolated strict typecheck, 585 core +10 guard=595/595; both zero fail/cancel/skip/todo. All 81 logged baseline blobs match immutable tree ef02c5208bd0383180ded08e94f6a4e566c3c4f1 (108 tracked), archive15582112905. All ten new claim tests passed, including corrected resource namespace boundary (128 other keys rejects adding gold, existing key increment at128 and new key at127 accepted), actual enabled 1F clear/retreat and bundle conservation. Integrate unchanged exact tested reward-claim.ts blob 3c4961572649e82dbdf9e1af7521a2fd9ab90d6d and reward-claim.test.mjs blob e1690a6aa038903a18c55ec801329212fc76d784. Remove isolated files and temporary workflow step, restore10-minute official read-only workflow, retain inventory branch eligibility. No old core or test changes. c.2 isolated acceptance complete; official integrated595/595 still required. This is a detached candidate from validated V5 bytes, NOT asset ownership commit, persisted claim/replay protection or a phase policy; no chaining candidate balances, no reroll/XP grant, no reinitialization. Proposed next subdivision c.3a explicit V6 envelope/V5 lossless migration, c.3b claim and coverage/ownership validators, c.3c atomic CAS and ack, c.3d fault/reload/corruption/competition acceptance; design boundaries subject to validation. Preserve original guards and c.4 actual lifecycle pickup, c.5 safe configuration, c.6 actual full enabled ascent, P05-02 IndexedDB, P05-03 economy and original release gates. Local full regression unavailable per LOG-0038; no main merge.


## LOG-0120 — c.3a migration-only V6 candidate
c.2 official integrated Actions 46839616698/job143316584047 success at 664b7175f8eeb5e42de18a77c8d56ef1ec538bd7: strict typecheck, 585 core +10 guard=595/595, zero fail/cancel/skip/todo; all 83 logged blobs match tree d3de113ece7f1eb4662e1fe53447a7175562a2de (108 tracked), exact claim source/test blobs, archive15584880807. c.2 staged complete. c.3a isolated migration-only V6 envelope: preserve complete validated V5 lifecycle as single authority for legacy equipment/gems/resources, progression, frozen checkpoint, ledger, active/archive pending, death/retreat and last ack; explicit empty stash and claims, derived inventory projection; no duplicate balances. V6 read requires exact version/fields/revision, unchanged canonical V5 and empty new sections. Explicit whole-record CAS migration preserves gameplay revision, rejects legacy V1–4 shortcut and stale/invalid inputs, validates before write; already migrated retry and lost ack no extra write. No V5 writer accepts V6. Migration-only, no claim commit or gameplay actions, no finalized V6 native coverage contract; c.3b/c must introduce native ownership/receipt coverage and separate transaction revision/ack contract before any payout; c.4 lifecycle integration, c.5 safe config, c.6 enabled ascent, P05-02 IndexedDB, P05-03 balance and original release gates remain. Twelve candidate tests include actual enabled clear/retreat and death, corruption and CAS faults, expected 597 core +10 guard=607. Local checkout unavailable per LOG-0038; exact isolated CI before integration. No existing test/core changes or guard bypass, no main merge.


## LOG-0121 — c.3a migration acceptance
Actions 46844582315/job143333484940 exact 685a5d585bbfca7af36b4a4b78ebfebfd51f6457 completed success: baseline strict typecheck, 585 core +10 guard=595/595; isolated strict typecheck, 597 core +10 guard=607/607; both zero fail/cancel/skip/todo. All 83 logged baseline blobs match immutable tree b62990d4859893fcd510091aae18faa51faa52bf (110 tracked), archive15585789901. All twelve new migration tests passed: actual preparation/fighting/clear/retreat/defeated V5 migration, legacy version rejection, idempotent migration, revision/capacity, corruption rejection, CAS conflict/prewrite failure/lost ack, V5 writer isolation and pending guard. Integrate exact tested claim-journal.ts blob 56806b3f1236bb926191050e3d3b296ea78d9156 and claim-journal.test.mjs blob a59831a8a001ffa7114bff4075ebd1ff15389b38 unchanged. Remove temporary isolated files/step, restore10-minute official read-only workflow, retain inventory branch eligibility. c.3a isolated acceptance complete; official integrated607/607 still required. V6 is migration-only, complete validated V5 lifecycle remains sole legacy asset authority, empty stash/claims required, no gameplay writes or payout; native V6 coverage/ownership and claim revision/ack contract must be designed in c.3b/c before enabling claims. Preserve all previous tests/guards, c.3d fault/reload acceptance, c.4 actual lifecycle pickup, c.5 safe configuration, c.6 full enabled ascent, P05-02 IndexedDB, P05-03 balance and original release gates. Local full regression unavailable per LOG-0038; no main merge.


## LOG-0122 — c.3b coverage candidate
c.3a official integrated Actions 46848308259/job143346166375 exact 909bad89ea0a47fb1247b8d2a9e4401751827d10 success: strict typecheck, 597 core +10 guard=607/607, zero fail/cancel/skip/todo; all 85 logged blobs match tree 600beabd447c73d2c58b84b07898ed5b6e5c6d9c (110 tracked), exact migration source/test blobs, archive15587004417. c.3a staged complete. c.3b isolated detached coverage validator: immutable migration-only V6 baseline plus cumulative selected receipt IDs, recompute complete claim records and inventory/resources from trusted V5 entitlements, reject exact-field/identity/partition/asset mismatch; partition active/archived/claimed and legacy first-clear, current or latest-retreated ordinary pending/claimed/historical/expired. Older retired kills only count in V5; repeated scope first-clear exclusion is not a second entitlement. Cross-source identity checks even with empty selection. Canonical reload, deterministic ordering, no caller balances, no XP/Build mutations, no actual write/payout; baseline remains unchanged evidence, only projected remaining IDs claimable in future native transaction. This bounded same-snapshot approach is a staged design decision, not a lifetime ledger or coordinated tamper proof. c.3c must persist coverage and claim revision/ack atomically, reject already claimed IDs; c.3d fault and reload, c.4 native lifecycle retirement and claim coverage/ownership rebasing, c.5 safe config, c.6 full enabled ascent, P05-02 IndexedDB, P05-03 balance and original release gates remain. Twelve proposed tests include actual clear/retreat/death/legacy kill and corruption; expected 609 core +10 guard=619. Local checkout unavailable per LOG-0038; isolated CI required before exact integration. No old core/test or guard change, no main merge.


## LOG-0123 — c.3b coverage acceptance
Actions 46863557806/job143398854619 exact 4c42fc1c44f83938fbb95f9e033541eb2c606f49 completed success: baseline strict typecheck, 597 core +10 guard=607/607; isolated strict typecheck, 609 core +10 guard=619/619; both zero fail/cancel/skip/todo. All 85 logged baseline blobs match immutable tree dad943e22e3c61ce8edea7d591c282c0ca532441 (112 tracked), archive15596315124. All twelve new coverage tests passed, including actual clear/retreat/death, historical exclusions, repeated encounter first-clear entitlement, full/partial asset conservation, corruption, capacity, wrong snapshot and migration-only isolation. Integrate unchanged exact tested claim-coverage.ts blob ccd0184dbf5e7c529a29f674ae7a40a705460828 and claim-coverage.test.mjs blob d452d790d19f39f324abc4a3303d87e8e6e79722. Remove isolated files/step, restore10-minute official read-only workflow and retain inventory branch eligibility. c.3b isolated acceptance complete; official integrated619/619 still required. Coverage is detached same-snapshot recomputation against immutable migration-only V6 baseline, not a lifetime ledger or actual asset write. c.3c must persist coverage and distinct claim transaction revision/ack atomically, reject previously claimed IDs, retain immutable evidence and original guard. c.3d faults/reload/competition, c.4 native lifecycle and retirement/rebasing, c.5 safe config, c.6 full enabled ascent, P05-02 IndexedDB, P05-03 economy and original release gates remain. Local full regression unavailable per LOG-0038; no main merge.


## LOG-0124 — c.3c atomic claim transaction candidate
c.3b official integrated Actions 46869319481/job143418976780 exact 39e2c3290eb53545684ce4cf3b5610b75a9d9f93 success: strict typecheck, 609 core +10 guard=619/619, zero fail/cancel/skip/todo; all 87 logged blobs match tree ae25d0b3876d9532e87224ca01ade11311fce327 (112 tracked), exact coverage source/test blobs, archive15597074194. c.3b staged complete. c.3c isolated V6 transaction variant formatVersion1, explicit migration-only V6 input, immutable base as historical evidence (not live balance), sole live coverage assets and remaining receipt IDs, bounded ordered nonempty batches, independent claimRevision and expected profile/gameplay revision. Recompute coverage and chronological placement from original entitlements on every read and before whole-record CAS; compare total item/gem conservation to c.3b; preserve prior bag/stash placement and equipped/frozen state. Last exact batch retry returns reconstructed ack with no write; stale/overlap/unknown/overflow rejects entire transaction. No implicit migration, no V5 or migration-only writer can mutate committed variant. Staged same-snapshot core CAS, not native cross-floor lifecycle or browser persistence; coordinated rewrite of baseline and all derived fields is not cryptographically prevented. c.3d further competing/fault/reload acceptance, c.4 native lifecycle/retirement/rebasing and explicit phase policy, c.5 configuration, c.6 full enabled ascent, P05-02 IndexedDB, P05-03 economy and all original gates remain. Thirteen proposed tests expected 622 core +10 guard=632. Local checkout unavailable per LOG-0038; isolated CI before exact integration. No old core/test or guard changes; no main merge.


## LOG-0125 — c.3c atomic claim acceptance
Actions 46877963488/job143449054272 exact 2d77aa1f3e95c223d757812c96086abbd0a712d2 completed success: baseline strict typecheck, 609 core +10 guard=619/619; isolated strict typecheck, 622 core +10 guard=632/632; both zero fail/cancel/skip/todo. All 87 logged baseline blobs match immutable tree df08111e036bac9b82d7337cc2c7d5249b005488 (114 tracked), archive15602357301. All thirteen new transaction tests passed: actual full/partial clear claim, chronological placement, frozen Build/XP preservation, archived milestone, exact last-batch retry, stale and overlapping requests, identity/version, capacity, CAS conflict and lost ack, corruption and legacy writer isolation. Integrate unchanged exact tested claim-transaction.ts blob 94bfa2cba41c68d751a6415b4a34dc4af5b7bde7 and claim-transaction.test.mjs blob b1b27463b9a278918405cb01bb22fc5c46c97b84. Remove isolated files/step, restore10-minute official read-only workflow and retain inventory branch eligibility. c.3c isolated acceptance complete; official integrated632/632 still required. Transaction variant is bounded to one immutable lifecycle snapshot, not native cross-floor ownership rebasing or IndexedDB durability. c.3d must extend competing-writer, injected failures, multi-batch reload and conservation acceptance without relaxing guards; c.4 native lifecycle/retirement/rebasing and phase policy, c.5 safe configuration, c.6 full enabled ascent, P05-02 IndexedDB, P05-03 economy and original release gates remain. Local full regression unavailable per LOG-0038; no main merge.


## LOG-0126 — c.3d transaction fault acceptance candidate
c.3c official integrated Actions 46882569872/job143465194923 exact 72be45ace4ba78b70e81c01bffa1f50f8ba147a7 success: strict typecheck, 622 core +10 guard=632/632, zero fail/cancel/skip/todo; all 89 logged blobs match tree 8d5ecc4c831f72c2ab4b900d6a8ed41bacb604e8 (114 tracked), exact transaction source/test blobs, archive15604970678. c.3c staged complete. c.3d test-only isolated candidate: independently audit original assets plus actual receipt bundles, full item/gem identities, resources, remaining active/archive IDs and frozen base after each transaction. Actual 1F 21 single-batch commits with fresh reload/retry at each step, disjoint/identical/overlapping reentrant competing CAS writers (deterministic simulated interleaving, not actual browser threads), read/prepublication faults, seven alternating prewrite/lost-ack batches, stale old acknowledgements, capacity/resource overflow after a prior success, corrupt reload before CAS, archived milestone lost ack and returned object detachment. Twelve new tests expected 634 core +10 guard=644. No production code changes. Same immutable lifecycle snapshot only; no native cross-floor rebasing, no true IndexedDB durability/multi-tab guarantee, no coordinated tamper or rollback-proof claim. c.4 native lifecycle/retirement/rebasing and explicit phase policy, c.5 configuration, c.6 full enabled ascent, P05-02 IndexedDB, P05-03 balance and original gates remain. Local checkout unavailable per LOG-0038; isolated CI required before exact integration. No old core/test or guard changes, no main merge.


## LOG-0127 — c.3d overflow fixture correction
Actions 46885183422/job143474341150 exact 7c98445d29c1df99e0b1325b9237b9680d7ca894 failed isolated acceptance: baseline strict typecheck, 622 core +10 guard=632/632; isolated strict typecheck success, 633/634 core, fail1, zero cancel/skip/todo, candidate guard not executed. All 89 logged baseline blobs match tree fc081ac7afe55b3c1a6134d4eab3ba7a8875f341 (115 tracked), candidate test blob 4d11cd2331cbe403917593ae53aedd256377f361, archive15606835725. Eleven of twelve new tests passed. Failure at claim-faults.test.mjs:127 assert.ok(clear&&other), before overflow transaction: every actual kill grants gold by additional-rewards.ts killGold minimum1 and unconditional gold push, so a kill with no gold cannot exist. Fix only failed fixture: use actual kill gold amount G, set initial gold MAX_SAFE_INTEGER-G, require first successful commit reaches exact maximum, then actual first-clear +10 must fail before CAS (zero attempts), preserve bytes/one write/revision/remaining first-clear and independently audit reloaded ownership. Keep all twelve tests, production and prior tests unchanged. Corrected candidate still unverified; expected 634 core +10 guard=644/644 before exact integration. Same-snapshot memory CAS only, no cross-floor or IndexedDB guarantee. Preserve c.4–c.6, P05-02/03 and all original gates. Local checkout unavailable per LOG-0038, no main merge.


## LOG-0128 — c.3d corrected fault acceptance
Actions 46890396547/job143492610329 exact 9136013deb76c4089ea1f7d80267878baa1cff7c completed success: baseline strict typecheck, 622 core +10 guard=632/632; corrected isolated strict typecheck, 634 core +10 guard=644/644; both zero fail/cancel/skip/todo. All 89 logged baseline blobs match immutable tree de78fbcab398c7ce8905e19349aadce9c68198cb (115 tracked), archive15610715025. All twelve new fault tests passed including corrected actual kill gold reaches exact MAX_SAFE_INTEGER, subsequent milestone +10 rejects before CAS, unchanged committed bytes and one successful write, reloaded asset audit and remaining entitlement. Actual 21 individual commits/reloads, seven prewrite/lost-ack batches, deterministic disjoint/identical/overlapping competing CAS interleavings, corruption and detachment passed. Integrate exact tested claim-faults.test.mjs blob cc9d76df23ab3a85e3786ed080077e8da18e7c5d unchanged. Remove isolated file/step, restore 10-minute official read-only workflow and retain inventory branch eligibility. c.3d isolated acceptance complete; official integrated644/644 still required before c.3 staged closeout and c.4. No production source changes. Same immutable lifecycle snapshot, memory CAS only; not native cross-floor assets, true browser concurrency, IndexedDB durability or coordinated tamper proof. c.4 must design native lifecycle rebase and claimed/unclaimed coverage, explicit pickup phase policy, retirement and committed ownership preservation before replacing ordinary pending guard; never reactivate rewards or silently remove pending. c.5 safe configuration, c.6 full enabled ascent, P05-02 IndexedDB, P05-03 economy and original release gates remain. Local full regression unavailable per LOG-0038; no main merge.


## LOG-0129 — c.4a lifecycle rebase candidate
c.3d official integrated Actions 46894554699/job143507317138 exact 9e746e5f98a29f55ed7bd251a4266ad172c2dd6c success: strict typecheck, 634 core +10 guard=644/644, zero fail/cancel/skip/todo; all 90 logged blobs match tree 23e765af1194cc3cf0ac223258e8dc6e70737c27 (115 tracked), exact corrected fault test blob, archive15612440483. c.3 staged acceptance complete. c.4 proposed staged split a successor asset/entitlement rebase, b native explicit pickup/persisted transition, c death/retreat/restart, d cross-floor and milestone coverage, e integrated lifecycle acceptance. c.4a isolated one-action rebase candidate: validate V6 transaction snapshot and expected identity/revisions, execute real V5 action on private memory store without altering guard, preserve all committed inventory/resources/claims while recomputing next V5 evidence, filter claimed receipts out of active/archive/expiry; verify prior unclaimed entry preservation or legal expiry, current/retired ordinary and first-clear exact partitions, new pending collision against live ownership. V5 evidence is not live balances. Configuration excluded until c.5. Detached candidate only, recomputed against original bytes/action; not chainable or persistent, does not enable safe advance with ordinary pending even if projected claims cover them, no reactivation. Proposed twelve tests (actual fighting/retreat/death, archive, zero claim, guard and corrupt candidate), expected 646 core +10 guard=656. c.4b+ must implement atomic native lifecycle and pickup, durable bounded cross-snapshot claim evidence and phase rules, only then replace guard. No lifetime claim proof, no IndexedDB durability; c.5/c.6/P05-02/P05-03 and original gates remain. Local checkout unavailable per LOG-0038; exact isolated CI before integration. No old core/tests/guard changes, no main merge.

- V0.5 c.4a (LOG-0130): isolated 656/656 passed; exact single-action asset/entitlement rebase source and tests integrated, official CI pending. Existing gameplay guard unchanged; no native pickup persistence or cross-floor commit yet.

- V0.5 c.4b.1 (LOG-0132): isolated 668/668 passed; exact phase-gated explicit pickup command and tests integrated, official CI pending. Atomic same-snapshot pickup only; native continuous lifecycle and guard replacement still pending.

- V0.5 c.4b.2a (LOG-0135): exact local recovered baseline plus candidate passed 680/680 across all named cases; integrated native same-encounter lifecycle source/test blobs unchanged. Remote CI pending; death, retirement and real-time performance remain deferred.

- V0.5 c.4b.2a (LOG-0136): official 680/680 passed; c.4b.2b ordered rebuild candidate staged, not yet accepted.

- V0.5 c.4b.2b (LOG-0137): isolated 690/690 passed; exact ordered batch reconstruction integrated. Benchmark local 2499.92->50.80ms, remote1174.34->19.87ms (21 batches; reconstruction only); official CI pending.

- V0.5 c.4b.2b (LOG-0138): official690/690 passed; c.4c.1 detached retirement evidence candidate staged, unverified.

- V0.5 c.4c.1 (LOG-0139): isolated700/700 passed; exact detached retirement evidence integrated; official CI pending; no native death/restart enablement.

- V0.5 c.4c.1 (LOG-0140): official700/700 passed; c.4c.2a terminal death checkpoint candidate staged, local targeted9/9, remote pending.

- V0.5 c.4c.2a (LOG-0141): isolated709/709 passed; exact terminal death checkpoint integrated; official CI pending. First restart prototype local6/6, not pushed.

- V0.5 c.4c.2a (LOG-0142): official709/709 passed; first-restart checkpoint candidate staged, local9/9, full isolated regression pending.

- V0.5 c.4c.2b.1 (LOG-0143): isolated718/718 passed; exact restart checkpoint integrated; official CI pending.

- V0.5 c.4c.2b.1 (LOG-0144): official CI cancelled after647 successful cases; extend job timeout10->30 minutes, unchanged core/test suite, full re-verification pending.

- V0.5 c.4c.2b.1 (LOG-0145): official718/718 passed; V10 cross-scope candidate staged, local split7/7, full isolated regression pending.

- V0.5 c.4c.2b.2 (LOG-0146): isolated725/725 passed; exact V10 source/test integrated, official CI pending.

- V0.5 (LOG-0147): official V10 725/725 passed; isolated V11 second retirement candidate staged, CI pending.

- V0.5 (LOG-0148): isolated V11 730/730 passed; exact source/test integrated, supplemental three tests staged; official and supplemental CI pending.

- V0.5 (LOG-0149): official V11 730/730 and isolated rights 733/733 passed; rights promoted, cross-run loot candidate staged; CI pending.

- V0.5 (LOG-0150): official 733/733 and isolated loot 736/736 passed; loot promoted, V12 staged; CI pending.

- V0.5 (LOG-0151): official 736/736 and isolated V12 741/741 passed; V12 promoted, V13 initial safe retreat staged; CI pending.

- V0.5 (LOG-0152): official 741/741 and isolated V13 745/745 passed; V13 promoted, three safe-clear supplemental tests staged; CI pending.

- V0.5 (LOG-0153): official 745/745 passed; three supplemental fixture failures retained; bounded real-combat fixture v2 staged, CI pending.

- V0.5 (LOG-0154): official 745/745 and corrected V13 safe-clear 748/748 passed; supplemental tests promoted, V14 isolated candidate staged, CI pending.

- V0.5 (LOG-0155): official 748/748 and isolated V14 752/752 passed; V14 promoted, five outcome cases staged; CI pending.

- V0.5 (LOG-0156): official 752/752 passed; V14 outcome job cancelled at shared deadline; split full baseline and candidate jobs, 30 minutes each, no core/test changes, rerun pending.

- V0.5 (LOG-0157): split CI completed; official 752/752, candidate core 744/747; corrected fixture-relative CAS write counting, rerun pending.

- V0.5 (LOG-0158): official 752/752 and V14 corrected outcome 757/757 passed; outcome tests promoted, V15 six-case candidate staged; reconstruction performance remains open.

- V0.5 (LOG-0159): official 757/757 and isolated V15 763/763 passed; V15 promoted, four incremental extraction tests staged; sequential performance pending.

- V0.5 (LOG-0160): official 763/763 and isolated V14.2 767/767 passed; incremental extraction promoted, V16 six-case candidate staged. 90 sequential commits p95 61.2ms diagnostic, real-time budget remains unmet.

- V0.5 (LOG-0161): official 767/767 and isolated V16 773/773 passed; fourth-preparation continuation/publication promoted, two actual terminal-publication tests staged.

## V0.5 / LOG-0162 — V16.1 acceptance and V17.1 detached fourth-combat start candidate
- Actions 47483149224 exact 03f1c26aac32e547dd24a4c2b520dddfbefad52f: baseline job 145558548974 strict typecheck 763 core+10 guard=773/773; candidate job 145564042177 strict typecheck 765 core+10 guard=775/775, V16.1 cases 693–694 pass, zero failures/cancellations/skips/todos. All 113/113 baseline and 114/114 candidate logged blobs match immutable checkout, pre-overlay archive 15918150702. Promote exact combined test f5250e362d8a90bd696a94f8f4a5daf407490898 (append 5b64bd4607f9048cdbd675f8d08c1e47418e350c). Stage isolated V17.1 detached fourth-combat start source ca3e39704ba032db3375914116395ff5d31a5996 and test append 1bb4290797feab1f644f29843c9964b2c75638cc, combined 91e85c8c5be55639563a1c8a606b00a702954aa8; exact Git object hashes match candidate attachment. Three tests cover actual V16 publication via safe retreat, combat death and full extraction, compare fourth start against V5 oracle, reject stale/altered identity and recursive source, retain historical inventory/resources/claims/expired and pending rights without store writes. No live fourth-combat writer, fourth tick/pickup or recursive history enabled. Candidate previous local transpile/syntax only; strict typecheck and runtime remain pending. Preserve separate 30-minute jobs, exact checkout and all core/guard tests; expected official 775/775 and isolated 778/778, not yet verified. Prior run diagnostic 90 sequential commits baseline p50 98.5ms p95 103.8ms max 113.9ms; candidate p50 77.5ms p95 83.0ms max 100.5ms. Different runners, not controlled comparison; 33.33ms real-time budget unmet; no browser/device/IndexedDB claim. Next after V17.1 acceptance: atomic fourth start publication, global historical ownership validation on each successor, actual fourth combat and pickup; then nonrecursive scalable multi-run ledger. Main and unrelated branches untouched.

## V0.5 / LOG-0163 — V17.1 acceptance and V17.2 atomic fourth-combat publication candidate
- Actions 47487886822 exact ad10b6be632858963ed333e8e7c8aa899df3d8bf: baseline job 145573665023 strict typecheck 765 core+10 guard=775/775; candidate job 145577904103 strict typecheck 768 core+10 guard=778/778, V17.1 cases 695–697 pass; zero failures/cancellations/skips/todos. All 113/113 baseline and 115/115 candidate logged blobs match immutable checkout; archive 15919791680. Promote exact V17.1 source ca3e39704ba032db3375914116395ff5d31a5996 and combined test 91e85c8c5be55639563a1c8a606b00a702954aa8 (append 1bb4290797feab1f644f29843c9964b2c75638cc). Stage isolated V17.2 flat fourth-start publication source 9ff1d4ef5edea861ab42e632b51bd57997304c63 and test append a73b4f805777293d5b0e7e956bf07d71206c2258, combined c83a5a43c0ed492e54af77ccab655ccc2779d19f; exact Git hashes independently matched the candidate ZIP bytes. Bounded schema 17 replaces only outer schema 16 tag, retains terminal proof and retirement request, derives and independently validates start revision, and reconstructs via V17.1. Three cases cover real safe retreat/death/full extraction; identity, exact CAS, conflict, lost acknowledgement, cold reload, stale retry, malformed/recursive envelope rejection, historical asset parity and no extra nesting. Prior six mock boundary tests passed with strict typecheck against contract doubles only; not counted as core tests. Actual V17.2 strict/runtime compatibility remains pending. Preserve separate 30-minute jobs, exact checkout and full core/guard suites; expected official 778/778 and isolated 781/781, not verified. Prior candidate job approximately 25 minutes, additional reconstruction tests could hit timeout; do not reduce test coverage or accept cancelled run. Prior 90 sequential commits baseline p50 69.9ms p95 71.9ms max 88.6ms; candidate p50 103.6ms p95 112.0ms max 118.7ms. Different runners, not controlled comparison; 33.33ms real-time budget unmet; no browser/device/IndexedDB claim. Next after V17.2 acceptance: global historical ownership validation on each fourth combat successor, actual ticks, kills and pickup; then nonrecursive scalable multi-run ledger. No fourth tick/pickup writer or arbitrary-run save enabled here. Main and unrelated branches untouched.

## V0.5 / LOG-0164 — V17.2 acceptance and V17.3a detached fourth-combat replay candidate
- Actions 47491772648 exact bf45714cfa20cda761a060b439c5fe8a367a61f9: baseline job 145585933700 strict typecheck 768 core+10 guard=778/778; candidate job 145590564034 strict typecheck 771 core+10 guard=781/781, V17.2 cases 698–700 pass; zero failures/cancellations/skips/todos. All 114/114 baseline and 116/116 candidate logged blobs match immutable checkout; archive 15921142482. Promote exact V17.2 source 9ff1d4ef5edea861ab42e632b51bd57997304c63 and combined test c83a5a43c0ed492e54af77ccab655ccc2779d19f (append a73b4f805777293d5b0e7e956bf07d71206c2258). Stage isolated V17.3a detached fourth-combat replay source fba9889ab98399990cdb6efdc95f7cb6f5506274 and append de6fbbb0992e08ef4d1df547858d3d94093ca88b, combined 363385a3d973a1aa9dd594da80602184d19fcb31. Bounded 300 commands for test/prototype only, anchored in validated schema-17, reuses V7 native private memory writer for actual steps and explicit pickups; recomputes global asset placement in chronological batch order, historical ownership/reward identity, resource overflow, consumed/expired/active/archived partition, scope and progression parity on every successor. Two new cases use real third-clear retreat and V5 fourth-run oracle to seek gear and gems, assert exact lifecycle/asset parity and reject representative historical and expired claims, stale identity/revision, deferred actions, duplicate pickup and excess commands. No new save format, no fourth tick/pickup durable publication, no fourth retirement/advance/extraction or arbitrary-run support; 300 command cap is not a production gameplay limit. Fixture availability, strict typecheck and runtime unverified: no local full checkout or test execution this turn. Candidate is isolated and may fail due to fixed-seed loot, survival or time budget. Expected official 781/781 and isolated 783/783, not yet verified. Preserve full tests, separate 30-minute jobs and exact blob checks; no acceptance of timeout. Last 90 sequential commits baseline p50 70.1ms p95 74.4ms max 105.4ms; candidate p50 76.5ms p95 81.1ms max 90.2ms (different runners, not controlled comparison). Real-time 33.33ms budget unmet; no browser/device/IndexedDB or playability claim. Next: verify V17.3a actual results, then V17.3b bounded flat durable fourth combat successor and exact CAS retry; test archived pickup, capacity failure, fourth retirement and scalable nonrecursive multi-run ledger separately. Main and unrelated branches untouched.

## V0.5 / LOG-0165 — V17.3a strict type narrowing fix and isolated re-verification
- Actions 47724092872 exact 7126d8ab6dd707dcf9b06e4ad96515cd7de83bf7: baseline job 146318216684 strict typecheck 771 core+10 guard=781/781, all pass, zero fail/cancel/skip/todo, 115/115 tracked blobs match; candidate job 146323114989 117/117 blobs and overlay hashes match but failed strict typecheck before runtime or guard, TS2345 at fourth-combat-replay.ts:83 and TS18046 at :87. No V17.3a acceptance. Root cause Array.isArray(commands) narrows the readonly NativeCommand[] parameter to any[], losing discriminated union before object() checks. Preserve runtime array check using Array.isArray(commands as unknown); keep declared readonly union, all existing validation and tests unchanged. Corrected candidate source 23cf9bbaa71aeb732d654b12a91b11d49688d571 (was fba9889ab98399990cdb6efdc95f7cb6f5506274); append de6fbbb0992e08ef4d1df547858d3d94093ca88b and combined 363385a3d973a1aa9dd594da80602184d19fcb31 unchanged. Recovered exact CI source archive 16019645845 via connector: outer SHA256 2ea72ded30e890c349b09597eea6310a52d01dacc8dcaafe1d6d2d6a3d6b8c6c, inner git archive SHA256 e5aeebe549868b7e2ce5dece9a625b281814d6edfd8257eb1480ba4974b252d5 both match CI. Local Node 22.16.0, TypeScript 5.8.3 strict typecheck of full core with corrected overlay passes; node --check combined test passes; local focused V17.3a run stopped by 12-second tool time budget (exit 124), no runtime result, not a test assertion failure. Local and remote corrected blob match exactly. Retain full regression, two 30-minute jobs and exact hash checks; expected baseline 781/781 and corrected candidate 783/783. V17.3b draft remains outside branch pending V17.3a real runtime acceptance; no new durable schema/writer or advance/retirement changes. Previous baseline 90 sequential commits diagnostic p50 51.5ms p95 56.0ms max 70.9ms; 33.33ms budget remains unmet; no device/FPS/IndexedDB claim. Main and unrelated branches untouched.

## V0.5 / LOG-0166 — V17.3a actual fourth-run loot fixture repair and re-verification
- Actions 47729142771 exact f7b364f21eeb353eae3e6088f39992ad507c3007: baseline job 146334215915 strict typecheck, 771 core+10 guard=781/781 all pass, 115/115 blobs match; candidate job 146338550621 strict typecheck passed, 117/117 logged blobs match, 771/773 core passed, cases 701 and 702 both failed before replay at fourthReplayFixture: actual fourth-run gear and gem not found in bounded oracle. Candidate guard not reached, no acceptance. Diagnostic: pure reward planners show third seeds 77/42 after legal retreat produce no fourth 1F kill gem; actual selected original seed not captured in prior log. On locally recovered source archive (inner SHA256 e5aeebe549868b7e2ce5dece9a625b281814d6edfd8257eb1480ba4974b252d5, unchanged core since 7126d8a), independent actual V5 probes with fixture life 50, legal three retreats and no prior combat claims confirmed fourth seed derived from third seed 20 yields actual gear and gem by tick 30, alternatives 6/1/3 by 76/103/91. Independent third seed probes cleared at 115/102/108/89 ticks. These are diagnostic V5 battles, NOT complete four-scope acceptance. Correct only V17.3a test fixture: bounded four legal third-restart seeds [20,6,1,3] from the actual second-death evidence, probe third clear and fourth loot using V5, then reconstruct selected real V11/V12 third history, pick actual third reward, retire and publish via V13/V16/V17; compare fourth start and subsequent lifecycle with V5 oracle. All existing assertions, 300-command cap, no synthetic grants or reward probability changes. Candidate source unchanged 23cf9bbaa71aeb732d654b12a91b11d49688d571; corrected append e9efdadc1518a64b92195504992d9e9a9a9e63c2 (was de6fbbb0992e08ef4d1df547858d3d94093ca88b); combined 485800b9c4bf75a730c8bc1f82c06dfd4b1fcc02. Local full-core strict typecheck and combined JS syntax pass with identical blob hashes; full integrated candidate runtime not yet executed locally (earlier full-history probe exceeded tool budget). Keep both real test cases and all 30-minute baseline/candidate gates, expected 781/781 and 783/783. Previous candidate job ~27 min and new history replay may increase duration: if timeout, separate independent verification suites without dropping tests. V17.3b remains unintegrated pending V17.3a acceptance. Previous diagnostic 90 sequential commits baseline p50 47.0ms p95 50.5ms max 59.1ms; candidate p50 103.4ms p95 109.1ms max 121.6ms, different runners, 33.33ms budget unmet; no device or IndexedDB acceptance. Main and unrelated branches unchanged.

## LOG-0167 — V17.3a acceptance and exact promotion

Actions 47737559413 exact 7b1d9e235786828c76e5a132feec8dfac1a16e0a: baseline job 146361065476 strict typecheck, 771 core + 10 guard = 781/781; isolated candidate job 146370606453 strict typecheck, 773 core + 10 guard = 783/783; actual V17.3a tests 701 and 702 pass, zero failures/cancellations/skips/todos in both suites. Full logs read; all 115/115 baseline and 117/117 candidate tracked blob SHAs independently matched immutable Git tree 2203926eef1e5de810820a6d89479933363373e2. Source archive 16025751182 (outer SHA256 5fb3e42b465592ea8fbcd0589867dd18d16039b02a4fcd2784baf5725752ad4a). Promote byte-exact source 23cf9bbaa71aeb732d654b12a91b11d49688d571 and combined test 485800b9c4bf75a730c8bc1f82c06dfd4b1fcc02 (append e9efdadc1518a64b92195504992d9e9a9a9e63c2); remove those temporary overlay files and candidate job, retain full baseline and 30-minute limit. Real fourth combat and pickup with exact gear/gem/resource and historical ownership parity, stale revisions/identity, historical/expired/duplicate receipts and disabled commands verified. This is detached replay only, not a persistent fourth combat writer. New integrated CI expected 783/783, not yet executed on integrated commit. No local full-suite run this session; prior isolated CI is the exact accepted code evidence. Previous 90 sequential commits p50/p95/max baseline 102.5/107.8/117.4ms, candidate 101.9/106.7/116.5ms (diagnostic, different runners); 33.33ms budget unmet. Both jobs ~27–28 minutes; split independent suites without dropping coverage if future jobs time out. V17.3b original candidate ZIP not accessible in current conversation/library; recover if available, otherwise reconstruct explicitly as new candidate after integrated acceptance, with three new tests and expected 786/786. No new schema, writer, arbitrary run support or real device/IndexedDB acceptance yet. Main and unrelated branches untouched.

## LOG-0168 — V17.3a formal acceptance and reconstructed V17.3b candidate

Actions 47746007445 exact 6772fc61862d112ab394a1b0889dce35da3267ee, job 146387856093: strict typecheck, 773 core + 10 guard = 783/783, zero fail/cancel/skip/todo; full logs, 116/116 tracked blobs matched immutable tree 531c6a8ba3a23ba79662ceae2f03c631b300acc9. V17.3a formal acceptance complete; archive 16028513932 (outer SHA256 b53371d4663f9f3fda62967c3117214bbe4069a735ceee3624f1e7ca787112fb). Original V17.3b ZIP was not recoverable in preceding conversation/library search; explicitly reconstructed new isolated candidate from accepted core, not claimed byte-equivalent to original. New schema 18 flat successor preserves schema-17 terminal source/request, stores only bounded nonempty ordered native commands; no recursive predecessor or caller balances. Exact expected bytes and one CAS per batch, rederive all assets/acknowledgements using V17.3a on read and write, recognize retry only if exact entire successor matches; reject stale, malformed, duplicate and over-capacity inputs. Keep prototype cap 300 commands and 2,000,000 command JSON chars; no arbitrary-run or retirement/advance/death transition enabled. Three actual fixture tests cover resumed combat, cold reload, exact gear/gem/resource pickup with conflict/lost ack/retry and rejection/no-write cases. Candidate source 850d58c6cbabf27fc94af5e7a7ed910deede0798, append db9531aa0e14ba3539396f610ecfe0b33eef9f83, expected combined adb6e1495696802528b9abb10b4165102232dedf; Git objects created and pinned for isolation, local full checkout DNS still fails, no local strict typecheck or runtime test claimed. Baseline expected 783/783; isolated candidate expected 776 core + 10 guard = 786/786, not yet run. Candidate full test coverage split across two independent 30-minute matrix jobs (second-retirement and all other test files, guard once), both strict typecheck and same overlay hashes; no filtering individual cases or lowering coverage. Prior integrated 90 sequential commits p50/p95/max 76.3/80.7/89.3ms, diagnostic only; 33.33ms unmet, bounded full replay cost not production-ready. Next verify all jobs/counts/checkout/blob SHAs, promote only exact successful candidate, then V18 scalable ledger and V19 performance; actual IndexedDB/browser/device gates remain. Main and unrelated branches untouched.

## LOG-0169 — V17.3b acceptance and exact promotion

Actions 47751183286 exact 065bf6e92752b79dec5c4954b08ba734adc55b00: baseline job 146404138762 strict typecheck, 773 core+10 guard=783/783; candidate retirement job 146409499202 strict typecheck, 61/61 including V17.3b tests 59–61; remaining job 146409499194 strict typecheck, 715 core+10 guard=725/725. Candidate total 776 core+10 guard=786/786. Zero failures/cancellations/skips/todos in all test summaries. Full logs read, baseline 116/116 and each candidate 118/118 tracked blob SHAs match immutable tree ac647e126154580c906f355591f13f16e4ac852e; candidate overlays match source 850d58c6cbabf27fc94af5e7a7ed910deede0798, append db9531aa0e14ba3539396f610ecfe0b33eef9f83, combined adb6e1495696802528b9abb10b4165102232dedf. All 58 core test files accounted for across disjoint retirement (1) and remaining (57) shards. Archive 16031375927, outer SHA256 1a529daf8ed9ca9013e61e4b4f7a05cd318aa174b3a5e9bebccbaee50681666e. Promote byte-exact source and combined test, remove temporary V17.3b overlay files and overlay jobs. Preserve baseline full regression, strict typecheck, push guard and 30-minute limit. Fourth combat batch persistence, cold reload, actual gear/gem/resource pickup, exact CAS conflict, lost acknowledgement and retry, stale/malformed/recursive/duplicate/over-capacity rejection verified against real four-scope fixture. No actual browser durable adapter acceptance; 300 command and 2M command chars prototype bounds remain, no arbitrary-run or fourth retirement/advance/death writer enabled. Prior 90 sequential commits baseline p50/p95/max 54.3/60.8/68.9ms, candidate retirement 95.8/100.1/109.8ms (diagnostic, different runners, not V17.3b end-to-end latency); 33.33ms budget unmet. Integrated CI expected 786/786, not yet verified. No local full test run this session; exact isolated remote evidence supports promotion. Next: confirm integrated 786/786 then design and implement V18 nonrecursive general multi-run ledger with validated retirement/ownership history, no fixed four-run limit and no 300-command replay dependency; preserve compatibility and failure-closed migration, then V19 incremental latency/soak. Original V17.3b ZIP was unavailable; accepted implementation is explicitly reconstructed candidate. Main and unrelated branches untouched.

## LOG-0170 — V17.3b formal acceptance and V18.1 generic ownership candidate

Actions 47758759150 exact fe4a104eeb23d868ffdebbdbe1d38e667b4940bc, job 146428051936: strict typecheck, 776 core+10 guard=786/786, zero fail/cancel/skip/todo; full logs, 117/117 tracked blob SHAs matched immutable tree 4125121c4f57530c29d9336f7c27c827e4ffa24a. V17.3b formal acceptance complete; archive 16032514849 outer SHA256 6128d1a4ecc90daa039e3d6659387f25724382c52305788ca58c9f439b2432cf. V18.1 isolated candidate extracts general same-encounter ownership projection from accepted fourth replay. Remove fixed run/floor and four-scope receipt cap from this projection, retain safe integer revision, native per-encounter evidence, inventory and resource limits, ordered claim reconstruction and historical/expired receipt exclusion. Current native bytes revalidated; historical projection must originate from validated committed proof, caller must establish reachability. This is an internal detached calculation, NOT a new trust boundary, migration, retirement transition, persistent writer or production API. No change to existing schema 18 or 300-command writer limit. Three tests: exact four-scope real pickup parity; actual fifth-run V5 oracle continuation and native pickup with legacy baseline (NOT four-scope migration); reject cross-run, duplicate/expired historical claims and revision overflow. Source c513b0efba1fe0b02522665d1ea10af673469581, append 05cb7f1b276a0466e4e0c6621a2b198e151bb1af, combined 63056c9de69786eb17fd423b3ada255820b33753; expected baseline 786/786, isolated 779 core+10 guard=789/789, pending. Split candidate retirement file and remaining 57 core files, strict typecheck both, guard once, each job 30 minutes, no coverage reduction. Previous diagnostic 90 sequential commits p50/p95/max 46.8/52.8/62.6ms, 33.33ms budget unmet; not V18 latency. No local full test claimed. Next verify both shards and exact blobs then promote. V18.2 establish validated legacy migration and nonrecursive historical proof, V18.3 generic retirement/restart, V18.4 remove 300-command dependence, V18.5 multi-round conservation, V19 incremental performance and soak. Browser/IndexedDB/device gates remain. Main and unrelated branches untouched.
