# Equipment and loot
Nine slots: weapon, offhand, helmet, chest, gloves, boots, amulet, ring1, ring2. Two-hand weapon disables offhand; atomic unequip if inventory capacity sufficient. Base type, itemLevel, rarity, affix instances, sockets graph, unique effect, stable item instance ID. Sockets on weapons/armor; jewelry normally no sockets in V0. V0 max group 4, V1 max 6.
Rarity: normal (0 affix), magic (1–2), rare (3–6), legendary (fixed special effects + optional ranges); mythic reserved. Prefix/suffix tiers, ilvl eligibility, weights, exclusive groups and caps must be validated. Original names and effects.
## Loot
Seeded weighted tables keyed by floor/monster tier. Drop gems, equipment, currency, XP. Collect automatically at floor clear or on explicit pickup; committed rewards durable immediately and exactly once. Inventory overflow goes to persistent overflow stash, not silently destroyed. Uncollected drops on death may expire. No mandatory repeated low-floor farming: capped low-level XP and ilvl, first clear rewards once. Track per-floor reward IDs to prevent duplication after reload.
## Crafting proposal
Socket count, recolor, relink, affix reroll/add, quality and salvage. Costs displayed; random crafts seeded, deterministic guaranteed link option/pity after balance validation. Crafting only safe phase; costs+result atomic; socket changes preserve gem instances in stash. No real money.
## Tests
Weight boundaries, seeded distributions, item level gating, unique limits, slot constraints, link graph validity, conservation of gems/currency, inventory overflow.

## LOG-0013 — equipment and affix core
equipment.ts defines nine slots, base/item/roll catalog, normal/magic/rare validation, weighted affix selection with min ilvl, kind and mutually exclusive group restrictions; magic at most one prefix and suffix, rare at most three each. Caller supplies requested valid affix count and RNG seed; function returns rolls and nextSeed, no external state mutation. Feasibility filter avoids choosing an affix that would make the requested count impossible given remaining groups and sides. Values continuous within range; no loot rarity/drop tables yet. Nine starter base types and twelve affix templates (power has two tiers). Base damage/defense/weapon requirements and legendary effects pending.
EquipmentInventory validates the item partition (bag/equipped), capacity, socket ownership, all owned gem references, uniqueness across inventory, slot/level and two-hand conflict. Atomic immutable equip/unequip/socket edits; replace equipped item and move offhand to bag for two-handed weapon; reject if bag capacity insufficient. Gems remain attached to stored items; explicit removal or replacement leaves gem owned in the supplied gem list. Gem level requirements only enforced on equipped graphs; storage validates colors and ownership. Jewelry sockets disallowed for prototype. Compiled output includes only equipped Modifier records and compiled gems, preserving skill capability requirements. This is a pure candidate-state transaction, not durable storage. No automatic cross-item gem transfer, link/recolor crafting, loot overflow stash, safe-phase/UI checks, currency, persistence, full content schema or performance benchmark. Revalidates inventory/gems on each edit (correctness-first, potential scaling cost). Provisional catalog and balancing; 15 new equipment and 12 gem regression tests pass.

## LOG-0033 — progression rewards integration (planned)
Separate loot quantity, rarity, item level, special eligibility. Bounded survival rarity weighting cannot bypass floor/monster item-level caps or special enemy/Boss eligibility. Repeat encounters may award fresh seeded loot, never repeated first-clear milestones. Workshop safe-stage, atomic, deterministic alternatives to random modification; scope priorities in PROGRESSION_PLAN_V2.md. Existing item rules and content gates retained.

## LOG-0059 — next work package handoff
P05-01b is next, not implemented. Read HANDOFF_P05_01B.md for proposed batches, preserve existing catalog/affix validators and separate rarity, quantity, ilvl, eligibility. Define pickup boundary with P05-01c; legendary mechanics must be genuinely integrated before claiming support. No final numerical tuning approved by this closeout.

## LOG-0062 — b.1 candidate policy (provisional, not active)
loot-prototype-v1 equipment quantity by normal/elite/boss: 0/1/2 guaranteed plus one independent 25/35/50% chance. Rarity weights normal/magic/rare respectively 850/140/10, 600/340/60, 350/500/150; rare weight zero before 3F. Pre-tick survival tier 1–5 multiplies eligible magic/rare weights by 100/105/110/115/120%; normal unchanged; normalize at draw, no percentage-point add. Item level = monster level 2F-1 (1–39); only true 10/20F boss special eligible, no legendary roll or effect yet. Independent receipt+version+encounter seed+domain+draw FNV-1a seeds, full receipt/equipment/index identity, not hash identity. Normal 0/magic uniform1–2/rare uniform3–6, all starter base count combinations tested by candidate fixture, pending CI. Only pure plans; no item ownership or actual payout. Numeric assumptions subject to P05-03 per-minute economy. b.2–b.5 and P05-01c unchanged.

## LOG-0063 — b.1 policy verified
loot-prototype-v1 pure planning and 12 tests passed complete386/386 candidate regression. Exact tested source and test integrated, values remain provisional. Full drop receipt ID is not yet an equipment item ID; existing catalog 80-character identifier grammar requires explicit collision-free mapping in b.2. No item instance, legendary effect, payout or ownership yet.

## LOG-0064 — b.2a candidate (provisional, not active)
equipment-instance-v1 maps exact receipt/drop index to reversible profile-scoped loot1-run36-floor36-serial36-ordinal36-draw36 IDs; full drop receipt and profile ID retained in generated record. Global identity is profile+item ID, not hash. Existing IDs unchanged; caller supplies complete occupied IDs, collision rejects entire batch. Later atomic ownership integration must enforce this precondition across storage and pending drops. Prototype base eligibility uses minLevel <= ilvl, uniformly selects sorted eligible bases after all pool entries pass affix count/group/side feasibility. Separate base/affix substreams from itemSeed; existing roll and validators reused; detached normal/magic/rare items with empty graph pending socket batch. No actual legendary label, ownership or economic tuning. 12 tests pending full398 regression.

## LOG-0065 — b.2a verified
Exact tested equipment-instance-v1 source, catalog and test blobs integrated after full398/398 candidate regression. Reversible profile-scoped IDs, occupied collision rejection and all nine starter bases/affix counts verified. Empty graphs remain until b.2b: independent socket RNG, existing 4-socket/6-edge and jewelry restrictions, genuine gem compilation. Provisional eligibility/weight rules and atomic ownership caller contract unchanged. No legendary or payout yet.

## LOG-0066 — generated socket policy candidate (provisional)
socket-drop-v1 generation-only ilvl caps 1–8:2, 9–18:3, 19+:4; weapon/chest maximum4, helmet/offhand3, gloves/boots2, jewelry0. Count weights for 0–4 =10/40/30/15/5, truncated at cap and normalized. Color red/green/blue/purple/white =28/28/28/14/2. Each adjacent pair independently links at55%; no cycles, disjoint contiguous groups, empty s0–s3 nodes. Separate count/color/link streams; equipment-instance-v2 graph only, previous IDs/base/affixes unchanged. Existing starter/legacy graph validation and later crafting not constrained by generation caps. No extra gem or ownership. Pending 408 candidate regression; all probabilities provisional pending P05-03.

## LOG-0067 — generated socket policy verified
socket-drop-v1 and equipment-instance-v2 integrated as exact tested blobs after full408/408 candidate regression. Existing ID/base/affix and legacy graph acceptance preserved; detached graphs compile with real socketed gems. Generation probabilities remain provisional; no payout or migration. Next b.2c trusted legendary definitions and eligibility; no legendary payout before genuine b.2d runtime effect acceptance. Current arena contracts limit projectile counts to1/3, pierce/chain to2; do not silently stack beyond supported bounds.

## LOG-0068 — legendary preview candidate (provisional, no payout)
legendary-preview-v1: splitfeather/裂羽之弓 wind-bow at10F: local socketed attack volley to3, replace not stack; rotbreath/腐息之環 rune-ring at10F: owned player poison kill spread radius35/max6/no recursion; soul-ember/魂燼墜飾 ember-charm at20F: owned summon natural-expiry burst max16/once (distinct from death burst); thunder-end/雷殛之杖 storm-wand at20F: local lightning chain finale radius35/max6/no recursion. Trusted definitions and base gates; no save-defined effects. Exact validated kill-plan identity, boss draw0 only, 10F2 eligible/20F4 eligible, independent2%/4% per boss preview, uniform pool, no survival adjustment or extra draw. Preview IDs only, recomputed validation. Existing rarity, Item, loot planner and generation unchanged. Actual legendary Item validation, all four real effects and payout activation are b.2d TODO; b.2e lifecycle acceptance. Pending candidate418 CI; provisional numbers not economic result.

## LOG-0069 — legendary preview verified
legendary-preview-v1 exact tested definition and preview blobs integrated after full418/418 candidate regression. No change to actual rarity, inventory or combat. Next official CI then b.2d.1 trusted legendary item model and local attack volley, d.2 poison spread, d.3 summon natural expiry, d.4 chain finale, d.5 combined activation/generation gate. Unsupported definitions must not become equippable or drop; no arbitrary effect payloads. Full b.2e and later atomic ownership remain required; provisional 2/4% tuning unchanged.

## LOG-0070 — splitfeather candidate
Separate ItemRarity from ordinary Rarity; legendary item exactly id/baseId/itemLevel/rarity/legendaryId/affixes/graph, zero random affixes, itemLevel19 or39 subject to minFloor, trusted base/kind/minLevel and two-handed wind-bow, graph ownership, existing inventory checks. Only splitfeather currently enabled in pure candidate fixtures; other three definitions remain rejected. Equipped local socketed attack projectile only, replace count with3; scatter cost/damage and all other skill contracts retained. No actual drop, arbitrary effects, migration or ownership grant. Pending 428 candidate regression; d.2–5 and b.2e required.

## LOG-0071 — splitfeather candidate correction
Initial isolated CI passed417/418 core, one exact Build parity failure from required-array ordering; candidate push guard not run. Preserve original skill if already three projectiles with multi-projectile, otherwise insert capability in existing gem compiler order. No other effect, rarity or payout change. Candidate revalidation428 pending.

## LOG-0072 — splitfeather verified
Corrected candidate428/428 full regression and strict typecheck; exact tested ItemRarity and splitfeather effect blobs integrated. Only splitfeather accepted as trusted legendary item; other definitions remain disabled, no legendary generation/payout or ownership migration. Existing ordinary drop/affix rules unchanged. Official integration CI pending, d.2–5 and b.2e required.

## LOG-0073 — Rotbreath candidate
Trusted rotbreath ring equipped once regardless of duplicate rings; other two unsupported definitions remain rejected. Original direct owned player poison DOT kill only, radius35 nearest6 stable ID tie, copy already-resolved magnitude and full duration to derived skill IDs, next tick, no RNG or instant damage, no recursive/area poison spread. Existing linked trigger runs first, derived poison does not fire original skill-specific rules, still owned kill event. Checkpoint validates derived skill specs/empty ancestry; no new fields. Provisional full-duration tuning; no actual drop/payout. Pending438 candidate CI.

## LOG-0074 — Rotbreath candidate type correction
Initial candidate typecheck rejected direct literal castId in Ailment parameter. Use existing ArenaDot typed local pattern; no changes to source/targets, duration, nonrecursive rule, ownership, drop or item validation. Baseline428/428, candidate tests not yet executed; revalidation438 pending.

## LOG-0075 — Rotbreath verified
Corrected candidate438/438 full regression and strict typecheck; six exact tested blobs integrated. Trusted equipped rotbreath nonstacking poison spread to nearest6 within35, full resolved duration/magnitude, original player attribution, no recursion, normal mitigation and checkpoint provenance verified. Only splitfeather/rotbreath enabled as pure core items, no actual generation/payout. Official integration CI pending, d.3–5 and b.2e required.

## LOG-0076 — Soul Ember candidate
Trusted soul-ember amulet ilvl39, equipped with summon active only; one natural expiry burst per living minion removed at original endTick boundary. After enemy actions if owner alive and encounter not cleared. Reuse resolved fire-area deathBurst spec (prototype35 radius/30 base damage), nearest16 stable ID tie, preserve minion attribution and cast, distinct impact/tag. Death/terminal cleanup cannot trigger expiry; summon capacity unchanged, no replacement introduced. No new save fields, no payout, pending448 candidate CI.

## LOG-0077 — Soul Ember death fixture correction
Initial candidate passed437/438 core with one death scenario failure; first lock targets player and original fixture owner dies before minion. Increase test-only owner life, preserve death/expiry assertions, cover last living tick and both keystone policies. No item or combat rule change; candidate guard not run, full448 pending.

## LOG-0078 — death fixture second correction
Second candidate run failed first-hit assertion, not a demonstrated runtime expiry duplication. Use established melee retreat/miss and guardian area tick31 fixtures to prove actual minion death on or before endTick, with and without death policy. No runtime/item changes; full448 pending.

## LOG-0079 — Soul Ember validation correction
Third isolated run failed ordinary miss assertion because ordinary melee EnemyAction summaries omit optional targetId. Verify prior player lock, enemy ID, zero damage, unchanged owner life and event attribution; keep guardian target IDs and all death/expiry requirements. Add trace diagnostics without runtime or item changes; pending448.

## LOG-0080 — Soul Ember verified
Corrected candidate448/448 and strict typecheck; six exact tested blobs integrated. Equipped soul-ember with summon uses compiled fire burst at natural removal boundary once, nearest16, owner alive/encounter active only. Six actual tick traces verify no expiry on death, including final living tick and both death policies. Only three trusted core items enabled; no generation/payout, thunder-end remains disabled. Official integration CI pending; d.4–5 and b.2e required.

## LOG-0081 — Thunder End candidate
Trusted thunder-end wand ilvl39, socket-local lightning projectile with actual chain support. First successful chain path endpoint triggers once per cast, radius35 nearest6 not previously hit, half resolved lightning damage, no crit, ailment or linked proc. Cast flag preserves budget in checkpoint, original ordinary shape unchanged. Tuning provisional; four trusted definitions only in candidate, no actual legendary generation/payout. Pending458 CI.

## LOG-0082 — Thunder End verified
Candidate458/458 and strict typecheck; six exact tested blobs integrated. Trusted thunder-end local lightning chain finale once per cast, nearest6 fresh targets within35, half resolved lightning, no crit/linked proc/ailment, attribution and in-flight flag verified. All four trusted definitions now have real core effects. No actual generation or payout, no profile migration. Official integration CI pending; d.5 lawful generation, legal combined builds and serialization validation required.

## LOG-0083 — legendary instantiation candidate
Explicit equipment-instance-legendary-v1 API uses trusted existing boss draw0 preview, unchanged2/4% uniform pool and identity, replaces one draw with fixed legendary ID/base/ilvl, zero affix and existing socket policy; ordinary API and nonwinning/sibling draws unchanged. Whole-batch collision preflight and recomputation of untouched detached record; malformed catalog including invalid two-handed bow rejects. No actual ownership or profile settlement. Existing profile asset serialization tested by fixtures in candidate, pending468 CI; d.5b combined generated builds remains.

## LOG-0084 — legendary generation verified
Candidate468/468 and strict typecheck; three exact tested blobs integrated. Explicit detached legendary policy verified for all four definitions from planner outputs, original quantity/ordinary siblings/v2 API unchanged, collision and exact-record recomputation, legal equipment swap and profile asset serialization. No historical entitlement proof or actual payout; caller must use trusted same-tick plans and all occupied IDs. Official integration CI pending; d.5b legal mixed builds and b.2e remain.

## LOG-0085 — generated mixed builds candidate
Four fixed 20F planner outputs, generated weapon graph unmodified except validated attachment; two legal weapon choices with shared ring/amulet, ordinary fixture armor. Test swap asset conservation, no dual weapon, profile preparation configuration and active restore, no historical entitlement claim or payout. Pending478 CI.

## LOG-0086 — generated mixed builds verified
Candidate478/478 and strict typecheck; exact test blob integrated. Four generated 20F legendary records, unchanged graphs except legal gem attachment, weapon alternatives with ring/amulet, asset-preserving swap, legal configuration and profile round-trip verified. No actual entitlement/payout, schema or runtime change. Official integration CI pending; b.2e full generation matrix and lifecycle acceptance remain.

## LOG-0087 — complete equipment generation acceptance candidate
Official Actions 46776550174/job143103427541 exact 447b926e, 468 core + 10 guard = 478/478, strict typecheck, no failures/cancellations/skips/todos; mixed test blob bb50b5fb173e772ee7a0ba283870fe1a410358a1 matches. Staged eight test-only acceptance cases covering 20 floors × 3 fixed encounter contexts, rank bounds, affixes, sockets, same-seed/order/partition, v2 compatibility, rejection, inventory and profile round-trip. Counts are measured by CI diagnostics, not claimed yet. Expected 476 core + 10 guard = 486. No actual reward payout, runtime, schema or balance changes. Prior four legendary effects and mixed combat evidence retained. Local Git DNS failed; isolated read-only CI required before integration.

## LOG-0088 — complete equipment generation acceptance verified
Actions 46780061431/job 143115575597 exact d8e22522, baseline 468 core + 10 guard = 478/478; isolated candidate git diff --check, strict typecheck, 476 core + 10 guard = 486/486, zero fail/cancelled/skipped/todo. Exact tested blob 77d74cb24e088a5cc35649481a97bb4ffc41d003 integrated. Coverage: 60 generated encounter contexts, 4,788 synthetic owned-kill facts, 1,224 detached equipment results, all 20 floors, three ranks, nine bases, ordinary rarity and counts 0–6, socket constraints, order/partition, v2 compatibility, inventory and profile round-trip. Prior verified four legendary effects and mixed builds retained. No runtime or schema changes, actual loot payout or historical entitlement. Owner authorized stage-two checkpoint merge; first verify official integrated CI on exact head, then merge PR #3 without force, preserve history and verify main. P05-01b.1/b.2 pure-core accepted after official CI; b.3–b.5 remain, no release claim.
