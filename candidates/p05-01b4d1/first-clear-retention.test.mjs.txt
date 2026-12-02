import test from 'node:test';
import assert from 'node:assert/strict';
import {createProfile,exportProfile,restoreProfile,profileTowerSnapshot,prepareProfileTransaction} from '../src/profile.ts';
import {createStarterTalentTree} from '../src/talent-content.ts';
import {starterEquipmentCatalog} from '../src/equipment.ts';
import {expandedGems} from '../src/gems.ts';
import {EXPERIENCE_RULE_VERSION} from '../src/experience.ts';
import {initializeEncounterRewards,validateEncounterRewards,prepareEncounterRewardTransaction} from '../src/encounter-rewards.ts';
import {planAdditionalRewards} from '../src/additional-rewards.ts';
import {planEquipmentDrops} from '../src/loot.ts';
import {instantiateEquipmentDropsWithLegendary} from '../src/equipment-drop.ts';
import {FIRST_CLEAR_RETENTION_VERSION,initializeFirstClearRetention,validateFirstClearRetention,planFirstClearRetirement} from '../src/first-clear-retention.ts';
function fixture(summon=false,life=1e6){
  const definitions=expandedGems().map(d=>d.kind==='active'?{...d,minLevel:1,baseDamage:10000,manaCost:0,cooldownTicks:1,...(d.summon?{summon:{...d.summon,count:16,life:1e6,attackTicks:1}}:{})}:d);
  const c={version:'reward-combat-fixture-v1',tree:createStarterTalentTree(),catalog:starterEquipmentCatalog(),definitions,experienceRules:EXPERIENCE_RULE_VERSION,bagCapacity:4,base:{maxLife:life,maxMana:1e6,maxShield:0,armor:0,lifeRegen:0,manaRegen:0,moveSpeed:100,critChance:0,critMultiplier:1.5}};
  const assets={equipment:{items:[{id:'w',baseId:'storm-wand',itemLevel:1,rarity:'normal',affixes:[],graph:{itemId:'w',sockets:[{id:'s0',color:'white',gemId:'g0'}],links:[]}}],bag:[],equipped:{weapon:'w'}},gems:[{id:'g0',definitionId:summon?'summon-wisp':'piercing-shot',level:1,xp:0,quality:0}],resources:{gold:7}};
  return {c,s:createProfile('p1',42,assets,c)};
}
const snap=(s,c)=>profileTowerSnapshot(s,c);
const plain=(s,a,c)=>prepareProfileTransaction(s,s.revision,a,c);
const act=(s,p,a,c,mode='grid')=>prepareEncounterRewardTransaction(s,p,s.revision,a,c,mode);
function command(s,c){const a=snap(s,c).arena,e=a.enemies.find(x=>x.life>0);return e?{kind:'step',command:{skillId:'g0',aim:{x:e.x===a.player.x&&e.y===a.player.y?e.x+1:e.x,y:e.y}}}:{kind:'step'};}
const init=(s,c)=>initializeEncounterRewards(s,c);
const copy=x=>JSON.parse(JSON.stringify(x));
const keys=p=>p.pending.entries.map(e=>e.fact.receiptId);
const assets=s=>({equipment:s.profile.equipment,gems:s.profile.gems,resources:s.profile.resources,masteryIds:s.profile.masteryIds});
function firstKill(s,c){
  let t=act(s,init(s,c),{kind:'start'},c);
  for(let i=0;i<1000&&snap(t.save,c).phase==='fighting';i++){
    const before=t.save,prior=t.rewards,action=command(before,c),next=act(before,prior,action,c);
    if(next.settlementFacts.some(f=>f.kind==='kill'))return {before,prior,action,next};
    t=next;
  }throw Error('no owned kill');
}
function clear(s,c,p=init(s,c)){
  let t=snap(s,c).phase==='preparation'?act(s,p,{kind:'start'},c):{save:s,rewards:p};
  let kills=0;
  for(let i=0;i<1500;i++){
    if(snap(t.save,c).phase!=='fighting'){
      assert.ok(['floor-cleared','completed'].includes(snap(t.save,c).phase));
      return {...t,kills};
    }
    const before=t.save,prior=t.rewards,action=command(before,c),next=act(before,prior,action,c);
    const ordinary=plain(before,action,c);
    const {rewards,...candidate}=next;assert.deepEqual(candidate,ordinary);
    assert.deepEqual(assets(next.save),assets(before));
    const fresh=next.settlementFacts.map(f=>f.receiptId).sort();
    assert.deepEqual(keys(rewards).filter(id=>!keys(prior).includes(id)),fresh);
    const entries=rewards.pending.entries.filter(e=>fresh.includes(e.fact.receiptId));
    const plans=planEquipmentDrops(before.profile.level,before.survival,next.settlementFacts);
    assert.deepEqual(entries.flatMap(e=>e.equipment).sort((a,b)=>a.dropId.localeCompare(b.dropId)),instantiateEquipmentDropsWithLegendary(before.profileId,plans,c.catalog,before.profile.equipment.items.map(i=>i.id)).sort((a,b)=>a.dropId.localeCompare(b.dropId)));
    assert.deepEqual(entries.flatMap(e=>e.additional).sort((a,b)=>a.id.localeCompare(b.id)),planAdditionalRewards(before.profile.level,before.survival,next.settlementFacts).sort((a,b)=>a.id.localeCompare(b.id)));
    kills+=next.settlementFacts.filter(f=>f.kind==='kill').length;t=next;
  }throw Error('clear timeout');
}

const active=r=>r.pending.entries.filter(e=>e.fact.kind==='first-clear');
const retain=(a,t,c)=>planFirstClearRetirement(a,t.save,t.rewards,c);
const valid=(a,s,r,c)=>validateFirstClearRetention(a,s,r?active(r):[],c);
let cached;
function one(){if(!cached){const {s,c}=fixture(),t=clear(s,c);cached={s,c,t};}return cached;}
test('empty activation and legacy first clears never create new entitlements',()=>{
  const {s,c,t}=one(),a=initializeFirstClearRetention(s,init(s,c),c);
  assert.equal(a.schemaVersion,FIRST_CLEAR_RETENTION_VERSION);assert.equal(a.legacyThroughFloor,0);assert.deepEqual(a.entries,[]);
  const old=initializeEncounterRewards(t.save,c),b=initializeFirstClearRetention(t.save,old,c);
  assert.equal(b.legacyThroughFloor,1);assert.deepEqual(b.entries,[]);assert.deepEqual(valid(b,t.save,old,c),b);
});
test('actual first-clear remains active until exclusive retirement; no ownership change',()=>{
  const {s,c,t}=one(),a=initializeFirstClearRetention(s,init(s,c),c),before=JSON.stringify({a,t});
  assert.deepEqual(valid(a,t.save,t.rewards,c),a);
  const b=retain(a,t,c);assert.deepEqual(b.entries,active(t.rewards));assert.equal(b.legacyThroughFloor,0);
  assert.throws(()=>valid(b,t.save,t.rewards,c),/coverage/);assert.throws(()=>retain(b,t,c),/coverage/);
  assert.deepEqual(assets(t.save),assets(s));assert.equal(JSON.stringify({a,t}),before);
});
let second;
function two(){if(!second){const {c,t}=one(),next=plain(t.save,{kind:'advance'},c).save;second={next,two:clear(next,c)};}return second;}
test('V4 staged migration preserves current milestone and excludes older history only',()=>{
  const {c}=one(),{two:t}=two(),a=initializeFirstClearRetention(t.save,t.rewards,c);
  assert.equal(a.legacyThroughFloor,1);assert.deepEqual(a.entries,[]);assert.deepEqual(retain(a,t,c).entries.map(e=>e.fact.floor),[2]);
});
test('actual advance and second clear preserve 1F entitlement without regeneration',()=>{
  const {s,c,t}=one(),a=retain(initializeFirstClearRetention(s,init(s,c),c),t,c),{next,two:second}=two();
  assert.deepEqual(valid(a,next,init(next,c),c),a);assert.deepEqual(valid(a,second.save,second.rewards,c),a);
  const b=retain(a,second,c);assert.deepEqual(b.entries.map(e=>e.fact.floor),[1,2]);assert.deepEqual(b.entries[0],a.entries[0]);assert.deepEqual(assets(second.save),assets(s));
  console.log('first clear retention coverage',JSON.stringify({floors:2,archived:b.entries.length,additional:b.entries.flatMap(e=>e.additional).length}));
});
test('actual backtrack and safe retreat preserve archived milestone, no replay duplication',()=>{
  const {s,c,t}=one(),a=retain(initializeFirstClearRetention(s,init(s,c),c),t,c);
  const replay=plain(t.save,{kind:'backtrack',floor:1},c).save,rr=clear(replay,c);
  assert.deepEqual(active(rr.rewards),[]);assert.deepEqual(retain(a,rr,c),a);
  const retreat=plain(rr.save,{kind:'retreat'},c).save,again=clear(retreat,c);
  assert.deepEqual(active(again.rewards),[]);assert.deepEqual(valid(a,again.save,again.rewards,c),a);
});
test('actual later death and restart preserve historical cycle entitlement without payout',()=>{
  const {s,c,t}=one(),a=retain(initializeFirstClearRetention(s,init(s,c),c),t,c);
  const retreat=plain(t.save,{kind:'retreat'},c).save,weak={...c,base:{...c.base,maxLife:1}};
  let p=plain(retreat,{kind:'start'},weak).save;
  for(let i=0;i<2000&&snap(p,weak).phase==='fighting';i++)p=plain(p,{kind:'step'},weak).save;
  assert.equal(snap(p,weak).phase,'defeated');assert.equal(p.survival.cycle,2);assert.equal(p.survival.frontier,0);
  assert.deepEqual(valid(a,p,null,weak),a);
  const next=plain(p,{kind:'restart',seed:99},weak).save;assert.deepEqual(valid(a,next,init(next,weak),weak),a);assert.deepEqual(assets(next),assets(s));
});
test('serialization detaches and rejects missing/duplicate/forged archived bundles',()=>{
  const {s,c,t}=one(),a=retain(initializeFirstClearRetention(s,init(s,c),c),t,c),next=plain(t.save,{kind:'advance'},c).save;
  const bytes=JSON.stringify(a),round=valid(JSON.parse(bytes),next,null,c);assert.deepEqual(round,a);
  round.entries[0].additional[0].id='bad';assert.equal(JSON.stringify(a),bytes);
  for(const alter of [x=>x.entries.pop(),x=>x.entries.push(x.entries[0]),x=>x.entries[0].additional.pop(),x=>x.entries[0].fact.replay=true,x=>x.entries[0].fact.preCycle=99,x=>x.entries[0].fact.preFrontier=1,x=>x.entries[0].fact.runNumber=99,x=>x.profileId='other',x=>x.schemaVersion=2,x=>x.rulesVersion='bad',x=>x.extra=true]){
    const x=copy(a);alter(x);assert.throws(()=>valid(x,next,null,c));
  }
});
test('archive rejects wrong scope and already owned milestone gem collision',()=>{
  const {s,c,t}=one(),a=retain(initializeFirstClearRetention(s,init(s,c),c),t,c),next=plain(t.save,{kind:'advance'},c).save;
  const raw=JSON.parse(exportProfile(next,c));raw.profile.gems.push(a.entries[0].additional.find(x=>x.kind==='gem').gem);
  const owned=restoreProfile(JSON.stringify(raw),c);assert.throws(()=>valid(a,owned,null,c),/collision/);
  const wrong=copy(a);wrong.entries[0].fact.runSeed=1;assert.throws(()=>valid(wrong,next,null,c),/seed/);
});
