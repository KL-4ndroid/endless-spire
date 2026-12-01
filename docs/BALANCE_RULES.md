# Balance and simulator
All numeric tuning is provisional, not verified gameplay.
Baseline profile and seeds kept as fixtures; no UI/render imports in simulator. Simulate same core with deterministic scripted movement/targeting policies; not proof of fun or real player skill.
Track median/p10/p90 highest floor, clear time, boss TTK, deaths by cause, effective damage, uptime, resource starvation, defense and item progression. Compare builds at equal level, talent points and loot budget across ≥30 seeds initially; expand to 1000+ runs after performance profiling. Avoid ranking based only on DPS.
Initial target normal floors 20–90s near frontier, lower cleared floors much faster; Boss telegraphs readable and avoidable, no hard immunities. At least three distinct V0 archetypes viable (e.g. melee, elemental, projectile). Test support tradeoffs and sustain. No single mandatory keystone or support; if best-in-slot dominates across all archetypes, review.
Test monotonic/stat bounds, zero denominators, extreme attack speed, poison stacking cap, chain targets, recursion budget, RNG reproducibility, loot distributions and replay. Document seeds, content version and policies in reports; store summaries not giant generated logs. Change one tuning family per PR when practical.

## LOG-0012 — combat-first acceptance
Use baseline vs linked builds at equal level and enemy seeds. Report distinct targets hit per cast, kills per cast, pack clear time, kills/s, first-kill latency, chain length, resource sustain and p95 frame/sim tick. Test three archetypes (projectile scatter/pierce, elemental chain/area, DOT/explosion or melee), each with at least two observable qualitative behaviors; evaluate normal packs separately from elite and boss TTK. Proposed target normal enemies on a developed build die in short bursts, no prolonged ordinary HP sponges; frontier floor 20–90s remains provisional, mastered low floors much faster. Compare return-to-1F growth with same encounter seeds. No arbitrary nerf solely for powerful legal synergies: prioritize multiple viable routes, meaningful opportunity costs, correct bounded execution and challenging frontier. Real desktop/mobile playtests must evaluate responsiveness, impact/kill/audio/loot feedback, danger readability and desire to continue; simulator evidence alone is not proof of fun. Density counts and trigger caps must be profiled before release.

LOG-0015: first deterministic fixed-pack fixture uses five stationary enemies of life 10, no crit, one cast per scenario, 30 seeds. Unlinked shot defeated 1 per cast (30 total); scatter+ pierce defeated 5 (150 total). This confirms actual behavior change, not equal-investment balance, randomized encounter coverage, clear-time benchmark, or proof of fun. Next compare multiple casts, randomized packs, resource sustain, TTK and actual clearance with moving enemies and equivalent investment.

## LOG-0017 — headless benchmark (Node 22.16.0, container, one run per mode)
Synthetic high-frequency storm-bolt scatter+chain with cooldown 1, stationary 100/300/500 targets, life 1e9, seed 42, 100 warmup ticks and 600 measured ticks. Scan and grid both use new cast Map and hit Set; timing compares broad phase only, not the complete previous commit. No browser rendering, movement AI, DOT, triggers, snapshot export, persistent storage, 1,000 projectiles or 10-minute soak. Times ms:
| enemies | mode | p50 | p95 | p99 | max | measured impacts |
|---:|---|---:|---:|---:|---:|---:|
|100|scan|0.466|1.145|2.437|3.044|231|
|100|grid|0.241|0.428|0.684|4.561|231|
|300|scan|0.728|1.806|3.647|13.631|3921|
|300|grid|0.455|0.926|1.323|1.941|3921|
|500|scan|0.999|1.806|2.875|4.124|4689|
|500|grid|0.562|0.864|1.585|4.292|4689|
Different modes tested sequentially; timing affected by JIT/GC/host load. Some max spikes remain; no guarantee of improvement in every workload. Four tests independently compare exact results and state (not just impact count). Future use repeated alternating runs, clustered and moving packs, full runtime effects, named reference devices and frame/latency/memory measurements.

## LOG-0018 — event adapter headless regression
Same benchmark script and synthetic workload as LOG-0017, now includes actual event allocation. Single container run per mode, 100 warmup +600 measured ticks. Values ms:
| enemies | mode | p50 | p95 | p99 | max | measured impacts |
|---:|---|---:|---:|---:|---:|---:|
|100|scan|0.463|0.722|1.087|2.351|231|
|100|grid|0.239|0.408|0.537|0.678|231|
|300|scan|0.658|1.359|1.753|3.057|3921|
|300|grid|0.386|0.617|0.805|1.261|3921|
|500|scan|0.902|1.277|1.484|1.701|4689|
|500|grid|0.543|0.761|0.962|1.249|4689|
Equal impacts across scan/grid; existing exact-state equivalence tests pass including events. Not a controlled cross-version performance improvement claim; no scheduler execution, DOT, rendering, 1,000-shot stress, 10-minute memory soak or real-device frame measurements. Repeat as runtime grows.

## LOG-0019 — area trigger headless regression
Run node --experimental-strip-types scripts/benchmark-arena.mjs --triggers (single guaranteed-critical synthetic high-frequency triple-projectile build, crit-nova radius70/max16/fire20, 100 warmup +600 measured ticks); one sequential container run per mode. Times ms:
| enemies | mode | p50 | p95 | p99 | max | impacts | bursts |
|---:|---|---:|---:|---:|---:|---:|---:|
|100|scan|0.464|0.810|1.918|2.893|744|54|
|100|grid|0.253|0.416|0.512|0.664|744|54|
|300|scan|0.804|1.241|3.822|17.579|5150|99|
|300|grid|0.453|0.696|0.921|1.144|5150|99|
|500|scan|0.966|1.434|1.824|4.981|5989|100|
|500|grid|0.608|0.841|1.082|1.357|5989|100|
Without --triggers, scan/grid p95 ms 100:0.912/0.378, 300:1.779/0.614, 500:1.444/0.809; impacts 231/3921/4689 equal. Separate 500 enemy/32 rule fixture validates 513 hits/1027 events and exact scan/grid state, not a timed stress benchmark. Workloads differ by crit/trigger config; no controlled cross-version comparison, no FPS/device/soak evidence. Full state copy and concentrated area sorting still require profiling. 

## LOG-0020 — damage ailments headless benchmark
Run node --experimental-strip-types scripts/benchmark-arena.mjs --dots; enables guaranteed crit, single crit-nova and 30-tick poison on active/ignite on area, same high-frequency static workload, 100 warmup +600 measured ticks. withTriggers field is explicit flag only, --dots also enables triggers. One sequential container run per mode, ms:
| enemies | mode | p50 | p95 | p99 | max | total impacts | DOT pulses | bursts |
|---:|---|---:|---:|---:|---:|---:|---:|---:|
|100|scan|0.573|0.882|1.209|2.066|14427|13683|54|
|100|grid|0.346|0.535|0.640|0.874|14427|13683|54|
|300|scan|1.429|2.284|3.926|6.406|152087|146937|99|
|300|grid|1.089|1.888|2.171|4.710|152087|146937|99|
|500|scan|1.970|2.879|4.262|15.625|180800|174811|100|
|500|grid|1.336|2.081|2.491|3.491|180800|174811|100|
Counts equal; independent moving pack test exact state/output equal. Not a full maximum-stack stress, controlled cross-version comparison, render/FPS, or soak. Profile maximum active DOT, allocation and event transport before release.

## LOG-0021 — mixed ailments benchmark
Run node --experimental-strip-types scripts/benchmark-arena.mjs --controls (includes --dots workload, active additionally shock .3/chill .25 for30 ticks, freeze .5 for15 ticks). Static high-life targets; 100 warmup +600 measured ticks, single sequential container run. Times ms:
| enemies | mode | p50 | p95 | p99 | max | impacts | DOT pulses | bursts |
|---:|---|---:|---:|---:|---:|---:|---:|---:|
|100|scan|0.656|1.073|1.474|4.197|14427|13683|54|
|100|grid|0.404|0.713|1.545|2.401|14427|13683|54|
|300|scan|1.539|2.878|3.888|11.649|152087|146937|99|
|300|grid|1.245|2.283|2.579|3.630|152087|146937|99|
|500|scan|2.279|3.250|5.131|6.272|180800|174811|100|
|500|grid|1.606|2.383|3.154|6.738|180800|174811|100|
Counts equal. Independent 100 moving enemy/80 tick test compares exact outputs and snapshots. Not equal-workload cross-version benchmark, worst-case stacks, moving AI timing, memory soak, browser or device FPS. Grid max at500 was higher than scan. Preserve provisional limits and repeat on representative hardware.

## LOG-0022 — summon plus mixed ailment benchmark
Run node --experimental-strip-types scripts/benchmark-arena.mjs --controls --summons. Every 61 ticks summon16 for60 ticks (zero cost synthetic), other ticks high-frequency scatter/chain projectiles. Static high-life enemies, mixed ailments and single crit area trigger; 100 warmup+600 measured ticks, one container run per mode. Times ms:
| enemies | mode | p50 | p95 | p99 | max | impacts | DOT | minion hits | bursts |
|---:|---|---:|---:|---:|---:|---:|---:|---:|---:|
|100|scan|0.724|1.131|1.919|5.993|14965|13593|640|53|
|100|grid|0.593|1.014|1.822|3.118|14965|13593|640|53|
|300|scan|2.170|3.166|4.284|9.597|153143|144911|3152|99|
|300|grid|1.715|3.184|4.157|6.726|153143|144911|3152|99|
|500|scan|2.845|3.830|5.030|6.973|181486|172426|3152|100|
|500|grid|2.085|3.297|3.932|4.954|181486|172426|3152|100|
Counts match; independent 500-enemy 16-minion replay exact. Grid slightly slower at 300 p95; profile nearest candidate sorting. No enemy attack/death-burst timing, worst-case stacks, controlled cross-version comparison, rendering, mobile FPS or soak evidence.

## LOG-0023 — linked-gem headless benchmark
Run node --experimental-strip-types scripts/benchmark-arena.mjs --linked. Four linked sockets: storm-bolt/chain/venom/crit-nova, guaranteed crit and synthetic cooldown1; no explicit prototype config, no summons. Static high-life enemies, 100 warmup +600 measured ticks, one sequential container run per mode. Times ms:
| enemies | mode | p50 | p95 | p99 | max | impacts | DOT | bursts |
|---:|---|---:|---:|---:|---:|---:|---:|---:|
|100|scan|0.273|0.505|0.919|1.407|2678|2508|23|
|100|grid|0.191|0.374|0.449|0.501|2678|2508|23|
|300|scan|0.631|1.602|2.474|4.223|29040|27220|92|
|300|grid|0.535|1.005|1.569|14.908|29040|27220|92|
|500|scan|0.819|1.395|1.742|3.614|32980|30912|92|
|500|grid|0.722|1.195|1.402|1.985|32980|30912|92|
Counts match; separate 500-enemy 90-tick test verifies exact outputs and final snapshot. 300 grid max spike needs repeat profiling, no causal attribution. Different workload from LOG-0022, not cross-version speedup, balanced gameplay, maximum-stack/1000-projectile stress, device FPS or memory soak.

## LOG-0024 — mixed equipped build benchmark
Run node --experimental-strip-types scripts/benchmark-arena.mjs --mixed (storm-bolt/venom/crit-nova/summon-wisp, synthetic projectile cooldown1 and crit1, summon every30 ticks with normal duration and count). Static high-life targets, 100 warmup+600 measured ticks, one sequential container run/mode; no enemy attacks or death-burst timing. Times ms:
| enemies | mode | p50 | p95 | p99 | max | impacts | DOT | minion hits | bursts |
|---:|---|---:|---:|---:|---:|---:|---:|---:|---:|
|100|scan|0.304|0.589|0.806|1.082|2396|1770|506|23|
|100|grid|0.244|0.499|0.826|1.743|2396|1770|506|23|
|300|scan|0.485|0.873|1.193|9.375|14858|13267|706|91|
|300|grid|0.438|0.827|1.074|1.700|14858|13267|706|91|
|500|scan|0.667|1.058|1.245|1.940|16330|14647|706|92|
|500|grid|0.609|1.129|1.465|2.448|16330|14647|706|92|
Equal counts; separate 500 target 90-tick replay exact. Grid slower at500 p95/p99; 300 scan max9.375ms. Different workload from previous batches; no controlled cross-version speedup or FPS inference. Profile mixed nearest-target and state allocation; all soak/device gates pending.

## LOG-0026 — static mixed-build regression and dynamic wave equality
Re-ran unchanged scripts/benchmark-arena.mjs --mixed (100 warmup +600 measured ticks, single run per mode). Static high-life enemies, not dynamic wave timing. Times ms:
| enemies | mode | p50 | p95 | p99 | max | impacts | DOT | minion hits | bursts |
|---:|---|---:|---:|---:|---:|---:|---:|---:|---:|
|100|scan|0.299|0.555|0.742|2.197|2396|1770|506|23|
|100|grid|0.267|0.553|0.775|1.833|2396|1770|506|23|
|300|scan|0.471|0.780|0.986|2.206|14858|13267|706|91|
|300|grid|0.428|0.784|0.968|23.090|14858|13267|706|91|
|500|scan|0.666|1.090|2.943|4.181|16330|14647|706|92|
|500|grid|0.610|1.083|1.158|1.553|16330|14647|706|92|
Counts equal. Separate dynamic 5x100 moving enemy fixture checks full output and snapshot equality over 90 ticks; all 500 spawned, capacity maintained, not full-clear or dynamic-wave timing benchmark. 300 grid max23.090ms unexplained spike; repeat profiling, not an FPS or controlled speedup claim. Preserve 1000-projectile/soak/device gates.

## LOG-0027 — checkpoint batch static mixed-build regression
Unchanged node --experimental-strip-types scripts/benchmark-arena.mjs --mixed, 100 warmup +600 measured ticks, one sequential container run per mode. Times ms:
| enemies | mode | p50 | p95 | p99 | max | impacts | DOT | minion hits | bursts |
|---:|---|---:|---:|---:|---:|---:|---:|---:|---:|
|100|scan|0.339|0.721|0.937|2.830|2396|1770|506|23|
|100|grid|0.300|0.623|0.795|2.340|2396|1770|506|23|
|300|scan|0.462|0.941|2.988|8.402|14858|13267|706|91|
|300|grid|0.431|0.805|0.959|1.327|14858|13267|706|91|
|500|scan|0.667|1.126|1.596|3.483|16330|14647|706|92|
|500|grid|0.605|1.110|1.493|1.964|16330|14647|706|92|
Counts identical. Previous 300-grid 23.090ms spike not reproduced in this single run; cause unresolved. Benchmark excludes serialization/restore and dynamic AI. Separate 500-moving-enemy five-wave/16-summon-config fixture tests exact mid-encounter checkpoint continuation, not timing, full clear, max stacks, FPS or soak. Measure save size and latency separately before browser autosave.

## LOG-0028 — tower prototype and unchanged mixed regression
20-floor lifecycle test uses deliberately overpowered synthetic Build (physical10000, cooldown1, life/mana1e6), auto-targeting via test harness; all required monsters killed, not balance or mastered-floor timing evidence. Generation counts and capacity tested separately. Re-ran unchanged --mixed benchmark (100 warmup +600 measured ticks, one container run/mode; static enemies, no tower timing). Times ms:
| enemies | mode | p50 | p95 | p99 | max | impacts | DOT | minion hits | bursts |
|---:|---|---:|---:|---:|---:|---:|---:|---:|---:|
|100|scan|0.296|0.528|0.976|2.262|2396|1770|506|23|
|100|grid|0.241|0.441|1.227|3.163|2396|1770|506|23|
|300|scan|0.484|0.832|1.103|2.210|14858|13267|706|91|
|300|grid|0.443|0.883|2.199|5.839|14858|13267|706|91|
|500|scan|0.677|1.126|2.664|12.030|16330|14647|706|92|
|500|grid|0.616|1.101|1.446|13.164|16330|14647|706|92|
Counts equal; grid p95 at300 slightly slower, grid max at500 13.164ms; isolated host/JIT/GC effects not established. No FPS, dynamic wave timing, save timing, controlled cross-version speedup or device/soak proof. All gates retained.

## LOG-0029 — static mixed-build regression
Unchanged node --experimental-strip-types scripts/benchmark-arena.mjs --mixed, static high-life targets without AI, 100 warmup +600 measured ticks, single sequential container run per mode. Times ms:
| enemies | mode | p50 | p95 | p99 | max | impacts | DOT | minion hits | bursts |
|---:|---|---:|---:|---:|---:|---:|---:|---:|---:|
|100|scan|0.304|0.607|0.830|1.708|2396|1770|506|23|
|100|grid|0.238|0.439|0.619|1.005|2396|1770|506|23|
|300|scan|0.485|0.781|1.011|3.409|14858|13267|706|91|
|300|grid|0.434|0.804|1.130|2.329|14858|13267|706|91|
|500|scan|0.691|1.110|1.427|3.523|16330|14647|706|92|
|500|grid|0.646|1.183|1.521|21.327|16330|14647|706|92|
Counts identical; 500-grid p95 slightly slower and max21.327ms spike unresolved. Separate 100 moving special-enemy/16-summon configuration 90-tick exact scan/grid replay, not timed special-attack stress. Full floor clear test synthetic overpowered build. Not device FPS, dash-heavy timing, worst stacks, save timing or soak evidence.

## LOG-0030 — static mixed-build regression
Unchanged --mixed synthetic benchmark, 100 warmup +600 measured ticks per mode, no enemy AI/boss attack timing. Times ms:
| enemies | mode | p50 | p95 | p99 | max | impacts | DOT | minion hits | bursts |
|---:|---|---:|---:|---:|---:|---:|---:|---:|---:|
|100|scan|0.305|0.653|1.249|3.486|2396|1770|506|23|
|100|grid|0.256|0.485|0.670|2.508|2396|1770|506|23|
|300|scan|0.472|0.787|0.933|2.381|14858|13267|706|91|
|300|grid|0.429|1.352|2.558|3.577|14858|13267|706|91|
|500|scan|0.722|1.237|1.728|3.306|16330|14647|706|92|
|500|grid|0.634|1.186|1.590|2.391|16330|14647|706|92|
Counts identical. 300 grid slower this run; previous long spikes not reproduced, cause unresolved. Boss phase/dodge/area/restore tests and full tower clear are correctness tests, not timed realistic boss encounters. No FPS, maximum-stack, 1000-projectile, save latency or soak claim.

## LOG-0031 — static mixed-build regression
Unchanged --mixed, 100 warmup +600 measured ticks per mode, static high-life targets, no elite or safe-wave timing. Times ms:
| enemies | mode | p50 | p95 | p99 | max | impacts | DOT | minion hits | bursts |
|---:|---|---:|---:|---:|---:|---:|---:|---:|---:|
|100|scan|0.334|0.686|1.340|14.680|2396|1770|506|23|
|100|grid|0.256|0.697|1.034|2.581|2396|1770|506|23|
|300|scan|0.470|0.796|1.048|1.609|14858|13267|706|91|
|300|grid|0.422|1.053|1.827|3.187|14858|13267|706|91|
|500|scan|0.664|1.061|1.203|1.537|16330|14647|706|92|
|500|grid|0.615|1.095|1.179|1.750|16330|14647|706|92|
Counts identical; grid p95 slower at all three sizes in this single run; 100 scan max14.680ms unresolved spike. Safety warnings add 9 ticks to eligible admission, repeated approach may extend; verify mastered first10 pacing later with representative builds. No dynamic timing, actual FPS, save latency, max-stack, 1000-projectile or soak evidence.

## Survival economy (LOG-0032, planned)
Use bounded economic streak bonuses, level-difference repeat rewards and one-time permanent mastery. Tune against actual XP/loot per minute across build strengths, frontier pushing and repeated low-floor farming; no required farming or intentional death. All numeric proposals in SURVIVAL_SYSTEM.md provisional.

## LOG-0033 — progression economy acceptance
Measure XP, equipment, materials per minute including death/reclimb, retreat/replay and safe-phase time across matched start profiles and multiple seeds. Test trivial/efficient/frontier bands as dynamic outcomes, not fixed floor tiers. Check time to recover from bottleneck, defense opportunity cost, death frequency, qualitative item interactions and incentives for frontier pushes. Keep original combat feel and device gates. See PROGRESSION_PLAN_V2.md.
