import test from 'node:test';
import assert from 'node:assert/strict';
import { SeededRng, FixedClock, secondsToTicks, resolveStat } from '../src/index.ts';

test('RNG known vector and reproducibility', () => {
  const a = new SeededRng(0), b = new SeededRng(0);
  assert.equal(a.nextUint32(), 1144304738);
  assert.equal(b.nextUint32(), 1144304738);
  for (let i = 0; i < 1000; i++) assert.equal(a.nextUint32(), b.nextUint32());
});
test('RNG snapshot resumes exactly', () => {
  const a = new SeededRng(123); a.next();
  const b = new SeededRng(a.snapshot());
  for (let i = 0; i < 100; i++) assert.equal(a.next(), b.next());
});
test('RNG bounds and probability validation', () => {
  const rng = new SeededRng(42);
  for (let i = 0; i < 1000; i++) { const n = rng.next(); assert.ok(n >= 0 && n < 1); }
  assert.equal(rng.chance(0), false); assert.equal(rng.chance(1), true);
  assert.throws(() => rng.chance(NaN)); assert.throws(() => new SeededRng(-1));
});
test('fixed clock replay is independent of batch sizes', () => {
  const run = batches => { const clock = new FixedClock(); const rng = new SeededRng(8); const events = []; for (const n of batches) clock.advance(n, tick => events.push([tick, rng.nextUint32()])); return events; };
  assert.deepEqual(run([30]), run([4, 0, 13, 13]));
});
test('duration and tick validation', () => {
  assert.equal(secondsToTicks(0.2), 6); assert.equal(secondsToTicks(0.001), 1);
  assert.throws(() => secondsToTicks(-1)); assert.throws(() => new FixedClock().advance(1.5, () => {}));
});
const mods = [
  { id: 'a', stat: 'damage', operation: 'flat', value: 20 },
  { id: 'b', stat: 'damage', operation: 'increased', value: 0.5 },
  { id: 'c', stat: 'damage', operation: 'increased', value: 0.25 },
  { id: 'd', stat: 'damage', operation: 'more', value: 0.2, requiresTags: ['spell'] },
  { id: 'e', stat: 'damage', operation: 'more', value: -0.5 },
  { id: 'f', stat: 'health', operation: 'flat', value: 999 },
];
test('flat, additive and multiplicative modifiers with tags', () => {
  assert.equal(resolveStat(100, 'damage', mods, ['spell']), 126);
  assert.equal(resolveStat(100, 'damage', mods), 105);
});
test('canonical modifier order', () => {
  assert.equal(resolveStat(100, 'damage', mods, ['spell']), resolveStat(100, 'damage', [...mods].reverse(), ['spell']));
});
test('reject duplicate IDs, invalid values, and negative multipliers; clamp damage', () => {
  assert.throws(() => resolveStat(100, 'damage', [mods[0], mods[0]]));
  assert.throws(() => resolveStat(NaN, 'damage', []));
  assert.throws(() => resolveStat(100, 'damage', [{ ...mods[0], operation: 'more', value: -2 }]));
  assert.equal(resolveStat(100, 'damage', [{ ...mods[0], value: -200 }]), 0);
});
