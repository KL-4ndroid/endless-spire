import test from 'node:test';
import assert from 'node:assert/strict';
import {createProfile,exportProfile,restoreProfile,profileTowerSnapshot,prepareProfileTransaction} from '../src/profile.ts';
import {createProfileJournal,readProfileJournal,MemoryProfileStore,commitProfileAction} from '../src/profile-transaction.ts';
import {survivalMomentum,qualifySurvivalClear} from '../src/survival.ts';
import {createStarterTalentTree} from '../src/talent-content.ts';
import {starterEquipmentCatalog} from '../src/equipment.ts';
import {expandedGems} from '../src/gems.ts';
function fixture(life=1e6,moveSpeed=100){
  const c={version:'survival-fixture-v1',tree:createStarterTalentTree(),catalog:starterEquipmentCatalog(),definitions:expandedGems().map(d=>d.kind==='active'?{...d,baseDamage:10000,manaCost:0,cooldownTicks:1}:d),bagCapacity:4,base:{maxLife:life,maxMana:1e6,maxShield:0,armor:0,lifeRegen:0,manaRegen:0,moveSpeed,critChance:0,critMultiplier:1.5}};
  const assets={equipment:{items:[{id:'w',baseId:'storm-wand',itemLevel:1,rarity:'normal',affixes:[],graph:{itemId:'w',sockets:[{id:'s0',color:'white',gemId:'g0'}],links:[]}}],bag:[],equipped:{weapon:'w'}},gems:[{id:'g0',definitionId:'piercing-shot',level:1,xp:0,quality:0}],resources:{gold:7}};
  return {c,s:createProfile('p1',42,assets,c)};
}
const tx=(s,a,c)=>prepareProfileTransaction(s,s.revision,a,c);
function command(s,c){const a=profileTowerSnapshot(s,c).arena,e=a.enemies.find(x=>x.life>0);return e?{kind:'step',command:{skillId:'g0',aim:{x:e.x===a.player.x&&e.y===a.player.y?e.x+1:e.x,y:e.y}}}:{kind:'step'};}
function clear(s,c){s=tx(s,{kind:'start'},c).save;const receipts=[],facts=[];for(let i=0;i<1500;i++){if(profileTowerSnapshot(s,c).phase!=='fighting'){assert.ok(['floor-cleared','completed'].includes(profileTowerSnapshot(s,c).phase));return {s,receipts,facts};}const t=tx(s,command(s,c),c);s=t.save;receipts.push(...t.receipts);facts.push(...t.settlementFacts);}throw Error('clear timeout');}
function climb(s,c,n){for(let i=1;i<=n;i++){s=clear(s,c).s;if(i<n)s=tx(s,{kind:'advance'},c).save;}return s;}
function die(s,c){s=tx(s,{kind:'start'},c).save;for(let i=0;i<500&&profileTowerSnapshot(s,c).phase==='fighting';i++)s=tx(s,{kind:'step'},c).save;assert.equal(profileTowerSnapshot(s,c).phase,'defeated');return s;}
function edit(s,fn){const x=JSON.parse(JSON.stringify(s));fn(x);return JSON.stringify(x);}
import {encounterSeed,MAX_REPLAY_SERIAL,TowerRun,EXTRACTION_TICKS} from '../src/tower.ts';
import {compileBuild} from '../src/build.ts';
const snap=(s,c)=>profileTowerSnapshot(s,c);
const back=(s,c,floor)=>tx(s,{kind:'backtrack',floor},c).save;
function build(s,c){const p=s.profile;return compileBuild({...c,talents:p.talents,budget:{level:p.level,earned:p.earnedTalentPoints},equipment:p.equipment,gems:p.gems});}

import {generateTowerFloor,TOWER_FLOORS} from '../src/tower.ts';
function directBuild(active='piercing-shot',supports=[],base={}){
  const tree=createStarterTalentTree(),gems=[active,...supports].map((definitionId,i)=>({id:'g'+i,definitionId,level:1,xp:0,quality:0}));
  const item={id:'w',baseId:'storm-wand',itemLevel:1,rarity:'normal',affixes:[],graph:{itemId:'w',sockets:gems.map((g,i)=>({id:'s'+i,color:'white',gemId:g.id})),links:gems.slice(1).map((_,i)=>['s'+i,'s'+(i+1)])}};
  return compileBuild({tree,talents:tree.empty(),budget:{level:10,earned:0},catalog:starterEquipmentCatalog(),definitions:expandedGems(),gems,equipment:{items:[item],bag:[],equipped:{weapon:'w'}},bagCapacity:4,base:{maxLife:100,maxMana:100,armor:0,maxShield:0,lifeRegen:0,manaRegen:0,moveSpeed:100,critChance:0,critMultiplier:1.5,...base}});
}
// Deliberately overpowered fixture for testing transitions, not balance evidence.
const strong=()=>{const b=directBuild('piercing-shot',['scatter','pierce'],{maxLife:1e6,maxMana:1e6});return {...b,skills:b.skills.map(s=>({...s,cooldownTicks:1,hit:{...s.hit,base:{physical:10000}}}))};};
function directClear(run){for(let i=0;i<2500;i++){const s=run.snapshot();if(s.phase!=='fighting')return s;const target=s.arena.enemies.find(e=>e.life>0);run.step(target?{skillId:'g0',aim:target.x===s.arena.player.x&&target.y===s.arena.player.y?{x:target.x+1,y:target.y}:target}:undefined);}throw Error('clear timeout');}

test('integrated momentum threshold, safe retreat, repeated ascent and replay return preserve all receipts',()=>{
  const {s,c}=fixture();let a=s;const all=new Set(),first=new Set();
  const accept=(result,expectedBefore,expectedAfter,replay)=>{
    assert.equal(result.s.survival.frontier,expectedAfter);
    assert.ok(result.facts.every(f=>f.preFrontier===expectedBefore&&f.replay===replay));
    for(const r of result.receipts){
      assert.ok(!all.has(r.id),'duplicate receipt '+r.id);all.add(r.id);
      if(r.kind==='first-clear')first.add(r.id);
    }
    return restoreProfile(exportProfile(result.s,c),c);
  };
  for(let f=1;f<=5;f++){
    a=accept(clear(a,c),f-1,f,false);
    if(f<5)a=tx(a,{kind:'advance'},c).save;
  }
  assert.equal(survivalMomentum(a.survival).tier,1);
  const ret=tx(a,{kind:'retreat'},c);a=ret.save;assert.equal(a.survival.frontier,5);assert.equal(snap(a,c).ascentCleared,0);
  assert.throws(()=>back(a,c,1));assert.equal(a.profile.deathCount,0);
  for(let f=1;f<=5;f++){a=accept(clear(a,c),5,5,false);if(f<5)a=tx(a,{kind:'advance'},c).save;}
  a=back(a,c,4);a=accept(clear(a,c),5,5,true);a=tx(a,{kind:'advance'},c).save;
  a=accept(clear(a,c),5,5,true);a=tx(a,{kind:'advance'},c).save;
  assert.equal(snap(a,c).floor,6);assert.equal(snap(a,c).replay,false);
  a=accept(clear(a,c),5,6,false);
  assert.equal(a.profile.highestCleared,6);assert.equal(a.survival.cycle,1);
  assert.equal(first.size,6);assert.equal(a.ledger.firstClearIds.length,6);
  assert.equal(a.ledger.retiredKills+a.ledger.activeKillIds.length,[...all].filter(id=>id.includes('/kill/')).length);
  assert.deepEqual(a.profile.equipment,s.profile.equipment);assert.deepEqual(a.profile.gems,s.profile.gems);assert.deepEqual(a.profile.resources,s.profile.resources);assert.equal(a.profile.xp,0);
});
test('integrated retreat, same-floor replay, death and new cycle retain permanent best but reset eligibility',()=>{
  const {s,c}=fixture(1);const first=clear(s,c),ret=tx(first.s,{kind:'retreat'},c).save;
  const again=clear(ret,c);assert.equal(again.s.survival.frontier,1);
  assert.equal(again.receipts.filter(x=>x.kind==='first-clear').length,0);
  const dead=die(back(again.s,c,1),c);assert.equal(dead.profile.deathCount,1);assert.equal(dead.profile.highestCleared,1);assert.deepEqual(dead.survival,{cycle:2,frontier:0});
  const r=tx(restoreProfile(exportProfile(dead,c),c),{kind:'restart',seed:42},c).save;
  assert.equal(snap(r,c).runNumber,3);assert.equal(snap(r,c).ascentCleared,0);assert.throws(()=>back(r,c,1));
  const fresh=clear(r,c);
  assert.equal(fresh.s.survival.frontier,1);assert.equal(fresh.s.survival.cycle,2);assert.equal(fresh.receipts.filter(x=>x.kind==='first-clear').length,0);
  const kills=[...first.receipts,...again.receipts,...fresh.receipts].filter(x=>x.kind==='kill');
  assert.equal(kills.length,60);assert.equal(new Set(kills.map(x=>x.id)).size,60);
  assert.deepEqual(fresh.s.profile.equipment,s.profile.equipment);assert.deepEqual(fresh.s.profile.resources,s.profile.resources);
});
test('replay final extraction tick retires scoped projectile kills with recoverable acknowledgement',()=>{const {s,c}=fixture(1e6,1000);const cleared=clear(s,c).s;let a=tx(back(cleared,c,1),{kind:'start'},c).save;for(let i=0;i<20;i++)a=tx(a,{kind:'step',movement:{x:1,y:0}},c).save;for(let i=0;i<80;i++)a=tx(a,{kind:'step'},c).save;for(let i=0;i<600;i++){const before=profileTowerSnapshot(a,c);if(before.phase!=='fighting')break;const e=before.arena.enemies.filter(x=>x.life>0).sort((x,y)=>Math.hypot(x.x-before.arena.player.x,x.y-before.arena.player.y)-Math.hypot(y.x-before.arena.player.x,y.y-before.arena.player.y))[0];const action=i%3===0&&e?{kind:'step',command:{skillId:'g0',aim:{x:e.x===before.arena.player.x&&e.y===before.arena.player.y?e.x+1:e.x,y:e.y}}}:{kind:'step'};const t=tx(a,action,c),after=profileTowerSnapshot(t.save,c);if(!action.command&&after.phase==='fighting'&&t.receipts.some(r=>r.kind==='kill')&&after.arena.life===before.arena.life&&after.arena.shield===before.arena.shield){assert.ok(t.receipts.every(r=>r.kind==='kill'&&r.id.includes('/replay-1/')));const raw=JSON.parse(a.run);raw.state.extractionStartedTick=before.arena.tick-EXTRACTION_TICKS+1;const p=restoreProfile(JSON.stringify({...a,run:JSON.stringify(raw)}),c),store=new MemoryProfileStore(createProfileJournal(p,c),c);const r=commitProfileAction(store,p.revision,{kind:'step'},c);assert.equal(profileTowerSnapshot(r.save,c).phase,'preparation');assert.deepEqual(r.receipts,[...t.receipts,{kind:'retreat',id:'p1/1/retreat'}]);assert.equal(r.save.ledger.retiredKills,t.save.ledger.retiredKills+t.save.ledger.activeKillIds.length);assert.deepEqual(r.save.ledger.activeKillIds,[]);const replay=commitProfileAction(new MemoryProfileStore(store.read(),c),p.revision,{kind:'step'},c);assert.equal(replay.status,'already-committed');assert.deepEqual(replay.receipts,r.receipts);assert.equal(r.save.survival.frontier,1);assert.deepEqual(r.save.profile,cleared.profile);assert.equal(snap(r.save,c).replaySerial,0);const forged=JSON.parse(store.read());const kill=forged.last.receipts.find(x=>x.kind==='kill');kill.id=kill.id.replace('/replay-1/','/replay-0/');assert.throws(()=>readProfileJournal(JSON.stringify(forged),c));return;}a=t.save;}throw Error('no nonlethal partial kill on an idle tick');});
test('legacy v2 tower active extraction and journal acknowledgement remain usable with v3 replay fields',()=>{
  const {s,c}=fixture(1e6,1000);let a=clear(s,c).s;a=tx(a,{kind:'advance'},c).save;a=tx(a,{kind:'start'},c).save;
  for(let i=0;i<40;i++)a=tx(a,{kind:'step',movement:{x:1,y:0}},c).save;
  const store=new MemoryProfileStore(createProfileJournal(a,c),c),rev=a.revision;
  const started=commitProfileAction(store,rev,{kind:'begin-extraction'},c);
  const old=JSON.parse(store.read()),raw=JSON.parse(old.save.run);raw.schemaVersion=2;
  delete raw.state.ascentCleared;delete raw.state.replay;delete raw.state.replaySerial;old.save.run=JSON.stringify(raw);
  const legacy=JSON.stringify(old),reopened=new MemoryProfileStore(legacy,c),ack=commitProfileAction(reopened,rev,{kind:'begin-extraction'},c);
  assert.equal(ack.status,'already-committed');assert.deepEqual(snap(ack.save,c),snap(started.save,c));
  assert.equal(snap(ack.save,c).ascentCleared,1);assert.equal(snap(ack.save,c).replaySerial,0);assert.equal(ack.save.survival.frontier,1);
  const next=commitProfileAction(reopened,ack.save.revision,{kind:'step'},c);
  assert.deepEqual(snap(next.save,c),snap(tx(started.save,{kind:'step'},c).save,c));
  assert.equal(JSON.parse(next.save.run).schemaVersion,3);assert.equal(JSON.parse(legacy).save.run,old.save.run);
});
test('actual 20F terminal replay 19F and 20F cannot advance beyond tower and restart resets replay',()=>{
  const r=new TowerRun(42),b=strong();
  for(let f=1;f<=TOWER_FLOORS;f++){r.startFloor(b);const a=directClear(r);assert.equal(a.ascentCleared,f);assert.equal(a.ownedKills,generateTowerFloor(42,f).total);if(f<TOWER_FLOORS)r.advance();}
  assert.equal(r.snapshot().phase,'completed');assert.throws(()=>r.advance());
  r.backtrack(19);assert.equal(r.snapshot().ascentCleared,20);assert.throws(()=>r.backtrack(20));assert.throws(()=>r.advance());
  r.startFloor(b);const a=directClear(r);assert.equal(a.highestCleared,20);assert.equal(a.replay,true);
  assert.equal(a.ownedKills,generateTowerFloor(encounterSeed(42,1),19).total);
  r.advance();assert.equal(r.snapshot().floor,20);assert.equal(r.snapshot().replaySerial,2);
  r.startFloor(b);const end=directClear(r);assert.equal(end.phase,'completed');assert.equal(end.ascentCleared,20);assert.equal(end.ownedKills,generateTowerFloor(encounterSeed(42,2),20).total);
  const restored=TowerRun.restoreCheckpoint(r.exportCheckpoint(),b);assert.deepEqual(restored.snapshot(),end);assert.throws(()=>restored.advance());
  const next=restored.restart(42);assert.equal(next.floor,1);assert.equal(next.highestCleared,20);assert.equal(next.ascentCleared,0);assert.equal(next.replaySerial,0);assert.equal(next.replay,false);assert.throws(()=>restored.backtrack(19));
});
