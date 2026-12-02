import test from 'node:test';
import assert from 'node:assert/strict';
import {createProfile,exportProfile,restoreProfile,profileTowerSnapshot,prepareProfileTransaction} from '../src/profile.ts';
import {createStarterTalentTree} from '../src/talent-content.ts';
import {starterEquipmentCatalog} from '../src/equipment.ts';
import {expandedGems} from '../src/gems.ts';
import {EXPERIENCE_RULE_VERSION} from '../src/experience.ts';
import {createProfileJournal,readProfileJournal,MemoryProfileStore,commitProfileAction,REWARD_JOURNAL_SCHEMA_VERSION,MemoryRewardJournalStore,activateRewardJournal,readRewardJournal,commitRewardProfileAction} from '../src/profile-transaction.ts';
import {prepareEncounterRewardTransaction} from '../src/encounter-rewards.ts';
function fixture(summon=false,life=1e6){
  const definitions=expandedGems().map(d=>d.kind==='active'?{...d,minLevel:1,baseDamage:10000,manaCost:0,cooldownTicks:1,...(d.summon?{summon:{...d.summon,count:16,life:1e6,attackTicks:1}}:{})}:d);
  const c={version:'reward-combat-fixture-v1',tree:createStarterTalentTree(),catalog:starterEquipmentCatalog(),definitions,experienceRules:EXPERIENCE_RULE_VERSION,bagCapacity:4,base:{maxLife:life,maxMana:1e6,maxShield:0,armor:0,lifeRegen:0,manaRegen:0,moveSpeed:100,critChance:0,critMultiplier:1.5}};
  const assets={equipment:{items:[{id:'w',baseId:'storm-wand',itemLevel:1,rarity:'normal',affixes:[],graph:{itemId:'w',sockets:[{id:'s0',color:'white',gemId:'g0'}],links:[]}}],bag:[],equipped:{weapon:'w'}},gems:[{id:'g0',definitionId:summon?'summon-wisp':'piercing-shot',level:1,xp:0,quality:0}],resources:{gold:7}};
  return {c,s:createProfile('p1',42,assets,c)};
}
const snap=(s,c)=>profileTowerSnapshot(s,c);
const plain=(s,a,c)=>prepareProfileTransaction(s,s.revision,a,c);
function command(s,c){const a=snap(s,c).arena,e=a.enemies.find(x=>x.life>0);return e?{kind:'step',command:{skillId:'g0',aim:{x:e.x===a.player.x&&e.y===a.player.y?e.x+1:e.x,y:e.y}}}:{kind:'step'};}

const open=(store,c)=>readRewardJournal(store.read(),c);
const commit=(store,c,a)=>commitRewardProfileAction(store,open(store,c).save.revision,a,c);
const copy=x=>JSON.parse(JSON.stringify(x));
const fault=(store,after)=>({read:()=>store.read(),compareAndSwap:(a,b)=>{if(after)assert.ok(store.compareAndSwap(a,b));throw Error('simulated fault');}});
function enabled(s,c){
  const store=new MemoryRewardJournalStore(createProfileJournal(s,c),c);
  assert.equal(activateRewardJournal(store,s.revision,c).status,'activated');return store;
}
function beforeKill(s,c){
  const store=enabled(s,c);commit(store,c,{kind:'start'});
  for(let i=0;i<1000;i++){
    const j=open(store,c),action=command(j.save,c),candidate=prepareEncounterRewardTransaction(j.save,j.rewards,j.save.revision,action,c);
    if(candidate.settlementFacts.some(f=>f.kind==='kill'))return {bytes:store.read(),j,action,candidate};
    commit(store,c,action);
  }throw Error('no kill');
}
let cached;
function fixtureKill(){if(!cached){const {s,c}=fixture();cached={c,s,...beforeKill(s,c)};}return cached;}
const reOpen=(bytes,c)=>new MemoryRewardJournalStore(bytes,c);
test('explicit V3 to V4 activation preserves profile and rejects legacy reader/writer without dropping data',()=>{
  const {s,c}=fixture(),store=enabled(s,c),j=open(store,c);
  assert.equal(j.schemaVersion,REWARD_JOURNAL_SCHEMA_VERSION);assert.equal(j.save.schemaVersion,3);assert.deepEqual(j.save,s);
  assert.deepEqual(j.rewards.pending.entries,[]);assert.equal(j.last,null);const bytes=store.read();
  assert.throws(()=>readProfileJournal(bytes,c));assert.throws(()=>commitProfileAction(store,0,{kind:'start'},c));
  assert.equal(store.read(),bytes);assert.equal(activateRewardJournal(store,0,c).status,'already-enabled');assert.equal(store.read(),bytes);
});
test('V1 and V2 journal migration through existing validators preserves legal data and old acknowledgement',()=>{
  const {s,c}=fixture(),legacyContent={...c};delete legacyContent.experienceRules;
  const legacy=restoreProfile(JSON.stringify({...s,schemaVersion:2,experienceVersion:undefined,encounterGrowth:undefined}),legacyContent);
  for(const version of [1,2]){
    const start=JSON.parse(createProfileJournal(legacy,legacyContent));start.schemaVersion=version;start.save.schemaVersion=version;
    const bytes=JSON.stringify(start),store=reOpen(bytes,c),expected=readProfileJournal(bytes,c);
    const result=activateRewardJournal(store,expected.revision,c);
    assert.deepEqual(result.journal.save,expected);assert.deepEqual(result.journal.rewards.pending.entries,[]);
  }
  const legacyStore=new MemoryProfileStore(createProfileJournal(legacy,legacyContent),legacyContent);
  const r=commitProfileAction(legacyStore,0,{kind:'start'},legacyContent);
  const store=reOpen(legacyStore.read(),c),a=activateRewardJournal(store,1,c),bytes=store.read();
  assert.equal(a.journal.last.revision,1);assert.deepEqual(a.journal.last.receipts,r.receipts);
  const ack=commitRewardProfileAction(store,0,{kind:'start'},c);
  assert.equal(ack.status,'already-committed');assert.deepEqual(ack.save,a.journal.save);assert.equal(store.read(),bytes);
});
test('activation CAS fault before write and lost ack after write preserve bytes and exclude history',()=>{
  const {s,c}=fixture(),store=reOpen(createProfileJournal(s,c),c),old=store.read();
  assert.throws(()=>activateRewardJournal(fault(store,false),0,c),/fault/);assert.equal(store.read(),old);
  assert.throws(()=>activateRewardJournal(fault(store,true),0,c),/fault/);
  const bytes=store.read(),reopened=reOpen(bytes,c),r=activateRewardJournal(reopened,0,c);
  assert.equal(r.status,'already-enabled');assert.equal(reopened.read(),bytes);assert.deepEqual(r.journal.save,s);
  assert.throws(()=>activateRewardJournal(reopened,1,c),/stale/);
});
test('migration of actual midcombat kill excludes committed historical receipt and preserves latest ack',()=>{
  const {c,j,action}=fixtureKill(),legacy=new MemoryProfileStore(createProfileJournal(j.save,c),c);
  const historical=commitProfileAction(legacy,j.save.revision,action,c),store=reOpen(legacy.read(),c);
  const r=activateRewardJournal(store,historical.save.revision,c),bytes=store.read();
  assert.deepEqual(r.journal.rewards.excludedReceiptIds,historical.save.ledger.activeKillIds);
  assert.deepEqual(r.journal.rewards.pending.entries,[]);assert.deepEqual(r.journal.last.receipts,historical.receipts);
  const ack=commitRewardProfileAction(store,j.save.revision,action,c);
  assert.equal(ack.status,'already-committed');assert.deepEqual(ack.receipts,historical.receipts);assert.equal(store.read(),bytes);
});
test('actual kill commits profile and reward coverage in one CAS, exact candidate, detached return',()=>{
  const {c,bytes,j,action,candidate}=fixtureKill(),store=reOpen(bytes,c);
  let writes=0;const adapter={read:()=>store.read(),compareAndSwap:(a,b)=>{writes++;assert.equal(a,bytes);const next=readRewardJournal(b,c);assert.deepEqual(next.save,candidate.save);assert.deepEqual(next.rewards,candidate.rewards);return store.compareAndSwap(a,b);}};
  const r=commitRewardProfileAction(adapter,j.save.revision,action,c);
  assert.equal(writes,1);assert.equal(r.status,'committed');assert.deepEqual(r.save,candidate.save);assert.deepEqual(r.rewards,candidate.rewards);assert.deepEqual(r.receipts,candidate.receipts);
  const after=store.read();r.rewards.pending.entries[0].additional[0].id='bad';r.save.profile.resources.gold=999;
  assert.equal(store.read(),after);assert.deepEqual(open(store,c).rewards,candidate.rewards);assert.equal(open(store,c).save.profile.resources.gold,7);
});
test('actual kill failure before write keeps both XP and rewards unchanged; retry commits once',()=>{
  const {c,bytes,j,action,candidate}=fixtureKill(),store=reOpen(bytes,c);
  assert.throws(()=>commitRewardProfileAction(fault(store,false),j.save.revision,action,c),/fault/);assert.equal(store.read(),bytes);
  assert.deepEqual(open(store,c),j);const r=commitRewardProfileAction(store,j.save.revision,action,c);
  assert.deepEqual(r.rewards,candidate.rewards);assert.deepEqual(r.save,candidate.save);
});
test('actual kill lost ack after CAS recovers same snapshot without new settlement or write',()=>{
  const {c,bytes,j,action,candidate}=fixtureKill(),store=reOpen(bytes,c);
  assert.throws(()=>commitRewardProfileAction(fault(store,true),j.save.revision,action,c),/fault/);
  const persisted=store.read(),reopened=reOpen(persisted,c);
  const adapter={read:()=>reopened.read(),compareAndSwap:()=>{throw Error('unexpected write');}};
  const r=commitRewardProfileAction(adapter,j.save.revision,action,c);
  assert.equal(r.status,'already-committed');assert.deepEqual(r.rewards,candidate.rewards);assert.deepEqual(r.save,candidate.save);
  assert.deepEqual(r.receipts,candidate.receipts);assert.equal(Object.hasOwn(r,'settlementFacts'),false);assert.equal(reopened.read(),persisted);
  assert.equal(activateRewardJournal(reopened,r.save.revision,c).status,'already-enabled');assert.equal(reopened.read(),persisted);
});
test('competing writers conflict and stale commands are never rebased',()=>{
  const {c,bytes,j,action}=fixtureKill(),store=reOpen(bytes,c);
  const adapter={read:()=>store.read(),compareAndSwap:()=>{assert.equal(commitRewardProfileAction(store,j.save.revision,action,c).status,'committed');return false;}};
  assert.throws(()=>commitRewardProfileAction(adapter,j.save.revision,action,c),/compare-and-swap/);
  const persisted=store.read();assert.throws(()=>commitRewardProfileAction(store,j.save.revision,{kind:'step',movement:{x:1,y:0}},c),/stale/);
  assert.equal(store.read(),persisted);
});
test('tampered V4 reward coverage, revision, scope, ack and missing envelope fields reject on load',()=>{
  const {c,bytes,j,action}=fixtureKill(),store=reOpen(bytes,c);commitRewardProfileAction(store,j.save.revision,action,c);const good=JSON.parse(store.read());
  for(const alter of [x=>delete x.rewards,x=>x.rewards.pending.entries.pop(),x=>x.rewards.revision--,x=>x.rewards.pending.scope.floor++,x=>x.last=null,x=>x.last.receipts[0].id='fake',x=>x.schemaVersion=3,x=>x.extra=true]){
    const x=copy(good);alter(x);assert.throws(()=>readRewardJournal(JSON.stringify(x),c));
  }
  assert.deepEqual(open(store,c),good);
});
test('actual 1F clear persists all 21 bundles, reload each tick and first-clear acknowledgement once',()=>{
  const {s,c}=fixture();let store=enabled(s,c),r=commit(store,c,{kind:'start'});
  for(let i=0;i<1500;i++){
    if(snap(r.save,c).phase!=='fighting'){
      assert.equal(snap(r.save,c).phase,'floor-cleared');const j=open(store,c);
      assert.equal(j.rewards.pending.entries.length,21);assert.equal(j.save.profile.highestCleared,1);
      assert.equal(j.rewards.pending.entries.filter(e=>e.fact.kind==='first-clear').length,1);
      assert.equal(j.save.profile.resources.gold,7);assert.deepEqual(j.save.profile.equipment,s.profile.equipment);assert.deepEqual(j.save.profile.gems,s.profile.gems);
      console.log('atomic reward journal coverage',JSON.stringify({kills:j.save.ledger.activeKillIds.length,bundles:j.rewards.pending.entries.length,revision:j.save.revision,bytes:store.read().length}));
      return;
    }
    const previous=r.save.revision,action=command(r.save,c);r=commitRewardProfileAction(store,previous,action,c);
    store=reOpen(store.read(),c);assert.deepEqual(open(store,c).rewards,r.rewards);
    if(r.receipts.some(x=>x.kind==='first-clear')){
      const bytes=store.read(),ack=commitRewardProfileAction(store,previous,action,c);assert.equal(ack.status,'already-committed');assert.deepEqual(ack.rewards,r.rewards);assert.equal(store.read(),bytes);
    }
  }throw Error('clear timeout');
});
test('unsupported lifecycle action fails closed and unenabled legacy record never auto-migrates',()=>{
  const {c,bytes,j}=fixtureKill(),store=reOpen(bytes,c);
  assert.throws(()=>commitRewardProfileAction(store,j.save.revision,{kind:'retreat'},c),/not integrated/);assert.equal(store.read(),bytes);
  const legacy=createProfileJournal(j.save,c),old=reOpen(legacy,c);
  assert.throws(()=>commitRewardProfileAction(old,j.save.revision,{kind:'step'},c));assert.equal(old.read(),legacy);
});
test('activation competing CAS cannot overwrite changed legacy journal',()=>{
  const {s,c}=fixture(),store=reOpen(createProfileJournal(s,c),c);
  const adapter={read:()=>store.read(),compareAndSwap:()=>{assert.equal(commitProfileAction(store,0,{kind:'start'},c).status,'committed');return false;}};
  assert.throws(()=>activateRewardJournal(adapter,0,c),/compare-and-swap/);
  assert.equal(readProfileJournal(store.read(),c).revision,1);assert.throws(()=>activateRewardJournal(store,0,c),/stale/);
});
