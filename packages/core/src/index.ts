/** Deterministic, platform-independent simulation primitives. */
export const TICKS_PER_SECOND = 30;
const UINT32 = 0x1_0000_0000;

function uint32(value: number): number {
  if (!Number.isInteger(value) || value < 0 || value >= UINT32) throw new RangeError('Expected uint32');
  return value;
}

/** Mulberry32; zero is a valid seed. Snapshot is the entire RNG state. */
export class SeededRng {
  private state: number;
  constructor(seed: number) { this.state = uint32(seed); }
  snapshot(): number { return this.state; }
  nextUint32(): number {
    this.state = (this.state + 0x6d2b79f5) >>> 0;
    let t = this.state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return (t ^ (t >>> 14)) >>> 0;
  }
  next(): number { return this.nextUint32() / UINT32; }
  chance(probability: number): boolean {
    if (!Number.isFinite(probability) || probability < 0 || probability > 1) throw new RangeError('Invalid probability');
    return this.next() < probability;
  }
}

export function secondsToTicks(seconds: number): number {
  if (!Number.isFinite(seconds) || seconds < 0) throw new RangeError('Invalid duration');
  const ticks = Math.ceil(seconds * TICKS_PER_SECOND);
  if (!Number.isSafeInteger(ticks)) throw new RangeError('Duration exceeds tick range');
  return ticks;
}

export class FixedClock {
  private tick: number;
  constructor(tick = 0) {
    if (!Number.isSafeInteger(tick) || tick < 0) throw new RangeError('Invalid tick');
    this.tick = tick;
  }
  snapshot(): number { return this.tick; }
  advance(count: number, onTick: (tick: number) => void): void {
    if (!Number.isSafeInteger(count) || count < 0 || !Number.isSafeInteger(this.tick + count)) throw new RangeError('Invalid tick count');
    for (let i = 0; i < count; i++) onTick(++this.tick);
  }
}

export type Modifier = Readonly<{ id: string; stat: string; operation: 'flat' | 'increased' | 'more'; value: number; requiresTags?: readonly string[] }>;

/** Ratios: 0.2 increased = +20%; 0.2 more = x1.2. IDs are unique per stat calculation. */
export function resolveStat(base: number, stat: string, modifiers: readonly Modifier[], tags: readonly string[] = []): number {
  if (!Number.isFinite(base)) throw new RangeError('Invalid base');
  const ordered = modifiers.filter(m => m.stat === stat && (m.requiresTags ?? []).every(t => tags.includes(t)))
    .sort((a, b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
  let flat = 0, increased = 0, more = 1;
  const seen = new Set<string>();
  for (const m of ordered) {
    if (!m.id || seen.has(m.id) || !Number.isFinite(m.value)) throw new RangeError('Invalid or duplicate modifier');
    seen.add(m.id);
    switch (m.operation) {
      case 'flat': flat += m.value; break;
      case 'increased': increased += m.value; break;
      case 'more': if (m.value < -1) throw new RangeError('Invalid more multiplier'); more *= 1 + m.value; break;
      default: throw new RangeError('Unknown modifier operation');
    }
  }
  const result = Math.max(0, base + flat) * Math.max(0, 1 + increased) * more;
  if (!Number.isFinite(result)) throw new RangeError('Stat overflow');
  return result;
}
