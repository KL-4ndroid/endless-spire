# Development state
Updated 2026-12-01. V0.0 merged (c71c9e2); V0.4 fourth batch (elite kits and safe spawn) on feature/v0.1-core. See root DEVELOPMENT_PLAN.md rev 30 / DEVELOPMENT_LOG.md LOG-0031.
## Implemented and locally tested
Pure TypeScript core: RNG, fixed tick, modifiers, five damage types and conversion, armor/resistance/shield/crit, deterministic events and triggers, transactional single-target CombatWorld, six ailments, DOT, regeneration and freeze recovery. Added checkpoint schema v1 export/restore at committed tick boundaries, strict encounter definitions/content version matching, validated mutable state and scheduler restore, deterministic replay across 40 ticks. npm run typecheck PASS (global tsc 5.8.3); npm test 64 passed / 0 failed (52 existing +12 new) on Node 22.16.0. Previous core files and tests checked against remote blob hashes. No permanent profile, reward ledger, browser storage, dynamic entity lifecycle or full arena yet.
## Owner-approved core-first order / environment
Proceed with V0.2–V0.6 pure core as logical prerequisites allow; do not mark V0.1 complete until all original gates pass. Prior npm registry lookup failed EAI_AGAIN; not retried this batch per owner-approved deferral. No lockfile, Phaser/React/Vite, Vitest/Playwright, full CI/browser benchmark or deployment. Continue strict typecheck and Node regression tests. Dependency-free P01-03a push guard implemented and tested locally; per-clone installation required.
## Talent core (LOG-0009)
TalentTree and starter content: 19 nodes (18 allocatable + free origin), six directions, graph/prerequisite validation, atomic allocation/refund/reset, trusted point budget, JSON v1 and namespaced Modifier output. 12 new targeted tests pass and isolated strict typecheck passes; old 64 were last verified in LOG-0008 and were NOT rerun this batch. Full checkout/typecheck/regression pending. No implemented keystone rules, full 60-node content, Build compiler or talent UI.
## Local push guard (LOG-0010)
P01-03a completed: Node/Git range validation and executable hook, installation docs, 10 tests passed including actual push to local bare repo. Initial fixture error corrected. 12 talent tests rerun and isolated strict typecheck passed. Prior 64 core tests not rerun because full checkout unavailable. 22 tests passed this batch; 86 cases exist but no full-suite claim. No server enforcement, no automatic API enforcement. P01-03b deferred.
## Prototype talent content and keystone policies (LOG-0011)
prototype-v1: 60 allocatable nodes plus origin, six keystone nodes, diamond/ring connections; old starter version preserved. Six declarative policies, five pure skill/cost/resource transformations, explicit missing capability check; summon death effect not implemented. CombatWorld unchanged, actual Build compiler integration pending. Isolated strict typecheck passed; 24 talent/policy and 10 push guard tests passed (34 this batch). Prior 64 combat tests not rerun; 98 cases total, no full-suite claim.
## Combat-first gems and links (LOG-0012)
Owner-approved combat feel and qualitative build changes now recorded in GDD, AGENTS and acceptance specs. gems.ts compiles two active and three behavior-changing support definitions, bounded socket groups, compatibility and duplicates, deterministic output and capability requirements. 12 new tests passed and isolated strict typecheck passed. Fresh container lacked previous checkout; 98 earlier cases not rerun. 110 cases total (100 core +10 tooling), no full-suite claim. Spatial runtime and unified Build compiler, equipment transactions and actual gem progression pending. No environment installation or playable game.
## Equipment and affixes (LOG-0013)
EquipmentCatalog and EquipmentInventory: nine slots, nine starter bases and 12 weighted affix templates, normal/magic/rare, eligible affix group and side caps, seeded rolls with feasibility filtering, atomic equip/unequip/socket edits and gem ownership conservation. Equipped-only modifiers and compiled skills. 15 new equipment +12 gem regression tests pass; partial strict typecheck (index/gems/equipment) passes. Prior 98 cases not rerun; 125 total cases, no full-suite claim. Legendary effects, base stats/weapon requirements, crafting, durable inventory and performance remain pending.
## Unified Build compiler (LOG-0014)
compileBuild merges validated talents, keystone policies, equipped modifiers and gem links into stable stats, typed HitInput, costs and spatial counts; compileEquippedBuild validates candidate swap and compile atomically. Capability checks and deferred stat provenance; no automatic live activation. 11 new integration tests, including actual resolveHit mitigation, 51 existing Build tests and 10 tooling tests pass (72 this batch); partial strict typecheck of 9 TS files passes. Reconstructed damage.ts hash verified. Earlier 64 combat tests not rerun; 136 total cases, not full-suite pass. No spatial runtime, live life cost or durable profile.
## Spatial combat prototype (LOG-0015)
Interrupted prior turn verified: remote head LOG-0014, local and remote build source/test SHA match, prior records preserved. PackArena consumes compiled builds with explicit spatial capability gate; 30Hz projectile flight/swept circle collision, scatter/pierce/chain, once-per-cast cost and cross-tick hit dedupe, actual resolveHit results. Static enemies/origin only; separate prototype, not final CombatWorld authority. 12 new +62 existing core tests and 10 tooling tests passed (84); partial strict typecheck of 10 TS files passed. Earlier 64 not rerun, 148 cases total. Fixed five-enemy fixture across 30 seeds shows 1 vs 5 defeated per cast, not balance or performance proof. No movement, AI, DOT/trigger, persisted arena restore or playable web game.
## Movement and melee enemy AI (LOG-0016)
PackArena consumes compiled movement speed, normalizes analog/diagonal movement, uses updated origin, optional enemies pursue and perform stationary windup attacks. Range rechecked on resolution; miss still consumes cooldown; defeated enemy cancels attack. Shared damage resolution applies player armor/shield; death terminal, in-flight work cleared. 10 new +74 existing core +10 tooling tests passed (94); partial strict typecheck of 10 TS files passed. Earlier 64 still unavailable locally; 158 total cases. No body separation, obstacle navigation, relative-motion continuous collision, ranged/boss AI, unified events/checkpoint, large-pack benchmark or playable web game.
## Spatial index and performance (LOG-0017)
Owner confirmed dense-pack smoothness as release requirement. Uniform grid default with exact collision/chain and scan reference, cast lookup/hit Set; four equivalence tests including 500 targets and moving packs. 88 locally available core +10 tooling tests passed; partial strict typecheck passed. Earlier 64 not rerun (162 total cases). Synthetic stationary headless scan/grid p95 ms: 100 targets 1.145/0.428; 300 1.806/0.926; 500 1.806/0.864; matching impacts. Both modes share new lookup improvements; timing is single container run, not FPS or device guarantee. Full state copy, AI, 256 shot cap, render/soak/1,000-projectile benchmark remain pending.
## Shared events and life cost (LOG-0018)
PackArena uses shared CombatEvent/StableIds, in-flight root IDs, actual hit/critical/damage/kill payloads for both teams, live nonlethal life costs. External scheduler test produces intents across ticks, not live trigger execution. Seven new tests plus 12 recovered original event tests and 88 prior local core cases and 10 tooling tests passed (117); 12-file partial strict typecheck passed. Earlier 52 still not rerun; 169 total cases. Same headless benchmark grid p95 0.408/0.617/0.761 ms at 100/300/500 static targets; single run, not device FPS. No unified scheduler/restore/DOT/area explosion, no browser or soak.
## Bounded area triggers (LOG-0019)
Optional trusted area catalog, shared transactional TriggerScheduler and root lifecycle, actual kill/crit-triggered area damage and bounded FIFO descendants with ancestry/cooldown/suppression. 7 new +107 existing core +10 tooling tests passed (124); partial strict typecheck passed. 52 older not rerun (176 total cases). Dense 500 target/32-rule fixture 513 hits/1027 events, exact scan/grid equality. Single-rule headless benchmark 500 grid p95 0.841ms/p99 1.082ms, not FPS or extreme fixture timing. No formal gem/legendary trigger compilation, DOT, durable arena restore or device validation.
## Damage ailments (LOG-0020)
Shared ailments.ts unchanged; arena per-target DOT buckets, ignite/bleed strongest, poison20, actual resistance/shield/life pulses, modifiers and keystone effects, lethal DOT opt-in area trigger with retained ancestry, area applies new poison. 8 new +114 prior core +10 tooling passed (132), 13-file partial strict typecheck. 52 older unrun (184 total cases). 500-static-target synthetic benchmark 174811 DOT pulses, 180800 total impacts, 100 bursts, identical counts, grid p95 2.081ms/p99 2.491ms. Not FPS or max-stack stress. No general spread-copy, control ailments, formal Build configs, durable restore or summons.
## Control ailments (LOG-0021)
Six kinds supported by same per-target buckets, chill pursuit/new cooldown, freeze cancels windup and bounded recovery, Boss freeze becomes chill, shock subsequent hits/DOT. Six new +122 existing core +10 tooling tests passed (138), partial strict typecheck. First chill fixture failed due to wrong hit tick expectation, fixed and rerun. 52 older cases unrun, 190 cases total. Mixed ailment static benchmark 500 grid p95 2.383ms/p99 3.154ms/max6.738ms, equal counts, not FPS; independent moving 100 enemy replay equal. Legacy snapshot dots now includes controls and freezeReady, no restore yet. No summons or formal Build configs.
## Prototype summons (LOG-0022)
Trusted summon command, max16 dynamic allies, minion stats, pursuit and attacks, enemy target locks, actual death burst with compiled summonBurst keystone, no burst on expiry/owner defeat. Distinct minion IDs/events, no player-only proc integration. Seven new +128 existing core +10 tooling tests passed (145), partial strict typecheck; 52 older unrun, 197 total. Mixed static 500 enemies +16 summons benchmark grid p95 3.297/p99 3.932/max4.954 ms; 300 grid p95 slightly slower than scan; matching counts, independent 500 target replay equal. Not FPS or death-burst timing. No formal summon gem, general dynamic enemies, loot ownership, durable restore.
## Linked gem effects (LOG-0023)
Expanded content 2 actives/6 supports; three new behavior supports generate trusted arenaEffects automatically from equipped links, source skill filtering, poison and kill/critical novas with poison reapplication. Triggered descendants do not match original scoped rule. Explicit prototype override rejected. Ten new +135 prior core +10 tooling tests passed (155); partial strict typecheck. 52 earlier unrun, 207 cases total. First 500-target fixture failed due to wrong argument order, corrected. Linked synthetic benchmark 500 grid p95 1.195ms/p99 1.402ms, counts equal; 300 grid max14.908ms needs profiling; not FPS or prior-workload comparison. Formal summon and combination with generated effects, dynamic enemies, durable restore pending.
## Equipped summons and mixed builds (LOG-0024)
Expanded catalog 3 actives/6 supports, explicit nonprojectile summon gem and unified arenaEffects, baked minion stats and death burst once, existing blood cost and cap. One summon active only, existing projectile supports inactive. Seven new +145 existing core +10 tooling pass (162), partial strict typecheck; 52 earlier unrun (214 cases). Initial test used wrong array index; corrected to ID lookup. 500 target mixed headless grid p95 1.129ms/p99 1.465ms, counts equal, slightly slower than scan p95; no FPS claim. Dynamic enemies, restore, ownership and full content remain pending.
## Full core regression baseline (LOG-0025)
Owner requested clearing outstanding regressions first. Reconstructed missing world.ts and five original test files from fixed remote base, restored root package.json, verified 33 source/test/config/tool blobs against remote. All 52 earlier tests passed independently without changes, then npm run typecheck passed for all 14 core TS sources, npm run test 204/204 in 13 files and npm run test:push-docs 10/10. Total 214/214, no skipped/cancelled/todo/failed tests. No gameplay or test changes; document-only batch. This is a reconstructed local test workspace, not a full git clone. No performance rerun, no PackArena restore or real-device/CI readiness claim. Outstanding early regression debt cleared; keep complete current suite as per-batch baseline.
## Dynamic waves (LOG-0026)
Trusted optional wave plan, ordered batch admission by time or cleared pack, capacity defers rather than drops, unique IDs, total <=1024, same transactional arena state and collision. Progress and spawn IDs exposed, all required kills plus survival for terminal clear; clear closes roots and removes transient shots/minions. Eight new tests, all 212 core +10 tooling passed, full14 TS strict check; zero outstanding regressions. Initial literal-type error corrected. 500 moving enemies in five batches exact grid/scan output/state over90 ticks, not full clear timing. Static mixed benchmark 500 grid p95 1.083ms/p99 1.158ms, 300 grid max23.090ms needs profiling. No durable restore, seeded floor content, safe spawn spacing, rewards or device FPS claim.
## Arena checkpoint (LOG-0027)
Direct canonical versioned completed-tick checkpoint and restore using matching trusted Build, origin, seed, enemies, effects and wave plan. Validates state, references, cooldowns, statuses, active scheduler roots and terminal outcomes; no historical replay. Arena16M character limit, old world2M unchanged. Nine new +212 prior core +10 tooling tests passed (231), full14 TS typecheck; zero regression debt. 500 moving enemies/five waves/16 summon configuration mid-encounter continuation exact. Static mixed500 grid p95 1.110ms/p99 1.493ms, excludes save/restore and FPS; prior spike unresolved. Structural validation not a signature/proof of history; no IndexedDB, autosave, atomic profile rewards, migration or save latency/max-stack test.
## Seeded tower prototype (LOG-0028)
Independent floor composition and combat seeds, 20 floors with bounded waves and provisional melee/elite/boss profiles, TowerRun preparation/fighting/clear/defeat/completed, no skipping, explicit restart at 1F retaining highest in same instance. Player/minion kill summary, no rewards yet. Fresh resources per floor provisional. Nine new +221 prior core +10 tooling passed (240), full15 strict typecheck. Initial strip-only parameter property failure corrected. Actual all-floor clear test uses deliberately overpowered synthetic Build, not balance. Static mixed 500 grid p95 1.101ms/max13.164ms, counts equal, no FPS. No distinct boss moves, dynamic safe spawning, durable tower/profile restore or atomic rewards.
## Ranged and dash attacks (LOG-0029)
Actual delayed circle and dash segment/position attacks, locked target, telegraph payload, no retarget, freeze/death cleanup, exact later queries after grid invalidation. Tower-v2 introduces ordinary and milestone special profiles; not full multi-skill bosses. Arena v2 checkpoint persists validated aim; narrow identical melee-only v1 migration. Eight new +230 prior core +10 tooling passed (248), full15 TS typecheck. Earlier 20F clear fixture zero aim on overlap and new minion cooldown timing fixture corrected without weakening required clear. 100 moving special enemies/16 summons configured 90-tick exact scan/grid replay. Static mixed500 grid p95 1.183ms/max21.327ms unresolved spike, no FPS or special-AI stress timing. Boss phases, safety/telegraph rendering, body collision, durable tower/profile and rewards remain pending.
## Boss combat kits (LOG-0030)
Two actual guardian/abyss rotations with half-life variants and locked telegraphs, guardian initial shield and multi-target area/dash/pulse damage. All damage before minion death bursts; no burst if owner defeated. Tower-v3, conditional schema3 stores rotation/move; non-kit v2/narrow v1 retained. Nine new +238 prior core +10 tooling passed (257), full15 TS typecheck, complete 20-floor synthetic clear retained. Static mixed500 grid p95 1.186ms/p99 1.590ms, 300 grid slower; not boss timing/FPS. Provisional balance; elite abilities, spawn safety, rendering, full tower/profile and rewards remain pending.
## Elite kits and safe waves (LOG-0031)
Ward mark/pulse and 25% initial breakable shield on5F, raider dash/pulse on15F; regular freeze behavior. Tower-v4 all floors opt in 48+radius safe distance and9-tick warning, deterministic rewarning if approached, no admission-tick AI, all required enemies retained. Conditional schema4 stores warning. Eight new +247 prior core +10 tooling passed (265), full15 TS typecheck and full20-floor synthetic clear retained. Initial position type error corrected. Static mixed500 grid p95 1.095ms/p99 1.179ms; all grid p95 slower than scan, 100 scan max14.680ms unresolved. No dynamic timing or FPS. Repeated warning pursuit can delay spawning, no body separation/render warning or durable tower/profile/reward transaction.
## Next
P04-02 versioned tower/run checkpoint and permanent profile/kill reward ledger. Full regression every batch (255 core +10 tooling baseline plus additions). Retain P04-01 pacing/balance and P03-01 remaining AI/body collision, all content/device/browser/soak/persistence gates.

## LOG-0032 — approved design only
Survival Momentum, voluntary retreat, backtracking and permanent Survival Mastery approved. P04-03 TODO, P04-02 remains next (tower checkpoint/profile/ledger). See SURVIVAL_SYSTEM.md and DEVELOPMENT_PLAN rev 31. No new runtime code or test execution; last verified 265/265 in LOG-0031.

## LOG-0033 — progression plan 2.0 approved
Current next implementation P04-02a (tower checkpoint), then P04-02b (profile/transaction), P04-03 (survival lifecycle). Eleven work packages and four logical save components now specified in PROGRESSION_PLAN_V2.md / plan rev 32. Documentation only; last actual regression remains 265/265 (LOG-0031).

## LOG-0034 — environment blocker, no runtime change
P04-02a blocked in current execution environment: previous checkout absent; GitHub DNS failure for local git ls-remote. Remote API confirms all code/test blobs unchanged from last tested LOG-0031 (265/265); current run has not executed the tests. Tower checkpoint validation contract and matrix refined, no core change. Resume with complete checkout and full baseline before coding.

## LOG-0035 — local checkpoint candidate, not merged
P04-02a candidate patch (tower.ts +9 new tests) prepared locally against byte-identical verified tower.ts, with syntax and git apply/diff checks passing. Full checkout and real test execution remain blocked by GitHub DNS in the execution container; no runtime changes on branch, no new regression results. See log for candidate hashes and handoff. Do not mark DONE before complete baseline and new tests pass.

## LOG-0036 — core recovery workflow attempt
A limited read-only PR workflow attempts exact checkout and all three core regression commands on GitHub Actions. No runtime change or verified CI result at commit time; P04-02a remains blocked until actual baseline passes and candidate regression is verified. Local partial recovery remains 20/37. All browser and full CI gates retained.

## LOG-0037 — complete baseline recovered on GitHub Actions
Run 46615071303 success, 37/37 tracked source/test/tool blobs, strict typecheck, 255 core +10 guard all passed (zero skipped/fail). Local workspace still 20/37/DNS unresolved; use GitHub Actions for candidate validation. P04-02a DOING, staged patch not active source, candidate tests pending. Seven-day private source archive requested; full browser/CI release gates retained.

## LOG-0038 — tower checkpoint core implemented
P04-02a DONE on the feature branch: TowerRun schema1 checkpoint with trusted same-floor compiled build and regenerated encounter, all five existing phases, independent restore, strict bounds/identity/phase checks. Tested candidate exact blobs in Actions 46615592732: 264 core +10 guard =274/274, all typecheck pass. Private source artifact 15471115217 contains pre-integration tree and candidate patch, expires 2026-12-08. Next P04-02b pure core permanent profile and reward transactions; P04-02 parent remains DOING. No durable browser save, economy, survival mechanics, device gates yet.

## LOG-0039 — profile foundation candidate pending verification
Official checkpoint commit 351a40a CI 274/274 passed. P04-02b DOING: staged profile.ts and profile.test.mjs candidate for four-component save, trusted Build, revision and deterministic combat-derived receipts. 10 new tests pending isolated CI (expected 284 total). No live code change, no XP/loot payout or durable persistence. Next verify and integrate, then transaction acknowledgement and repeat-ascent coverage.

## LOG-0040 — permanent profile and receipt foundation integrated
P04-02b DOING. Tested candidate exact blobs now integrated as internal profile.ts and profile.test.mjs; 274 core +10 tooling =284/284 (Actions 46621725983), strict typecheck all16 TS. Pure candidate transaction, validated profile/build, active owner kill IDs, first-clear/death receipts; no actual storage acknowledgement, XP/loot payout, survival mechanics, replay or stash. Next CAS/ack/retry and repeat ascent verification, tighten terminal state invariants. All original gates remain.

## LOG-0041 — atomic acknowledgement candidate pending
Official 7615e07 CI 284/284 confirmed. Staged journal/CAS reference, last-commit exact command replay and defeated death invariant; 10 new tests pending isolated CI (expected 294). Memory adapter only; no durable storage or asset payout. P04-02b remains DOING; safe configuration and settlement follow.

## LOG-0042 — atomic transaction acknowledgement integrated
P04-02b DOING. Journal schema1 and trusted CAS reference adapter, latest-command idempotent acknowledgement and defeated import invariant integrated as exact tested blobs. Actions 46627582507: strict typecheck 17 TS, 284 core +10 guard=294/294, no failures/skips. Actual first-floor clear, second-floor death and same-seed second ascent verify distinct kill IDs and one first-clear receipt. Memory-only, latest acknowledgement only, no durable storage or payout; caller pauses/retries exact command on fault. Next safe configuration, asset conservation and trusted reward settlement contract; real-time performance not yet measured.

## LOG-0043 — safe configuration and settlement facts candidate
Official d8ec99c 294/294 confirmed. Four staged candidate files for preparation-only talents/equipment/socket changes, explicit two-handed displacement confirmation, conservation, same-step settlement facts and 12 tests including a 120-tick reference diagnostic. Candidate CI pending; no runtime changes or payouts. P04-02b DOING.

## LOG-0044 — safe configuration and settlement foundation integrated
P04-02b pure-core subtask DONE, parent P04-02 remains DOING. Exact tested configuration/profile/journal/test blobs integrated. Actions 46629240792: 296 core +10 guard=306/306, strict typecheck 18 TS. Preparation-only explicit configuration, item/gem/resource conservation and combat-derived same-step settlement facts; no actual economy grants or persistence. 120 idle floor1 tick diagnostic: direct p95 0.122ms, reference prepare p95 3.944ms, identical snapshots; not full CAS or FPS evidence. Realtime path must separate trusted active simulation from necessary atomic settlement/checkpoint boundaries before browser/device gates. Next P04-03 survival lifecycle/retreat/replay; all original gates retained.

## LOG-0045 — survival and safe retreat candidate
Official 94cdfc2 306/306 confirmed. Staged momentum frontier/tier, death reset, safe retreat, same-transaction receipt and profile/journal v2 migration from v1; 12 new tests, two unknown-version fixture literals updated. Pending isolated CI, no active runtime change. P04-03 DOING; combat extraction and replay pending.

## LOG-0046 — survival momentum and safe retreat integrated
P04-03 DOING. Actions 46630484891 verified 308 core +10 guard=318/318, 19 TS strict typecheck. Sequential frontier/tier, safe retreat with new run identity and old-run receipt, death reset and no double first clear, v1-to-v2 profile/journal conversion preserving current ascent/ack/assets. Exact tested seven blobs integrated. No combat extraction or backtracking yet, no actual economic bonus or mastery, no durable browser save. Next interruptible combat extraction; original gates remain.

## LOG-0047 — combat extraction candidate pending
Official dd22b78 318/318 confirmed. Staged begin/cancel, 90 fixed-tick channel, real damage/input cancellation, death/clear precedence, atomic retreat and tower v2 compatibility, 12 new tests pending isolated CI. P04-03 DOING; replay pending.

## LOG-0048 — extraction candidate failure retained
Run 46633343264 failed: baseline318 passed, candidate typecheck passed, 319/320 core (one fixture timeout), candidate guard not executed. Extend damage search and execute actual 90-tick lethal channel; add final-tick real projectile kill retirement/ack test. No candidate runtime change. 13 new tests, expected331, full CI pending.

## LOG-0049 — interruptible combat extraction integrated
P04-03 DOING. Corrected candidate Actions 46633890230: 321 core +10 guard=331/331, strict typecheck 19 TS, exact five tested blobs integrated. Prior failed fixture timeout retained in LOG-0048. Actual 90-tick successful and lethal channels, life/shield damage, input cancellation, reload and CAS fault/ack passed; synthetic valid channel boundary with actual combat ticks covers clear priority and final-tick retired kills. Tower v2 reads v1 with no channel; profile/journal v2 shape unchanged. No economy payout or browser persistence. Next replay/ascent frontier, fresh encounter identity and no-skip tests.

## LOG-0050 — replay candidate pending
Official793e5e1 331/331 confirmed. Staged current-ascent frontier, replay cursor/serial, fresh deterministic encounter seed/IDs, sequential return, replay-aware ledger and tower v3 migration, 12 new tests. Pending isolated CI; P04-03 DOING.

## LOG-0051 — tower replay integrated
P04-03 DOING. Actions 46635459518: 333 core +10 guard=343/343, strict typecheck, exact five tested blobs integrated. Current ascent frontier, deterministic replay serial/seed/kill identities, sequential return, death/retreat/extraction and v1/v2 tower migration verified. No economy payouts or durable storage. Next cross-lifecycle acceptance, including replay final-tick kill acknowledgement.

## LOG-0052 — integrated survival acceptance candidate
Staged five cross-lifecycle tests, no runtime changes: tier/retreat/replay return, death/new cycle, final replay tick kill and latest acknowledgement, active v2 channel migration, actual terminal 20F replay/restart. Expected348 total, pending isolated CI. P04-03 DOING; economy/device/durable gates remain.

## LOG-0053 — integrated survival core accepted
P04-03 DONE (pure core). Actions 46645203498: 338 core +10 guard=348/348, strict typecheck, all five cross-lifecycle tests passed. Exact test blob integrated, no runtime changes. Next P05-01a XP/level/talent rewards, frozen encounter build and compatible save evolution. Parent P04-02 and durable/economy/performance/device gates remain open.

## LOG-0054 — XP policy candidate
P05-01a DOING. Staged provisional XP curve, level/talent-point math, floor/enemy-rank and pre-reward survival/level-difference factors, pure kill-fact evaluation and frozen growth helper, 10 tests. Pending isolated CI (358 expected). No active profile payouts or schema changes yet. Next integrate into same CAS candidate and preserve frozen combat Build.

## LOG-0055 — experience policy integrated
Actions 46646695396: 348 core +10 guard=358/358, 20 TS strict typecheck. Exact tested policy and test blobs integrated. P05-01a DOING; actual payout, frozen encounter Build, save compatibility and fault tests next.

## LOG-0056 — actual XP candidate pending
Staged trusted content-enabled XP payouts inside authoritative candidate, profile/journal v3, frozen level/earned/base mode, v1/v2 compatible path and 10 tests. Expected368 pending CI; no runtime integration yet. P05-01a remains DOING.

## LOG-0057 — actual XP transaction integrated
Actions 46648469786: 358 core +10 guard=368/368, strict typecheck; exact three tested blobs integrated. Trusted enabled v3 XP settlement and frozen encounter growth, legacy compatibility and fault retry verified. P05-01a DOING; cross-lifecycle acceptance next.

## LOG-0058 — experience lifecycle candidate
Six new cross-lifecycle tests staged (independent XP oracle, tier threshold/replay, extraction final kill and fault retry, cap, v1 journal ack, owned summon, overlevel). No runtime change; expected374 total, pending full CI. P05-01a DOING.

## LOG-0059 — XP pure-core acceptance and phase handoff
P05-01a DONE (pure core). Actions 46649859352: baseline368/368, candidate364 core+10 guard=374/374, strict typecheck 20 TS, six lifecycle tests passed. Exact test blob integrated; runtime unchanged. P05-01b TODO; see HANDOFF_P05_01B.md. Verify final integration CI on resume. Parent tasks and durability, migration, economy, performance/device gates remain.

## LOG-0060 — authorized checkpoint merge preparation
Official ea4c839 CI 46651029245 confirmed 374/374, exact checkout. Owner authorized merge/tag/main verification/new feature branch/handoff. Expand read-only core workflow to main push and same-repo core/loot PRs; one-shot scoped tag job only for merge from recorded old main after successful tests. Pending workflow validation and actual merge/tag. P05-01b TODO; no gameplay or release changes.

## LOG-0061 — stable core merged and next-stage handoff
PR #2 merged with full history; main fac952ec8479c768c36eab97be931fadff7d4619, tree identical to tested feature 89497da. Main Actions 46653456696: 374/374, strict typecheck; tag v0.5-core-checkpoint.1 verified at same SHA. Next branch feature/v0.5-loot from main with documentation-only handoff and removal of completed one-shot tag job. New branch CI to verify. P05-01b TODO; all original gates remain.

## LOG-0062 — deterministic loot policy candidate
New branch baseline CI 46654162922 exact 2efbc1c, 374/374, strict typecheck. P05-01b DOING; isolated b.1 candidate only, 12 new tests (386 expected), not verified or integrated. Provisional quantity, relative rarity weights, ilvl and special eligibility separate, receipt-based identity/domain seeds and existing affix count feasibility. No items, ownership, legendary behavior, gems/resources or first-clear rewards. DNS checkout unavailable; read-only isolated CI recovery. Next verify candidate and integrate exact blobs, then b.2–b.5. All original gates remain.

## LOG-0063 — deterministic loot policy verified and integrated
Actions 46655823445 exact base 0216c345, 374 baseline and 386 candidate tests passed, strict typecheck; two exact tested blobs moved into core. P05-01b.1 pure planning verified, P05-01b DOING. No item instantiation, actual payout, persistence or final economy. Next confirm official integration CI, then b.2 equipment instances and genuine legendary Build behavior. All gates remain.

## LOG-0064 — equipment instance candidate
Official b.1 CI46659633327 386/386, exact 7b80286. b.2a staged profile-scoped reversible IDs, complete receipt mapping, collision rejection, sorted level-eligible base pool and affix feasibility, independent base/affix RNG, non-legendary detached instances with empty graphs. 12 tests pending isolated CI (398 expected). No payout, ownership or runtime changes; b.2b sockets, b.2c/d legendary definition/actual behavior, b.2e acceptance and all original gates remain.

## LOG-0065 — equipment instances verified and integrated
Actions46661457651 exact fc65830f, 386 baseline and 398 candidate tests passed, strict typecheck; three exact tested blobs integrated, isolation removed. b.2a pure detached normal/magic/rare instances validated; no sockets, legendary, ownership or actual payout. P05-01b DOING. Next official 398 regression then b.2b independent socket generation; all original gates retained.

## LOG-0066 — generated socket graph candidate
Official b.2a 398/398 Actions46662890184 exact 83a1e940. Staged socket-drop-v1 independent count/color/link streams and generation-only kind/ilvl caps; equipment-instance-v2 preserves v1 ID/base/affix, adds empty generated graphs. 10 new tests, existing12 retained with graph expectation updated; candidate408 expected, pending CI. No actual payout or ownership; no legacy graph migration. P05-01b DOING, all original gates retained.

## LOG-0067 — generated sockets verified and integrated
Actions46671847362 exact3094bdc5, 398 baseline and 408 candidate tests passed, strict typecheck; four exact tested blobs integrated, isolation removed. Real generated socket/equip/Build changes and v1 identity/base/affix parity verified. No actual payout or ownership. P05-01b DOING; confirm official integration CI then b.2c trusted legendary definitions/eligibility, with payout disabled until actual b.2d behavior validated. All original gates retained.

## LOG-0068 — legendary definition and eligibility candidate
Official b.2b CI46672946385 exact809df03 408/408. Staged legendary-preview-v1 trusted four definitions and true10/20F boss draw0 eligibility, independent provisional2/4% chance, deterministic preview validation. No actual legendary Item/rarity/payout or effects. 10 new tests pending isolated418 CI. b.2d all four runtime effects, actual item and activation gates remain TODO, then b.2e/b.3–b.5. P05-01b DOING, all original gates retained.

## LOG-0069 — legendary definitions verified and integrated
Actions46674413056 exact d022d2b, 408 baseline and 418 candidate tests passed, strict typecheck; two exact tested blobs integrated, isolation removed. Legendary preview only, no enabled Item/effect or payout. P05-01b DOING; official integration CI first, then b.2d.1 trusted item model and actual local attack volley, d.2 poison spread, d.3 natural summon expiry, d.4 chain finale, d.5 combined generation/effect gate; b.2e and all original gates remain.

## LOG-0070 — splitfeather item and local volley candidate
Official b.2c CI46677534305 exact4acbadef 418/418. Staged trusted legendary item model, only splitfeather enabled for pure core fixtures, exact fixed definition/level/base/no random affix validation, equipped local attack projectile replacement to3 using existing inventory/Build/arena path. No payout, other three definitions disabled. 10 tests incl real pack clear and checkpoint parity pending isolated428 CI. P05-01b DOING, d.2–5 and original gates retained.

## LOG-0071 — splitfeather candidate regression correction
Actions46679591186 exact a51efc47: baseline418/418, isolated typecheck passed, candidate417/418 core; one scatter exact Build mismatch due only to reordered per-skill required array. Candidate guard not executed. Preserve existing compiled skill when volley already present; otherwise insert multi-projectile after projectile in canonical order. Keep deep equality, extend existing case for pierce/venom. Two candidate files changed, official core unchanged; full428 revalidation pending. P05-01b DOING, no payout, no d.2 until gates pass.

## LOG-0072 — splitfeather verified and integrated
Actions46682085447 exact4601e4b6, baseline418/418 and corrected candidate428/428, strict typecheck. Three exact tested blobs integrated, isolation removed. Trusted legendary item and real local volley, canonical scatter Build parity, pierce/venom, pack clear/dedupe and checkpoint/grid/scan verified. No payout; other three definitions disabled. Official integration CI first, then d.2 poison spread; P05-01b DOING and all original gates retained.

## LOG-0073 — Rotbreath poison spread candidate
Official d.1 CI46684258679 exact997939b1 428/428. Staged trusted rotbreath equipped-only nonstacking capability, original direct player poison DOT kill copies resolved poison to nearest6 within35, derived skill ID provenance, no recursive spread/instant damage, normal owned kill events. Existing checkpoint shape, validates derived specs. 10 new tests pending isolated438 CI. No actual payout, other two definitions disabled; P05-01b DOING, all original gates retained.

## LOG-0074 — Rotbreath candidate type correction
Actions46686493155 exact86fb3baf baseline428/428; six isolated blobs matched, candidate typecheck TS2353 at arena.ts:335:48, candidate core/guard not run. Use typed ArenaDot local value before existing addAilment, retaining castId and all original fields. No runtime rule, test, schema or active core change. Full438 candidate revalidation pending; P05-01b DOING, no payout or d.3 until gates pass.

## LOG-0075 — Rotbreath verified and integrated
Actions46687363422 exact ed268d23, baseline428/428 and corrected candidate438/438, strict typecheck; six exact tested blobs integrated, isolation removed. Actual poison spread, cap/radius/order, ownership, no recursion, duplicate ring, linked effects and restore/grid/scan verified. No actual legendary payout; remaining two definitions disabled. Official integration CI first, then d.3 natural summon expiry burst; P05-01b DOING and all original gates retained.

## LOG-0076 — Soul Ember natural expiry candidate
Official d.2 CI46693464630 exact7d8fe490 438/438. Staged trusted amulet and equipped summon-only capability, capture living natural expirations at original removal boundary, one fire area burst per minion after enemy actions if owner alive and encounter active, compiled burst radius/damage and nearest16, no death/terminal/replacement duplication. Existing checkpoint shape; ten tests pending448 candidate CI. No payout; remaining definition disabled, P05-01b DOING.

## LOG-0077 — Soul Ember death fixture correction
Actions46695519302 exact8c76c035 baseline438/438; isolated strict typecheck passed, 437/438 core, death case expected1 actual0, candidate guard not run. Static root cause: initial enemy lock targets player and 100 damage defeats 100-life owner before minion death. Correct only fixture maxLife10000, retain all assertions and add explicit lock/hit/owner survival/source/death tick and final living tick coverage with both policies. No runtime or active core changes; full448 candidate revalidation pending.

## LOG-0078 — Soul Ember death fixture second correction
Actions46696844891 exact6c48b8c9 baseline438/438, candidate437/438 core and strict typecheck passed; first hit assertion failed, prior root cause unconfirmed. Replace fixture with already-regressed melee range6 retreat/miss and guardian mark tick31 scenarios, genuine compiled equipped soul-ember, verify owned minion kill, owner survival, last living tick, both keystone states and no repeated expiry/death. Only isolated test changed, full448 revalidation pending.

## LOG-0079 — Soul Ember action contract and tick diagnostics
Actions46698512656 exact64e3db8b baseline438/438, candidate437/438 core and strict typecheck passed. Case246 miss assertion expected optional targetId absent from ordinary melee action summaries. Use prior lock, enemy ID, zero-damage miss and unchanged life/no player damage; preserve all actual death, expiry, and guardian checks. Add bounded per-tick diagnostic with before/after lifecycle, locks, actions/events/impacts; failure prints current full scenario then rethrows. Candidate test only, full448 pending.

## LOG-0080 — Soul Ember verified and integrated
Actions46701779728 exact bc765e32, baseline438/438 and corrected candidate448/448, strict typecheck; six exact tested blobs integrated, isolation removed. Six tick traces verify melee tick8 and guardian tick31 actual minion death, both keystone states and last living tick, no expiry duplication. Normal expiry, mitigation, capacity, terminal cleanup and checkpoint/grid/scan verified. No actual payout; thunder-end disabled. Official integration CI first, then d.4; P05-01b DOING.

## LOG-0081 — Thunder End chain finale candidate
Official d.3 CI46709081363 exact1221b42e 448/448. Staged trusted wand, socket-local lightning projectile chain, first actual chain path finale once per cast, radius35 nearest6 fresh cast targets, half resolved lightning, no crit/ailment/linked proc, owned events and cross-pellet dedupe. Optional enabled cast flag persists on checkpoint; ten new tests pending458 candidate CI. No legendary generation/payout; P05-01b DOING.

## LOG-0082 — Thunder End verified and integrated
Actions46710104641 exact4da69e13, baseline448/448 and candidate458/458, strict typecheck; six exact tested blobs integrated, isolation removed. Actual chain finale, once-per-cast shared hit dedupe, owned events, mitigation, linked proc isolation and checkpoint/grid/scan verified. All four trusted core effects implemented, no actual legendary generation/payout. Official integration CI first, then d.5 combined effects, lawful instantiation and serialization compatibility. P05-01b DOING.

## LOG-0083 — legendary generation candidate (d.5a)
Official d.4 CI46713532979 exact72d6d077 458/458. Split d.5 into a detached generation/asset serialization and b generated multi-legendary battle/restore. Explicit versioned generation API replaces only winning boss draw0; legacy v2, ordinary siblings, preview chance and identity unchanged. Recompute untouched records, validate graph and catalog, collision preflight, existing profile asset serialization tests. Ten new tests pending468 CI. No settlement/payout/migration. P05-01b DOING.

## LOG-0084 — legendary generation verified and integrated
Actions46773345404 exact0aee14ff, baseline458/458 and candidate468/468, strict typecheck; three exact tested blobs integrated, isolation removed. Actual planner-derived definitions, winning draw replacement, legacy ordinary compatibility, collision and recomputation, inventory swap and existing profile asset round-trip verified. No payout or migration; official integration CI first, then d.5b actual generated multi-legendary builds and battle/restore. P05-01b DOING.

## LOG-0085 — generated mixed legendary combat candidate
Official d.5a CI46774325970 exact712445e4 468/468. Staged test-only mixed builds from fixed actual planner outputs, preserved generated graphs and validated socket/equip APIs; two weapon alternatives with shared jewelry, actual combined combat/ownership, swap, independent removal, grid/scan, active checkpoint and profile configuration/restore. Short stationary summon and ordinary armor explicitly fixtures; production summon compile check. Ten new tests pending478; no runtime, payout or schema change. P05-01b DOING.

## LOG-0086 — generated mixed legendary builds verified
Actions46775321181 exact aaf8a869, baseline468/468 and candidate478/478, strict typecheck; exact mixed test blob integrated, isolation removed. Both generated legal weapon alternatives with shared jewelry execute three real effects in one arena, independent removal, owned kills, asset-preserving swap, grid/scan, active arena and profile restore verified. Short summon and armor/level20 fixtures remain explicit; production summon compile verified. No runtime, payout or migration changes. Official integration CI first, then b.2e complete equipment generation acceptance; P05-01b DOING.

## LOG-0087 — equipment acceptance candidate
Official Actions 46776550174/job143103427541 exact 447b926e, 468 core + 10 guard = 478/478, strict typecheck, no failures/cancellations/skips/todos; mixed test blob bb50b5fb173e772ee7a0ba283870fe1a410358a1 matches. Staged eight test-only acceptance cases covering 20 floors × 3 fixed encounter contexts, rank bounds, affixes, sockets, same-seed/order/partition, v2 compatibility, rejection, inventory and profile round-trip. Counts are measured by CI diagnostics, not claimed yet. Expected 476 core + 10 guard = 486. No actual reward payout, runtime, schema or balance changes. Prior four legendary effects and mixed combat evidence retained. Local Git DNS failed; isolated read-only CI required before integration.
