# Skill gems and links
## Data
GemDefinition: stable id, kind(active/support), color(red/green/blue/purple/white), tags, level curve, level/attribute requirements, compatible tags/conditions, effects/modifiers. GemInstance: id, definitionId, level, XP, quality. Separate item and instance IDs. White socket fits all; white gem fits any (provisional). Match otherwise.
Socket graph: nodes with id/color/gemInstanceId, undirected edges; connected components define link groups. Each active receives only compatible supports in same group. Same support definition does not stack; highest level wins with stable tie break. Separate actives in a component both receive compatible supports. Trigger support targeting requires explicit target skill and cooldown; report invalid target; no implicit free casting.
## Initial content target
Actives: heavy strike, ground slam, piercing shot, poison darts, fire orb, frost nova, chain lightning, summon wisp (original working names).
Supports: added physical/fire/cold/lightning, rapid cast, rapid attack, extra projectile, pierce, chain, area, concentrated effect, crit chance, crit damage, ailment chance, life leech, on-crit trigger. 8+16 target; implementation may begin with 2+3.
## UI
Show socket color/link groups, compatibility errors, exact before/after stats and resource cost. Swap/remove free in safe phase; no loss on removal. Invalid socket request atomic/no mutation. Acquired gems persistent; no duplicate equip of same instance. Level gains and quality require documented rule.
## Acceptance
Disconnected supports do nothing; incompatible tag/color rejected or explicitly inactive; support duplicate rule and multi-active groups tested; weapon swap preserves gems by moving to inventory or refuses if full.

## LOG-0012 — behavior-first gem/link core
First 2 active/3 support definitions in gems.ts: piercing-shot (base physical projectile, no inherent pierce in this prototype), storm-bolt (lightning projectile), scatter (+2 projectiles), pierce (+2 penetrations, attack only), chain (+2 jumps, spell only). All supports require projectile; no cross-item links. Connected components include empty sockets; max four sockets per item (conservative V0 limit), nine graphs. White gem/socket wildcard; strict color and character level (definition minLevel+gem level-1), unique gem instance IDs across equipped graphs. Incompatible connected supports explicitly inactive; duplicate definition or duplicate behavior selects highest level then lexicographic instance ID. Multiple actives share compatible support without consuming it. Compile returns immutable-input-derived ordered skills with selected/inactive supports, damage/cost and behavior counts, required capabilities. requireGemCapabilities is an explicit adapter check; world does not yet invoke it. Level 1–20, quality integer 0–20, XP below next level threshold 100*level (max level XP0); active damage x(1+.08*(level-1))* (1+.005*quality), support cost and damage multipliers multiply, mana rounded up once. Support level only affects requirements/priority; support quality stored but not yet consumed; actual XP award/level-ups, attributes, socket equip mutation, item swap/conservation, triggers and all remaining content pending. Values provisional. Priority next: area, fork, repeat, on-kill/on-crit, explosion and spread contracts with explicit bounded runtime consumption. Original 8 active/16 support V0 content target retained; review coverage and expand only with tested runtime support.

LOG-0013: EquipmentInventory preserves socketed gems in their original item when unequipped; removed/replaced gems stay in owned gem inventory. No implicit transfer; duplicate gem instance across stored/equipped items rejects atomically. Only equipped graphs compile active skills; stored items do not impose character level restrictions, but actual equipment validates gem level. Full durable inventory and safe-phase checks remain future integration.

LOG-0022: trusted arena SummonSpec prototype command supports resource costs, minion life/speed/damage, cap and death burst via policy. Not yet an equipped gem or normal skill compiler output. Formal summon gem and support effects remain P02-02/03 work.

## LOG-0023 — linked poison and novas
expandedGems() retains original starterGems() 2+3 fixture and adds three linked projectile supports (total 2 actives/6 supports): venom (green, min level2, cost x1.2, direct damage x0.9), death-nova (red, min level3, cost x1.25, direct damage x0.9), crit-nova (blue, same level/cost/damage as death-nova). Existing color, graph, highest-level duplicate and equipped-only rules apply. compileBuild generates arenaEffects with typed area/ailment data, null if no such support; PackArena consumes it automatically, rejects simultaneous prototype override. Venom guarantees poison on surviving hit, base4 per tick for15 ticks, existing DOT modifiers/keystone applied once by arena. Each linked nova has independent rule scoped to active gem instance via requiresSkillId, radius45, nearest16, 6 tick cooldown, base20 fire spell/area damage baked with matching damage modifiers and DOT focus penalty once, no crit; kill nova allows DOT kill from the same linked active. If venom and nova linked to same active, nova reapplies poison. Area and its DOT have their own skill ID, so cannot retrigger original scoped rule; no recursive formal nova chain or global procs. No additional cost for triggered activation. Caps 32 rules/areas and 64 ailment entries; over-cap compilation rejects. Generated IDs avoid active ID collisions. All values provisional; explicit capability checks and original prototype paths retained. Trusted compiled build contract, not a durable save format. Summon gem and merging generated effects with prototype summon remain pending.

## LOG-0024 — equipped summon active
Expanded catalog now has 3 active/6 support gems. summon-wisp (purple, min level3) is an explicit nonprojectile summon active, base damage8 physical, mana7, cooldown30 ticks, 2 minions for180 ticks, base life20, speed120, range6, attack interval10, death burst radius35/fire30. All values provisional. Existing supports are explicitly inactive on summon; no summon-specific supports yet. At most one equipped summon active; multiple reject at compile time. Compiled skills retains the summon instance and cost/damage preview (zero projectiles and crit chance), and arenaEffects contains the summon alongside linked ailments/novas. Build bakes minionLife/minionAttackSpeed and tagged damage including applicable keystone modifiers once; death burst uses minion/fire/area tags and DOT-focus penalty. Compiled arena does not reapply these modifiers; raw summon mana cost is converted by the existing blood policy once at runtime, preview reflects adjusted cost. Prototype summon configuration remains unchanged and cannot override generated effects. Minion kills do not feed player-only scheduler; no general loot ownership yet. Existing 16-minion cap and expiry/death rules retained.

## LOG-0033 — independent gem growth (planned)
Equipped eligible gems share XP without requiring individual casts; removed gems retain level/XP. Exact distribution, bounds and level thresholds remain to be tested. Keep existing 1–20 level formulas and socket/Build compatibility; P05-01d. See PROGRESSION_PLAN_V2.md.

## LOG-0066 — generated graphs candidate
Generated empty sockets use the existing five colors and adjacent undirected links, validated by compileGemLinks. New tests verify actual socket/equip/Build projectile count and mana cost, disconnected groups and legacy four-socket six-edge graphs. No change to existing skill compatibility, gem ownership, gem XP or crafting. Pending candidate CI; probabilities in ITEM_SYSTEM.md.

## LOG-0067 — generated graph verified
Full408/408 candidate regression verifies generated linked sockets through existing inventory/socket/equip/Build compilation: projectile count3 with scatter and1 after removal, mana7/5, disconnected groups and legacy four-node six-edge graph accepted. Exact tested code integrated, official CI pending. No gem ownership/XP or crafting changes.

## LOG-0070 — legendary local volley candidate
EquipmentInventory.compile applies fixed splitfeather effect only to local attack projectile (not spell, summon or other item), replaces projectiles with3 and adds existing multi-projectile capability, preserving linked scatter costs/damage and support identity. Existing arena cast angles, dedupe, pierce/chain bounds and checkpoint format unchanged. New actual pack/restore tests pending. No active legendary payout.

## LOG-0071 — capability order compatibility
Per-skill required follows compileGemLinks order (projectile, multi-projectile, pierce, chain, linked effects), not alphabetical. Existing scatter build must remain exactly identical with splitfeather. Preserve original object when effect already satisfied; insert capability otherwise. Existing scatter exact comparison retained and extended to pierce/venom. Candidate417/418 core before correction; full428 pending.

## LOG-0072 — local volley verified
Corrected full428/428 candidate regression verifies canonical per-skill capability order and full scatter Build parity including pierce/venom; real pack 20 vs60 kills across 20 fixed-seed three-target fixtures, 5 mana per unlinked cast, shared-target dedupe, bounds, grid/scan and in-flight restore. Exact tested blobs integrated; official CI pending. No generalized performance claim. Next poison spread must preserve owned source, nonrecursive provenance, target cap, and checkpoint parity.

## LOG-0073 — poison spread candidate
Optional trusted poison-spread capability from equipped rotbreath; derived poison skill IDs avoid collisions and preserve source/cast ID, copied magnitude/duration, ordinary mitigation and stack cap. Direct original poison kills only, nearest6 within35 after existing linked triggers, no recursion; derived kill event tagged poison-spread and owned by player. Existing normal Build/arena shape preserved, restore validates derived spec, no new save fields. Pending candidate438; no payout.

## LOG-0074 — preserve poison cast provenance
TS2353 in isolated spread application corrected by assigning existing ArenaDot type before invoking addAilment, matching direct poison application. All fields, including castId, retained; no type assertion or weakened checks. No schema or combat rule change. Candidate core/guard not executed in failed run; full438 revalidation pending.

## LOG-0075 — poison spread verified
Full438/438 candidate regression verifies next-tick poison application, exact radius and target bounds, unique owned kill event, no recursive or area poison spread, double-ring dedupe, existing resistance/shields, linked death-nova and grid/scan/restore. Exact tested blobs integrated, official CI pending. Next natural summon expiry must distinguish death, replacement and terminal cleanup; preserve source, bounded target selection and checkpoint consistency. No payout.

## LOG-0076 — natural summon expiry candidate
Optional summon-expiry-burst capability only with equipped soul-ember and active summon. Existing endTick<s.tick removal, capture living minions, resolve at end of enemy actions if owner alive/encounter active; each uses compiled fire burst once, nearest16, minion-expiry impact and summon-expiry tag. No repeated modifiers or player-only proc, preserve ownership, clean killed enemy warnings. Existing death burst and ordinary checkpoint shape retained, pending448 CI.

## LOG-0077 — death versus expiry fixture boundary
Initial isolated case246 expected a minion death but received none. Static analysis of first lock and 100-life owner indicates owner cleanup before death. Test-only owner life10000 and explicit first hit, source, owner survival, death tick4, duration3/12 and policy on/off checks; preserve one death, expected death burst hits and zero expiry. Runtime unchanged, full448 pending.

## LOG-0078 — death and expiry proven fixture geometry
Second isolated run 437/438 core; first hit assertion failed. Use existing tested melee range6 and guardian mark tick31 geometry with real compiled Soul Ember, test both policy states and duration30/120 boundary, require exact owned death and no expiry/repeat. Candidate-only test change; full448 pending.

## LOG-0079 — ordinary melee action contract
Ordinary melee hit/miss summaries omit targetId; actual lock is in windupTargets and damage/kill attribution in CombatEvent. Candidate assertion corrected without changing engine output. Bounded tick diagnostics preserve actual lifecycle/locks/actions/events/impacts for failure investigation; existing death versus expiry checks retained. Candidate437/438 core before correction, full448 pending.

## LOG-0080 — natural summon expiry verified
Full448/448 candidate regression; actual melee death tick8 and guardian death tick31 (duration30/120, both policy states), owner survives, one minion kill each and zero expiry; death policy gives two/one hits respectively. Separate natural expiry, target cap, mitigation, capacity, terminal cleanup and checkpoint/grid/scan verified. Test diagnostics retained; runtime unchanged since LOG-0076. Exact blobs integrated, official CI pending. Next chain finale must preserve local scope, actual chain jump, cast dedupe and bounded nonrecursive burst.

## LOG-0081 — chain finale candidate
Optional socket-local chainFinale skill flag and capability. First actual chain jump sequence per cast, explode at last target, nearest6 fresh cast targets within35, share hitIds and hitSet across pellets; half resolved lightning, normal mitigation, no crit/ailment or linked trigger scheduling, player/original cast attribution and separate impact/burst tag. Optional enabled cast boolean persists at checkpoint; no ordinary shape change. Pending458 candidate CI.

## LOG-0082 — chain finale verified
Full458/458 candidate regression verifies actual two jumps, extra12 lightning at the last target, no jump/no finale, zero-target consumed burst, radius/6/tie, mitigation and no crit, local skill, shared cast dedupe, independent casts, owned kill and no linked/venom proc, grid/scan and in-flight checkpoint restore. Exact tested blobs integrated, official CI pending. All four core effects implemented; combined legal builds and serialization gates remain.

## LOG-0083 — generation integration split
All four individual runtime effects officially458/458. d.5a explicit detached generation and asset round-trip candidate; d.5b must prove actual generated items support legal multi-legendary builds, weapon swap, independent effect budgets and active checkpoint restore. Existing skill tuning and runtime unchanged. No payout; pending468 candidate CI.

## LOG-0084 — generation verified, combined combat next
Full468/468 candidate regression verifies detached generation and asset round-trip; exact tested blobs integrated, no combat changes. d.5b must equip real generated items and use validated socket/level/link rules, test the two legal weapon alternatives with ring and amulet, effects and owned kill provenance, swap and active checkpoint/grid/scan compatibility. No payout; official integration CI pending.

## LOG-0085 — mixed legendary combat candidate
Test real generated bow/venom or wand/chain, shared Rotbreath/Soul Ember, independent chest poison and helmet summon; combined arena events, attribution and independent removal, grid/scan and active checkpoint. Short stationary summon explicitly a test fixture, production definition compile retained. No runtime/tuning change, pending478 CI.

## LOG-0086 — mixed legendary combat verified
Full478/478 candidate regression proves both generated weapon alternatives execute volley or chain finale plus poison spread and natural expiry in one arena, independent jewelry removal, unique owned kills, grid/scan and active checkpoint parity, safe profile configuration/restore and original summon definition compile. Test-only short summon and enemy fixtures; no runtime/tuning change. Exact tested blob integrated, official CI pending; b.2e remains.

## LOG-0089 — detached gem reward candidate
Provisional: independent gem count normal/elite/boss 3/25/100% (one maximum), uniform sorted trusted expandedGems pool filtered by monster level >= definition minLevel; level1 XP0 quality0, compact profile-scoped gem IDs; shard chance 10/50/100%, one normal/elite or two boss, resource craft-shard; gold max(1,floor((floor+2)*rankFactor(1/3/6)*levelEfficiencyPercent/100)). Every first-clear fixed 10*floor gold; 5/10/15/20F shards 1/2/3/4; fixed milestone gems at 1/5/10/15/20F storm-bolt/scatter/chain/venom/summon-wisp. First-clear rewards ignore seed/run/level/tier; no replay clears. Survival rarity applies only to existing equipment weights; no extra gem/shard/gold multiplier, no changes to equipment rates. All numeric choices provisional pending P05-03; no historical entitlement, grant or persistent duplicate prevention; b.4 must consume authoritative same-candidate facts and handle occupied IDs/CAS, P05-01c pickup/overflow.

## LOG-0090 — detached gem reward policy verified
All nine existing gem definitions observed in the fixed 20-floor generation fixture; 47 detached instances. Candidate 496/496, integrated exact blobs. No ownership, XP or quality progression changes; official CI pending.
