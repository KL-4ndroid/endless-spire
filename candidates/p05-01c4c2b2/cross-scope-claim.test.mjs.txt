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
import {commitNativeRestart,readRestartClaimJournal} from '../src/restart-claim.ts';
function restartSetup(claim=true){const b=setup(claim),dead=commit(b).state;const q={kind:'gameplay',profileId:b.q.profileId,sourceRevision:dead.lifecycle.save.revision,claimRevision:dead.claimRevision,action:{kind:'restart',seed:77}};return {...b,dead,restart:q};}
const restart=(b,m=b.m,q=b.restart)=>commitNativeRestart(m,q,b.c,100);
import {activateCrossScopeJournal,readCrossScopeJournal,commitCrossScopeAction} from '../src/cross-scope-claim.ts';
function cross(claim=true){const b=restartSetup(claim),r=restart(b).state;const c=b.c,m=b.m,profileId=r.lifecycle.save.profileId;const state=activateCrossScopeJournal(m,profileId,r.lifecycle.save.revision,r.claimRevision,c,100).state;return {...b,r,state,profileId};}
const open=b=>readCrossScopeJournal(b.m.read(),b.c,100);
function action(b,a){const s=open(b);return {kind:'gameplay',profileId:b.profileId,sourceRevision:s.current.journal.base.revision,claimRevision:s.claimRevision,action:a};}
function run(b,q,m=b.m){return commitCrossScopeAction(m,q,b.c,100);}
function pick(b,ids){const s=open(b);return {kind:'pickup',profileId:b.profileId,sourceRevision:s.current.journal.base.revision,claimRevision:s.claimRevision,receiptIds:ids};}
function untilKill(b){run(b,action(b,{kind:'start'}));for(let i=0;i<300;i++){const s=open(b),t=profileTowerSnapshot(s.current.journal.base.lifecycle.save,b.c);if(s.remainingActiveReceiptIds.length)return s;run(b,action(b,command(t)));}throw Error('no new kill');}
let second;
function playedSecond(){if(second)return second;const b=cross(),s=untilKill(b),id=s.remainingActiveReceiptIds[0],q=pick(b,[id]),priorBytes=b.m.read(),r=run(b,q);assert.equal(r.status,'committed');return second={...b,priorBytes,q,id,afterBytes:b.m.read(),after:r.state,ack:r.pickupAck};}
test('cross-scope migration keeps exact V9 ownership, revision and archived rights',()=>{const b=cross(),s=open(b),bytes=b.m.read(),w=b.m.writes();assert.deepEqual(s.inventory,b.r.inventory);assert.deepEqual(s.resources,b.r.resources);assert.deepEqual(s.claims,b.r.claims);assert.equal(s.claimRevision,b.r.claimRevision);assert.deepEqual(s.remainingArchivedReceiptIds,b.r.pendingMilestoneIds);const r=activateCrossScopeJournal(b.m,b.profileId,b.r.lifecycle.save.revision,b.r.claimRevision,b.c,100);assert.equal(r.status,'already-migrated');assert.equal(b.m.read(),bytes);assert.equal(b.m.writes(),w);});
test('actual second run combat and pickup retain previous assets and add new claim once',()=>{const b=playedSecond(),s=b.after,t=profileTowerSnapshot(s.current.journal.base.lifecycle.save,b.c);assert.equal(t.runNumber,2);assert.equal(t.floor,1);assert.equal(s.claims.length,b.r.claims.length+1);assert.ok(s.claims.some(x=>x.receiptId===b.k));assert.ok(s.claims.some(x=>x.receiptId===b.id));assert.ok(!s.remainingActiveReceiptIds.includes(b.id));assert.equal(s.claimRevision,b.r.claimRevision+1);assert.equal(b.ack.claimRevision,s.claimRevision);assert.deepEqual(readCrossScopeJournal(b.afterBytes,b.c,100),s);const oldItems=[...b.r.inventory.equipment.items,...b.r.inventory.stash],newItems=[...s.inventory.equipment.items,...s.inventory.stash];for(const item of oldItems)assert.deepEqual(newItems.find(x=>x.id===item.id),item);for(const gem of b.r.inventory.gems)assert.deepEqual(s.inventory.gems.find(x=>x.id===gem.id),gem);for(const [k,n] of Object.entries(b.r.resources))assert.ok(s.resources[k]>=n);assert.ok(Object.entries(b.r.resources).some(([k,n])=>s.resources[k]>n)||newItems.length>oldItems.length||s.inventory.gems.length>b.r.inventory.gems.length);});
test('new pickup lost ack retry is write free; prior receipt cannot be picked again',()=>{const b=playedSecond(),m=memory(b.priorBytes);assert.throws(()=>run(b,b.q,{read:m.read,compareAndSwap:(a,z)=>{assert.ok(m.compareAndSwap(a,z));throw Error('lost ack');}}),/lost ack/);const bytes=m.read(),w=m.writes();assert.equal(run(b,b.q,m).status,'already-committed');assert.equal(m.writes(),w);assert.equal(m.read(),bytes);assert.throws(()=>run(b,{...b.q,claimRevision:b.after.claimRevision,receiptIds:[b.k]},m),/prior claim already consumed/);assert.equal(m.read(),bytes);});
test('new scope CAS failure and stale revision preserve bytes',()=>{const b=playedSecond(),m=memory(b.priorBytes);assert.throws(()=>run(b,b.q,{read:m.read,compareAndSwap:()=>false}),/conflict/);assert.throws(()=>run(b,{...b.q,claimRevision:0},m),/stale/);assert.equal(m.read(),b.priorBytes);assert.equal(m.writes(),0);});
test('subsequent actual step keeps combined assets unchanged',()=>{const b=playedSecond(),m=memory(b.afterBytes),s=b.after;const t=profileTowerSnapshot(s.current.journal.base.lifecycle.save,b.c);const q={kind:'gameplay',profileId:b.profileId,sourceRevision:s.current.journal.base.revision,claimRevision:s.claimRevision,action:command(t)};const r=run(b,q,m);assert.deepEqual(r.state.inventory,s.inventory);assert.deepEqual(r.state.resources,s.resources);assert.deepEqual(r.state.claims,s.claims);assert.equal(r.state.current.journal.base.revision,s.current.journal.base.revision+1);assert.deepEqual(readCrossScopeJournal(m.read(),b.c,100),r.state);});
test('cross-scope reader rejects wrong anchor, unknown fields, legacy readers and deferred restart',()=>{const b=playedSecond(),m=memory(b.afterBytes),raw=JSON.parse(b.afterBytes);for(const x of [{...raw,extra:1},{...raw,anchor:cross(false).state.envelope.anchor},{...raw,current:raw.anchor}])assert.throws(()=>readCrossScopeJournal(canonical(x),b.c,100));assert.throws(()=>readNativeClaimJournal(b.afterBytes,b.c,100));assert.throws(()=>readRestartClaimJournal(b.afterBytes,b.c,100));assert.throws(()=>run(b,{kind:'gameplay',profileId:b.profileId,sourceRevision:b.after.current.journal.base.revision,claimRevision:b.after.claimRevision,action:{kind:'restart',seed:88}},m),/not enabled/);assert.equal(m.read(),b.afterBytes);});
test('actual archived milestone evidence remains single-use across restart and migration',()=>{
 const f=fixture(50);apply(f,{kind:'start'});let cleared=false;
 for(let i=0;i<1500;i++){const t=profileTowerSnapshot(read(f).save,f.c);if(t.phase==='floor-cleared'){cleared=true;break;}apply(f,command(t));}assert.ok(cleared);apply(f,{kind:'retreat'});apply(f,{kind:'start'});
 let lethalBytes,lethalAction;for(let i=0;i<1500;i++){const before=f.store.read(),a={kind:'step'},out=apply(f,a);if(profileTowerSnapshot(out.journal.save,f.c).phase==='defeated'){lethalBytes=before;lethalAction=a;break;}}assert.ok(lethalBytes);
 const {m,v5}=migrate(lethalBytes,f.c),profileId=v5.save.profileId,sourceRevision=v5.save.revision,ids=v5.retention.entries.map(e=>e.fact.receiptId);assert.equal(ids.length,1);
 for(const claimed of [false,true]){
  const batches=claimed?[{receiptIds:ids}]:[],j=rebuildClaimTransactions(m.read(),batches,f.c,100),s=memory(canonical(j.batches.length?j:j.base));activateNativeClaimJournal(s,profileId,sourceRevision,batches.length,f.c,100);
  const dead=commitNativeDeath(s,{kind:'gameplay',profileId,sourceRevision,claimRevision:batches.length,action:lethalAction},f.c,100).state;
  const r=commitNativeRestart(s,{kind:'gameplay',profileId,sourceRevision:dead.lifecycle.save.revision,claimRevision:dead.claimRevision,action:{kind:'restart',seed:77}},f.c,100).state;
  const initial=activateCrossScopeJournal(s,profileId,r.lifecycle.save.revision,r.claimRevision,f.c,100).state;
  assert.deepEqual(initial.remainingArchivedReceiptIds,claimed?[]:ids);assert.deepEqual(initial.inventory,dead.inventory);assert.deepEqual(initial.resources,dead.resources);
  const q={kind:'pickup',profileId,sourceRevision:r.lifecycle.save.revision,claimRevision:r.claimRevision,receiptIds:ids};
  if(claimed){const before=s.read();assert.throws(()=>commitCrossScopeAction(s,q,f.c,100),/prior claim already consumed/);assert.equal(s.read(),before);}
  else{const result=commitCrossScopeAction(s,q,f.c,100);assert.equal(result.state.claims.length,1);assert.deepEqual(result.state.remainingArchivedReceiptIds,[]);assert.equal(result.state.claimRevision,1);assert.equal(commitCrossScopeAction(s,q,f.c,100).status,'already-committed');}
 }
});
