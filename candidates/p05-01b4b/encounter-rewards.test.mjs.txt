import test from 'node:test';
import assert from 'node:assert/strict';
import {createProfile,exportProfile,restoreProfile,profileTowerSnapshot,prepareProfileTransaction} from '../src/profile.ts';
import {createStarterTalentTree} from '../src/talent-content.ts';
import {starterEquipmentCatalog} from '../src/equipment.ts';
import {expandedGems} from '../src/gems.ts';
import {EXPERIENCE_RULE_VERSION,xpToNextLevel} from '../src/experience.ts';
import {initializeEncounterRewards,validateEncounterRewards,prepareEncounterRewardTransaction} from '../src/encounter-rewards.ts';
import {planAdditionalRewards} from '../src/additional-rewards.ts';
import {planEquipmentDrops} from '../src/loot.ts';
import {instantiateEquipmentDropsWithLegendary} from '../src/equipment-drop.ts';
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
test('explicit activation and start are empty, revision-bound, no history grant',()=>{
  const {s,c}=fixture(),p=init(s,c);
  assert.equal(p.revision,s.revision);assert.equal(p.activatedAtRevision,s.revision);assert.deepEqual(p.excludedReceiptIds,[]);assert.deepEqual(keys(p),[]);
  const t=act(s,p,{kind:'start'},c);
  assert.equal(t.rewards.revision,t.save.revision);assert.equal(t.rewards.activatedAtRevision,s.revision);assert.deepEqual(keys(t.rewards),[]);
  assert.deepEqual(validateEncounterRewards(t.rewards,t.save,c),t.rewards);assert.deepEqual(assets(t.save),assets(s));
});
let first;
function floorOne(){if(!first){const {s,c}=fixture();first={s,c,t:clear(s,c)};}return first;}
test('actual 1F player clear creates exact 20 kill bundles and one first-clear bundle',()=>{
  const {s,c,t}=floorOne();
  assert.equal(t.kills,20);assert.equal(keys(t.rewards).length,21);
  assert.deepEqual(keys(t.rewards),[...t.save.ledger.activeKillIds,...t.save.ledger.firstClearIds].sort());
  const e=t.rewards.pending.entries.find(e=>e.fact.kind==='first-clear');
  assert.equal(e.additional.find(a=>a.kind==='gem').gem.definitionId,'storm-bolt');
  assert.equal(e.additional.find(a=>a.resource==='gold').amount,10);
  assert.deepEqual(assets(t.save),assets(s));assert.equal(t.save.profile.highestCleared,1);
  console.log('encounter reward transaction coverage',JSON.stringify({kills:t.kills,bundles:keys(t.rewards).length,items:t.rewards.pending.entries.flatMap(e=>e.equipment).length,additional:t.rewards.pending.entries.flatMap(e=>e.additional).length}));
});
test('actual summon-owned kill enters same candidate, no asset mutation',()=>{
  const {s,c}=fixture(true),p=firstKill(s,c);
  const f=p.next.settlementFacts.find(x=>x.sourceId?.startsWith('minion:'));assert.ok(f);
  assert.ok(p.next.rewards.pending.entries.some(e=>e.fact.receiptId===f.receiptId));
  assert.deepEqual(assets(p.next.save),assets(s));
});
test('whole-bundle removal, duplicate and overlap fail validation',()=>{
  const {c,t}=floorOne(),p=t.rewards;
  const x=copy(p);x.pending.entries.pop();assert.throws(()=>validateEncounterRewards(x,t.save,c),/coverage/);
  const y=copy(p);y.pending.entries.push(y.pending.entries[0]);assert.throws(()=>validateEncounterRewards(y,t.save,c));
  const z=copy(p);z.excludedReceiptIds=[keys(p)[0]];assert.throws(()=>validateEncounterRewards(z,t.save,c),/coverage/);
  const b=copy(p);b.activatedAtRevision=b.revision;assert.throws(()=>validateEncounterRewards(b,t.save,c),/activation/);
});
test('real partial legacy encounter activation excludes only old receipts, never backfills',()=>{
  const {s,c}=fixture(),p=firstKill(s,c),legacy=p.next.save,initial=init(legacy,c);
  assert.deepEqual(initial.excludedReceiptIds,legacy.ledger.activeKillIds);assert.deepEqual(keys(initial),[]);
  const t=clear(legacy,c,initial);
  assert.equal(t.kills,20-legacy.ledger.activeKillIds.length);
  assert.deepEqual(keys(t.rewards),[...t.save.ledger.activeKillIds.filter(id=>!initial.excludedReceiptIds.includes(id)),...t.save.ledger.firstClearIds].sort());
  assert.deepEqual(t.rewards.excludedReceiptIds,initial.excludedReceiptIds);
});
test('already-cleared history is excluded on ordinary reclimb; replay gets fresh IDs only',()=>{
  const {c,t}=floorOne();
  const replay=plain(t.save,{kind:'backtrack',floor:1},c).save,rr=clear(replay,c);
  assert.equal(keys(rr.rewards).length,20);assert.ok(keys(rr.rewards).every(id=>id.includes('/replay-1/')));
  const retreat=plain(t.save,{kind:'retreat'},c).save,initial=init(retreat,c);
  assert.deepEqual(initial.excludedReceiptIds,['p1/first-clear/1']);const r=clear(retreat,c,initial);
  assert.equal(keys(r.rewards).length,20);assert.ok(keys(r.rewards).every(id=>id.startsWith('p1/2/1/')));
  assert.deepEqual(r.rewards.excludedReceiptIds,['p1/first-clear/1']);
});
test('actual leveling kill uses committed pre-level and unchanged candidate facts',()=>{
  const {s,c}=fixture(),raw=JSON.parse(exportProfile(s,c));raw.profile.level=3;raw.profile.earnedTalentPoints=2;raw.profile.xp=xpToNextLevel(3)-1;
  const p=firstKill(restoreProfile(JSON.stringify(raw),c),c);
  assert.equal(p.before.profile.level,3);assert.equal(p.next.save.profile.level,4);
  for(const e of p.next.rewards.pending.entries){assert.equal(e.fact.preLevel,3);assert.equal(e.additional.find(a=>a.resource==='gold').amount,3);}
});
test('same candidate on grid/scan restore, stale revisions and detached output',()=>{
  const {s,c}=fixture(),p=firstKill(s,c),before=JSON.stringify({save:p.before,rewards:p.prior});
  const restored=restoreProfile(exportProfile(p.before,c),c,'scan'),rewards=validateEncounterRewards(copy(p.prior),restored,c,'scan');
  assert.deepEqual(act(restored,rewards,p.action,c,'scan'),p.next);
  assert.throws(()=>prepareEncounterRewardTransaction(p.before,p.prior,p.before.revision-1,p.action,c),/stale/);
  assert.throws(()=>act(p.next.save,p.prior,{kind:'step'},c),/revision/);
  const other=act(p.before,p.prior,p.action,c);other.rewards.pending.entries[0].additional[0].id='changed';
  assert.equal(JSON.stringify({save:p.before,rewards:p.prior}),before);assert.deepEqual(act(p.before,p.prior,p.action,c),p.next);
});
test('terminal and scope-changing actions fail closed in staged path, original path still usable',()=>{
  const {c,t}=floorOne(),old=JSON.stringify(t);
  for(const action of [{kind:'advance'},{kind:'retreat'},{kind:'backtrack',floor:1}])assert.throws(()=>act(t.save,t.rewards,action,c),/not integrated/);
  assert.equal(JSON.stringify(t),old);assert.equal(snap(plain(t.save,{kind:'advance'},c).save,c).floor,2);
  const {s,c:weak}=fixture(false,1);let a=act(s,init(s,weak),{kind:'start'},weak);
  for(let i=0;i<1500;i++){
    const action={kind:'step'},direct=plain(a.save,action,weak);
    if(snap(direct.save,weak).phase==='defeated'){
      const before=JSON.stringify(a);assert.throws(()=>act(a.save,a.rewards,action,weak),/terminal lifecycle/);assert.equal(JSON.stringify(a),before);return;
    }a=act(a.save,a.rewards,action,weak);
  }throw Error('death fixture not reached');
});
