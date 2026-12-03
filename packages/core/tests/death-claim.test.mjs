import test from 'node:test';
import assert from 'node:assert/strict';
import {createProfile,profileTowerSnapshot,prepareProfileTransaction} from '../src/profile.ts';
import {createStarterTalentTree} from '../src/talent-content.ts';
import {starterEquipmentCatalog} from '../src/equipment.ts';
import {expandedGems} from '../src/gems.ts';
import {EXPERIENCE_RULE_VERSION} from '../src/experience.ts';
import {createProfileJournal,MemoryLifecycleJournalStore,activateLifecycleJournal,readLifecycleJournal,commitLifecycleProfileAction,MemoryRewardJournalStore,activateRewardJournal} from '../src/profile-transaction.ts';
import {readClaimJournal,migrateClaimJournal,claimJournalInventory} from '../src/claim-journal.ts';
import {canonical} from '../src/checkpoint.ts';
function fixture(life=1e6){
  const definitions=expandedGems().map(d=>d.kind==='active'?{...d,minLevel:1,baseDamage:10000,manaCost:0,cooldownTicks:1,...(d.summon?{summon:{...d.summon,count:16,life:1e6,attackTicks:1}}:{})}:d);
  const c={version:'reward-combat-fixture-v1',tree:createStarterTalentTree(),catalog:starterEquipmentCatalog(),definitions,experienceRules:EXPERIENCE_RULE_VERSION,bagCapacity:4,base:{maxLife:life,maxMana:1e6,maxShield:0,armor:0,lifeRegen:0,manaRegen:0,moveSpeed:100,critChance:0,critMultiplier:1.5}};
  const assets={equipment:{items:[{id:'w',baseId:'storm-wand',itemLevel:1,rarity:'normal',affixes:[],graph:{itemId:'w',sockets:[{id:'s0',color:'white',gemId:'g0'}],links:[]}}],bag:[],equipped:{weapon:'w'}},gems:[{id:'g0',definitionId:'piercing-shot',level:1,xp:0,quality:0}],resources:{gold:7,'craft-shard':2}};
  const s=createProfile('p1',42,assets,c),legacy=createProfileJournal(s,c),store=new MemoryLifecycleJournalStore(legacy,c);
  activateLifecycleJournal(store,0,c);return {c,s,legacy,store,initial:store.read()};
}
const read=(f)=>readLifecycleJournal(f.store.read(),f.c);
const apply=(f,a)=>commitLifecycleProfileAction(f.store,read(f).save.revision,a,f.c);
function command(t){const a=t.arena,e=a.enemies.find(x=>x.life>0);return e?{kind:'step',command:{skillId:'g0',aim:{x:e.x===a.player.x&&e.y===a.player.y?e.x+1:e.x,y:e.y}}}:{kind:'step'};}
function memory(initial){let value=initial,writes=0;return {read:()=>value,compareAndSwap:(a,b)=>{if(a!==value)return false;value=b;writes++;return true;},writes:()=>writes};}
const migrate=(bytes,c,cap=100)=>{const m=memory(bytes),v5=readLifecycleJournal(bytes,c),r=migrateClaimJournal(m,v5.save.revision,c,cap);assert.equal(r.status,'migrated');return {m,r,v5};};
function verify(bytes,c,cap=100){
  const {m,r,v5}=migrate(bytes,c,cap),v6=readClaimJournal(m.read(),c,cap);
  assert.deepEqual(v6,r.journal);assert.deepEqual(v6.lifecycle,v5);assert.equal(v6.revision,v5.save.revision);
  assert.deepEqual(v6.claims,[]);assert.deepEqual(v6.inventory,{schemaVersion:1,stash:[]});
  const inv=claimJournalInventory(m.read(),c,cap);
  assert.deepEqual(inv.equipment,v5.save.profile.equipment);assert.deepEqual(inv.gems,v5.save.profile.gems);assert.deepEqual(inv.stash,[]);
  assert.equal(canonical(v6.lifecycle),canonical(v5));assert.equal(m.writes(),1);return {m,r,v5};
}
let cache;
function played(){
  if(cache)return cache;
  const f=fixture();apply(f,{kind:'start'});let fighting;
  for(let i=0;i<1500;i++){
    const j=read(f),t=profileTowerSnapshot(j.save,f.c);
    if(t.phase==='floor-cleared'){
      assert.ok(fighting);const clear=f.store.read();assert.equal(j.rewards.pending.entries.length,21);
      apply(f,{kind:'retreat'});cache={...f,fighting,clear,retired:f.store.read()};return cache;
    }
    assert.equal(t.phase,'fighting');if(j.rewards.pending.entries.length&&!fighting)fighting=f.store.read();apply(f,command(t));
  }throw Error('clear timeout');
}
import {activateNativeClaimJournal,commitNativeClaimAction,readNativeClaimJournal} from '../src/native-claim.ts';
import {readDeathClaimJournal,commitNativeDeath} from '../src/death-claim.ts';
import {planRetirementEvidence} from '../src/retirement-evidence.ts';
import {rebuildClaimTransactions} from '../src/claim-transaction.ts';
let lethal;
function deathFixture(){
  if(lethal)return lethal;
  const f=fixture(1);apply(f,{kind:'start'});let killed=false;
  for(let i=0;i<1500;i++){
    const j=read(f),t=profileTowerSnapshot(j.save,f.c),bytes=f.store.read(),a=killed?{kind:'step'}:command(t),out=apply(f,a);
    if(profileTowerSnapshot(out.journal.save,f.c).phase==='defeated'){assert.ok(killed);return lethal={...f,bytes,a,final:out.journal};}
    killed ||=out.receipts.some(x=>x.kind==='kill');
  }throw Error('death timeout');
}
function setup(claim=true){const f=deathFixture(),{m,v5}=migrate(f.bytes,f.c),profileId=v5.save.profileId,sourceRevision=v5.save.revision;activateNativeClaimJournal(m,profileId,sourceRevision,0,f.c,100);const k=readNativeClaimJournal(m.read(),f.c,100).journal.coverage.remainingActiveReceiptIds[0];assert.ok(k);if(claim)commitNativeClaimAction(m,{kind:'pickup',profileId,sourceRevision,claimRevision:0,receiptIds:[k]},f.c,100);return {f,m,k,q:{kind:'gameplay',profileId,sourceRevision,claimRevision:claim?1:0,action:f.a},c:f.c};}
const commit=(b,m=b.m,q=b.q)=>commitNativeDeath(m,q,b.c,100);
const reload=b=>readDeathClaimJournal(b.m.read(),b.c,100);
test('terminal checkpoint independently reloads actual death with prior claims and exact assets',()=>{
 const b=setup(),prior=readNativeClaimJournal(b.m.read(),b.c,100).journal,w=b.m.writes(),out=commit(b);assert.equal(out.status,'committed');assert.equal(b.m.writes(),w+1);assert.deepEqual(out.state.lifecycle,b.f.final);assert.deepEqual(out.state.inventory,prior.coverage.inventory);assert.deepEqual(out.state.resources,prior.coverage.resources);assert.deepEqual(out.state.claims,prior.coverage.claims);assert.deepEqual(reload(b),out.state);assert.ok(!out.state.expiredOrdinaryIds.includes(b.k));assert.equal(out.state.envelope.ordinaryFacts.length,1);assert.equal(out.state.lifecycle.save.profile.deathCount,1);assert.equal(out.state.lifecycle.save.survival.frontier,0);assert.equal(Object.hasOwn(out.state.envelope,'previous'),false);
});
test('zero claims terminal checkpoint retains legacy balances and expires all ordinary rights',()=>{
 const b=setup(false),prior=readNativeClaimJournal(b.m.read(),b.c,100).journal,out=commit(b);assert.deepEqual(out.state.claims,[]);assert.deepEqual(out.state.resources,prior.coverage.resources);assert.deepEqual(out.state.expiredOrdinaryIds,out.state.lifecycle.death.expiredKillIds);assert.equal(out.state.claimRevision,0);
});
test('exact lethal command retry after lost acknowledgement is write free',()=>{
 const b=setup(),fault={read:b.m.read,compareAndSwap:(a,z)=>{assert.ok(b.m.compareAndSwap(a,z));throw Error('lost ack');}};assert.throws(()=>commit(b,fault),/lost ack/);const bytes=b.m.read(),w=b.m.writes();const r=commit(b);assert.equal(r.status,'already-committed');assert.equal(b.m.writes(),w);assert.equal(b.m.read(),bytes);assert.throws(()=>commit(b,b.m,{...b.q,claimRevision:0}),/stale/);
});
test('prewrite failure and competing CAS leave original bytes untouched',()=>{
 const b=setup(),bytes=b.m.read(),w=b.m.writes();assert.throws(()=>commit(b,{read:b.m.read,compareAndSwap:()=>{throw Error('before write');}}),/before write/);assert.throws(()=>commit(b,{read:b.m.read,compareAndSwap:()=>false}),/conflict/);assert.equal(b.m.read(),bytes);assert.equal(b.m.writes(),w);
});
test('terminal read rejects unknown duplicate facts and malformed batch data',()=>{
 const b=setup();commit(b);const bytes=b.m.read();for(const alter of [x=>x.ordinaryFacts.push(x.ordinaryFacts[0]),x=>x.ordinaryFacts[0].receiptId='fake',x=>x.ordinaryFacts[0].runSeed++,x=>x.batches.push(x.batches[0]),x=>x.batches[0].receiptIds=['fake'],x=>x.ordinaryFacts=[],x=>x.extra=true]){const x=JSON.parse(bytes);alter(x);assert.throws(()=>readDeathClaimJournal(canonical(x),b.c,100));}assert.equal(b.m.read(),bytes);
});
test('terminal schema cannot be opened by old native writer and blocks restart for now',()=>{
 const b=setup();commit(b);const bytes=b.m.read();assert.throws(()=>readNativeClaimJournal(bytes,b.c,100));assert.throws(()=>commitNativeClaimAction(b.m,{...b.q,sourceRevision:b.q.sourceRevision+1,action:{kind:'restart',seed:77}},b.c,100));assert.throws(()=>commit(b,b.m,{...b.q,action:{kind:'restart',seed:77}}));assert.equal(b.m.read(),bytes);
});

test('multiple ordinary claims preserve ordered bag and stash across death',()=>{
 const f=deathFixture(),{m,v5}=migrate(f.bytes,{...f.c,bagCapacity:0}),c={...f.c,bagCapacity:0},profileId=v5.save.profileId,sourceRevision=v5.save.revision;activateNativeClaimJournal(m,profileId,sourceRevision,0,c,100);
 const ids=readNativeClaimJournal(m.read(),c,100).journal.coverage.remainingActiveReceiptIds;assert.ok(ids.length>=2);
 const ordered=[...ids].reverse();for(let i=0;i<ordered.length;i++)commitNativeClaimAction(m,{kind:'pickup',profileId,sourceRevision,claimRevision:i,receiptIds:[ordered[i]]},c,100);
 const before=readNativeClaimJournal(m.read(),c,100).journal,out=commitNativeDeath(m,{kind:'gameplay',profileId,sourceRevision,claimRevision:ordered.length,action:f.a},c,100);
 assert.deepEqual(out.state.inventory,before.coverage.inventory);assert.deepEqual(out.state.claims,before.coverage.claims);assert.deepEqual(out.state.resources,before.coverage.resources);assert.deepEqual(out.state.envelope.batches,before.batches);assert.deepEqual(out.state.expiredOrdinaryIds.filter(k=>ordered.includes(k)),[]);
});
test('normal nonlethal action cannot publish terminal checkpoint',()=>{
 const f=fixture(),{m,v5}=migrate(f.initial,f.c),profileId=v5.save.profileId,sourceRevision=v5.save.revision;activateNativeClaimJournal(m,profileId,sourceRevision,0,f.c,100);
 const out=commitNativeClaimAction(m,{kind:'gameplay',profileId,sourceRevision,claimRevision:0,action:{kind:'start'}},f.c,100),before=m.read(),w=m.writes();
 assert.throws(()=>commitNativeDeath(m,{kind:'gameplay',profileId,sourceRevision:out.state.journal.base.revision,claimRevision:0,action:{kind:'step'}},f.c,100),/retirement transition required/);assert.equal(m.read(),before);assert.equal(m.writes(),w);
});
test('archived milestone claim survives real later death from reconstructed same-scope evidence',()=>{
 const f=fixture(50);apply(f,{kind:'start'});let cleared=false;
 for(let i=0;i<1500;i++){const t=profileTowerSnapshot(read(f).save,f.c);if(t.phase==='floor-cleared'){cleared=true;break;}assert.equal(t.phase,'fighting');apply(f,command(t));}
 assert.ok(cleared);apply(f,{kind:'retreat'});
 const {m,v5}=migrate(f.store.read(),f.c),profileId=v5.save.profileId,sourceRevision=v5.save.revision;activateNativeClaimJournal(m,profileId,sourceRevision,0,f.c,100);
 const ids=readNativeClaimJournal(m.read(),f.c,100).journal.coverage.remainingArchivedReceiptIds;assert.equal(ids.length,1);
 commitNativeClaimAction(m,{kind:'pickup',profileId,sourceRevision,claimRevision:0,receiptIds:ids},f.c,100);
 const start=commitNativeClaimAction(m,{kind:'gameplay',profileId,sourceRevision,claimRevision:1,action:{kind:'start'}},f.c,100).state.journal;apply(f,{kind:'start'});
 // Real V5 ticks find the lethal boundary; reconstruct the existing ordered
 // claim on that same scope for a focused terminal-reader test, not full native replay.
 for(let i=0;i<1500;i++){
  const before=f.store.read(),a={kind:'step'},out=apply(f,a);
  if(profileTowerSnapshot(out.journal.save,f.c).phase==='defeated'){
   const {m:later,v5:last}=migrate(before,f.c);const rebuilt=rebuildClaimTransactions(later.read(),start.batches,f.c,100);
   assert.deepEqual(rebuilt.coverage.inventory,start.coverage.inventory);assert.deepEqual(rebuilt.coverage.resources,start.coverage.resources);assert.deepEqual(rebuilt.coverage.claims,start.coverage.claims);
   const next=memory(canonical(rebuilt));activateNativeClaimJournal(next,profileId,last.save.revision,1,f.c,100);
   const r=commitNativeDeath(next,{kind:'gameplay',profileId,sourceRevision:last.save.revision,claimRevision:1,action:a},f.c,100);
   assert.deepEqual(r.state.inventory,start.coverage.inventory);assert.deepEqual(r.state.resources,start.coverage.resources);assert.deepEqual(r.state.claims,start.coverage.claims);assert.equal(r.state.claims[0].source,'archived');assert.deepEqual(r.state.pendingMilestoneIds,[]);assert.deepEqual(readDeathClaimJournal(next.read(),f.c,100),r.state);return;
  }
 }throw Error('later death timeout');
});
