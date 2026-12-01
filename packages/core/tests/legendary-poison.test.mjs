import test from 'node:test';
import assert from 'node:assert/strict';
import {starterEquipmentCatalog,EquipmentInventory} from '../src/equipment.ts';
import {enabledLegendaryDefinition} from '../src/legendary.ts';
import {compileBuild,requireBuildCapabilities} from '../src/build.ts';
import {expandedGems} from '../src/gems.ts';
import {createStarterTalentTree} from '../src/talent-content.ts';
import {PackArena} from '../src/arena.ts';
const catalog=starterEquipmentCatalog(),definitions=expandedGems(),tree=createStarterTalentTree();
const ring=id=>({id,baseId:'rune-ring',itemLevel:19,rarity:'legendary',legendaryId:'rotbreath',affixes:[],graph:{itemId:id,sockets:[],links:[]}});
const base={maxLife:100,maxMana:100,maxShield:0,armor:0,lifeRegen:0,manaRegen:0,moveSpeed:100,critChance:0,critMultiplier:1.5};
function input(supports=['venom'],rings=1,equipped=true,active='piercing-shot'){
  const gems=[active,...supports].map((definitionId,i)=>({id:'g'+i,definitionId,level:1,xp:0,quality:0}));
  const w={id:'w',baseId:'wind-bow',itemLevel:19,rarity:'normal',affixes:[],graph:{itemId:'w',sockets:gems.map((g,i)=>({id:'s'+i,color:'white',gemId:g.id})),links:gems.slice(1).map((_,i)=>['s'+i,'s'+(i+1)])}};
  const items=[w,...Array.from({length:rings},(_,i)=>ring('r'+i))],slots={weapon:'w'};
  if(equipped){if(rings)slots.ring1='r0';if(rings>1)slots.ring2='r1';}
  return {tree,talents:tree.empty(),budget:{level:20,earned:0},catalog,definitions,gems,bagCapacity:6,base,equipment:{items,bag:equipped?[]:items.slice(1).map(i=>i.id),equipped:slots}};
}
const enemy=(id,x,y=0,life=100,extra={})=>({id,x,y,life,radius:1,shield:0,armor:0,...extra});
const aim={skillId:'g0',aim:{x:200,y:0}},origin={x:0,y:0};
const b=(...args)=>compileBuild(input(...args));
const arena=(build,e,mode='grid')=>new PackArena(build,origin,e,42,mode);
const poisoned=(w)=>Object.entries(w.snapshot().dots).filter(([,a])=>a.some(d=>d.skillId.startsWith('rotbreath-spread-'))).map(([k])=>k).sort();
const source=()=>enemy('a',6,0,24);
function kill(w){w.step(aim);const r=w.step();assert.ok(r.events.some(e=>e.kind==='kill'&&e.targetId==='enemy:a'&&e.cause==='dot'));return r;}
test('rotbreath trusted jewelry validation, explicit capability and bag/equip scope',()=>{
  assert.equal(enabledLegendaryDefinition('rotbreath').effect.kind,'poison-spread');catalog.validateItem(ring('r'));
  for(const q of [{...ring('r'),baseId:'ember-charm'},{...ring('r'),itemLevel:18},{...ring('r'),graph:{itemId:'r',sockets:[{id:'s',color:'white'}],links:[]}},{...ring('r'),effect:{radius:999}}])assert.throws(()=>catalog.validateItem(q));
  const i=input(),stored=input(['venom'],1,false),inv=new EquipmentInventory(catalog,definitions,i.gems,20,6);
  assert.deepEqual(compileBuild(stored),b(['venom'],0));assert.equal(compileBuild(i).arenaEffects.poisonSpread,true);
  assert.ok(compileBuild(i).required.includes('poison-spread'));assert.throws(()=>requireBuildCapabilities(compileBuild(i),['projectile','poison-on-hit','dot-damage']));
  assert.deepEqual(compileBuild({...i,equipment:inv.unequip(i.equipment,'ring1')}),b(['venom'],0));
});
test('actual poison kill spreads same resolved magnitude and full duration, no instant damage',()=>{
  const e=[source(),enemy('b',6,20,100)],w=arena(b(),e),ordinary=arena(b(['venom'],0),e);
  kill(w);kill(ordinary);assert.deepEqual(poisoned(w),['enemy:b']);assert.deepEqual(poisoned(ordinary),[]);
  const d=w.snapshot().dots['enemy:b'][0];assert.equal(d.magnitude,4);assert.equal(d.endTick-d.startTick,15);assert.equal(d.sourceId,'player');assert.equal(d.castId,1);assert.equal(w.snapshot().enemies.find(x=>x.id==='b').life,100);
  const r=w.step();assert.equal(r.impacts[0].damage,4);assert.equal(r.impacts[0].via,'dot');assert.ok(r.events[0].tags.includes('poison-spread'));
});
test('six nearest targets selected with exact radius and stable tie ordering',()=>{
  const e=[source(),...Array.from({length:8},(_,i)=>enemy('n'+i,6,8+i)),enemy('far',6,36),enemy('tie',6,-8)];
  const w=arena(b(),e);kill(w);assert.deepEqual(poisoned(w),['enemy:n0','enemy:n1','enemy:n2','enemy:n3','enemy:n4','enemy:tie']);
  const boundary=arena(b(),[source(),enemy('edge',6,35),enemy('outside',6,35.001)]);kill(boundary);assert.deepEqual(poisoned(boundary),['enemy:edge']);
});
test('spread kill is owned and emits exactly one kill but cannot recursively spread',()=>{
  const w=arena(b(),[source(),enemy('b',6,30,3),enemy('c',6,60,100)]);kill(w);
  const r=w.step();const k=r.events.filter(e=>e.kind==='kill');assert.equal(k.length,1);assert.equal(k[0].sourceId,'player');assert.equal(k[0].targetId,'enemy:b');assert.ok(k[0].tags.includes('poison-spread'));assert.deepEqual(poisoned(w),[]);
  for(let i=0;i<20;i++)assert.equal(w.step().events.filter(e=>e.kind==='kill').length,0);assert.equal(w.snapshot().enemies.find(x=>x.id==='c').life,100);
});
test('direct hit kills and other DOT kills do not spread',()=>{
  const e=[enemy('a',6,0,1),enemy('b',6,20)],w=arena(b(),e);w.step(aim);assert.deepEqual(poisoned(w),[]);
  const build=b(),ign={...build,arenaEffects:{...build.arenaEffects,ailments:[{skillId:'g0',specs:[{kind:'ignite',magnitude:4,durationTicks:15,chance:1}]}]}};
  const v=arena(ign,[source(),enemy('b',6,20)]);v.step(aim);const r=v.step();assert.ok(r.events.some(x=>x.kind==='kill'&&x.tags.includes('ignite')));assert.deepEqual(poisoned(v),[]);
});
test('two rotbreath rings never stack and no poison skill has no effect',()=>{
  const a=b(['venom'],1),c=b(['venom'],2);assert.deepEqual(a,c);
  const w=arena(c,[source(),enemy('b',6,20)]);kill(w);assert.equal(w.snapshot().dots['enemy:b'].length,1);
  const v=arena(b([],1),[enemy('a',6,0,1),enemy('b',6,20)]);v.step(aim);assert.deepEqual(poisoned(v),[]);
});
test('spread poison uses existing chaos resistance and shields, no repeated mitigation',()=>{
  const w=arena(b(),[source(),enemy('b',6,20,100,{shield:3,resistance:{chaos:.5}})]);kill(w);assert.equal(w.step().impacts[0].damage,2);let target=w.snapshot().enemies.find(e=>e.id==='b');assert.equal(target.shield,1);assert.equal(target.life,100);
  w.step();target=w.snapshot().enemies.find(e=>e.id==='b');assert.equal(target.shield,0);assert.equal(target.life,99);
});
test('ordinary linked death-nova still fires; its area poison cannot seed another spread',()=>{
  const build=b(['venom','death-nova']),damage=build.skills[0].hit.base.physical,e=[enemy('a',6,0,damage+1),enemy('b',6,20,21),enemy('c',6,50,100)];
  const w=arena(build,e);w.step(aim);const r=w.step();assert.ok(r.bursts.length===1);
  assert.ok(w.snapshot().dots['enemy:b']?.some(a=>a.rulePath.length>0));
  const next=w.step();assert.ok(next.events.some(e=>e.kind==='kill'&&e.targetId==='enemy:b'));assert.ok(!poisoned(w).includes('enemy:c'));
});
test('grid scan and restored poison provenance match every tick; forged derived skill rejects',()=>{
  const build=b(),e=[source(),enemy('b',6,20,100),enemy('c',6,-20,10)],w=arena(build,e),scan=arena(build,[...e].reverse(),'scan');
  assert.deepEqual(w.step(aim),scan.step(aim));assert.deepEqual(w.step(),scan.step());
  const cp=w.exportCheckpoint('rotbreath-test'),v=PackArena.restoreCheckpoint(cp,'rotbreath-test',build,origin,e,42,'scan');
  assert.deepEqual(v.snapshot(),w.snapshot());const bad=JSON.parse(cp);bad.state.dots['enemy:b'][0].skillId='rotbreath-spread-999';assert.throws(()=>PackArena.restoreCheckpoint(JSON.stringify(bad),'rotbreath-test',build,origin,e,42));
  assert.throws(()=>PackArena.restoreCheckpoint(cp,'rotbreath-test',b(['venom'],0),origin,e,42));
  for(let i=0;i<20;i++){const r=w.step();assert.deepEqual(scan.step(),r);assert.deepEqual(v.step(),r);assert.deepEqual(v.snapshot(),w.snapshot());}
});
test('derived IDs avoid collisions and arbitrary trigger override cannot enable spread',()=>{
  const i=input();i.gems[0].id='rotbreath-spread-0';i.equipment.items[0].graph.sockets[0].gemId='rotbreath-spread-0';const build=compileBuild(i);
  const w=arena(build,[source(),enemy('b',6,20)]);w.step({...aim,skillId:'rotbreath-spread-0'});w.step();assert.equal(w.snapshot().dots['enemy:b'][0].skillId,'rotbreath-spread-1');
  assert.throws(()=>new PackArena(b([],0),origin,[],42,'grid',{rules:[],skills:[],poisonSpread:true}));
  assert.throws(()=>new PackArena(b(),origin,[],42,'grid',{rules:[],skills:[]}));
});
