import test from 'node:test';
import assert from 'node:assert/strict';
import {generateTowerFloor,TowerRun,TOWER_FLOORS,MAX_TOWER_CHECKPOINT_CHARS} from '../src/tower.ts';
import {compileBuild} from '../src/build.ts';
import {createStarterTalentTree} from '../src/talent-content.ts';
import {starterEquipmentCatalog} from '../src/equipment.ts';
import {expandedGems} from '../src/gems.ts';

// Same deliberately overpowered fixture strategy as tower.test.mjs; NOT balance evidence.
function build(active='piercing-shot',supports=[],base={}){
  const tree=createStarterTalentTree(),gems=[active,...supports].map((definitionId,i)=>({id:'g'+i,definitionId,level:1,xp:0,quality:0}));
  const item={id:'w',baseId:'storm-wand',itemLevel:1,rarity:'normal',affixes:[],graph:{itemId:'w',sockets:gems.map((g,i)=>({id:'s'+i,color:'white',gemId:g.id})),links:gems.slice(1).map((_,i)=>['s'+i,'s'+(i+1)])}};
  return compileBuild({tree,talents:tree.empty(),budget:{level:10,earned:0},catalog:starterEquipmentCatalog(),definitions:expandedGems(),gems,equipment:{items:[item],bag:[],equipped:{weapon:'w'}},bagCapacity:4,base:{maxLife:100,maxMana:100,armor:0,maxShield:0,lifeRegen:0,manaRegen:0,moveSpeed:100,critChance:0,critMultiplier:1.5,...base}});
}
function strong(){const b=build('piercing-shot',['scatter','pierce'],{maxLife:1e6,maxMana:1e6});return {...b,skills:b.skills.map(s=>({...s,cooldownTicks:1,hit:{...s.hit,base:{physical:10000}}}))};}
function command(s){const e=s.arena.enemies.find(x=>x.life>0);return e?{skillId:'g0',aim:e.x===s.arena.player.x&&e.y===s.arena.player.y?{x:e.x+1,y:e.y}:e}:undefined;}
function clear(run){for(let i=0;i<2500;i++){const s=run.snapshot();if(s.phase!=='fighting')return s;run.step(command(s));}throw Error('clear timeout');}
function edit(run,mutate){const raw=JSON.parse(run.exportCheckpoint());mutate(raw);return JSON.stringify(raw);}
function roundTrip(run,b,mode='grid'){const text=run.exportCheckpoint();const restored=TowerRun.restoreCheckpoint(text,b,mode);assert.deepEqual(restored.snapshot(),run.snapshot());assert.equal(restored.exportCheckpoint(),text);return restored;}

test('tower checkpoint: initial preparation, detached restore and subsequent preparation',()=>{
  const r=new TowerRun(42),b=strong(),initial=roundTrip(r);
  assert.throws(()=>initial.advance(),/not cleared/);
  initial.startFloor(b);assert.equal(r.snapshot().phase,'preparation');clear(initial);initial.advance();
  const later=roundTrip(initial);assert.equal(later.snapshot().floor,2);assert.equal(later.snapshot().highestCleared,1);assert.equal(later.snapshot().arena,null);assert.throws(()=>later.advance(),/not cleared/);
  later.startFloor(b);assert.equal(later.snapshot().phase,'fighting');
});
test('tower checkpoint: active spawn warning and partial kill replay across grid and scan',()=>{
  const b=strong(),r=new TowerRun(42);r.startFloor(b);r.step();assert.ok(r.snapshot().arena.spawnWarning);
  let copy=roundTrip(r,b,'scan');let partial=false;
  for(let i=0;i<500&&r.snapshot().phase==='fighting';i++){
    const cmd=command(r.snapshot());assert.deepEqual(r.step(cmd),copy.step(cmd));assert.deepEqual(r.snapshot(),copy.snapshot());
    const s=r.snapshot();if(!partial&&s.phase==='fighting'&&s.ownedKills>0){copy=roundTrip(r,b,'scan');partial=true;}
  }
  assert.ok(partial);assert.equal(r.snapshot().phase,'floor-cleared');
});
test('tower checkpoint: active projectile state survives round trip',()=>{
  const b=strong(),r=new TowerRun(42);r.startFloor(b);let inFlight=false;
  for(let i=0;i<150&&r.snapshot().phase==='fighting';i++){
    r.step(command(r.snapshot()));const s=r.snapshot();if(s.phase==='fighting'&&s.arena.shots.length){const copy=roundTrip(r,b);const cmd=command(s);assert.deepEqual(copy.step(cmd),r.step(cmd));assert.deepEqual(copy.snapshot(),r.snapshot());inFlight=true;break;}
  }assert.ok(inFlight,'fixture must produce a live projectile');
});
test('tower checkpoint: cleared floor remains terminal until exactly one advance',()=>{
  const b=strong(),r=new TowerRun(42);r.startFloor(b);clear(r);const c=roundTrip(r,b);assert.equal(c.snapshot().ownedKills,generateTowerFloor(42,1).total);assert.throws(()=>c.step(),/not fighting/);assert.throws(()=>c.restart(1),/not terminal/);assert.equal(c.advance().floor,2);assert.throws(()=>c.advance(),/not cleared/);
});
test('tower checkpoint: death on 2F restores terminal and restart preserves record',()=>{
  const b=strong(),weak=build('piercing-shot',[],{maxLife:1}),r=new TowerRun(7);r.startFloor(b);clear(r);r.advance();r.startFloor(weak);
  for(let i=0;i<400&&r.snapshot().phase==='fighting';i++)r.step();assert.equal(r.snapshot().phase,'defeated');
  const c=roundTrip(r,weak);assert.throws(()=>c.advance(),/not cleared/);assert.throws(()=>c.step(),/not fighting/);const s=c.restart(7);assert.equal(s.floor,1);assert.equal(s.highestCleared,1);assert.equal(s.runNumber,2);assert.equal(s.ownedKills,0);roundTrip(c);
});
test('tower checkpoint: real 20F completion, restore and restart with earlier best',()=>{
  const b=strong(),r=new TowerRun(42);for(let f=1;f<=TOWER_FLOORS;f++){r.startFloor(b);const s=clear(r);assert.equal(s.floor,f);assert.equal(s.arena.waveProgress.defeated,generateTowerFloor(42,f).total);if(f<TOWER_FLOORS)r.advance();}
  const c=roundTrip(r,b);assert.equal(c.snapshot().phase,'completed');assert.throws(()=>c.advance(),/not cleared/);const s=c.restart(43);assert.equal(s.floor,1);assert.equal(s.highestCleared,TOWER_FLOORS);assert.equal(s.runNumber,2);const restarted=roundTrip(c);restarted.startFloor(b);roundTrip(restarted,b);assert.equal(restarted.snapshot().highestCleared,TOWER_FLOORS);
});
test('tower checkpoint: reject different build, content, seed, floor and mismatched nested state',()=>{
  const b=strong(),r=new TowerRun(42);r.startFloor(b);r.step();const original=r.exportCheckpoint();
  assert.throws(()=>TowerRun.restoreCheckpoint(original));assert.throws(()=>TowerRun.restoreCheckpoint(original,build()));
  for(const mutate of [x=>x.contentVersion='obsolete',x=>x.state.runSeed=43,x=>{x.state.floor=2;x.state.highestCleared=1;},x=>{x.state.phase='floor-cleared';x.state.highestCleared=1;},x=>x.state.phase='defeated',x=>x.arenaCheckpoint=null,x=>x.state.ownedKills=1,x=>x.arenaCheckpoint='{}'])assert.throws(()=>TowerRun.restoreCheckpoint(edit(r,mutate),b));
  assert.equal(r.exportCheckpoint(),original);
});
test('tower checkpoint: strict envelope, counters, floor and preparation validation',()=>{
  const r=new TowerRun(42),original=r.exportCheckpoint();
  for(const mutate of [x=>x.schemaVersion=99,x=>x.kind='other',x=>x.extra=true,x=>x.state.extra=true,x=>x.state.floor=0,x=>x.state.floor=21,x=>x.state.runSeed=-1,x=>x.state.runSeed=2**32,x=>x.state.runNumber=0,x=>x.state.runNumber=1.5,x=>x.state.highestCleared=1,x=>x.state.highestCleared=-1,x=>x.state.ownedKills=1,x=>x.state.phase='replay',x=>x.arenaCheckpoint='{}',x=>{x.state.floor=2;x.state.highestCleared=0;}])assert.throws(()=>TowerRun.restoreCheckpoint(edit(r,mutate)));
  assert.throws(()=>TowerRun.restoreCheckpoint(original,strong()));assert.throws(()=>TowerRun.restoreCheckpoint(original,undefined,'invalid'));assert.equal(r.exportCheckpoint(),original);
});
test('tower checkpoint: malformed/oversized input and detached restoration',()=>{
  const r=new TowerRun(0);assert.throws(()=>TowerRun.restoreCheckpoint('{'));assert.throws(()=>TowerRun.restoreCheckpoint('null'));assert.throws(()=>TowerRun.restoreCheckpoint(' '.repeat(MAX_TOWER_CHECKPOINT_CHARS+1)),/size/);
  const copy=roundTrip(r);copy.startFloor(strong());copy.step();assert.equal(r.snapshot().phase,'preparation');assert.equal(r.snapshot().arena,null);
});
