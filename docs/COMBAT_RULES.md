# Combat rules v0.1 — proposed
All values provisional. Fixed tick 30 Hz; times expressed in seconds and converted using ceil to ticks. Seeded deterministic RNG; stable entity IDs/order.
## Pipeline
1. Validate cast, weapon/tags, resource, cooldown, target; commit cost and start cooldown.
2. Resolve local base damage per type (physical/fire/cold/lightning/chaos), flat added damage and effectiveness.
3. Apply conversion once with per-source total <=100%; no cycles. Converted portion retains source/destination applicable tags, same modifier ID counted once.
4. Per applicable component: (base+flat)*(1+sum increased/decreased)*product(more/less). Clamp nonnegative.
5. Roll hit/crit; crit multiplier default 1.5, chance clamped 0..1. Hit chance default 100% for V0; attack evasion optional.
6. Mitigate physical via armor formula reduction=armor/(armor+5*physicalHit) (cap 90%); elemental/chaos resist clamp -50%..75% initially; penetration applies to effective resist with same lower bound. Shield absorbs before life unless tagged bypass.
7. Emit hit/critical/damage/ailment/kill events in documented stable order. Process bounded queue, cleanup death once. DOT cannot crit or trigger on-hit, tick on fixed schedule.
## Ailments
Ignite/bleed strongest instance per target initially; poison stacks capped 20; chill/shock strongest, durations configurable; freeze limited on bosses (partial slow instead of immunity proposal). No indefinite hard CC; all caps/coefficients content-configurable.
## Trigger safety
Event includes source, target, tick, rootCastId, depth, cause, tags. Trigger-generated skills cannot trigger same chain by default; explicit allowlist with per-source cooldown (default >=0.2s), depth <=4 and max 64 trigger events per root. Also bound per-tick work and report suppressed events. No proc-on-proc loops. Stable tie-breaking by priority then IDs.
## Tests
Flat/additive/multiplicative, conversion and resistance, exact cooldown, shield spillover, DOT, kill exactly once, hit order, trigger recursion, identical seed+input replay. Do not optimize away game logic in render adapter.
