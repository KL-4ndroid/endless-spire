import { resolveStat, type Modifier, type SeededRng } from './index.ts';

export const DAMAGE_TYPES = ['physical', 'fire', 'cold', 'lightning', 'chaos'] as const;
export type DamageType = typeof DAMAGE_TYPES[number];
export type DamageVector = Partial<Record<DamageType, number>>;
export type Conversion = Readonly<{ from: DamageType; to: DamageType; fraction: number }>;
export type HitInput = Readonly<{
  base: DamageVector; added?: DamageVector; effectiveness?: number;
  conversions?: readonly Conversion[]; modifiers?: readonly Modifier[]; tags?: readonly string[];
  critChance?: number; critMultiplier?: number; bypassShield?: boolean;
}>;
export type Defense = Readonly<{ life: number; shield: number; armor: number; resistance?: DamageVector; penetration?: DamageVector; damageTakenMultiplier?: number }>;
export type HitEvent = Readonly<{ kind: 'hit' | 'critical' | 'damage' | 'kill'; amount?: number }>;
const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n));
function finite(n: number): number { if (!Number.isFinite(n)) throw new RangeError('Non-finite damage input'); return n; }
function nonnegative(n: number): number { if (finite(n) < 0) throw new RangeError('Negative damage input'); return n; }
function vector(): Record<DamageType, number> { return { physical: 0, fire: 0, cold: 0, lightning: 0, chaos: 0 }; }
function validateConversions(rules: readonly Conversion[]): void {
  const sums = vector();
  const edges = new Map<DamageType, Set<DamageType>>();
  for (const { from, to, fraction } of rules) {
    if (!DAMAGE_TYPES.includes(from) || !DAMAGE_TYPES.includes(to) || from === to || nonnegative(fraction) > 1) throw new RangeError('Invalid conversion');
    sums[from] += fraction;
    if (sums[from] > 1 + 1e-12) throw new RangeError('Conversion exceeds 100%');
    const targets = edges.get(from) ?? new Set<DamageType>(); targets.add(to); edges.set(from, targets);
  }
  const visiting = new Set<DamageType>(), done = new Set<DamageType>();
  function visit(type: DamageType): void {
    if (visiting.has(type)) throw new RangeError('Conversion cycle');
    if (done.has(type)) return;
    visiting.add(type); for (const target of edges.get(type) ?? []) visit(target);
    visiting.delete(type); done.add(type);
  }
  for (const type of DAMAGE_TYPES) visit(type);
}

/** One-pass conversion from original damage. Flat additions are explicit per-type input, not per-component modifiers. */
export function resolveHit(input: HitInput, defense: Defense, rng: SeededRng) {
  const life = nonnegative(defense.life), shield = nonnegative(defense.shield), armor = nonnegative(defense.armor);
  if (life === 0) throw new RangeError('Target is already dead');
  const rules = [...(input.conversions ?? [])].sort((a,b) => DAMAGE_TYPES.indexOf(a.from)-DAMAGE_TYPES.indexOf(b.from) || DAMAGE_TYPES.indexOf(a.to)-DAMAGE_TYPES.indexOf(b.to) || a.fraction-b.fraction); validateConversions(rules);
  const mods = input.modifiers ?? [];
  if (mods.some(m => m.stat === 'damage' && m.operation === 'flat')) throw new RangeError('Use added vector for flat damage');
  const raw = vector(), mitigated = vector();
  const effectiveness = nonnegative(input.effectiveness ?? 1);
  const critChance = clamp(finite(input.critChance ?? 0), 0, 1);
  const critMultiplier = nonnegative(input.critMultiplier ?? 1.5);
  if (critMultiplier < 1) throw new RangeError('Critical multiplier below one');
  for (const source of DAMAGE_TYPES) {
    const amount = nonnegative(nonnegative(input.base[source] ?? 0) + nonnegative(input.added?.[source] ?? 0) * effectiveness);
    const outgoing = rules.filter(r => r.from === source);
    const sum = outgoing.reduce((n,r) => n+r.fraction,0);
    const remaining = Math.max(0, 1 - sum);
    const apply = (target: DamageType, portion: number) => {
      if (portion === 0) return;
      const tags = [...new Set([...(input.tags ?? []), source, target])];
      raw[target] = nonnegative(raw[target] + resolveStat(amount * portion, 'damage', mods, tags));
    };
    apply(source, remaining);
    for (const rule of outgoing) apply(rule.to, rule.fraction / Math.max(1,sum));
  }
  // Validate all defense values before consuming RNG; prepare both outcomes.
  const resist = vector();
  for (const type of DAMAGE_TYPES) resist[type] = clamp(clamp(finite(defense.resistance?.[type] ?? 0), -.5, .75) - nonnegative(defense.penetration?.[type] ?? 0), -.5, .75);
  const taken = nonnegative(defense.damageTakenMultiplier ?? 1);
  function outcome(multiplier: number) {
    const result = vector();
    for (const type of DAMAGE_TYPES) {
      const hit = nonnegative(raw[type] * multiplier);
      const reduction = type === 'physical' ? (hit === 0 || armor === 0 ? 0 : Math.min(.9, 1 / (1 + 5 * (hit / armor)))) : resist[type];
      result[type] = nonnegative(hit * (1-reduction) * taken);
    }
    return { result, total: nonnegative(DAMAGE_TYPES.reduce((sum,type)=>sum+result[type],0)) };
  }
  const normal = outcome(1), critical = outcome(critMultiplier);
  const crit = rng.chance(critChance);
  const chosen = crit ? critical : normal;
  Object.assign(mitigated, chosen.result);
  const shieldLost = input.bypassShield ? 0 : Math.min(shield, chosen.total);
  const lifeLost = Math.min(life, Math.max(0, chosen.total-shieldLost));
  const nextLife = life-lifeLost, nextShield = shield-shieldLost;
  const events: HitEvent[] = [{kind:'hit'}];
  if (crit) events.push({kind:'critical'});
  events.push({kind:'damage', amount: shieldLost+lifeLost});
  if (nextLife === 0) events.push({kind:'kill'});
  return { raw, mitigated, crit, total: chosen.total, shieldLost, lifeLost, nextLife, nextShield, events };
}
