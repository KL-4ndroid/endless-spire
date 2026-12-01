import test from 'node:test';
import assert from 'node:assert/strict';
import {PackArena} from '../src/arena.ts';
import {compileBuild} from '../src/build.ts';
import {createStarterTalentTree} from '../src/talent-content.ts';
import {starterEquipmentCatalog} from '../src/equipment.ts';
import {starterGems} from '../src/gems.ts';
const tree=createStarterTalentTree();
function build(active='piercing-shot',supports=[],base={}){
  const gems=[active,...supports].map((definitionId,i)=>({id:'g'+i,definitionId,level:1,xp:0,quality:0}));
  const item={id:'w',baseId:'storm-wand',itemLevel:1,rarity:'normal',affixes:[],graph:{itemId:'w',sockets:gems.map((g,i)=>({id:'s'+i,color:'white',gemId:g.id})),links:gems.slice(1).map((_,i)=>['s'+i,'s'+(i+1)])}};
  return compileBuild({tree,talents:tree.empty(),budget:{level:10,earned:0},catalog:starterEquipmentCatalog(),definitions:starterGems(),gems,equipment:{items:[item],bag:[],equipped:{weapon:'w'}},bagCapacity:4,base:{maxLife:100,maxMana:100,maxShield:0,armor:0,lifeRegen:0,manaRegen:0,moveSpeed:100,critChance:0,critMultiplier:1.5,...base}});
}
const enemy=(id,x,y=0,life=10,radius=3,extra={})=>({id,x,y,radius,life,shield:0,armor:0,...extra});
const aim={skillId:'g0',aim:{x:200,y:0}};
const arena=(b,e,seed=42)=>new PackArena(b,{x:0,y:0},e,seed);
function fire(w){const first=w.step(aim),hits=[...first.impacts];for(let i=0;i<20;i++)hits.push(...w.step().impacts);return {first,hits};}
test('projectile travels across ticks, swept collision catches a small target',()=>{const w=arena(build(),[enemy('a',18,0,10,.1)]);assert.equal(w.step(aim).impacts.length,0);const r=w.step();assert.equal(r.impacts[0].targetId,'a');assert.equal(r.impacts[0].defeated,true);assert.equal(w.snapshot().mana,95);});
test('unlinked projectile stops on first enemy',()=>{const {hits}=fire(arena(build(),[enemy('a',20),enemy('b',40)]));assert.deepEqual(hits.map(h=>h.targetId),['a']);});
test('pierce hits three collinear targets, one cast cost',()=>{const b=build('piercing-shot',['pierce']),w=arena(b,[enemy('a',20),enemy('b',40),enemy('c',60),enemy('d',80)]);assert.deepEqual(fire(w).hits.map(h=>h.targetId),['a','b','c']);assert.equal(w.snapshot().mana,100-b.skills[0].manaCost);});
test('scatter hits three distinct lanes and dedupes a shared large target',()=>{const b=build('piercing-shot',['scatter']);const e=[enemy('a',50),enemy('b',47,17),enemy('c',47,-17)];assert.equal(fire(arena(b,e)).hits.length,3);const h=fire(arena(b,[enemy('big',20,0,1000,15)])).hits;assert.equal(h.length,1);});
test('chain selects nearest living target with stable ID tie and no duplicate',()=>{const b=build('storm-bolt',['chain']);const e=[enemy('a',20),enemy('c',30,20),enemy('b',30,-20)];const h=fire(arena(b,e)).hits;assert.deepEqual(h.map(x=>x.targetId),['a','b','c']);assert.deepEqual(h.map(x=>x.via),['projectile','chain','chain']);});
test('chain respects range and scatter plus chain shares cast dedupe',()=>{const b=build('storm-bolt',['scatter','chain']);const h=fire(arena(b,[enemy('a',30),enemy('b',35,10),enemy('c',35,-10),enemy('far',300,100)])).hits;assert.equal(h.length,3);assert.equal(new Set(h.map(x=>x.targetId)).size,3);});
test('damage core applies shield and resistance to actual hit',()=>{const w=arena(build('storm-bolt'),[enemy('a',18,0,100,3,{shield:5,resistance:{lightning:.25}})]);const h=fire(w).hits[0];assert.equal(h.damage,22.5);assert.equal(w.snapshot().enemies[0].life,82.5);});
test('cooldown, mana and invalid aim do not consume a second cost',()=>{const w=arena(build('piercing-shot',[],{maxMana:5}),[enemy('a',200)]);assert.equal(w.step({skillId:'g0',aim:{x:0,y:0}}).rejected,'invalid aim');assert.equal(w.step(aim).castId,1);assert.equal(w.step(aim).rejected,'cooldown');for(let i=0;i<11;i++)w.step();assert.equal(w.step(aim).rejected,'mana');assert.equal(w.snapshot().mana,0);assert.equal(w.snapshot().nextCastId,2);});
test('range expires misses, no ghost hits on defeated enemy across casts',()=>{const w=arena(build(),[enemy('a',18),enemy('b',260)]);assert.equal(fire(w).hits.length,1);assert.equal(fire(w).hits.length,0);assert.equal(w.snapshot().shots.length,0);assert.equal(w.snapshot().casts.length,0);});
test('seed and input order replay exactly, snapshots isolated',()=>{const b=build('storm-bolt',['scatter','chain'],{critChance:.5}),e=[enemy('a',20,0,100),enemy('b',30,10,100)];const w=arena(b,e),v=arena(b,[...e].reverse());for(let i=0;i<45;i++){assert.deepEqual(w.step(i%15===0?aim:undefined),v.step(i%15===0?aim:undefined));assert.deepEqual(w.snapshot(),v.snapshot());}const s=w.snapshot();s.enemies[0].life=999;assert.notEqual(w.snapshot().enemies[0].life,999);});
test('unsupported capability and duplicate enemy reject before running',()=>{const b=build();assert.throws(()=>arena({...b,required:['projectile','life-cost']},[]),/capabilities/);assert.throws(()=>arena(b,[enemy('a',20),enemy('a',30)]));});
test('fixed fixture across 30 seeds: linked pack hits and defeats more per cast',()=>{const e=[enemy('a',20),enemy('b',40),enemy('c',60),enemy('d',47,17),enemy('e',47,-17)];let basic=0,linked=0;for(let seed=0;seed<30;seed++){basic+=fire(arena(build(),e,seed)).hits.filter(h=>h.defeated).length;linked+=fire(arena(build('piercing-shot',['scatter','pierce']),e,seed)).hits.filter(h=>h.defeated).length;}assert.equal(basic,30);assert.equal(linked,150);});
