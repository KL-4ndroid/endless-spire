# Roadmap
## V0.0 Foundation
Design baseline, AGENTS, architecture, status, changelog. Review proposed defaults; no runtime code.
## V0.1 Core & engine spike
Initialize npm workspaces, strict TS, lint/Vitest/Playwright/Vite React, Phaser 4 stable pinned after docs and compatibility check. Benchmark minimal Phaser scene as specified in architecture. Implement seeded RNG, fixed tick, tags/modifier algebra, damage/events with tests. CI target scripts. Gate: reproducible tests, build and engine smoke; record ADR.
## V0.2 Build
Small working talent graph, two active/three support gems, gear and sockets, then expand to target. Gate: validated builds, support links alter combat stats, no disconnected allocation, no item/gem loss.
## V0.3 Combat
Playable arena with movement, aiming, two distinct skills, enemy AI and feedback. Core owns simulation. Gate: identical headless/replay rules and performance smoke.
## V0.4 Tower
20F, elites, two bosses, accelerated cleared floors, death to 1F. Integrate minimal durable profile immediately; no release with destructive death.
## V0.5 Permanent progression
Full XP/level, item/gem drops, crafting, migrations, export/import, reward idempotence. Gate: death/reload preserve committed data, no duplicate rewards.
## V0.6 Build lab
Headless batch simulator, build comparison, balance fixtures, three viable archetypes.
## V0.7 UX and polish
Mobile, controls, accessibility, original art/sound, offline PWA after save verification. Deploy preview to Vercel after runnable build.
## V1.0
50F and content targets from GDD, performance and playtest gates. V2 100F+ endless. Milestones are scope proposals, not dates or completion promises.

## Execution tracking
Root DEVELOPMENT_PLAN.md contains task IDs, dependencies, status, and next action; DEVELOPMENT_LOG.md records every push. V0.1 includes CI and local pre-push validation of both files. Keep roadmap and plan synchronized when milestones change.

## Execution-order adjustment (LOG-0008, owner approved)
Preserve original milestone targets and gates. Pure TypeScript core first: checkpoint, V0.2 build systems, V0.3 headless combat, V0.4 tower, V0.5 progression, V0.6 simulator. V0.1 browser/tooling tasks P01-01/02/03b/04 are deferred (not cancelled), to be completed before browser integration and release. P01-03a dependency-free push validation proceeds independently. Core strict typecheck and Node tests continue per push. Core work on later milestones does not mean earlier environment gates have passed.

LOG-0010: P01-03a local push guard implementation and 10 tests completed; per-clone hook installation documented in PUSH_GUARD.md. P01-03b CI and browser gates remain deferred. Full core regression pending complete checkout; continue independent Build core.

LOG-0012 owner-approved combat-first refinement: V0.2 prioritize behavior-changing gem contracts (scatter/pierce/chain first); P02-03 compile full builds with explicit capability checks. V0.3 demonstrate pack-clearing changes in actual headless spatial battle before content expansion, including bounded multi-target damage and dedupe. V0.4 implement dense wave pacing and fast mastered floors, V0.6 compare pack/elite/boss and growth metrics, V0.7 validate player feel/visual readability/audio. Keep core-first order and deferred environment gates. No claim of playable game or balanced density before tests.

LOG-0015: P03-01 started with static PackArena projectile travel, swept collisions and actual scatter/pierce/chain hit resolution. Next movement and enemy AI, spatial indexing and unified CombatWorld state/event/checkpoint, then area/trigger/DOT and pack-clear metrics. Do not mark V0.3 complete or infer performance from prototype caps.

LOG-0016: player movement and optional pursuit/windup melee AI, dodge by movement, armor/shield damage and terminal player defeat implemented in PackArena. Next spatial index and dense-pack measurements, then unified state/events/DOT/checkpoint. No full V0.3 or game release gate passed.

LOG-0017: dense-pack smoothness owner-confirmed release requirement. Grid broad phase and scan equivalence tests, initial 100/300/500 enemy headless benchmark implemented. Next unified combat events/state/checkpoint and stress regressions with DOT/triggers, later actual browser device tests and cosmetic quality budgets. Preserve 1,000-projectile/10-minute soak gates and document device-specific targets; no FPS claim from headless data.

LOG-0018: shared CombatEvent/StableIds, cross-tick roots, live life costs and external scheduler intent compatibility implemented. Next actual bounded scheduler/area trigger execution and dense-event safety, then DOT/dynamic entities/checkpoint. 117 local cases pass, 52 older cases not rerun. No complete V0.3 gate; retain performance and device requirements.

LOG-0019: actual player kill/critical area triggers, bounded FIFO execution and cross-tick scheduler roots implemented. Seven new tests including multi-stage area chain and 1027-event dense fixture; 124 locally available tests passed. Next DOT/dynamic entities and arena checkpoint, Build-generated trigger content. Continue pressure regression; no completed V0.3 or real-device gate.

LOG-0020: arena ignite/bleed/poison, shared per-target stack rules, opt-in lethal DOT triggers and area reapplication, preserving ancestry. 8 new tests; 132 local passes. Next dynamic entities/control ailments and formal Build config, arena restore and worst-case performance; no complete version or device gate.

LOG-0021: all six prototype ailment kinds now execute in arena, with chill pursuit/cooldown, freeze cancellation and recovery, Boss conversion, shock direct/DOT amplification. Six new cases; 138 local passes. Next dynamic entities/summons, formal Build configuration and versioned arena restore. All remaining content and device gates retained.

LOG-0022: prototype dynamic summons, minion stats, enemy target locks and actual summon-death keystone burst implemented. Seven new tests; 145 locally available passes. Next formal Build content, dynamic enemy generation and checkpoint, ownership and performance. Retain all original gates.

LOG-0023: first three additional behavior supports compile from equipped gem links into actual poison/on-kill/on-critical area effects, with exact active-instance scoping and reapplication. 10 new tests; 155 local passes. Next formal summon configuration, dynamic enemy waves, arena checkpoint and full regression. Original 8 active/16 support content targets and device gates retained.

LOG-0024: equipped summon active and unified generated mixed-build config implemented, with actual death-burst modifier integration. Seven new tests, 162 local passes. Next dynamic enemy generation/wave lifecycle and arena checkpoint. Retain 8 active/16 support target and performance gates.

LOG-0025: owner-requested complete core regression baseline passed (52 previously unrun tests recovered unchanged; 204 core +10 tooling, strict typecheck all14 sources). No feature changes. Next dynamic enemy lifecycle/waves and versioned arena checkpoint, with full per-batch regression. All existing milestone and real-device gates remain.

LOG-0026: optional dynamic waves, bounded ordered admission, early clear acceleration, transactional spawn and terminal encounter outcomes implemented. Eight new tests; full222/222 passes, full strict typecheck. Next versioned arena checkpoint including wave state and seeded tower/floor loop. No complete V0.3 or tower/device gate yet.

LOG-0027: direct versioned PackArena completed-tick checkpoint/restore including dynamic waves, in-flight roots, minions, statuses and scheduler implemented; nine new tests, full231/231 and all14 strict typecheck passed. Next seeded tower generation/floor lifecycle and ownership/rewards; durable atomic profile storage, full content and device gates remain. P03-01 remains DOING.

LOG-0028: V0.4 core begins (P04-01 DOING), seeded 20-floor prototype and actual sequential clear/defeat/restart lifecycle, with elite/boss placeholders and owner kill summary. Nine new tests; full240/240 and all15 strict typecheck. Next real ranged/dash/elite/boss mechanics, run/profile checkpoint and atomic progression/rewards; no completed V0.4, P03-01 or device gate.

LOG-0029: actual ranged delayed circle and dash segment/position attacks with locked target and telegraphs; seeded tower-v2 introduces them, distinct elite/boss prototype profiles. Eight new tests; full248/248 and all15 strict typecheck passed. Next real multi-skill and health-phase boss encounters, safe spawn policy and tower checkpoint/profile/rewards. P03-01/P04-01/02 remain DOING; all original gates retained.

LOG-0030: two actual boss kits, multi-move rotations/half-life variants, breakable guardian shield, multi-target warned area attacks, schema3 boss restore. Nine new tests, full257/257 passed. Next elite abilities, safe spawn/telegraph and tower/profile checkpoint/rewards; P03-01/P04-01/02 remain DOING, all original gates retained.

LOG-0031: two elite kits and opt-in safe wave warning/admission, tower-v4, conditional checkpoint schema4 implemented; eight new tests, full265/265 passed. Next tower-level checkpoint and permanent profile/reward ledger; P03-01/P04-01/02 remain DOING pending original balance, collision, device and persistence gates.

LOG-0032: V0.4 gains P04-03 safe retreat/backtracking/streak state; V0.5 integrates economic rewards/mastery and atomic persistence. V0.6 simulation and V0.7 UI add corresponding gates. All four systems approved; implementation pending. See SURVIVAL_SYSTEM.md.

LOG-0033: owner approved PROGRESSION_PLAN_V2.md (11 work packages): V0.4 batches 5–7, V0.5 batches 1–8 including mastery and separate economy acceptance P05-03. No original milestones or release gates removed; P06-01 full build lab follows integrated acceptance.

LOG-0038: tower wrapper checkpoint schema1 complete (P04-02a), nine new tests, full274/274 verified on exact candidate blobs. Next P04-02b pure core profile/transaction foundation; original tower balance, persistence, content and device gates remain.

LOG-0040: P04-02b first profile/receipt reference core implemented, 10 new tests, full284/284. Next atomic commit/ack/retry and repeat-ascent validation before survival lifecycle; no XP/loot payouts, storage or balance/device gate.

LOG-0042: P04-02b second stage atomic journal/CAS/ack reference and repeat-ascent validation integrated, 10 new tests, full294/294. Safe configuration, trusted settlement and performance boundary next; browser durable storage, economic payouts, survival lifecycle and original gates remain.

LOG-0044: P04-02b pure-core foundation DONE (safe configuration/conservation and same-tick reward facts integrated, 12 new tests, full306/306). Parent P04-02 remains DOING; P04-03 survival lifecycle next. Reference transaction p95 3.944ms vs direct 0.122ms in one 120-idle-tick floor1 headless diagnostic, equivalent snapshots; realtime transaction separation, actual economy/durable storage and all original performance/device gates remain.

LOG-0046: P04-03 stage 1 survival momentum and safe retreat integrated, v1-to-v2 profile/journal migration, 12 new tests and full318/318. Next interruptible extraction then replay; actual economic effects, mastery, storage, balance/device gates remain.

LOG-0049: P04-03 stage 2 interruptible extraction integrated, 13 new tests, full331/331 after documented fixture correction. Next current-ascent replay/frontier/encounter identity and no-skip validation. Economic payouts, durable storage, balance and device gates remain.

LOG-0051: P04-03 stage 3 current-ascent replay and no-skip return integrated, 12 new tests, full343/343. Next lifecycle cross-acceptance before V0.5; original gates remain.

LOG-0053: P04-03 pure-core lifecycle acceptance DONE, five integrated tests and full348/348. Next P05-01a actual XP/levels/talent point awards and frozen encounter Build, original gates remain.

LOG-0059: P05-01a pure-core acceptance DONE, 6 integrated cases and full374/374. Phase handoff to P05-01b (TODO); read HANDOFF_P05_01B.md, verify final integration CI first. All original gates preserved.

LOG-0060: official 374/374 confirmed, authorized stable-core checkpoint merge preparation. Preserve main/feature history, validate main, create v0.5-core-checkpoint.1 and feature/v0.5-loot on success. No new loot work or release claim.

LOG-0061: PR #2 merged, main fac952ec8479c768c36eab97be931fadff7d4619 validated 374/374, tag v0.5-core-checkpoint.1. Next feature/v0.5-loot, P05-01b TODO; verify new branch CI before implementation. No release claim.

LOG-0088: P05-01b.1/b.2 acceptance candidate 486/486, exact blob integrated; owner-authorized checkpoint merge pending official integrated CI. Next b.3 reward definitions; no payout/storage/balance/device or release claim.

LOG-0089: PR #3 merged and main verified486/486. New rewards branch; b.3a detached rules staged; b.3b real facts and b.4/b.5, original gates remain.

LOG-0090: b.3a candidate 496/496, exact integrated rules; official CI pending. b.3b real facts and subsequent gates retained.

LOG-0093: b.3 official504/504; staged b.4a pending reward contract; b.4b–d, b.5 and original gates retained.

LOG-0094: b.4a candidate516/516, exact blobs integrated; official CI pending. b.4b complete receipt coverage and same-tick candidate, b.4c/d and original gates retained.


## LOG-0114 — staged b.5e closeout
Official Actions 46822394289/job143259079603 exact 96e3578eaa2ee2597e66af187d78f24cc0dd9c48 success: strict typecheck, 565 core +10 guard=575/575, zero fail/cancelled/skipped/todo; exact lifecycle-journal blob 7559537b7fb4c090925d59a573819a479aef2a4f, private archive15576831798. All 79 logged blobs in workflow's selected tracked paths match immutable tree 3f5c848c7f12bad8a5d3bf319536fc0939fe2914 (28 core TS, 44 test files including guard); 103 total tracked blobs, remaining 24 docs/workflow not individually listed in CI. No candidate files. b.5d actual retreat ordinary20/retained1/conflictAttempts1/retryWrites0; competing CAS attempts1/winningReceipts1/losingCandidateReceipts1/revision22; corruption active8/archived6/writes0. PR #4 at tested head 25 commits ahead, 0 behind main, 24 changed files (6 core, 7 tests +1435 lines/zero deletions, 10 docs, 1 workflow adding branch eligibility only). Reviewed six changed reward modules, including V5 decode/activation/commit path (scope and targeted static review, not independent external security audit). b.5a–e staged core acceptance complete; P05-01b DONE only in pure-core staged scope, P05-01 parent stays DOING; no main merge or ready-for-review change. b.5b actual legacy 1–20F 1596 owned kills + independent V5 20F boss/first-clear (not full enabled ascent); b.5c natural90 ticks/91 reloads and continuous V5 lifecycle; b.5d memory CAS not IndexedDB. P05-01c must add explicit ownership/claim coverage, overflow and full enabled ascent before replacing ordinary pending guard. No reactivation, no silent loss, no coordinated historical tamper proof. P05-01d–f, P05-02 durable storage, P05-03 economy and all original device/browser/build/lint/e2e/release gates remain. Local checkout unavailable per LOG-0038. Documentation-only closeout; verify new HEAD CI and unchanged core/test blobs before c implementation. New handoff docs/HANDOFF_P05_01C.md; proposed c.1–c.6 subdivision, decisions remain provisional.
