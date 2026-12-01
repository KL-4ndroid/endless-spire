import test from 'node:test';
import assert from 'node:assert/strict';
import { SeededRng } from '../src/index.ts';
import { resolveHit } from '../src/damage.ts';
const defense = { life: 1000, shield: 0, armor: 0 };
const hit = (input, target = defense) => resolveHit(input, target, new SeededRng(42));
const near = (a,b) => assert.ok(Math.abs(a-b)<1e-9, `${a} != ${b}`);
test('five damage types and explicit added effectiveness', () => {
  const r = hit({base:{physical:10,fire:20,cold:30,lightning:40,chaos:50},added:{fire:10},effectiveness:.5});
  assert.equal(r.total,155); assert.equal(r.raw.fire,25);
});
test('conversion preserves source/destination tags without double counting', () => {
  const r = hit({base:{physical:100},conversions:[{from:'physical',to:'fire',fraction:.5}],modifiers:[{id:'a',stat:'damage',operation:'increased',value:1,requiresTags:['physical']},{id:'b',stat:'damage',operation:'more',value:.5,requiresTags:['physical','fire']}]});
  assert.equal(r.raw.physical,100); assert.equal(r.raw.fire,150);
});
test('conversion is one-pass and rejects cycles and excess', () => {
  const r = hit({base:{physical:100,fire:20},conversions:[{from:'physical',to:'fire',fraction:1},{from:'fire',to:'cold',fraction:1}]});
  assert.equal(r.raw.fire,100); assert.equal(r.raw.cold,20);
  assert.throws(()=>hit({base:{},conversions:[{from:'physical',to:'fire',fraction:1},{from:'fire',to:'physical',fraction:1}]}));
  assert.throws(()=>hit({base:{},conversions:[{from:'physical',to:'fire',fraction:.6},{from:'physical',to:'cold',fraction:.6}]}));
});
test('crit multiplier applies before mitigation', () => {
  const r=hit({base:{physical:100},critChance:1,critMultiplier:2},{...defense,armor:1000});
  assert.equal(r.crit,true); near(r.total,100); assert.deepEqual(r.events.map(e=>e.kind),['hit','critical','damage']);
});
test('armor cap, resistance cap and penetration', () => {
  const r=hit({base:{physical:100,fire:100,cold:100,chaos:100}},{...defense,armor:100000,resistance:{fire:.9,cold:-1,chaos:.75},penetration:{fire:.25,chaos:2}});
  near(r.mitigated.physical,10); near(r.mitigated.fire,50); near(r.mitigated.cold,150); near(r.mitigated.chaos,150);
});
test('shield spillover, bypass, overkill and dead target rejection', () => {
  const target={life:30,shield:40,armor:0};
  const r=hit({base:{fire:100}},target); assert.equal(r.lifeLost,30); assert.equal(r.shieldLost,40); assert.equal(r.events.at(-1).kind,'kill'); assert.equal(r.events[1].amount,70);
  const b=hit({base:{fire:10},bypassShield:true},target); assert.equal(b.nextShield,40); assert.equal(b.nextLife,20);
  assert.throws(()=>hit({base:{fire:1}},{...target,life:r.nextLife}));
});
test('zero hit and crit chance clamp', () => {
  const r=hit({base:{},critChance:-1}); assert.equal(r.total,0); assert.equal(r.crit,false); assert.equal(r.nextLife,1000);
  assert.equal(hit({base:{fire:1},critChance:2}).crit,true);
});
test('invalid input preserves RNG and target', () => {
  const rng=new SeededRng(7), state=rng.snapshot();
  assert.throws(()=>resolveHit({base:{fire:Infinity}},defense,rng));
  assert.throws(()=>resolveHit({base:{fire:10}},{...defense,resistance:{fire:NaN}},rng));
  assert.throws(()=>resolveHit({base:{fire:10},modifiers:[{id:'a',stat:'damage',operation:'flat',value:1}]},defense,rng));
  assert.equal(rng.snapshot(),state); assert.equal(defense.life,1000);
});
test('seeded hits and conversion ordering replay exactly', () => {
  const rules=[{from:'physical',to:'fire',fraction:.2},{from:'physical',to:'cold',fraction:.4}];
  const run=conversions=>{const rng=new SeededRng(123);return Array.from({length:30},()=>resolveHit({base:{physical:100},conversions,critChance:.4},defense,rng));};
  assert.deepEqual(run(rules),run([...rules].reverse()));
});
