# Architecture v0.1
## 選型
Phaser 4 stable（候選，V0.1 前置驗證；失敗採成熟 Phaser 3 或重新評估）；TypeScript strict、React、Vite、Zustand（UI）、Zod、Dexie/IndexedDB、Vitest、Playwright、PWA 後續、Vercel 靜態部署。Tailwind 視需求加入。版本經 npm/官方文件確認後鎖定，不在此假設最新版本。
## 模組（npm workspaces 提案）
packages/core: IDs, RNG, stat algebra, tags, event contracts.
packages/build-engine: passive tree, equipment, socket graph, compile Build.
packages/combat-engine: simulation, movement, collisions, skill dispatch, targeting, status, triggers.
packages/loot-engine: weighted pools, rarity, crafting.
packages/tower-engine: seeded floor composition, run transitions, progression.
packages/simulator: headless simulation using same rules.
content/: validated JSON for skills, supports, talents, items, monsters, bosses.
apps/web/: React shell, Phaser adapter, storage adapter, UI and assets.
tests/: unit/integration/e2e/balance fixtures.
Dependency DAG: core <- build-engine, loot-engine; core/build <- combat; combat/loot <- tower; tower <- simulator/web. Avoid cycles.
## Runtime
Core exposes init(seed, profile, run), dispatch(command), step(ticks), snapshot(), drainEvents(). Fixed 30 Hz tick initially; renderer interpolates at display refresh. Input commands timestamped by tick; ordered event queue; seeded separate RNG streams for combat/loot/tower. Core owns movement/collision with simple circles/grid broadphase; no second authority in Phaser physics. Rendering events are readonly; React subscribes to throttled snapshots, never every particle. Worker optional after profiling, uses same simulation. Pause stops simulation tick, not wall clock.
## Performance spike
Test desktop and real mobile/browser (iOS Safari important); 100/300/500 mobs and 1000 projectiles; frame time p50/p95, sim tick p95, memory growth over 10 min. Initial target p95 frame <=33ms on representative mobile at baseline 100 mobs, 60fps desktop goal; report hardware/browser and actual counts. Object pools/culling/limited floating text; degrade cosmetics not rules. If Phaser 4 stable APIs or mobile compatibility fail, record ADR before fallback.
## CI
Install from lockfile, typecheck/lint/test/build, Playwright smoke, seeded regressions. No service secrets or account required.

## LOG-0014 — Build compiler boundary
Temporarily in packages/core/build.ts pending workspace split. compileBuild validates the same authoritative character budget for talent and equipment, combines namespaced modifiers, compiles global stats and per-skill HitInput, retains support counts/costs, deferred modifier IDs and required runtime capabilities. Damage is baked once for current single damage-type gems; never pass original damage modifiers into resolveHit a second time. Explicit tags include damage type. Crit chance capped 1, multiplier min1; attack-only speed divides base cooldown then round up, keystone transform follows. No conversion/typed added damage yet; flat damage and unknown stats rejected. Candidate compileEquippedBuild returns validated new equipment and build without mutation or persistence. Preview is not live activation. Arena adapter must call requireBuildCapabilities with honestly implemented capabilities before enabling a build; current CombatWorld does not call it. Build output schemaVersion 1 is a derived contract, not a durable profile/migration format. Global resource refresh, life costs, movement, DOT/minion effects and spatial behaviors require runtime implementation. No supported gameplay claim.

LOG-0015: PackArena in core/arena.ts is a temporary pure TS spatial adapter consuming CompiledBuild and resolveHit; it is a testable static-pack runtime, not a separate final combat authority. Keep existing CombatWorld unchanged until state, scheduling, dynamic IDs, movement, enemy AI, events and checkpoints are unified. Active projectiles cross ticks with per-cast dedupe; no platform dependency. Later replace full scanning/copying with measured spatial indexing and appropriate state management; no renderer authority.

LOG-0016: PackArena now owns player position/shield and optional enemy AI timers within the same copy-then-commit state; no second runtime added. Incoming and outgoing damage share resolveHit. Prior static fixtures remain valid. Existing CombatWorld state/event/checkpoint is not yet unified; avoid running both as gameplay authorities. Next spatial indexing and profiling before dense packs, then unified scheduler/restore and additional mechanics.

## LOG-0017 — spatial broad phase and performance gates
Owner-confirmed (LOG-0017): dense-pack smoothness is a release requirement. Proposed device-specific targets: 100 enemies at 60 FPS where supported, 300 at desktop 60/mobile 30–60, 500 at 60 on capable hardware; 1,000-projectile stress and 10-minute memory soak remain mandatory planned benchmarks. Measure p95/p99 frame and sim-tick time, long frames, input latency and sustained memory on named real devices, not averages alone. Preserve original 100-enemy mobile p95 <=33ms acceptance floor. These targets are proposals, not measured device support. Prefer reducing cosmetic particles, redundant damage text, screen shake, animation detail and offscreen presentation before reducing gameplay complexity; never silently discard authoritative hits, rewards, enemies or alter simulation time based on frame rate. If still over budget, optimize core or explicitly tune encounter density with owner review.
PackArena defaults to 64-unit uniform grid of living enemy circle bounds rebuilt after movement if shots exist. Queries cover swept-segment AABB and chain radius AABB, dedupe candidates then keep original exact geometry, life checks and stable ordering. Optional scan reference mode shares the same cast lookup and per-cast hit Set optimization; snapshots unaffected. Grid and scan equal in four new regression tests including moving packs and 500 enemies. Full state copying and AI scans remain. No 1,000-projectile support yet (current cap 256); no renderer or memory soak yet. Reproduce headless test with node --experimental-strip-types scripts/benchmark-arena.mjs; measure actual devices separately.
