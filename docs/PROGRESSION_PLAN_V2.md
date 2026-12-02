# V0.5｜永久角色養成系統開發規劃 2.0
Owner approved 2026-12-01 (LOG-0033). This supersedes the earlier eight-work-package proposal, not completed code or original release gates. All illustrative numerical tuning remains provisional. See SURVIVAL_SYSTEM.md for the locked survival lifecycle.
## Core goals
殺怪是目的，Build 是手段，掉落是回饋，高塔是挑戰，生存是一種策略。 Permanent growth with optional frontier push, backtracking, retreat, death/restart. No mandatory grind, daily tasks, gear damage, XP loss, or irreversible penalty for historical deaths. Preserve high-density clear feel and distinctive builds. Every ascent should have a meaningful opportunity for progress, not a guaranteed upgrade on every attempt.
## Seven permanent growth systems
1. Character XP/level and one talent point per level; modest baseline life/mana growth, fast early development and slower later progression.
2. Talent tree: free build direction and safe-stage allocation/refund within existing rules.
3. Equipment: normal base/socket/material, magic 1–2 affixes, rare 3–6, legendary qualitative mechanics; final content counts, affix budgets and compatibility remain governed by item spec. Rare need not be weaker than legendary.
4. Independent gem XP/levels 1–20, quality, equipment socket compatibility. Equipped gems share experience without requiring casts; unequipped gems retain growth. Define exact eligibility and XP share before implementation.
5. Workshop: deterministic alternatives to RNG; P0 salvage, reroll, socket count/color/link; P1 add affix, gem quality, targeted modification; P2 special legendary modifications. All safe-stage and atomic; never spend currency or destroy gems silently. Example guaranteed four-link via sufficient resources, cost/eligibility provisional.
6. Tower record: permanent highest clear, first-clear milestones and distinct one-time reward IDs.
7. Survival mastery: permanent modest one-time bonuses, milestone eligibility independent of past death count. Temporary survival momentum is NOT permanent progression. Character level, gem level, item level, monster level and floor are distinct.
## Unified economic reward rules
Proposed XP = floor(base XP × level-difference factor × (1 + current survival XP bonus) × (1 + mastery XP bonus)), with explicit finite bounds and rounding before implementation. Snapshot pre-reward tier and mastery; same transaction cannot retroactively enhance itself. Apply same authoritative pipeline to first ascent, replay and restart; separate one-time clear/mastery rewards from repeat kills. Level-difference factors 100/85/50/15% illustrative only; retain some low-floor benefit, tune XP/resources per minute not just per kill. For actual progression consider carrying fractional XP or minimum eligible credit only if tested and explicitly specified.
Loot separates quantity (enemy class/density), rarity (enemy class and bounded survival modifiers), item level (floor/monster level), special eligibility (floor/content/enemy/Boss). Survival bonuses cannot bypass affix tiers, special eligibility or item-level ceilings. Define relative rarity weighting, normalization, caps, deterministic draw order and duplicate reward handling before implementation; no absolute percentage-point interpretation by default. No guaranteed high rarity per kill. Keep original legendary design direction (projectile split, poison spread, summon death explosion, chain finale) as examples, not promised content or already implemented items.
Dynamic difficulty bands: trivial clear (fast, lower yield), efficient farm (near-level, competitive yield), frontier (risk plus better eligibility/first clears/mastery). Bands shift with build; no fixed mandatory farming or intentional death. Do not suppress legitimate fast clears; tune rewards to avoid extreme trivial floors systematically dominating.
## Save authority and lifecycle
Four logical components, not necessarily four database tables: Profile (all permanent assets, mastery IDs, statistics); Survival State (death-free cycle ID, frontier/count and derived tier; retained across retreat, reset only on death); Run (seed, floor, ascent frontier, replay cursor, encounter ID, extraction channel, active arena, temporary state); Ledger (idempotent kill/clear/pickup/mastery/death/retreat and revision). Versioned schema/content/revision. All components update atomically; failed write must not acknowledge durability, pause and offer retry/export. Stable unique IDs across encounters/reloads; repeat rewards permitted only for a genuinely new encounter. No skip, no duplicate first clears, no replay accrual of streak. Death/retreat reset run to 1F, committed profile remains; death resets streak and increments statistics exactly once. Preserve backups and old data on migration. See SAVE_SYSTEM and SURVIVAL_SYSTEM.
## Work packages (11)
| ID | Batch | Status at approval | Scope / acceptance | Depends on |
|---|---|---|---|---|
| P04-02a | V0.4 第五批 | DOING | 高塔版本化 checkpoint；準備/戰鬥/清場/死亡/完成；保留可信 Build、seed、arena、樓層與紀錄；預留回溯與撤離狀態，不宣稱功能已實作。 | P04-01 core |
| P04-02b | V0.4 第六批 | TODO | 永久 Profile、獨立 Survival State、Run、Ledger；穩定 ID、原子純核心交易、獎勵歸屬與資產守恆，測試失敗回滾/重試。 | P04-02a |
| P04-03 | V0.4 第七批 | TODO | 生存週期/階級、撤退/可中斷安全撤離、回溯與逐層返回；死亡1F、去重、重載與非法轉移驗收。 | P04-02b |
| P05-01a | V0.5 第一批 | TODO | 擊殺經驗、角色升級、一級一天賦點、適度基礎屬性、等級差及生存收益；安全重配。 | P04-03 |
| P05-01b | V0.5 第二批 | TODO | 種子掉落、稀有度/詞綴/物品等級/特殊資格分離、技能石/資源/首次突破獎勵；生存增益與樓層上限。 | P05-01a |
| P05-01c | V0.5 第三批 | TODO | 背包/倉庫、拾取/滿包保護、資產守恆、安全換裝/Build 重編譯；已提交與未拾取區別。 | P05-01b |
| P05-01d | V0.5 第四批 | TODO | 裝備中技能石共享經驗、1–20級/品質/相容性；替換保留成長。 | P05-01c |
| P05-01e | V0.5 第五批 | TODO | 分解、重鑄、插槽數/色/連線、確定性改造、材料經濟；安全階段執行。 | P05-01d |
| P05-01f | V0.5 第六批 | TODO | 永久生存精通、一次性里程碑/獎勵 ID、被動/天賦預算及 Build 整合；歷史死亡不限制。 | P05-01e |
| P05-02 | V0.5 第七批 | TODO | IndexedDB 原子儲存、交易重試/版本遷移/備份匯入匯出/多分頁/故障與重載；全部原 gate 保留。 | P05-01a–f；瀏覽器 gate |
| P05-03 | V0.5 第八批 | TODO | 整合養成循環及多種策略同種子經濟模擬；每分鐘資源/XP、卡關恢復、突破意願、死亡/撤退/回溯比較；供 P06-01 使用。 | P05-01a–f；P05-02 持久化驗收 |
Parent P04-02 = a+b; parent P05-01 = a–f. Parent completion requires all children and original gates; not inferred from documents. Pure-core simulation may be implemented before browser dependencies are installed; P05-02 browser durability and P05-03 final acceptance cannot be waived. P06-01 remains the full build lab; P07-01 remains integration/UI/device playtesting.
## Test and balance acceptance
P0: all existing regression plus new deterministic tests; strict typecheck and push guard; no loss/duplication of committed assets; legal retreat/replay and death transitions including simultaneous terminal events; streak and mastery idempotence; reload/failure/migration; kills per cast, kills/sec, low-floor time, boss time, XP/minute, equipment/materials/minute, time to recover from bottleneck. P1: defense investment vs long-run gains, death rates by build, qualitative legendary interactions. Compare identical starting profile/seed/budget and multiple seeds across high-risk DPS, survival/retreat, gear research/replay/workshop, summon/control and fast farming where content permits. Record time including repeated climbs, deaths, retreat and safe-stage overhead; separate loot value, XP and progression, no arbitrary combined metric. Representative 5/10/15/20F scenarios are expectations, not mandated outcomes or measured performance. Frontier rewards must remain attractive even with streak at risk. No requirement for equal efficiency or universal optimum. Simulated evidence does not replace actual playtest/FPS or original content gates.

## LOG-0044 — verified foundation and performance boundary
P04-02a/b pure-core subitems completed (306/306 regression); actual economy payout and durable save remain P05, parent P04-02 open. P04-03 next. Same-step trusted facts must be consumed by economic policy within the same atomic candidate, never by external claims or replayed acknowledgement. Keep active encounter Build frozen across later level gains. Reference full restore/compile/serialize per tick diagnostic (120 floor1 idle ticks) p95 3.944ms vs direct 0.122ms, identical snapshots; not full CAS, storage or device FPS. Before realtime integration validate trusted active simulation and necessary settlement/checkpoint boundaries with deterministic equivalence, fault pause/retry and no dropped authoritative events; all existing dense-pack and real-device gates remain.

## LOG-0053 — survival core acceptance
P04-03 pure-core complete, 348/348. P05-01a now next. Keep pre-reward snapshot and same-candidate payout; introduce verified frozen encounter build inputs for level changes and compatible save evolution. Economic numbers provisional until integrated balance; original durability/device/performance gates remain.

## LOG-0054 — provisional XP policy candidate
xp-prototype-v1 uses current-level XP; next-level cost 100+35(L-1)+5(L-1)^2, carry excess, one point per level, cap1000 and no extra credit at cap. Monster level 2F-1; normal base10+2(F-1), elite×3, boss×6. Overlevel ≤2 (including lower player level):100%, 3–5:85%, 6–9:50%, ≥10:15%. Highest survival tier +5/10/15/20/25%, single integer floor per kill using pre-tick context. No mastery or first-clear payout yet. Provisional +4 life/+2 mana per level, frozen growth input helper; actual profile payout and versioned frozen Build integration next. All values require XP/min and multi-build balance; no final tuning claims.

## LOG-0055 — experience policy verified
xp-prototype-v1 policy and growth helper tested (358/358), provisional only. Actual same-candidate payout and frozen encounter Build integration next.

## LOG-0056 — candidate actual XP transaction
Trusted experienceRules=xp-prototype-v1 enables v3 and same-step authoritative kill payout; omitted rules retain V0.4 compatibility. Frozen encounter growth/base mode preserves active Build while permanent level and points rise; new encounter uses scaled base. No first-clear/loot/mastery payouts. Legacy migration never retroactively grants or truncates XP; incompatible old XP counters reject without overwrite. Numeric tuning provisional. Pending CI and further lifecycle acceptance.

## LOG-0057 — XP settlement verified
Actual same-tick kill XP and permanent level/point awards, frozen encounter Build, v3 profile/journal and compatible legacy path integrated. Full368/368. Cross-lifecycle tier/extraction/cap/migration acceptance next; no loot/mastery/first-clear payout or final balance.

## LOG-0058 — XP lifecycle acceptance candidate
Verify independent XP arithmetic against real 5F threshold and replay/6F, final replay extraction kill and CAS retry, actual cap crossing, v1 active migration/ack, owned summons and overlevel replay. Six cases, pending full374 regression. No new economic tuning or runtime changes; old out-of-range XP lossless conversion and P05-03 economy gates remain.

## LOG-0059 — XP pure-core accepted
P05-01a pure core DONE, full374/374, including independent XP arithmetic at 5F threshold, replay/6F, extraction final-tick kill/ack, cap, v1 journal, summon and overlevel. P05-01b next, not started; handoff in HANDOFF_P05_01B.md. Existing illustrative tuning remains provisional, all original gates retained.

## LOG-0063 — loot policy verified
P05-01b.1 seed/rank/quantity/rarity/ilvl/eligibility planning passed full386/386 and exact tested blobs integrated. P05-01b DOING; next official integration CI and b.2 equipment instances/legendary behavior. No reward payout, ownership or final economic tuning; all original gates remain.

## LOG-0068 — legendary special eligibility preview
b.2c candidate models independent boss-only special chance, one opportunity per actual 10/20F boss encounter at existing draw0; 2/4% provisional, no additional quantity or survival multiplier. Fixed definition pool and effect contracts in ITEM_SYSTEM.md. No active legendary payout until all real effects and valid Item support pass b.2d/e. P05-01b DOING, economy per minute and original gates retained.

## LOG-0069 — legendary preview verified
Full418/418 candidate regression and exact tested blobs integrated. P05-01b DOING; official integration CI then split b.2d into bounded individual real effects and combined generation/activation gates. No actual payout or final balance. b.2e, b.3–b.5 and original gates retained.

## LOG-0089 — second checkpoint and b.3a candidate
Main merge 5210948171861e544ed292171ff0b71bfd9b57c8 (PR #3 merged), Actions 46782448144/job 143123832387 exact head, 476 core + 10 guard = 486/486, strict typecheck, zero fail/cancelled/skipped/todo; equipment acceptance blob 77d74cb24e088a5cc35649481a97bb4ffc41d003 unchanged. New feature/v0.5-rewards starts directly from verified main. Stage b.3a detached additional-rewards-v1 and shared loot fact validator candidate, 10 new tests, expected 486 core + 10 guard = 496. No runtime settlement, ownership, schema or equipment RNG changes. Existing main/feature history preserved. Isolated CI baseline and candidate required; local checkout not run this batch. b.3b actual player/minion/first-clear facts and pre-tick threshold/replay validation remains; b.4/b.5 and original gates retained.
Provisional: independent gem count normal/elite/boss 3/25/100% (one maximum), uniform sorted trusted expandedGems pool filtered by monster level >= definition minLevel; level1 XP0 quality0, compact profile-scoped gem IDs; shard chance 10/50/100%, one normal/elite or two boss, resource craft-shard; gold max(1,floor((floor+2)*rankFactor(1/3/6)*levelEfficiencyPercent/100)). Every first-clear fixed 10*floor gold; 5/10/15/20F shards 1/2/3/4; fixed milestone gems at 1/5/10/15/20F storm-bolt/scatter/chain/venom/summon-wisp. First-clear rewards ignore seed/run/level/tier; no replay clears. Survival rarity applies only to existing equipment weights; no extra gem/shard/gold multiplier, no changes to equipment rates. All numeric choices provisional pending P05-03; no historical entitlement, grant or persistent duplicate prevention; b.4 must consume authoritative same-candidate facts and handle occupied IDs/CAS, P05-01c pickup/overflow.
