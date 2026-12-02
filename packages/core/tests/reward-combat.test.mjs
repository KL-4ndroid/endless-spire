import test from 'node:test';
import assert from 'node:assert/strict';
import {createProfile,exportProfile,restoreProfile,profileTowerSnapshot,prepareProfileTransaction} from '../src/profile.ts';
import {createProfileJournal,MemoryProfileStore,commitProfileAction} from '../src/profile-transaction.ts';
import {createStarterTalentTree} from '../src/talent-content.ts';
import {starterEquipmentCatalog} from '../src/equipment.ts';
import {expandedGems,compileGemLinks} from '../src/gems.ts';
import {EXPERIENCE_RULE_VERSION,xpToNextLevel} from '../src/experience.ts';
import {planEquipmentDrops,survivalRarityPercent} from '../src/loot.ts';
import {instantiateEquipmentDropsWithLegendary,validateGeneratedEquipmentDrop} from '../src/equipment-drop.ts';
import {planAdditionalRewards,eligibleRewardGems} from '../src/additional-rewards.ts';
import {generateTowerFloor,encounterSeed} from '../src/tower.ts';
const cmp=(a,b)=>a<b?-1:a>b?1:0;
// Deliberately strong trusted test content, as in experience-lifecycle.test.mjs.
// No synthetic kill/clear facts, no simulated historical entitlement or final balance claims.
function fixture(summon=false){
  const definitions=expandedGems().map(d=>d.kind==='active'?{...d,minLevel:1,baseDamage:10000,manaCost:0,cooldownTicks:1,...(d.summon?{summon:{...d.summon,count:16,life:1e6,attackTicks:1}}:{})}:d);
  const c={version:'reward-combat-fixture-v1',tree:createStarterTalentTree(),catalog:starterEquipmentCatalog(),definitions,experienceRules:EXPERIENCE_RULE_VERSION,bagCapacity:4,base:{maxLife:1e6,maxMana:1e6,maxShield:0,armor:0,lifeRegen:0,manaRegen:0,moveSpeed:100,critChance:0,critMultiplier:1.5}};
  const assets={equipment:{items:[{id:'w',baseId:'storm-wand',itemLevel:1,rarity:'normal',affixes:[],graph:{itemId:'w',sockets:[{id:'s0',color:'white',gemId:'g0'}],links:[]}}],bag:[],equipped:{weapon:'w'}},gems:[{id:'g0',definitionId:summon?'summon-wisp':'piercing-shot',level:1,xp:0,quality:0}],resources:{gold:7}};
  return {c,s:createProfile('p1',42,assets,c)};
}
const tx=(s,a,c,mode='grid')=>prepareProfileTransaction(s,s.revision,a,c,mode);
const snap=(s,c)=>profileTowerSnapshot(s,c);
function command(s,c){const a=snap(s,c).arena,e=a.enemies.find(x=>x.life>0);return e?{kind:'step',command:{skillId:'g0',aim:{x:e.x===a.player.x&&e.y===a.player.y?e.x+1:e.x,y:e.y}}}:{kind:'step'};}
function unchanged(before,after){
  for(const k of ['equipment','gems','resources','masteryIds'])assert.deepEqual(after.profile[k],before.profile[k]);
}
function independentGold(f){
  if(f.kind==='first-clear')return 10*f.floor;
  const rank=f.enemyId.split('-')[1],d=f.preLevel-(2*f.floor-1),eff=d<=2?100:d<=5?85:d<=9?50:15;
  return Math.max(1,Math.floor((f.floor+2)*({normal:1,elite:3,boss:6}[rank])*eff/100));
}
function inspect(before,t,c){
  const f=t.settlementFacts,context=snap(before,c),level=before.profile.level,survival=before.survival;
  assert.deepEqual(f.map(x=>({id:x.receiptId,kind:x.kind})),t.receipts.filter(x=>x.kind==='kill'||x.kind==='first-clear'));
  assert.ok(f.every(x=>x.preLevel===level&&x.preCycle===survival.cycle&&x.preFrontier===survival.frontier&&x.floor===context.floor&&x.replay===context.replay&&x.encounterSerial===(context.replay?context.replaySerial:0)&&x.encounterSeed===encounterSeed(context.runSeed,x.encounterSerial)));
  const rewards=planAdditionalRewards(level,survival,f),plans=planEquipmentDrops(level,survival,f),items=instantiateEquipmentDropsWithLegendary(before.profileId,plans,c.catalog,before.profile.equipment.items.map(i=>i.id));
  unchanged(before,t.save);
  assert.equal(new Set(rewards.map(x=>x.id)).size,rewards.length);
  assert.equal(items.length,plans.length);
  for(const fact of f){
    const a=rewards.filter(x=>x.receiptId===fact.receiptId);
    assert.equal(a.find(x=>x.resource==='gold').amount,independentGold(fact));
    if(fact.kind==='first-clear')assert.equal(plans.filter(x=>x.receiptId===fact.receiptId).length,0);
    if(fact.kind==='kill'&&fact.enemyId.includes('-boss-')){
      assert.equal(a.filter(x=>x.kind==='gem').length,1);assert.equal(a.find(x=>x.resource==='craft-shard').amount,2);
      assert.ok(plans.filter(x=>x.receiptId===fact.receiptId).length>=2);
    }
    for(const x of a.filter(x=>x.kind==='gem')){
      assert.ok(eligibleRewardGems(fact.floor).some(d=>d.id===x.gem.definitionId));
      assert.deepEqual([x.gem.level,x.gem.xp,x.gem.quality],[1,0,0]);
      compileGemLinks(c.definitions,[x.gem],[],level);
    }
  }
  for(const p of plans)assert.ok(f.some(x=>x.kind==='kill'&&x.receiptId===p.receiptId));
  return {rewards,plans,items};
}
function clear(s,c){
  let a=tx(s,{kind:'start'},c).save;
  const facts=[],rewards=[],items=[],ids=new Set(),gemIds=new Set(),itemIds=new Set();
  let threshold=null;
  for(let i=0;i<1800;i++){
    if(snap(a,c).phase!=='fighting'){
      assert.ok(['floor-cleared','completed'].includes(snap(a,c).phase));
      const f=snap(a,c).floor,serial=snap(a,c).replay?snap(a,c).replaySerial:0;
      const expected=generateTowerFloor(encounterSeed(snap(a,c).runSeed,serial),f).plan.waves.flatMap(w=>w.enemies).map(e=>e.id).sort();
      assert.deepEqual(facts.filter(x=>x.kind==='kill').map(x=>x.enemyId).sort(),expected);
      return {s:a,facts,rewards,items,threshold};
    }
    const t=tx(a,command(a,c),c);
    if(t.settlementFacts.length){
      const result=inspect(a,t,c);
      facts.push(...t.settlementFacts);rewards.push(...result.rewards);items.push(...result.items);
      for(const x of result.rewards){assert.ok(!ids.has(x.id));ids.add(x.id);if(x.kind==='gem'){assert.ok(!gemIds.has(x.gem.id));gemIds.add(x.gem.id);}}
      for(const x of result.items){assert.ok(!itemIds.has(x.item.id));itemIds.add(x.item.id);}
      if(survivalRarityPercent(a.survival)!==survivalRarityPercent(t.save.survival))threshold={before:a,t,result};
    }else unchanged(a,t.save);
    a=t.save;
  }
  throw Error('clear timeout');
}
function firstKill(s,c,predicate=()=>true){
  let a=tx(s,{kind:'start'},c).save;
  for(let i=0;i<1000&&snap(a,c).phase==='fighting';i++){
    const action=command(a,c),t=tx(a,action,c);
    if(t.settlementFacts.some(f=>f.kind==='kill'&&predicate(f)))return {a,action,t,result:inspect(a,t,c)};
    a=t.save;
  }
  throw Error('owned kill not reached');
}
let first;
function floorOne(){if(!first){const {s,c}=fixture();first={s,c,...{cleared:clear(s,c)}};}return first;}
test('actual player clears 1F; every kill plans rewards and first clear provides fixed gem without ownership',()=>{
  const {s,c,cleared:r}=floorOne();
  assert.equal(r.facts.filter(x=>x.kind==='kill').length,20);
  assert.ok(r.facts.filter(x=>x.kind==='kill').every(x=>x.sourceId==='player'));
  assert.equal(r.facts.filter(x=>x.kind==='first-clear').length,1);
  const milestone=r.rewards.filter(x=>x.receiptId==='p1/first-clear/1');
  assert.equal(milestone.find(x=>x.resource==='gold').amount,10);
  assert.equal(milestone.find(x=>x.kind==='gem').gem.definitionId,'storm-bolt');
  assert.equal(r.s.profile.highestCleared,1);assert.deepEqual(r.s.ledger.firstClearIds,['p1/first-clear/1']);
  assert.ok(r.items.length>0);unchanged(s,r.s);
});
test('actual owned summon kill has valid scoped plans and unchanged assets',()=>{
  const {s,c}=fixture(true),p=firstKill(s,c,f=>f.sourceId.startsWith('minion:'));
  const f=p.t.settlementFacts.find(f=>f.sourceId?.startsWith('minion:'));
  assert.ok(p.result.rewards.some(x=>x.receiptId===f.receiptId&&x.resource==='gold'));
  assert.ok(p.t.save.ledger.activeKillIds.includes(f.receiptId));unchanged(s,p.t.save);
  assert.deepEqual(planAdditionalRewards(p.a.profile.level,p.a.survival,p.t.settlementFacts),p.result.rewards);
});
test('real kill crossing level-efficiency boundary uses pre-tick level rather than post-level',()=>{
  const {s,c}=fixture(),raw=JSON.parse(exportProfile(s,c));
  raw.profile.level=3;raw.profile.earnedTalentPoints=2;raw.profile.xp=xpToNextLevel(3)-1;
  const p=firstKill(restoreProfile(JSON.stringify(raw),c),c);
  assert.equal(p.a.profile.level,3);assert.equal(p.t.save.profile.level,4);
  assert.ok(p.result.rewards.filter(x=>x.resource==='gold').every(x=>x.amount===3));
  assert.throws(()=>planAdditionalRewards(p.t.save.profile.level,p.a.survival,p.t.settlementFacts),/pre-reward context/);
  unchanged(s,p.t.save);
});
test('real 1–10F climb, elite and boss rewards, pre-clear momentum boundary and no retroactive bonus',()=>{
  const {c,cleared}=floorOne();let a=cleared.s,totalKills=20,totalRewards=cleared.rewards.length,totalItems=cleared.items.length;
  const ids=new Set(cleared.rewards.map(x=>x.id));
  for(let floor=2;floor<=10;floor++){
    const r=clear(tx(a,{kind:'advance'},c).save,c);
    assert.equal(r.s.profile.highestCleared,floor);
    assert.equal(r.facts.filter(x=>x.kind==='first-clear').length,1);
    assert.ok(r.facts.every(x=>x.preFrontier===floor-1));
    for(const x of r.rewards){assert.ok(!ids.has(x.id));ids.add(x.id);}
    if(floor===5)assert.ok(r.facts.some(x=>x.enemyId?.includes('-elite-')));
    if(floor===10){
      assert.ok(r.facts.some(x=>x.enemyId?.includes('-boss-')));
      const p=r.threshold;assert.ok(p);assert.equal(p.before.survival.frontier,9);assert.equal(p.t.save.survival.frontier,10);
      assert.equal(survivalRarityPercent(p.before.survival),0);assert.equal(survivalRarityPercent(p.t.save.survival),5);
      assert.throws(()=>planEquipmentDrops(p.before.profile.level,p.t.save.survival,p.t.settlementFacts),/pre-reward context/);
      assert.throws(()=>planAdditionalRewards(p.before.profile.level,p.t.save.survival,p.t.settlementFacts),/pre-reward context/);
      const milestone=p.result.rewards.filter(x=>x.receiptId==='p1/first-clear/10');
      assert.equal(milestone.find(x=>x.resource==='gold').amount,100);assert.equal(milestone.find(x=>x.resource==='craft-shard').amount,2);
      assert.equal(milestone.find(x=>x.kind==='gem').gem.definitionId,'chain');
    }
    totalKills+=r.facts.filter(x=>x.kind==='kill').length;totalRewards+=r.rewards.length;totalItems+=r.items.length;a=r.s;
  }
  assert.equal(a.ledger.firstClearIds.length,10);
  console.log('actual reward combat coverage',JSON.stringify({floors:10,kills:totalKills,rewards:totalRewards,items:totalItems}));
});
test('actual replay and voluntary retreat produce fresh kill IDs but never duplicate first clear',()=>{
  const {c,cleared}=floorOne(),a=clear(tx(cleared.s,{kind:'backtrack',floor:1},c).save,c);
  const b=clear(tx(a.s,{kind:'retreat'},c).save,c);
  for(const r of [a,b]){assert.ok(r.facts.every(x=>x.kind==='kill'));assert.equal(r.s.ledger.firstClearIds.length,1);assert.equal(r.s.survival.frontier,1);}
  assert.ok(a.facts.every(x=>x.receiptId.includes('/replay-1/')));assert.ok(b.facts.every(x=>x.receiptId.startsWith('p1/2/1/')));
  for(const key of ['rewards','items']){
    const all=[...cleared[key],...a[key],...b[key]],ids=all.map(x=>x.id??x.dropId);assert.equal(new Set(ids).size,ids.length);
  }
  const gems=[...cleared.rewards,...a.rewards,...b.rewards].filter(x=>x.kind==='gem').map(x=>x.gem.id);assert.equal(new Set(gems).size,gems.length);
});
test('real pre-kill checkpoint reload grid/scan produces exact facts and detached loot',()=>{
  const {s,c}=fixture(),p=firstKill(s,c),restored=restoreProfile(exportProfile(p.a,c),c,'scan');
  const t=tx(restored,p.action,c,'scan');assert.deepEqual(t,p.t);
  assert.deepEqual(inspect(restored,t,c),p.result);
  if(p.result.items.length){const x=p.result.items[0],plan=p.result.plans.find(y=>y.id===x.dropId);assert.deepEqual(validateGeneratedEquipmentDrop('p1',plan,c.catalog,x),x);}
});
test('real kill CAS retry exposes historical receipts not settlement facts, no payout on acknowledgement',()=>{
  const {s,c}=fixture(),p=firstKill(s,c),store=new MemoryProfileStore(createProfileJournal(p.a,c),c),old=store.read();
  const fault=after=>({read:()=>store.read(),compareAndSwap:(x,y)=>{if(after)assert.ok(store.compareAndSwap(x,y));throw Error('fault');}});
  assert.throws(()=>commitProfileAction(fault(false),p.a.revision,p.action,c),/fault/);assert.equal(store.read(),old);
  assert.throws(()=>commitProfileAction(fault(true),p.a.revision,p.action,c),/fault/);
  const bytes=store.read(),ack=commitProfileAction(new MemoryProfileStore(bytes,c),p.a.revision,p.action,c);
  assert.equal(ack.status,'already-committed');assert.deepEqual(ack.receipts,p.t.receipts);assert.deepEqual(ack.save,p.t.save);
  assert.equal(Object.hasOwn(ack,'settlementFacts'),false);assert.throws(()=>planAdditionalRewards(p.a.profile.level,p.a.survival,ack.receipts));
  unchanged(p.a,ack.save);assert.equal(store.read(),bytes);
});
test('historical profile restore and safe non-combat actions never produce new reward facts',()=>{
  const {c,cleared}=floorOne(),a=restoreProfile(exportProfile(cleared.s,c),c);
  assert.deepEqual(a.ledger.firstClearIds,['p1/first-clear/1']);
  const t=tx(a,{kind:'advance'},c);assert.deepEqual(t.settlementFacts,[]);
  assert.deepEqual(inspect(a,t,c),{rewards:[],plans:[],items:[]});
  const start=tx(t.save,{kind:'start'},c);assert.deepEqual(start.settlementFacts,[]);
  assert.deepEqual(inspect(t.save,start,c),{rewards:[],plans:[],items:[]});
});
