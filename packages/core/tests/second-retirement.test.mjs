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

import {readSecondRetirement,commitSecondDeath,commitSecondRestart} from '../src/second-retirement.ts';
let boundary;
function secondBoundary(){
  if(boundary)return boundary;
  const b=playedSecond(),m=memory(b.afterBytes),f={...b,m};
  for(let i=0;i<1500;i++){
    const s=open(f),l=s.current.journal.base.lifecycle,a={kind:'step'},q=action(f,a);
    const probe=new MemoryLifecycleJournalStore(canonical(l),b.c),out=commitLifecycleProfileAction(probe,l.save.revision,a,b.c);
    if(profileTowerSnapshot(out.journal.save,b.c).phase==='defeated'){
      boundary={...f,before:m.read(),s,q,expected:out.journal};return boundary;
    }
    run(f,q);
  }throw Error('second lethal boundary timeout');
}
function terminal(){
 const b=secondBoundary(),m=memory(b.before),r=commitSecondDeath(m,b.q,b.c,100);
 const q={kind:'gameplay',profileId:b.profileId,sourceRevision:r.state.terminal.lifecycle.save.revision,claimRevision:r.state.claimRevision,action:{kind:'restart',seed:88}};
 return {b,m,r,q,deadBytes:m.read()};
}
test('real second lethal step atomically preserves two scopes and expires ordinary rights',()=>{
 const {b,m,r}=terminal(),s=r.state;assert.equal(r.status,'committed');assert.equal(m.writes(),1);assert.equal(s.envelope.phase,'dead');assert.deepEqual(s.terminal.lifecycle,b.expected);assert.equal(s.terminal.lifecycle.save.profile.deathCount,2);
 for(const key of ['inventory','resources','claims','claimRevision'])assert.deepEqual(s[key],b.s[key]);
 assert.equal(s.claims.length,2);assert.deepEqual(readSecondRetirement(m.read(),b.c,100),s);
});
test('actual second restart reaches run three floor one and retains both scopes',()=>{
 const {b,m,r,q}=terminal(),out=commitSecondRestart(m,q,b.c,100),s=out.state,t=profileTowerSnapshot(s.terminal.lifecycle.save,b.c);assert.equal(out.status,'committed');assert.equal(t.runNumber,3);assert.equal(t.floor,1);assert.equal(t.phase,'preparation');assert.equal(m.writes(),2);
 for(const key of ['inventory','resources','claims','claimRevision','pendingMilestoneIds','expiredOrdinaryIds'])assert.deepEqual(s[key],r.state[key]);
 assert.deepEqual(readSecondRetirement(m.read(),b.c,100),s);
});
test('second death CAS conflict and stale command leave bytes unchanged',()=>{
 const b=secondBoundary(),m=memory(b.before);assert.throws(()=>commitSecondDeath({...m,compareAndSwap:()=>false},b.q,b.c,100),/conflict/);assert.throws(()=>commitSecondDeath(m,{...b.q,sourceRevision:b.q.sourceRevision-1},b.c,100),/stale/);assert.equal(m.read(),b.before);assert.equal(m.writes(),0);
});
test('second death and restart lost acknowledgement retry never writes twice',()=>{
 const b=secondBoundary(),m=memory(b.before),lost={...m,compareAndSwap:(a,z)=>{assert.ok(m.compareAndSwap(a,z));throw Error('lost ack');}};
 assert.throws(()=>commitSecondDeath(lost,b.q,b.c,100),/lost ack/);const d=commitSecondDeath(m,b.q,b.c,100);assert.equal(d.status,'already-committed');assert.equal(m.writes(),1);
 const q={kind:'gameplay',profileId:b.profileId,sourceRevision:d.state.terminal.lifecycle.save.revision,claimRevision:d.state.claimRevision,action:{kind:'restart',seed:88}};
 assert.throws(()=>commitSecondRestart(lost,q,b.c,100),/lost ack/);assert.equal(commitSecondRestart(m,q,b.c,100).status,'already-committed');assert.equal(m.writes(),2);
});
test('second restart rejects stale revision, conflicting CAS and malformed evidence',()=>{
 const {b,m,q,deadBytes}=terminal();assert.throws(()=>commitSecondRestart({...m,compareAndSwap:()=>false},q,b.c,100),/conflict/);assert.throws(()=>commitSecondRestart(m,{...q,claimRevision:0},b.c,100),/stale/);assert.equal(m.read(),deadBytes);
 const raw=JSON.parse(deadBytes);for(const bad of [{...raw,extra:1},{...raw,claimRevision:0},{...raw,phase:'restarted'},{...raw,anchor:cross(false).state.envelope.anchor}])assert.throws(()=>readSecondRetirement(canonical(bad),b.c,100));
 assert.throws(()=>readCrossScopeJournal(deadBytes,b.c,100));assert.throws(()=>readDeathClaimJournal(deadBytes,b.c,100));
});
// THE ENDLESS SPIRE — V11 supplemental regression draft.
// Append to candidates/p05-01c-v11/second-retirement.test.mjs.txt
// after current isolated CI is resolved. Uses its existing fixtures/imports.
// Not a standalone test module; no new production runtime dependency.

test('second death exactly partitions expired ordinary rights and retained milestones',()=>{
 const {b,m,r,q}=terminal(),s=r.state;
 assert.ok(b.expected.death);
 const claimed=new Set(b.s.claims.map(x=>x.receiptId));
 const expectedExpired=[...b.s.prior.expiredOrdinaryIds,
   ...b.expected.death.expiredKillIds.filter(id=>!claimed.has(id))].sort();
 const expectedMilestones=b.expected.retention.entries.map(e=>e.fact.receiptId)
   .filter(id=>!claimed.has(id)).sort();
 assert.deepEqual([...s.expiredOrdinaryIds].sort(),expectedExpired);
 assert.equal(new Set(s.expiredOrdinaryIds).size,s.expiredOrdinaryIds.length);
 assert.ok(s.expiredOrdinaryIds.every(id=>!claimed.has(id)));
 assert.deepEqual([...s.pendingMilestoneIds].sort(),expectedMilestones);
 assert.ok(s.pendingMilestoneIds.every(id=>!claimed.has(id)));
 const resumed=commitSecondRestart(m,q,b.c,100).state;
 assert.deepEqual(resumed.expiredOrdinaryIds,s.expiredOrdinaryIds);
 assert.deepEqual(resumed.pendingMilestoneIds,s.pendingMilestoneIds);
 assert.deepEqual(resumed.claims,s.claims);
});

test('second death rejects actual nonlethal step without writing or expiring rights',()=>{
 const b=cross();run(b,action(b,{kind:'start'}));
 const s=open(b),l=s.current.journal.base.lifecycle;
 const a={kind:'step'},q=action(b,a),before=b.m.read(),writes=b.m.writes();
 const probe=new MemoryLifecycleJournalStore(canonical(l),b.c);
 const out=commitLifecycleProfileAction(probe,l.save.revision,a,b.c);
 assert.equal(profileTowerSnapshot(out.journal.save,b.c).phase,'fighting');
 assert.throws(()=>commitSecondDeath(b.m,q,b.c,100));
 assert.equal(b.m.read(),before);assert.equal(b.m.writes(),writes);
 assert.deepEqual(open(b),s);
});

test('second death and restart reject wrong profile and preserve committed bytes',()=>{
 const b=secondBoundary(),m=memory(b.before);
 assert.throws(()=>commitSecondDeath(m,{...b.q,profileId:'wrong-profile'},b.c,100),/stale revision/);
 assert.equal(m.read(),b.before);assert.equal(m.writes(),0);
 const d=commitSecondDeath(m,b.q,b.c,100),deadBytes=m.read();
 const q={kind:'gameplay',profileId:'wrong-profile',sourceRevision:d.state.terminal.lifecycle.save.revision,
   claimRevision:d.state.claimRevision,action:{kind:'restart',seed:88}};
 assert.throws(()=>commitSecondRestart(m,q,b.c,100),/stale revision/);
 assert.equal(m.read(),deadBytes);assert.equal(m.writes(),1);
});
// Append to the active second-retirement.test.mjs after the V11 rights gate.
// Draft: actual combat-generated rewards, zero bag capacity, bounded stash.
// Uses the existing fixture/imports; run in isolation before promotion.
let lootScenario;
function actualCrossRunLoot(){
  if(lootScenario)return lootScenario;
  const base=fixture(50),c={...base.c,bagCapacity:0};
  const p=base.s.profile,assets={equipment:p.equipment,gems:p.gems,resources:p.resources};
  const save=createProfile('p1',42,assets,c),legacy=createProfileJournal(save,c);
  const store=new MemoryLifecycleJournalStore(legacy,c);activateLifecycleJournal(store,0,c);
  const f={c,store};apply(f,{kind:'start'});
  let beforeDeath,deathAction,firstId;
  for(let i=0;i<1500;i++){
    const j=read(f),t=profileTowerSnapshot(j.save,c);
    // Stop attacking once a genuine equipment-bearing kill has occurred.
    const entry=j.rewards?.pending.entries.find(e=>e.fact.kind==='kill'&&e.equipment.length>0);
    if(entry)firstId=entry.fact.receiptId;
    const a=firstId?{kind:'step'}:command(t),bytes=store.read(),out=apply(f,a);
    const phase=profileTowerSnapshot(out.journal.save,c).phase;
    if(phase==='defeated'){beforeDeath=bytes;deathAction=a;break;}
    assert.equal(phase,'fighting','first-run fixture must retire by actual death');
  }
  assert.ok(beforeDeath&&deathAction&&firstId,'first-run gear and lethal boundary required');
  const {m,v5}=migrate(beforeDeath,c),profileId=v5.save.profileId,rev=v5.save.revision;
  activateNativeClaimJournal(m,profileId,rev,0,c,100);
  const first=commitNativeClaimAction(m,{kind:'pickup',profileId,sourceRevision:rev,claimRevision:0,receiptIds:[firstId]},c,100);
  assert.ok(first.state.journal.coverage.inventory.stash.length>0);
  const dead=commitNativeDeath(m,{kind:'gameplay',profileId,sourceRevision:rev,claimRevision:1,action:deathAction},c,100).state;
  const prior=commitNativeRestart(m,{kind:'gameplay',profileId,sourceRevision:dead.lifecycle.save.revision,claimRevision:dead.claimRevision,action:{kind:'restart',seed:77}},c,100).state;
  activateCrossScopeJournal(m,profileId,prior.lifecycle.save.revision,prior.claimRevision,c,100);
  const b={c,m,profileId};run(b,action(b,{kind:'start'}));
  for(let i=0;i<1500;i++){
    const s=open(b),l=s.current.journal.base.lifecycle,t=profileTowerSnapshot(l.save,c);
    const entries=l.rewards.pending.entries.filter(e=>s.remainingActiveReceiptIds.includes(e.fact.receiptId));
    const gear=entries.find(e=>e.equipment.length>0),gem=entries.find(e=>e.additional.some(a=>a.kind==='gem'));
    if(gear&&gem){
      const ids=[...new Set([gear.fact.receiptId,gem.fact.receiptId])].sort();
      const selected=ids.map(id=>entries.find(e=>e.fact.receiptId===id));
      const q=pick(b,ids),bytes=m.read();
      return lootScenario={...b,prior,s,q,bytes,selected,firstId};
    }
    assert.equal(t.phase,'fighting','second-run fixture must produce actual gear and gem');
    run(b,action(b,command(t)));
  }
  throw Error('second-run loot probe exhausted');
}

test('actual cross-run gear and gem pickup preserves prior gear and exact reward identities',()=>{
 const b=actualCrossRunLoot(),m=memory(b.bytes),r=run(b,b.q,m),s=r.state;
 const newItems=b.selected.flatMap(e=>e.equipment.map(d=>d.item));
 const newGems=b.selected.flatMap(e=>e.additional.filter(a=>a.kind==='gem').map(a=>a.gem));
 assert.ok(newItems.length>0&&newGems.length>0);
 assert.equal(s.inventory.equipment.bag.length,0);
 assert.deepEqual(s.inventory.stash,[...b.s.inventory.stash,...newItems]);
 assert.deepEqual(s.inventory.gems,[...b.s.inventory.gems,...newGems]);
 const all=[...s.inventory.equipment.items,...s.inventory.stash].map(i=>i.id);
 assert.equal(new Set(all).size,all.length);
 assert.equal(new Set(s.inventory.gems.map(g=>g.id)).size,s.inventory.gems.length);
 const expected={...b.s.resources};for(const e of b.selected)for(const a of e.additional)if(a.kind==='resource')expected[a.resource]=(expected[a.resource]??0)+a.amount;
 assert.deepEqual(s.resources,expected);assert.equal(s.claimRevision,b.s.claimRevision+1);
 assert.ok(s.claims.some(x=>x.receiptId===b.firstId));
 assert.deepEqual(readCrossScopeJournal(m.read(),b.c,100),s);
 assert.equal(run(b,b.q,m).status,'already-committed');assert.equal(m.writes(),1);
});

test('cross-run combined stash capacity rejects an otherwise valid inner pickup atomically',()=>{
 const b=actualCrossRunLoot(),m=memory(b.bytes),n=b.s.inventory.stash.length;
 const incoming=b.selected.reduce((sum,e)=>sum+e.equipment.length,0);
 // Fit all new equipment in the inner scope, but not prior+new combined.
 const cap=Math.max(n,incoming);
 assert.ok(n>0&&incoming>0&&n+incoming>cap);
 const before=readCrossScopeJournal(b.bytes,b.c,cap);
 assert.deepEqual(before.inventory,b.s.inventory);
 assert.throws(()=>commitCrossScopeAction(m,b.q,b.c,cap),/stash capacity/);
 assert.equal(m.read(),b.bytes);assert.equal(m.writes(),0);
 assert.deepEqual(readCrossScopeJournal(m.read(),b.c,cap),before);
});

test('exact combined stash capacity succeeds and wrong historical receipt cannot pay again',()=>{
 const b=actualCrossRunLoot(),m=memory(b.bytes),cap=b.s.inventory.stash.length+b.selected.reduce((n,e)=>n+e.equipment.length,0);
 const r=commitCrossScopeAction(m,b.q,b.c,cap),s=r.state;
 assert.equal(s.inventory.stash.length,cap);assert.equal(m.writes(),1);
 const after=m.read();
 assert.throws(()=>commitCrossScopeAction(m,{...b.q,claimRevision:s.claimRevision,receiptIds:[b.firstId]},b.c,cap),/prior claim already consumed/);
 assert.equal(m.read(),after);assert.equal(m.writes(),1);
});
// Append to second-retirement.test.mjs after V11 loot acceptance.
import {activateThirdScopeJournal,readThirdScopeJournal,commitThirdScopeAction} from '../src/third-scope-claim.ts';
function thirdSetup(){
  const {b,m,r,q,deadBytes}=terminal();
  // Use the already exercised second-run seed to reduce fixture variability.
  const prior=commitSecondRestart(m,{...q,action:{kind:'restart',seed:77}},b.c,100).state;
  const bytes=m.read(),profileId=b.profileId,rev=prior.terminal.lifecycle.save.revision;
  const migrated=activateThirdScopeJournal(m,profileId,rev,prior.claimRevision,b.c,100);
  return {b,m,c:b.c,profileId,prior,rev,bytes,deadBytes,migrated};
}
const readThird=b=>readThirdScopeJournal(b.m.read(),b.c,100);
const thirdCommand=(b,a)=>{const s=readThird(b);return {kind:'gameplay',profileId:b.profileId,sourceRevision:s.current.journal.base.revision,claimRevision:s.claimRevision,action:a};};
const thirdRun=(b,q,m=b.m)=>commitThirdScopeAction(m,q,b.c,100);
let thirdCache;
function playedThird(){
 if(thirdCache)return thirdCache;
 const b=thirdSetup();thirdRun(b,thirdCommand(b,{kind:'start'}));
 for(let i=0;i<300;i++){
  const s=readThird(b),t=profileTowerSnapshot(s.current.journal.base.lifecycle.save,b.c);
  assert.equal(t.runNumber,3);assert.equal(t.floor,1);
  if(s.remainingActiveReceiptIds.length){
   const id=s.remainingActiveReceiptIds[0],entry=s.current.journal.base.lifecycle.rewards.pending.entries.find(e=>e.fact.receiptId===id);
   assert.ok(entry);const q={kind:'pickup',profileId:b.profileId,sourceRevision:s.current.journal.base.revision,claimRevision:s.claimRevision,receiptIds:[id]},before=b.m.read();
   const r=thirdRun(b,q);return thirdCache={...b,s,id,entry,q,before,after:b.m.read(),r};
  }
  assert.equal(t.phase,'fighting');thirdRun(b,thirdCommand(b,command(t)));
 }
 throw Error('third-run kill fixture exhausted');
}
test('third scope migration preserves both retired scopes and is write-free on retry',()=>{
 const b=thirdSetup(),s=b.migrated.state,w=b.m.writes(),bytes=b.m.read();
 for(const k of ['inventory','resources','claims','claimRevision','expiredOrdinaryIds'])assert.deepEqual(s[k],b.prior[k]);
 assert.deepEqual([...s.remainingArchivedReceiptIds].sort(),[...b.prior.pendingMilestoneIds].sort());
 assert.deepEqual(s.remainingActiveReceiptIds,[]);
 assert.equal(profileTowerSnapshot(s.current.journal.base.lifecycle.save,b.c).runNumber,3);
 assert.equal(activateThirdScopeJournal(b.m,b.profileId,b.rev,b.prior.claimRevision,b.c,100).status,'already-migrated');
 assert.equal(b.m.writes(),w);assert.equal(b.m.read(),bytes);
});
test('third run actual combat pickup preserves old assets and adds exact new rewards',()=>{
 const b=playedThird(),s=b.r.state;
 assert.equal(b.r.status,'committed');assert.equal(s.claimRevision,b.s.claimRevision+1);assert.equal(b.r.pickupAck.claimRevision,s.claimRevision);
 assert.equal(s.claims.length,b.s.claims.length+1);assert.ok(s.claims.some(x=>x.receiptId===b.id));
 for(const old of b.s.claims)assert.deepEqual(s.claims.find(x=>x.receiptId===old.receiptId),old);
 const oldItems=[...b.s.inventory.equipment.items,...b.s.inventory.stash],newItems=[...s.inventory.equipment.items,...s.inventory.stash];
 for(const i of [...oldItems,...b.entry.equipment.map(d=>d.item)])assert.deepEqual(newItems.find(x=>x.id===i.id),i);
 assert.equal(newItems.length,oldItems.length+b.entry.equipment.length);
 const gems=b.entry.additional.filter(a=>a.kind==='gem').map(a=>a.gem);
 assert.deepEqual(s.inventory.gems,[...b.s.inventory.gems,...gems]);
 const resources={...b.s.resources};for(const a of b.entry.additional)if(a.kind==='resource')resources[a.resource]=(resources[a.resource]??0)+a.amount;
 assert.deepEqual(s.resources,resources);assert.ok(!s.remainingActiveReceiptIds.includes(b.id));
 assert.deepEqual(readThirdScopeJournal(b.after,b.c,100),s);
});
test('third scope retries and historical receipt rejection never double-pay',()=>{
 const b=playedThird(),m=memory(b.before),lost={...m,compareAndSwap:(a,z)=>{assert.ok(m.compareAndSwap(a,z));throw Error('lost ack');}};
 assert.throws(()=>thirdRun(b,b.q,lost),/lost ack/);assert.equal(thirdRun(b,b.q,m).status,'already-committed');
 assert.equal(m.writes(),1);const after=m.read(),s=readThirdScopeJournal(after,b.c,100);
 for(const id of [...s.prior.claims.map(x=>x.receiptId),...s.expiredOrdinaryIds])assert.throws(()=>thirdRun(b,{...b.q,claimRevision:s.claimRevision,receiptIds:[id]},m),/historical receipt blocked/);
 assert.equal(m.read(),after);assert.equal(m.writes(),1);
});
test('third scope activation and pickup CAS conflict or stale revision preserve bytes',()=>{
 const b=playedThird(),initial=memory(b.bytes),m=memory(b.before);
 assert.throws(()=>activateThirdScopeJournal({...initial,compareAndSwap:()=>false},b.profileId,b.rev,b.prior.claimRevision,b.c,100),/conflict/);assert.equal(initial.read(),b.bytes);assert.equal(initial.writes(),0);
 assert.throws(()=>thirdRun(b,b.q,{...m,compareAndSwap:()=>false}),/conflict/);
 assert.throws(()=>thirdRun(b,{...b.q,claimRevision:0},m),/stale/);assert.equal(m.read(),b.before);assert.equal(m.writes(),0);
});
test('third scope rejects terminal-only anchor, malformed envelopes and deferred restart',()=>{
 const b=playedThird(),m=memory(b.after),s=readThirdScopeJournal(b.after,b.c,100),raw=JSON.parse(b.after);
 for(const bad of [{...raw,extra:1},{...raw,claimRevision:0},{...raw,anchor:b.deadBytes}])assert.throws(()=>readThirdScopeJournal(canonical(bad),b.c,100));
 assert.throws(()=>activateThirdScopeJournal(memory(b.deadBytes),b.profileId,b.rev,b.prior.claimRevision,b.c,100),/migration identity/);
 assert.throws(()=>readSecondRetirement(b.after,b.c,100));assert.throws(()=>readCrossScopeJournal(b.after,b.c,100));
 assert.throws(()=>thirdRun(b,{kind:'gameplay',profileId:b.profileId,sourceRevision:s.current.journal.base.revision,claimRevision:s.claimRevision,action:{kind:'restart',seed:99}},m),/not enabled/);
 assert.equal(m.read(),b.after);assert.equal(m.writes(),0);
});
// V13 initial safe-phase retreat acceptance; append after V12 tests.
import {readSafeRetreat,commitSafeRetreat} from '../src/safe-retreat.ts';
function safeRetreatFixture(){
 const b=thirdSetup(),source=readThird(b),bytes=b.m.read(),q=thirdCommand(b,{kind:'retreat'});
 return {b,source,bytes,q};
}
test('safe retreat from third-run preparation preserves committed growth and ownership into fourth preparation',()=>{
 const {b,source,bytes,q}=safeRetreatFixture(),m=memory(bytes),l=source.current.journal.base.lifecycle;
 const probe=new MemoryLifecycleJournalStore(canonical(l),b.c),expected=commitLifecycleProfileAction(probe,l.save.revision,{kind:'retreat'},b.c);
 const r=commitSafeRetreat(m,q,b.c,100),s=r.state,t=profileTowerSnapshot(s.lifecycle.save,b.c);
 assert.equal(r.status,'committed');assert.equal(m.writes(),1);assert.equal(t.runNumber,4);assert.equal(t.floor,1);assert.equal(t.phase,'preparation');
 assert.deepEqual(s.lifecycle,expected.journal);assert.deepEqual(r.receipts,expected.receipts);
 assert.deepEqual(s.lifecycle.save.profile,l.save.profile);assert.deepEqual(s.lifecycle.save.survival,l.save.survival);
 for(const k of ['inventory','resources','claims','claimRevision','expiredOrdinaryIds'])assert.deepEqual(s[k],source[k]);
 assert.equal(s.claims.length,2);assert.deepEqual(s.pendingMilestoneIds,[...source.remainingArchivedReceiptIds].sort());
 assert.deepEqual(readSafeRetreat(m.read(),b.c,100),s);
});
test('safe retreat lost acknowledgement retries without a second write and rejects new stale command',()=>{
 const {b,bytes,q}=safeRetreatFixture(),m=memory(bytes),lost={...m,compareAndSwap:(a,z)=>{assert.ok(m.compareAndSwap(a,z));throw Error('lost ack');}};
 assert.throws(()=>commitSafeRetreat(lost,q,b.c,100),/lost ack/);
 const after=m.read(),r=commitSafeRetreat(m,q,b.c,100);assert.equal(r.status,'already-committed');assert.equal(m.writes(),1);assert.equal(m.read(),after);
 assert.throws(()=>commitSafeRetreat(m,{...q,sourceRevision:q.sourceRevision+1},b.c,100),/stale retry/);assert.equal(m.read(),after);
});
test('safe retreat wrong identity, revision or CAS failure preserves source bytes',()=>{
 const {b,bytes,q}=safeRetreatFixture(),m=memory(bytes);
 assert.throws(()=>commitSafeRetreat(m,{...q,profileId:'wrong'},b.c,100),/profile identity/);
 assert.throws(()=>commitSafeRetreat(m,{...q,claimRevision:0},b.c,100),/revision/);
 assert.throws(()=>commitSafeRetreat({...m,compareAndSwap:()=>false},q,b.c,100),/conflict/);
 assert.equal(m.read(),bytes);assert.equal(m.writes(),0);
});
test('safe retreat rejects instant fighting escape and malformed or legacy evidence',()=>{
 const b=playedThird(),m=memory(b.after),s=readThirdScopeJournal(b.after,b.c,100);
 const q={kind:'gameplay',profileId:b.profileId,sourceRevision:s.current.journal.base.revision,claimRevision:s.claimRevision,action:{kind:'retreat'}};
 assert.equal(profileTowerSnapshot(s.current.journal.base.lifecycle.save,b.c).phase,'fighting');
 assert.throws(()=>commitSafeRetreat(m,q,b.c,100),/safe phase/);assert.equal(m.read(),b.after);assert.equal(m.writes(),0);
 const f=safeRetreatFixture(),z=memory(f.bytes);commitSafeRetreat(z,f.q,f.b.c,100);
 const raw=JSON.parse(z.read());
 for(const bad of [{...raw,extra:1},{...raw,sourceRevision:raw.sourceRevision+1},{...raw,source:b.deadBytes},{...raw,source:b.after}])assert.throws(()=>readSafeRetreat(canonical(bad),b.c,100));
 assert.throws(()=>readThirdScopeJournal(z.read(),b.c,100));assert.throws(()=>readSecondRetirement(z.read(),b.c,100));
});
// V13 supplemental tests, append after V13 initial safe-retreat tests.
// Real V10/V11/V12 combat and pickups; no manufactured rewards or checkpoints.
// Fixture viability and strict/runtime acceptance remain gated by isolated CI.
// Select a genuine fighting snapshot using a bounded deterministic seed search.
// Probe with the authoritative V5 writer, then replay the exact actions through
// V10/V11/V12. Never continue a finished encounter, forge loot or edit saves.
function richFirstDeath(){
 const base=fixture(50),c={...base.c,bagCapacity:0},p=base.s.profile;
 const save=createProfile('p1',42,{equipment:p.equipment,gems:p.gems,resources:p.resources},c);
 const store=new MemoryLifecycleJournalStore(createProfileJournal(save,c),c);activateLifecycleJournal(store,0,c);
 const f={c,store};apply(f,{kind:'start'});let firstId;
 for(let i=0;i<1500;i++){
  const j=read(f),t=profileTowerSnapshot(j.save,c);
  assert.equal(t.phase,'fighting','first-run fixture phase');
  firstId??=j.rewards.pending.entries.find(e=>e.fact.kind==='kill'&&e.equipment.length>0)?.fact.receiptId;
  const a=firstId?{kind:'step'}:command(t),bytes=store.read(),out=apply(f,a);
  if(profileTowerSnapshot(out.journal.save,c).phase==='defeated'){
   assert.ok(firstId);
   const {m,v5}=migrate(bytes,c),profileId=v5.save.profileId,sourceRevision=v5.save.revision;
   activateNativeClaimJournal(m,profileId,sourceRevision,0,c,100);
   commitNativeClaimAction(m,{kind:'pickup',profileId,sourceRevision,claimRevision:0,receiptIds:[firstId]},c,100);
   const dead=commitNativeDeath(m,{kind:'gameplay',profileId,sourceRevision,claimRevision:1,action:a},c,100).state;
   return {c,m,profileId,dead,firstId};
  }
 }
 throw Error('rich first death fixture exhausted');
}
function probeRun(l,c,seed,wantLootDeath){
 const store=new MemoryLifecycleJournalStore(canonical(l),c),f={store,c};
 apply(f,{kind:'restart',seed});const actions=[{kind:'start'}];apply(f,actions[0]);
 let selected,pickupAt;
 for(let i=0;i<1500;i++){
  const j=read(f),t=profileTowerSnapshot(j.save,c);
  if(t.phase!=='fighting')return wantLootDeath?null:(t.phase==='floor-cleared'?{seed,actions,final:j}:null);
  if(wantLootDeath&&!selected){
   const entries=j.rewards.pending.entries.filter(e=>e.fact.kind==='kill');
   const gear=entries.find(e=>e.equipment.length>0),gem=entries.find(e=>e.additional.some(a=>a.kind==='gem'));
   if(gear&&gem){selected=[...new Set([gear.fact.receiptId,gem.fact.receiptId])].sort();pickupAt=actions.length;}
  }
  const a=wantLootDeath&&selected?{kind:'step'}:command(t);
  actions.push(a);const out=apply(f,a).journal;
  const phase=profileTowerSnapshot(out.save,c).phase;
  if(phase==='defeated')return wantLootDeath&&selected?{seed,actions,selected,pickupAt,final:out}:null;
  if(phase==='floor-cleared'||phase==='completed')return !wantLootDeath&&phase==='floor-cleared'?{seed,actions,final:out}:null;
 }
 return null;
}
function selectProbe(l,c,wantLootDeath){
 const seeds=[77,42,1,2,3,4,5,6,7,8,9,10,11,12,13,14];
 for(const seed of seeds){const p=probeRun(l,c,seed,wantLootDeath);if(p)return p;}
 throw Error(wantLootDeath?'no actual pre-clear gear/gem and lethal boundary in 16 seeds':'no actual third clear in 16 seeds');
}
let richThirdPreparation;
function richThirdFixture(){
 if(richThirdPreparation)return richThirdPreparation;
 const b=richFirstDeath(),{m,c,profileId,dead}=b,plan=selectProbe(dead.lifecycle,c,true);
 const prior=commitNativeRestart(m,{kind:'gameplay',profileId,sourceRevision:dead.lifecycle.save.revision,claimRevision:dead.claimRevision,action:{kind:'restart',seed:plan.seed}},c,100).state;
 activateCrossScopeJournal(m,profileId,prior.lifecycle.save.revision,prior.claimRevision,c,100);
 let claimed,items,gems,d;
 for(let i=0;i<plan.actions.length;i++){
  if(i===plan.pickupAt){
   const s=open(b),l=s.current.journal.base.lifecycle;
   assert.equal(profileTowerSnapshot(l.save,c).phase,'fighting','loot pickup must precede death and clear');
   const entries=plan.selected.map(id=>l.rewards.pending.entries.find(e=>e.fact.receiptId===id));assert.ok(entries.every(Boolean));
   items=entries.flatMap(e=>e.equipment.map(x=>x.item));gems=entries.flatMap(e=>e.additional.filter(a=>a.kind==='gem').map(a=>a.gem));
   assert.ok(items.length>0&&gems.length>0);
   claimed=run(b,pick(b,plan.selected)).state;
  }
  const a=plan.actions[i],q=action(b,a);
  if(i===plan.actions.length-1){assert.ok(claimed);d=commitSecondDeath(m,q,c,100).state;assert.deepEqual(d.terminal.lifecycle,plan.final);}
  else run(b,q);
 }
 assert.ok(d&&claimed);
 const clearPlan=selectProbe(d.terminal.lifecycle,c,false);
 const r=commitSecondRestart(m,{kind:'gameplay',profileId,sourceRevision:d.terminal.lifecycle.save.revision,claimRevision:d.claimRevision,action:{kind:'restart',seed:clearPlan.seed}},c,100).state;
 const start=activateThirdScopeJournal(m,profileId,r.terminal.lifecycle.save.revision,r.claimRevision,c,100).state;
 return richThirdPreparation={...b,claimed,d,r,start,bytes:m.read(),items,gems,clearPlan};
}
let richClear;
function richClearFixture(){
 if(richClear)return richClear;
 const b=richThirdFixture(),m=memory(b.bytes),f={...b,m};
 for(const a of b.clearPlan.actions)thirdRun(f,thirdCommand(f,a));
 const s=readThird(f),l=s.current.journal.base.lifecycle,t=profileTowerSnapshot(l.save,b.c);
 assert.deepEqual(l,b.clearPlan.final);assert.equal(t.phase,'floor-cleared');assert.equal(t.runNumber,3);assert.equal(t.floor,1);assert.ok(l.save.survival.frontier>0);
 const entries=l.rewards.pending.entries.filter(e=>s.remainingActiveReceiptIds.includes(e.fact.receiptId));
 const ordinary=entries.filter(e=>e.fact.kind==='kill'),milestones=entries.filter(e=>e.fact.kind==='first-clear');
 assert.ok(ordinary.length>=2);assert.ok(milestones.length>0);
 return richClear={...f,clearBytes:m.read(),ordinary,milestones};
}
function richPickup(b,ids){
 const s=readThird(b);
 return thirdRun(b,{kind:'pickup',profileId:b.profileId,sourceRevision:s.current.journal.base.revision,claimRevision:s.claimRevision,receiptIds:[...ids].sort()});
}
test('actual second-run new gear and gems survive second death, restart and third activation exactly',()=>{
 const b=richThirdFixture();
 for(const s of [b.d,b.r,b.start])for(const key of ['inventory','resources','claims','claimRevision'])assert.deepEqual(s[key],b.claimed[key]);
 for(const item of b.items)assert.deepEqual([...b.start.inventory.equipment.items,...b.start.inventory.stash].find(i=>i.id===item.id),item);
 for(const gem of b.gems)assert.deepEqual(b.start.inventory.gems.find(g=>g.id===gem.id),gem);
 assert.equal(b.r.terminal.lifecycle.save.profile.deathCount,2);
 assert.equal(profileTowerSnapshot(b.start.current.journal.base.lifecycle.save,b.c).runNumber,3);
});
test('actual third floor clear retreat retains positive streak and claimed loot, expires remaining kills, preserves unclaimed milestone',()=>{
 const b=richClearFixture(),m=memory(b.clearBytes),f={...b,m};
 richPickup(f,[b.ordinary[0].fact.receiptId]);
 const before=readThird(f),l=before.current.journal.base.lifecycle,bytes=m.read(),q=thirdCommand(f,{kind:'retreat'});
 const expectedExpired=[...before.expiredOrdinaryIds,...b.ordinary.slice(1).map(e=>e.fact.receiptId)].sort();
 const expectedMilestones=[...before.remainingArchivedReceiptIds,...b.milestones.map(e=>e.fact.receiptId)].sort();
 assert.ok(expectedExpired.length>before.expiredOrdinaryIds.length);assert.ok(expectedMilestones.length>0);
 const w=m.writes(),r=commitSafeRetreat(m,q,b.c,100),s=r.state;
 assert.equal(r.status,'committed');assert.equal(m.writes(),w+1);
 const t=profileTowerSnapshot(s.lifecycle.save,b.c);assert.equal(t.runNumber,4);assert.equal(t.floor,1);assert.equal(t.phase,'preparation');
 for(const key of ['inventory','resources','claims','claimRevision'])assert.deepEqual(s[key],before[key]);
 assert.deepEqual(s.lifecycle.save.survival,l.save.survival);assert.ok(s.lifecycle.save.survival.frontier>0);
 assert.deepEqual(s.lifecycle.save.profile,l.save.profile);
 assert.deepEqual(s.expiredOrdinaryIds,expectedExpired);assert.deepEqual(s.pendingMilestoneIds,expectedMilestones);
 assert.ok(s.pendingMilestoneIds.every(id=>s.lifecycle.retention.entries.some(e=>e.fact.receiptId===id)));
 assert.ok(!s.expiredOrdinaryIds.includes(b.ordinary[0].fact.receiptId));
 assert.deepEqual(readSafeRetreat(m.read(),b.c,100),s);assert.notEqual(m.read(),bytes);
});
test('actual claimed first-clear milestone remains consumed after clear retreat and CAS failure is atomic',()=>{
 const b=richClearFixture(),m=memory(b.clearBytes),f={...b,m};
 const ids=b.milestones.map(e=>e.fact.receiptId);richPickup(f,ids);
 const before=readThird(f),q=thirdCommand(f,{kind:'retreat'}),bytes=m.read(),w=m.writes();
 assert.throws(()=>commitSafeRetreat({...m,compareAndSwap:()=>false},q,b.c,100),/conflict/);
 assert.equal(m.read(),bytes);assert.equal(m.writes(),w);
 const s=commitSafeRetreat(m,q,b.c,100).state;
 for(const id of ids){assert.ok(s.claims.some(x=>x.receiptId===id));assert.ok(!s.pendingMilestoneIds.includes(id));assert.ok(s.lifecycle.retention.entries.some(e=>e.fact.receiptId===id));}
 for(const key of ['inventory','resources','claims','claimRevision'])assert.deepEqual(s[key],before[key]);
 assert.deepEqual(s.lifecycle.save.survival,before.current.journal.base.lifecycle.save.survival);
 assert.deepEqual(readSafeRetreat(m.read(),b.c,100),s);
});
// Append to second-retirement.test.mjs after V13 supplemental acceptance.
import {readCombatExtraction,commitCombatExtraction} from '../src/combat-extraction.ts';
function extractionFixture(){
 const b=playedThird(),m=memory(b.after),s=readThirdScopeJournal(b.after,b.c,100),l=s.current.journal.base.lifecycle;
 const q={kind:'gameplay',profileId:b.profileId,sourceRevision:l.save.revision,claimRevision:s.claimRevision,action:{kind:'begin-extraction'}};
 return {b,m,s,l,q};
}
function extractCommand(b,s,a){return {kind:'gameplay',profileId:b.profileId,sourceRevision:s.projection.lifecycle.save.revision,claimRevision:s.claimRevision,action:a};}
test('combat extraction begin and cancel match authoritative lifecycle without altering assets',()=>{
 const {b,m,s,l,q}=extractionFixture(),probe=new MemoryLifecycleJournalStore(canonical(l),b.c);
 const expected=commitLifecycleProfileAction(probe,l.save.revision,q.action,b.c);
 const r=commitCombatExtraction(m,q,b.c,100),start=r.state;
 assert.equal(start.phase,'channeling');assert.deepEqual(start.projection.lifecycle,expected.journal);assert.equal(m.writes(),1);
 const t=profileTowerSnapshot(start.projection.lifecycle.save,b.c);assert.equal(t.extractionStartedTick,t.arena.tick);
 const a={kind:'cancel-extraction'},next=commitLifecycleProfileAction(probe,expected.journal.save.revision,a,b.c);
 const end=commitCombatExtraction(m,extractCommand(b,start,a),b.c,100).state;
 assert.equal(end.phase,'interrupted');assert.deepEqual(end.projection.lifecycle,next.journal);assert.equal(m.writes(),2);
 for(const key of ['inventory','resources','claims','claimRevision','expiredOrdinaryIds'])assert.deepEqual(end[key],s[key]);
 assert.deepEqual(readCombatExtraction(m.read(),b.c,100),end);
});
test('combat extraction actual step matches lifecycle oracle and preserves committed ownership',()=>{
 const {b,m,s,l,q}=extractionFixture(),probe=new MemoryLifecycleJournalStore(canonical(l),b.c);
 const expected=commitLifecycleProfileAction(probe,l.save.revision,q.action,b.c),start=commitCombatExtraction(m,q,b.c,100).state;
 const a={kind:'step'},oracle=commitLifecycleProfileAction(probe,expected.journal.save.revision,a,b.c),end=commitCombatExtraction(m,extractCommand(b,start,a),b.c,100).state;
 assert.deepEqual(end.projection.lifecycle,oracle.journal);assert.deepEqual(end.projection.receipts,oracle.receipts);
 const t=profileTowerSnapshot(oracle.journal.save,b.c),phase=t.phase==='defeated'?'dead':t.phase==='floor-cleared'||t.phase==='completed'?'cleared':t.phase==='preparation'?'retreated':t.extractionStartedTick===null?'interrupted':'channeling';
 assert.equal(end.phase,phase);for(const key of ['inventory','resources','claims','claimRevision'])assert.deepEqual(end[key],s[key]);
 assert.deepEqual(readCombatExtraction(m.read(),b.c,100),end);
});
test('combat extraction CAS and lost acknowledgement retry are atomic',()=>{
 const {b,m,q}=extractionFixture(),before=m.read();assert.throws(()=>commitCombatExtraction({...m,compareAndSwap:()=>false},q,b.c,100),/conflict/);assert.equal(m.read(),before);assert.equal(m.writes(),0);
 const lost={...m,compareAndSwap:(a,z)=>{assert.ok(m.compareAndSwap(a,z));throw Error('lost ack');}};
 assert.throws(()=>commitCombatExtraction(lost,q,b.c,100),/lost ack/);const r=commitCombatExtraction(m,q,b.c,100);assert.equal(r.status,'already-committed');assert.equal(m.writes(),1);
 const cancel=extractCommand(b,r.state,{kind:'cancel-extraction'});assert.throws(()=>commitCombatExtraction(lost,cancel,b.c,100),/lost ack/);assert.equal(commitCombatExtraction(m,cancel,b.c,100).status,'already-committed');assert.equal(m.writes(),2);
});
test('combat extraction rejects malformed evidence, wrong profile and commands after cancel',()=>{
 const {b,m,q}=extractionFixture(),before=m.read();assert.throws(()=>commitCombatExtraction(m,{...q,profileId:'wrong'},b.c,100),/identity/);assert.equal(m.read(),before);
 const start=commitCombatExtraction(m,q,b.c,100).state,end=commitCombatExtraction(m,extractCommand(b,start,{kind:'cancel-extraction'}),b.c,100).state,bytes=m.read(),raw=JSON.parse(bytes);
 for(const bad of [{...raw,extra:1},{...raw,claimRevision:0},{...raw,actions:[{kind:'step'}]},{...raw,actions:[...raw.actions,{kind:'step'}]}])assert.throws(()=>readCombatExtraction(canonical(bad),b.c,100));
 assert.throws(()=>commitCombatExtraction(m,extractCommand(b,end,{kind:'step'}),b.c,100),/ended/);assert.throws(()=>readThirdScopeJournal(bytes,b.c,100));assert.equal(m.read(),bytes);assert.equal(m.writes(),2);
});
// V14 outcome supplement: deterministic V5 combat oracles, then exact V12
// replay to the selected source. No edited arena/checkpoint or manufactured loot.
// Full channel reconstruction is tested from a validated action prefix; only
// begin, one mid-channel step and the terminal step are CAS-published here.
import {EXTRACTION_TICKS as V14_TICKS} from '../src/tower.ts';
function extractionReplay(b,actions){
 const m=memory(b.bytes),f={...b,m};
 for(const a of actions)thirdRun(f,thirdCommand(f,a));
 const s=readThird(f),l=s.current.journal.base.lifecycle;
 assert.equal(profileTowerSnapshot(l.save,b.c).phase,'fighting');
 return {b:f,m,s,l,q:thirdCommand(f,{kind:'begin-extraction'})};
}
function extractionProbe(b,actions){
 const s=readThirdScopeJournal(b.bytes,b.c,100),store=new MemoryLifecycleJournalStore(canonical(s.current.journal.base.lifecycle),b.c),f={c:b.c,store};
 for(const a of actions)apply(f,a);
 return f;
}
function findRetreatSource(){
 const b=richThirdFixture();
 // Move away before channeling. Try a bounded set of legal directions and
 // durations, retaining only an observed exact 90-tick successful channel.
 for(const duration of [40,80,120])for(const movement of [{x:1,y:0},{x:-1,y:0},{x:0,y:1},{x:0,y:-1}]){
  const actions=[{kind:'start'},...Array.from({length:duration},()=>({kind:'step',movement}))];
  const f=extractionProbe(b,[{kind:'start'}]);let valid=true;
  for(const a of actions.slice(1)){
   const z=apply(f,a).journal;if(profileTowerSnapshot(z.save,b.c).phase!=='fighting'){valid=false;break;}
  }
  if(!valid)continue;
  const source=read(f),start=apply(f,{kind:'begin-extraction'}).journal;
  let final,mid,prefix;const beginTick=profileTowerSnapshot(start.save,b.c).extractionStartedTick;
  for(let i=1;i<=V14_TICKS;i++){
   const r=apply(f,{kind:'step'}),t=profileTowerSnapshot(r.journal.save,b.c);
   if(i===35)mid=r.journal;
   if(i===V14_TICKS-1)prefix=r.journal;
   if(i===V14_TICKS&&t.phase==='preparation'&&r.receipts.some(x=>x.kind==='retreat')){final=r;break;}
   if(t.phase!=='fighting'||t.extractionStartedTick!==beginTick)break;
  }
  if(final){assert.ok(mid&&prefix);return {b,actions,source,start,mid,prefix,final};}
 }
 throw Error('no actual successful 90-tick third-run channel in bounded probe');
}
test('actual 90-tick extraction reconstruction and final CAS retain all permanent assets',()=>{
 const p=findRetreatSource(),{b,m,s,l,q}=extractionReplay(p.b,p.actions);
 assert.deepEqual(l,p.source);
 const writesBefore=m.writes();assert.equal(writesBefore,p.actions.length,'fixture replay writes');
 const begin=commitCombatExtraction(m,q,b.c,100).state;
 assert.deepEqual(begin.projection.lifecycle,p.start);
 const first=commitCombatExtraction(m,extractCommand(b,begin,{kind:'step'}),b.c,100).state;
 assert.equal(first.phase,'channeling');assert.equal(m.writes(),writesBefore+2,'begin and tick each publish once');
 const prefixBytes=n=>canonical({...begin.envelope,actions:[{kind:'begin-extraction'},...Array.from({length:n},()=>({kind:'step'}))]});
 const mid=readCombatExtraction(prefixBytes(35),b.c,100);assert.equal(mid.phase,'channeling');assert.deepEqual(mid.projection.lifecycle,p.mid);
 const bytes=prefixBytes(V14_TICKS-1),terminalStore=memory(bytes),startTime=performance.now();
 const before=readCombatExtraction(bytes,b.c,100),rebuildMs=performance.now()-startTime;
 assert.equal(before.phase,'channeling');assert.deepEqual(before.projection.lifecycle,p.prefix);
 const t=profileTowerSnapshot(before.projection.lifecycle.save,b.c);assert.equal(t.arena.tick-t.extractionStartedTick,V14_TICKS-1);
 const finalCommand=extractCommand(b,before,{kind:'step'});
 // This is a real CAS from validated 89-tick proof, not 89 sequential writes.
 const r=commitCombatExtraction(terminalStore,finalCommand,b.c,100),end=r.state;
 assert.equal(end.phase,'retreated');assert.deepEqual(end.projection.lifecycle,p.final.journal);assert.deepEqual(r.receipts,p.final.receipts);
 const z=profileTowerSnapshot(end.projection.lifecycle.save,b.c);assert.equal(z.runNumber,4);assert.equal(z.floor,1);assert.equal(z.phase,'preparation');
 for(const k of ['inventory','resources','claims','claimRevision'])assert.deepEqual(end[k],s[k]);
 assert.deepEqual(end.projection.lifecycle.save.survival,l.save.survival);
 assert.equal(end.projection.lifecycle.save.profile.deathCount,l.save.profile.deathCount);
 assert.equal(end.remainingActiveReceiptIds.length,0);
 assert.equal(terminalStore.writes(),1);
 assert.equal(commitCombatExtraction(terminalStore,finalCommand,b.c,100).status,'already-committed');assert.equal(terminalStore.writes(),1);
 console.log('V14 89-tick proof reconstruction ms='+rebuildMs.toFixed(1)+' chars='+bytes.length+' (diagnostic only)');
});
function findDamageSource(lethal){
 const b=lethal?thirdSetup():richThirdFixture(),prep=b.migrated?b.m.read():b.bytes;
 // thirdSetup returns pre-activation bytes in b.bytes; use actual active V12.
 const fbase={...b,bytes:prep},f=extractionProbe(fbase,[{kind:'start'}]),actions=[{kind:'start'}];
 for(let i=0;i<1000;i++){
  const before=read(f),a=profileTowerSnapshot(before.save,b.c);
  if(a.phase!=='fighting')break;
  const r=apply(f,{kind:'step'}),z=profileTowerSnapshot(r.journal.save,b.c);
  const hit=z.arena!==null&&(z.arena.life<a.arena.life||z.arena.shield<a.arena.shield);
  if((lethal&&z.phase==='defeated')||(!lethal&&z.phase==='fighting'&&hit)){
   const probe=new MemoryLifecycleJournalStore(canonical(before),b.c);
   const begin=commitLifecycleProfileAction(probe,before.save.revision,{kind:'begin-extraction'},b.c).journal;
   const end=commitLifecycleProfileAction(probe,begin.save.revision,{kind:'step'},b.c);
   return {b:fbase,actions,source:before,begin,end};
  }
  actions.push({kind:'step'});
 }
 throw Error(lethal?'no actual lethal tick':'no actual nonlethal damage tick');
}
function verifyDamageOutcome(lethal){
 const p=findDamageSource(lethal),{b,m,s,l,q}=extractionReplay(p.b,p.actions);
 assert.deepEqual(l,p.source);
 const writesBefore=m.writes();assert.equal(writesBefore,p.actions.length,'fixture replay writes');
 const start=commitCombatExtraction(m,q,b.c,100).state;assert.deepEqual(start.projection.lifecycle,p.begin);
 const r=commitCombatExtraction(m,extractCommand(b,start,{kind:'step'}),b.c,100),end=r.state;
 assert.equal(end.phase,lethal?'dead':'interrupted');assert.deepEqual(end.projection.lifecycle,p.end.journal);assert.deepEqual(r.receipts,p.end.receipts);
 assert.ok(r.receipts.every(x=>x.kind!=='retreat'));
 for(const k of ['inventory','resources','claims','claimRevision'])assert.deepEqual(end[k],s[k]);
 assert.equal(m.writes(),writesBefore+2,'begin and outcome each publish once');assert.deepEqual(readCombatExtraction(m.read(),b.c,100),end);
 if(lethal){assert.equal(end.projection.lifecycle.save.profile.deathCount,l.save.profile.deathCount+1);assert.equal(end.projection.lifecycle.save.survival.frontier,0);assert.equal(end.projection.lifecycle.save.survival.cycle,l.save.survival.cycle+1);assert.ok(r.receipts.some(x=>x.kind==='death'));}
 else {const a=profileTowerSnapshot(start.projection.lifecycle.save,b.c).arena,z=profileTowerSnapshot(end.projection.lifecycle.save,b.c).arena;assert.ok(z.life<a.life||z.shield<a.shield);assert.equal(end.projection.lifecycle.save.profile.deathCount,l.save.profile.deathCount);}
}
test('actual nonlethal damage interrupts extraction without losing committed ownership',()=>verifyDamageOutcome(false));
test('actual lethal tick during extraction uses death rather than retreat and preserves ownership',()=>verifyDamageOutcome(true));
test('real third-run clear takes precedence over extraction cancellation by cast',()=>{
 const b=richThirdFixture(),actions=b.clearPlan.actions;
 const f=extractionReplay(b,actions.slice(0,-1)),{m,s,l,q}=f;
 const probe=new MemoryLifecycleJournalStore(canonical(l),b.c);
 const begin=commitLifecycleProfileAction(probe,l.save.revision,{kind:'begin-extraction'},b.c).journal;
 const a=actions.at(-1),expected=commitLifecycleProfileAction(probe,begin.save.revision,a,b.c);
 assert.equal(profileTowerSnapshot(expected.journal.save,b.c).phase,'floor-cleared');
 const start=commitCombatExtraction(m,q,b.c,100).state,end=commitCombatExtraction(m,extractCommand(b,start,a),b.c,100).state;
 assert.equal(end.phase,'cleared');assert.deepEqual(end.projection.lifecycle,expected.journal);
 assert.ok(end.projection.receipts.some(x=>x.kind==='first-clear'));assert.ok(end.projection.receipts.every(x=>x.kind!=='retreat'));
 for(const k of ['inventory','resources','claims','claimRevision'])assert.deepEqual(end[k],s[k]);
 assert.ok(end.projection.lifecycle.save.survival.frontier>0);
});
test('actual movement and skill input terminate channel while zero movement does not force cancellation',()=>{
 for(const a of [{kind:'step',movement:{x:1,y:0}},{kind:'step',command:{skillId:'g0',aim:{x:100,y:0}}},{kind:'step',movement:{x:0,y:0}}]){
  const {b,m,s,l,q}=extractionFixture(),probe=new MemoryLifecycleJournalStore(canonical(l),b.c);
  const begin=commitLifecycleProfileAction(probe,l.save.revision,{kind:'begin-extraction'},b.c).journal;
  const expected=commitLifecycleProfileAction(probe,begin.save.revision,a,b.c);
  const start=commitCombatExtraction(m,q,b.c,100).state,end=commitCombatExtraction(m,extractCommand(b,start,a),b.c,100).state,t=profileTowerSnapshot(expected.journal.save,b.c);
  assert.deepEqual(end.projection.lifecycle,expected.journal);
  if(a.command||a.movement.x!==0)assert.notEqual(end.phase,'channeling');
  else if(t.extractionStartedTick!==null)assert.equal(end.phase,'channeling');
  for(const k of ['inventory','resources','claims','claimRevision'])assert.deepEqual(end[k],s[k]);
 }
});
// Candidate tests; append after V14 initial integration (outcome supplement
// need not be present). All sources come from actual committed transactions.
import {planExtractionResume,commitExtractionResume} from '../src/resume-extraction.ts';
function resumeRequest(b,s,bytes){return {profileId:b.profileId,sourceRevision:s.projection.lifecycle.save.revision,claimRevision:s.claimRevision,expectedBytes:bytes};}
function cancelledForResume(){
 const {b,m,q}=extractionFixture();
 const start=commitCombatExtraction(m,q,b.c,100).state;
 const end=commitCombatExtraction(m,extractCommand(b,start,{kind:'cancel-extraction'}),b.c,100).state;
 const bytes=m.read();return {b,m,end,bytes,q:resumeRequest(b,end,bytes)};
}
function assertResumeParity(old,s){
 for(const k of ['inventory','resources','claims','claimRevision','expiredOrdinaryIds','remainingActiveReceiptIds','remainingArchivedReceiptIds'])assert.deepEqual(s[k],old[k]);
 assert.deepEqual(s.current.journal.base.lifecycle,old.projection.lifecycle);
 assert.deepEqual(s.current.journal.batches,old.source.current.journal.batches);
 assert.equal(s.envelope.anchor,old.source.envelope.anchor);
 assert.equal(s.current.envelope.last,null);
}
test('cancelled extraction resumes actual combat with unchanged ownership and exact lifecycle',()=>{
 const {b,m,end,bytes,q}=cancelledForResume(),w=m.writes(),plan=planExtractionResume(bytes,b.c,100);
 const r=commitExtractionResume(m,q,b.c,100);assert.equal(r.status,'committed');assert.equal(m.writes(),w+1);assert.equal(m.read(),plan.bytes);assertResumeParity(end,r.state);
 const t=profileTowerSnapshot(end.projection.lifecycle.save,b.c),a=command(t),probe=new MemoryLifecycleJournalStore(canonical(end.projection.lifecycle),b.c);
 const expected=commitLifecycleProfileAction(probe,q.sourceRevision,a,b.c);
 // The regular V12 writer can continue only on nonterminal same-scope steps.
 assert.ok(['fighting','floor-cleared','completed'].includes(profileTowerSnapshot(expected.journal.save,b.c).phase));
 const f={...b,m},after=thirdRun(f,thirdCommand(f,a)).state;
 assert.deepEqual(after.current.journal.base.lifecycle,expected.journal);
 for(const k of ['inventory','resources','claims','claimRevision'])assert.deepEqual(after[k],r.state[k]);
 const final=m.read(),n=m.writes();assert.throws(()=>commitExtractionResume(m,q,b.c,100),/stale source/);assert.equal(m.read(),final);assert.equal(m.writes(),n);
});
test('clear during extraction resumes normal first-clear pickup exactly once',()=>{
 const b=richThirdFixture(),m=memory(b.bytes),f={...b,m},actions=b.clearPlan.actions;
 for(const a of actions.slice(0,-1))thirdRun(f,thirdCommand(f,a));
 const start=commitCombatExtraction(m,thirdCommand(f,{kind:'begin-extraction'}),b.c,100).state;
 const end=commitCombatExtraction(m,extractCommand(b,start,actions.at(-1)),b.c,100).state;
 assert.equal(end.phase,'cleared');
 const r=commitExtractionResume(m,resumeRequest(b,end,m.read()),b.c,100);assertResumeParity(end,r.state);
 const l=r.state.current.journal.base.lifecycle,id=l.rewards.pending.entries.find(e=>e.fact.kind==='first-clear'&&r.state.remainingActiveReceiptIds.includes(e.fact.receiptId))?.fact.receiptId;
 assert.ok(id);const q={kind:'pickup',profileId:b.profileId,sourceRevision:l.save.revision,claimRevision:r.state.claimRevision,receiptIds:[id]};
 const w=m.writes(),out=thirdRun(f,q);assert.equal(out.status,'committed');assert.ok(out.state.claims.some(x=>x.receiptId===id));assert.ok(!out.state.remainingActiveReceiptIds.includes(id));assert.equal(out.state.claimRevision,r.state.claimRevision+1);
 assert.equal(thirdRun(f,q).status,'already-committed');assert.equal(m.writes(),w+1);assert.deepEqual(readThird(f),out.state);
});
test('same-scope resume CAS conflict and lost acknowledgement are atomic',()=>{
 const {b,bytes,q,end}=cancelledForResume(),m=memory(bytes);
 assert.throws(()=>commitExtractionResume({...m,compareAndSwap:()=>false},q,b.c,100),/conflict/);assert.equal(m.read(),bytes);assert.equal(m.writes(),0);
 const lost={...m,compareAndSwap:(a,z)=>{assert.ok(m.compareAndSwap(a,z));throw Error('lost ack');}};
 assert.throws(()=>commitExtractionResume(lost,q,b.c,100),/lost ack/);
 const after=m.read(),r=commitExtractionResume(m,q,b.c,100);assert.equal(r.status,'already-committed');assertResumeParity(end,r.state);assert.equal(m.read(),after);assert.equal(m.writes(),1);
});
test('resume rejects active channel, malformed source and wrong identity without writes',()=>{
 const {b,m,q}=extractionFixture(),start=commitCombatExtraction(m,q,b.c,100).state,active=m.read(),w=m.writes();
 assert.throws(()=>commitExtractionResume(m,resumeRequest(b,start,active),b.c,100),/ended channel/);assert.equal(m.read(),active);assert.equal(m.writes(),w);
 const f=cancelledForResume(),z=memory(f.bytes);
 for(const bad of [{...f.q,profileId:'wrong'},{...f.q,sourceRevision:f.q.sourceRevision+1},{...f.q,claimRevision:0},{...f.q,expectedBytes:canonical({...JSON.parse(f.bytes),extra:1})}])assert.throws(()=>commitExtractionResume(z,bad,f.b.c,100));
 assert.equal(z.read(),f.bytes);assert.equal(z.writes(),0);
});
// V15 supplemental gate, append after resume-extraction.append.mjs.txt.
// Actual V12/V14/V15 writes only. Repeated same-encounter recovery must not
// retain nested extraction proof or reissue an accepted pickup.
function repeatResumeCycle(b,m){
 const f={...b,m},before=readThird(f),l=before.current.journal.base.lifecycle;
 const q=thirdCommand(f,{kind:'begin-extraction'});
 const start=commitCombatExtraction(m,q,b.c,100).state;
 const end=commitCombatExtraction(m,extractCommand(b,start,{kind:'cancel-extraction'}),b.c,100).state;
 const proof=m.read(),resume=resumeRequest(b,end,proof),w=m.writes();
 const r=commitExtractionResume(m,resume,b.c,100);
 assert.equal(r.status,'committed');assert.equal(m.writes(),w+1);
 assert.equal(commitExtractionResume(m,resume,b.c,100).status,'already-committed');assert.equal(m.writes(),w+1);
 assertResumeParity(end,r.state);
 const raw=JSON.parse(m.read());
 assert.equal(raw.schemaVersion,12);assert.deepEqual(Object.keys(raw).sort(),['anchor','claimRevision','current','schemaVersion']);
 assert.equal(raw.anchor,before.envelope.anchor);assert.equal(JSON.parse(raw.current).schemaVersion,7);
 assert.equal(r.state.current.journal.base.revision,l.save.revision+2);
 assert.deepEqual(r.state.current.journal.base.lifecycle.save.profile,l.save.profile);
 assert.deepEqual(r.state.current.journal.base.lifecycle.save.ledger,l.save.ledger);
 assert.deepEqual(r.state.current.journal.base.lifecycle.save.survival,l.save.survival);
 for(const k of ['inventory','resources','claims','claimRevision','remainingActiveReceiptIds','remainingArchivedReceiptIds','expiredOrdinaryIds'])assert.deepEqual(r.state[k],before[k]);
 return {resume,proof,state:r.state,bytes:m.read()};
}
test('three repeated extraction cancellations and resumes retain one V12 anchor and never nest channel proofs',()=>{
 const {b,m,s}=extractionFixture(),w=m.writes(),initial=m.read(),revisions=[];
 const rounds=[];
 for(let i=0;i<3;i++){
  const r=repeatResumeCycle(b,m);rounds.push(r);revisions.push(r.state.current.journal.base.revision);
  assert.equal(r.state.envelope.anchor,s.envelope.anchor);
  assert.ok(r.bytes.length<r.proof.length,'resumed checkpoint must omit full channel proof');
 }
 assert.deepEqual(revisions,[2,4,6].map(n=>s.current.journal.base.revision+n));
 assert.equal(m.writes(),w+9);assert.notEqual(m.read(),initial);
 assert.deepEqual(readThirdScopeJournal(m.read(),b.c,100),rounds.at(-1).state);
 const bytes=m.read(),n=m.writes();
 for(const old of rounds.slice(0,-1))assert.throws(()=>commitExtractionResume(m,old.resume,b.c,100),/stale source/);
 assert.equal(m.read(),bytes);assert.equal(m.writes(),n);
 const t=profileTowerSnapshot(rounds.at(-1).state.current.journal.base.lifecycle.save,b.c);
 assert.equal(t.extractionStartedTick,null);assert.equal(t.phase,'fighting');
});
test('repeated resume preserves consumed receipt rights across all three scopes and refuses replay',()=>{
 const {b,m,s}=extractionFixture();assert.ok(s.claims.length>=3);
 const first=repeatResumeCycle(b,m),second=repeatResumeCycle(b,m),f={...b,m};
 const before=m.read(),w=m.writes(),now=readThird(f);
 assert.deepEqual(now.claims,s.claims);assert.deepEqual(now.inventory,s.inventory);assert.deepEqual(now.resources,s.resources);
 for(const id of s.claims.map(x=>x.receiptId)){
  const q={kind:'pickup',profileId:b.profileId,sourceRevision:now.current.journal.base.revision,claimRevision:now.claimRevision,receiptIds:[id]};
  assert.throws(()=>thirdRun(f,q));assert.equal(m.read(),before);assert.equal(m.writes(),w);
 }
 assert.throws(()=>commitExtractionResume(m,first.resume,b.c,100),/stale source/);
 assert.equal(commitExtractionResume(m,second.resume,b.c,100).status,'already-committed');
 assert.equal(m.read(),before);assert.equal(m.writes(),w);
});
// A validated per-transaction prefix must produce exactly the same successor
// as a full cold read. No saved prefix or caller-supplied cache is trusted.
test('V14.1 prefix reuse preserves cold replay parity, exact CAS and retry',()=>{
 const {b,m,q}=extractionFixture();
 let s=commitCombatExtraction(m,q,b.c,100).state;
 assert.deepEqual(readCombatExtraction(m.read(),b.c,100),s);
 for(let i=0;i<5&&s.phase==='channeling';i++){
  const cmd=extractCommand(b,s,{kind:'step'}),before=m.read(),w=m.writes();
  assert.throws(()=>commitCombatExtraction({...m,compareAndSwap:()=>false},cmd,b.c,100),/conflict/);
  assert.equal(m.read(),before);assert.equal(m.writes(),w);
  const r=commitCombatExtraction(m,cmd,b.c,100);s=r.state;
  assert.deepEqual(s,readCombatExtraction(m.read(),b.c,100));
  assert.equal(m.writes(),w+1);assert.equal(commitCombatExtraction(m,cmd,b.c,100).status,'already-committed');assert.equal(m.writes(),w+1);
 }
});
test('V14.1 late-channel prefix reuses only verified bytes and matches cold terminal replay',()=>{
 const p=findRetreatSource(),{b,m,q}=extractionReplay(p.b,p.actions);
 const begin=commitCombatExtraction(m,q,b.c,100).state;
 const bytes=canonical({...begin.envelope,actions:[{kind:'begin-extraction'},...Array.from({length:V14_TICKS-1},()=>({kind:'step'}))]});
 const state=readCombatExtraction(bytes,b.c,100),store=memory(bytes),cmd=extractCommand(b,state,{kind:'step'});
 const start=performance.now(),r=commitCombatExtraction(store,cmd,b.c,100),elapsed=performance.now()-start;
 assert.equal(r.state.phase,'retreated');assert.deepEqual(r.state.projection.lifecycle,p.final.journal);
 assert.deepEqual(readCombatExtraction(store.read(),b.c,100),r.state);
 assert.equal(store.writes(),1);assert.equal(commitCombatExtraction(store,cmd,b.c,100).status,'already-committed');assert.equal(store.writes(),1);
 console.log('V14.1 final-tick commit ms='+elapsed.toFixed(1)+' (diagnostic only)');
});
// Session path: private cache is a performance hint, not authoritative data.
import {createCombatExtractionSession} from '../src/combat-extraction.ts';
test('V14.2 private session invalidates on conflict, lost acknowledgement and external write',()=>{
 const {b,m,q}=extractionFixture();let fault='none';
 const adapter={read:()=>m.read(),compareAndSwap:(a,z)=>{
  if(fault==='conflict')return false;
  const ok=m.compareAndSwap(a,z);if(fault==='lost')throw Error('lost acknowledgement');return ok;
 }};
 const session=createCombatExtractionSession(adapter,b.c,100),start=session.commit(q).state;
 const tick=extractCommand(b,start,{kind:'step'}),initial=m.read(),n=m.writes();
 // Mutate a detached result, then exercise a cache hit before invalidation.
 start.envelope.actions.push({kind:'cancel-extraction'});
 start.projection.lifecycle.save.profile.deathCount=999;
 const retryBegin=session.commit(q);assert.equal(retryBegin.status,'already-committed');
 assert.deepEqual(retryBegin.state,readCombatExtraction(initial,b.c,100));assert.equal(m.writes(),n);
 fault='conflict';assert.throws(()=>session.commit(tick),/conflict/);assert.equal(m.read(),initial);assert.equal(m.writes(),n);
 fault='lost';assert.throws(()=>session.commit(tick),/lost acknowledgement/);assert.equal(m.writes(),n+1);
 fault='none';const retry=session.commit(tick);assert.equal(retry.status,'already-committed');assert.equal(m.writes(),n+1);
 assert.deepEqual(retry.state,readCombatExtraction(m.read(),b.c,100));
 assert.equal(retry.state.phase,'channeling');
 const cancel=extractCommand(b,retry.state,{kind:'cancel-extraction'}),end=commitCombatExtraction(m,cancel,b.c,100).state;
 // Exact bytes no longer match session cache; cold reload handles the winner.
 assert.deepEqual(session.commit(cancel).state,end);assert.equal(m.writes(),n+2);
 const stale=extractCommand(b,end,{kind:'step'});assert.throws(()=>session.commit(stale),/ended/);assert.equal(m.writes(),n+2);
 session.invalidate();assert.deepEqual(session.commit(cancel).state,end);assert.equal(m.writes(),n+2);
});
test('V14.2 session publishes a genuine full 90-tick channel with cold oracle parity and final retry',()=>{
 const p=findRetreatSource(),{b,m,s,l,q}=extractionReplay(p.b,p.actions);
 const session=createCombatExtractionSession(m,b.c,100),w=m.writes(),start=session.commit(q).state;
 assert.deepEqual(start.projection.lifecycle,p.start);
 let state=start,last;const durations=[];
 for(let i=1;i<=V14_TICKS;i++){
  last=extractCommand(b,state,{kind:'step'});const t=performance.now();state=session.commit(last).state;durations.push(performance.now()-t);
  assert.equal(m.writes(),w+1+i);
  if(i<V14_TICKS)assert.equal(state.phase,'channeling');
  if(i===35||i===89||i===90)assert.deepEqual(state,readCombatExtraction(m.read(),b.c,100));
 }
 assert.equal(state.phase,'retreated');assert.deepEqual(state.projection.lifecycle,p.final.journal);
 for(const k of ['inventory','resources','claims','claimRevision'])assert.deepEqual(state[k],s[k]);
 assert.deepEqual(state.projection.lifecycle.save.survival,l.save.survival);
 assert.equal(session.commit(last).status,'already-committed');assert.equal(m.writes(),w+1+V14_TICKS);
 durations.sort((a,b)=>a-b);console.log('V14.2 90 sequential commits p50='+durations[44].toFixed(1)+'ms p95='+durations[85].toFixed(1)+'ms max='+durations.at(-1).toFixed(1)+'ms (diagnostic only)');
});
// V16 detached continuation gate; append after V14/V15 candidates.
import {planRetirementContinuation} from '../src/retirement-continuation.ts';
function continuationRequest(l,claimRevision,restartSeed){return {profileId:l.save.profileId,sourceRevision:l.save.revision,claimRevision,restartSeed};}
function continuationParity(out,old,pending){
 for(const k of ['inventory','resources','claims','claimRevision','expiredOrdinaryIds'])assert.deepEqual(out[k],old[k]);
 assert.deepEqual(out.pendingMilestoneIds,[...pending].sort());
}
test('V16 detached continuation of actual safe retreat retains fourth preparation and all rights without writes',()=>{
 const b=richClearFixture(),m=memory(b.clearBytes),f={...b,m};
 richPickup(f,[b.ordinary[0].fact.receiptId]);
 const old=commitSafeRetreat(m,thirdCommand(f,{kind:'retreat'}),b.c,100).state;
 const bytes=m.read(),w=m.writes(),q=continuationRequest(old.lifecycle,old.claimRevision,null);
 const out=planRetirementContinuation(bytes,q,b.c,100);
 assert.equal(out.kind,'safe-retreat');assert.deepEqual(out.lifecycle,old.lifecycle);assert.equal(out.sourceRunNumber,3);
 continuationParity(out,old,old.pendingMilestoneIds);
 assert.equal(profileTowerSnapshot(out.lifecycle.save,b.c).runNumber,4);
 assert.throws(()=>planRetirementContinuation(bytes,{...q,restartSeed:77},b.c,100),/already restarted/);
 assert.equal(m.read(),bytes);assert.equal(m.writes(),w);
});
test('V16 detached continuation rejects active or interrupted extraction without writes',()=>{
 const {b,m,q}=extractionFixture(),start=commitCombatExtraction(m,q,b.c,100).state;
 for(const s of [start,commitCombatExtraction(m,extractCommand(b,start,{kind:'cancel-extraction'}),b.c,100).state]){
  const bytes=canonical(s.envelope),request=continuationRequest(s.projection.lifecycle,s.claimRevision,null);
  assert.throws(()=>planRetirementContinuation(bytes,request,b.c,100),/retired encounter/);
 }
 assert.equal(m.writes(),2);
});
// Append after V14 extraction outcomes and V16 retirement-continuation tests.
// Use only actual combat oracles and canonical, replay-validated V14 proofs.
// This verifies detached projection; it does not publish a fourth-run save.
test('V16 actual combat death restart projects fourth preparation with unchanged assets and exact expired rights',()=>{
 const p=findDamageSource(true),{b,m,s,l,q}=extractionReplay(p.b,p.actions);
 assert.deepEqual(l,p.source);
 const start=commitCombatExtraction(m,q,b.c,100).state;
 const old=commitCombatExtraction(m,extractCommand(b,start,{kind:'step'}),b.c,100).state;
 assert.equal(old.phase,'dead');assert.deepEqual(old.projection.lifecycle,p.end.journal);
 const terminal=old.projection.lifecycle,bytes=m.read(),w=m.writes();
 const seed=19,request=continuationRequest(terminal,old.claimRevision,seed);
 const probe=new MemoryLifecycleJournalStore(canonical(terminal),b.c);
 const expected=commitLifecycleProfileAction(probe,terminal.save.revision,{kind:'restart',seed},b.c);
 const out=planRetirementContinuation(bytes,request,b.c,100);
 assert.equal(out.kind,'combat-death');assert.equal(out.sourceRunNumber,3);assert.deepEqual(out.lifecycle,expected.journal);
 const t=profileTowerSnapshot(out.lifecycle.save,b.c);
 assert.equal(t.phase,'preparation');assert.equal(t.floor,1);assert.equal(t.runNumber,4);assert.equal(t.runSeed,seed);
 assert.equal(out.lifecycle.save.profile.deathCount,l.save.profile.deathCount+1);
 assert.equal(out.lifecycle.save.survival.cycle,l.save.survival.cycle+1);assert.equal(out.lifecycle.save.survival.frontier,0);
 continuationParity(out,old,old.remainingArchivedReceiptIds);
 for(const k of ['inventory','resources','claims','claimRevision'])assert.deepEqual(out[k],s[k]);
 for(const bad of [{...request,restartSeed:null},{...request,sourceRevision:request.sourceRevision-1},{...request,claimRevision:0},{...request,profileId:'wrong'}])assert.throws(()=>planRetirementContinuation(bytes,bad,b.c,100));
 assert.equal(m.read(),bytes);assert.equal(m.writes(),w);
});
test('V16 actual completed combat retreat projects fourth preparation without extra restart or payout',()=>{
 const p=findRetreatSource(),{b,m,s,l,q}=extractionReplay(p.b,p.actions);
 assert.deepEqual(l,p.source);
 const begin=commitCombatExtraction(m,q,b.c,100).state;
 const prefix=canonical({...begin.envelope,actions:[{kind:'begin-extraction'},...Array.from({length:V14_TICKS-1},()=>({kind:'step'}))]});
 const z=memory(prefix),before=readCombatExtraction(prefix,b.c,100);
 assert.deepEqual(before.projection.lifecycle,p.prefix);
 const old=commitCombatExtraction(z,extractCommand(b,before,{kind:'step'}),b.c,100).state;
 assert.equal(old.phase,'retreated');assert.deepEqual(old.projection.lifecycle,p.final.journal);
 const terminal=old.projection.lifecycle,bytes=z.read(),w=z.writes();
 const request=continuationRequest(terminal,old.claimRevision,null),out=planRetirementContinuation(bytes,request,b.c,100);
 assert.equal(out.kind,'combat-retreat');assert.equal(out.sourceRunNumber,3);assert.deepEqual(out.lifecycle,terminal);
 const t=profileTowerSnapshot(out.lifecycle.save,b.c);assert.equal(t.phase,'preparation');assert.equal(t.floor,1);assert.equal(t.runNumber,4);
 assert.deepEqual(out.lifecycle.save.survival,l.save.survival);assert.equal(out.lifecycle.save.profile.deathCount,l.save.profile.deathCount);
 continuationParity(out,old,old.remainingArchivedReceiptIds);
 for(const k of ['inventory','resources','claims','claimRevision'])assert.deepEqual(out[k],s[k]);
 assert.throws(()=>planRetirementContinuation(bytes,{...request,restartSeed:19},b.c,100),/already restarted/);
 assert.equal(z.read(),bytes);assert.equal(z.writes(),w);
});
// Append after V16 detached continuation. Real third preparation and V13 retirement;
// no fake checkpoint or reward data. Do not grant fourth combat permission.
import {readPublishedContinuation,commitContinuationPublication} from '../src/continuation-publication.ts';
function publicationFixture(){
 const f=safeRetreatFixture(),b=f.b,m=memory(f.bytes);
 const retired=commitSafeRetreat(m,f.q,b.c,100).state,bytes=m.read();
 const q={...continuationRequest(retired.lifecycle,retired.claimRevision,null),expectedBytes:bytes};
 return {b,retired,bytes,q};
}
test('V16 fourth preparation publication recomputes exact safe retreat assets and writes once',()=>{
 const {b,retired,bytes,q}=publicationFixture(),m=memory(bytes);
 const expected=planRetirementContinuation(bytes,continuationRequest(retired.lifecycle,retired.claimRevision,null),b.c,100);
 const r=commitContinuationPublication(m,q,b.c,100);assert.equal(r.status,'committed');assert.deepEqual(r.state.continuation,expected);assert.equal(m.writes(),1);
 const raw=JSON.parse(m.read());assert.equal(raw.schemaVersion,16);assert.deepEqual(Object.keys(raw).sort(),['request','schemaVersion','source']);assert.equal(raw.source,bytes);
 assert.deepEqual(readPublishedContinuation(m.read(),b.c,100),r.state);
 assert.equal(profileTowerSnapshot(r.state.continuation.lifecycle.save,b.c).runNumber,4);
 assert.equal(commitContinuationPublication(m,q,b.c,100).status,'already-committed');assert.equal(m.writes(),1);
 assert.throws(()=>readThirdScopeJournal(m.read(),b.c,100));
});
test('V16 fourth preparation publication rejects competing CAS, stale source and altered retry',()=>{
 const {b,bytes,q}=publicationFixture(),m=memory(bytes);
 assert.throws(()=>commitContinuationPublication({...m,compareAndSwap:()=>false},q,b.c,100),/conflict/);
 for(const bad of [{...q,expectedBytes:'{}'},{...q,claimRevision:0},{...q,profileId:'wrong'},{...q,restartSeed:19}])assert.throws(()=>commitContinuationPublication(m,bad,b.c,100));
 assert.equal(m.read(),bytes);assert.equal(m.writes(),0);
 const lost={...m,compareAndSwap:(a,z)=>{assert.ok(m.compareAndSwap(a,z));throw Error('lost ack');}};
 assert.throws(()=>commitContinuationPublication(lost,q,b.c,100),/lost ack/);
 const after=m.read();assert.equal(commitContinuationPublication(m,q,b.c,100).status,'already-committed');assert.equal(m.writes(),1);
 assert.throws(()=>commitContinuationPublication(m,{...q,restartSeed:19},b.c,100),/stale retry/);assert.equal(m.read(),after);
 const raw=JSON.parse(after);
 for(const bad of [{...raw,extra:1},{...raw,source:after},{...raw,request:{...raw.request,sourceRevision:0}}])assert.throws(()=>readPublishedContinuation(canonical(bad),b.c,100));
});
// V16.1 terminal publication supplement. Only V14 proofs reconstructed from
// real third-run combat are accepted. Publication does not authorize combat.
function terminalPublicationFixture(lethal){
 const p=lethal?findDamageSource(true):findRetreatSource();
 const {b,m,s,l,q}=extractionReplay(p.b,p.actions);
 assert.deepEqual(l,p.source);
 const begin=commitCombatExtraction(m,q,b.c,100).state;
 let z=m,prior=begin;
 if(!lethal){
  const prefix=canonical({...begin.envelope,actions:[{kind:'begin-extraction'},...Array.from({length:V14_TICKS-1},()=>({kind:'step'}))]});
  z=memory(prefix);prior=readCombatExtraction(prefix,b.c,100);
  assert.deepEqual(prior.projection.lifecycle,p.prefix);
 }
 const old=commitCombatExtraction(z,extractCommand(b,prior,{kind:'step'}),b.c,100).state;
 assert.equal(old.phase,lethal?'dead':'retreated');
 assert.deepEqual(old.projection.lifecycle,lethal?p.end.journal:p.final.journal);
 return {b,old,original:s,bytes:z.read()};
}
function assertTerminalPublication(lethal){
 const {b,old,original,bytes}=terminalPublicationFixture(lethal),m=memory(bytes);
 const terminal=old.projection.lifecycle,seed=lethal?29:null,request=continuationRequest(terminal,old.claimRevision,seed),q={...request,expectedBytes:bytes};
 const probe=new MemoryLifecycleJournalStore(canonical(terminal),b.c);
 const expected=lethal?commitLifecycleProfileAction(probe,terminal.save.revision,{kind:'restart',seed},b.c).journal:terminal;
 // Reject incompatible restart and identity before any persistent write.
 assert.throws(()=>commitContinuationPublication(m,{...q,restartSeed:lethal?null:29},b.c,100));
 assert.throws(()=>commitContinuationPublication(m,{...q,profileId:'wrong'},b.c,100));
 assert.equal(m.read(),bytes);assert.equal(m.writes(),0);
 // Conflict has no effect. Simulate an acknowledgement lost after a real write.
 assert.throws(()=>commitContinuationPublication({...m,compareAndSwap:()=>false},q,b.c,100),/conflict/);
 assert.equal(m.read(),bytes);assert.equal(m.writes(),0);
 const lost={...m,compareAndSwap:(a,z)=>{assert.ok(m.compareAndSwap(a,z));throw Error('terminal publication lost ack');}};
 assert.throws(()=>commitContinuationPublication(lost,q,b.c,100),/terminal publication lost ack/);
 const published=m.read(),r=commitContinuationPublication(m,q,b.c,100);
 assert.equal(r.status,'already-committed');assert.equal(m.writes(),1);
 assert.deepEqual(r.state,readPublishedContinuation(published,b.c,100));
 assert.equal(r.state.envelope.source,bytes);
 const out=r.state.continuation,t=profileTowerSnapshot(out.lifecycle.save,b.c);
 assert.equal(out.kind,lethal?'combat-death':'combat-retreat');
 assert.equal(out.sourceRunNumber,3);assert.equal(t.runNumber,4);assert.equal(t.floor,1);assert.equal(t.phase,'preparation');
 assert.deepEqual(out.lifecycle,expected);
 continuationParity(out,old,old.remainingArchivedReceiptIds);
 for(const k of ['inventory','resources','claims','claimRevision'])assert.deepEqual(out[k],original[k]);
 assert.throws(()=>commitContinuationPublication(m,{...q,restartSeed:lethal?30:29},b.c,100),/stale retry/);
 const raw=JSON.parse(published);
 assert.throws(()=>readPublishedContinuation(canonical({...raw,source:published}),b.c,100),/terminal schema/);
 assert.throws(()=>readThirdScopeJournal(published,b.c,100));
 assert.equal(m.read(),published);assert.equal(m.writes(),1);
}
test('V16.1 actual combat death publication is atomic and retry never restarts or pays twice',()=>assertTerminalPublication(true));
test('V16.1 actual full extraction publication is atomic and retry never retires or pays twice',()=>assertTerminalPublication(false));
// V17.1 draft. Append AFTER accepted V16.1 terminal publication supplement.
import {planFourthCombatStart} from '../src/fourth-combat-start.ts';
function assertFourthStart(b,m){
 const bytes=m.read(),w=m.writes(),old=readPublishedContinuation(bytes,b.c,100).continuation;
 const l=old.lifecycle,q={profileId:l.save.profileId,sourceRevision:l.save.revision,claimRevision:old.claimRevision};
 const oracle=new MemoryLifecycleJournalStore(canonical(l),b.c);
 const expected=commitLifecycleProfileAction(oracle,q.sourceRevision,{kind:'start'},b.c);
 const out=planFourthCombatStart(bytes,q,b.c,100);
 assert.deepEqual(out.native.journal.base.lifecycle,expected.journal);
 const t=profileTowerSnapshot(out.native.journal.base.lifecycle.save,b.c);
 assert.equal(t.runNumber,4);assert.equal(t.floor,1);assert.equal(t.phase,'fighting');assert.notEqual(t.arena,null);
 for(const k of ['inventory','resources','claims','claimRevision','expiredOrdinaryIds'])assert.deepEqual(out[k],old[k]);
 assert.deepEqual(out.remainingArchivedReceiptIds,[...old.pendingMilestoneIds].sort());assert.deepEqual(out.remainingActiveReceiptIds,[]);
 assert.equal(out.native.journal.claimRevision,0);assert.deepEqual(out.native.journal.batches,[]);
 assert.deepEqual(planFourthCombatStart(bytes,q,b.c,100),out);
 for(const bad of [{...q,profileId:'wrong'},{...q,sourceRevision:q.sourceRevision+1},{...q,claimRevision:q.claimRevision+1},{...q,extra:true}])assert.throws(()=>planFourthCombatStart(bytes,bad,b.c,100));
 assert.throws(()=>planFourthCombatStart(canonical({...JSON.parse(bytes),source:bytes}),q,b.c,100));
 assert.equal(m.read(),bytes);assert.equal(m.writes(),w);
}
test('V17.1 detached fourth start after safe retreat agrees with real V5 start and preserves historical rights',()=>{
 const {b,bytes,q}=publicationFixture(),m=memory(bytes);commitContinuationPublication(m,q,b.c,100);assertFourthStart(b,m);
});
for(const lethal of [true,false])test('V17.1 detached fourth start after '+(lethal?'combat death':'full extraction')+' preserves historical rights',()=>{
 const {b,old,bytes}=terminalPublicationFixture(lethal),m=memory(bytes);
 const q={...continuationRequest(old.projection.lifecycle,old.claimRevision,lethal?29:null),expectedBytes:bytes};
 commitContinuationPublication(m,q,b.c,100);assertFourthStart(b,m);
});
// V17.2 candidate: append only after V17.1 is accepted and integrated.
import {FOURTH_COMBAT_PUBLICATION_SCHEMA,readFourthCombatPublication,commitFourthCombatPublication} from '../src/fourth-combat-publication.ts';
function fourthPublicationCommand(b,bytes){
 const old=readPublishedContinuation(bytes,b.c,100).continuation;
 return {profileId:old.lifecycle.save.profileId,sourceRevision:old.lifecycle.save.revision,claimRevision:old.claimRevision,expectedBytes:bytes};
}
function assertFourthPublicationParity(b,before,out){
 const q=fourthPublicationCommand(b,before),{expectedBytes,...request}=q;
 const expected=planFourthCombatStart(expectedBytes,request,b.c,100);
 assert.deepEqual(out.start,expected);assert.deepEqual(out.startRequest,request);assert.equal(out.sourceBytes,before);
 assert.deepEqual(out.envelope,{...JSON.parse(before),schemaVersion:FOURTH_COMBAT_PUBLICATION_SCHEMA});
 const t=profileTowerSnapshot(out.start.native.journal.base.lifecycle.save,b.c);
 assert.equal(t.runNumber,4);assert.equal(t.floor,1);assert.equal(t.phase,'fighting');assert.notEqual(t.arena,null);
}
test('V17.2 safe-retreat fourth-start publication is flat, exact, atomic and retry-safe',()=>{
 const {b,bytes,q}=publicationFixture(),m=memory(bytes);commitContinuationPublication(m,q,b.c,100);
 const before=m.read(),w=m.writes(),cmd=fourthPublicationCommand(b,before);
 for(const bad of [{...cmd,profileId:'wrong'},{...cmd,sourceRevision:cmd.sourceRevision+1},{...cmd,claimRevision:cmd.claimRevision+1},{...cmd,expectedBytes:'{}'},{...cmd,extra:true}])assert.throws(()=>commitFourthCombatPublication(m,bad,b.c,100));
 assert.throws(()=>readFourthCombatPublication(before,b.c,100));
 assert.throws(()=>commitFourthCombatPublication({...m,compareAndSwap:()=>false},cmd,b.c,100),/conflict/);
 assert.equal(m.read(),before);assert.equal(m.writes(),w);
 const lost={...m,compareAndSwap:(a,z)=>{assert.ok(m.compareAndSwap(a,z));throw Error('fourth start lost ack');}};
 assert.throws(()=>commitFourthCombatPublication(lost,cmd,b.c,100),/fourth start lost ack/);
 const after=m.read();assert.equal(after.length,before.length);assert.equal(m.writes(),w+1);
 assert.equal(after,canonical({...JSON.parse(before),schemaVersion:17}));
 const r=commitFourthCombatPublication(m,cmd,b.c,100);assert.equal(r.status,'already-committed');
 assertFourthPublicationParity(b,before,r.state);
 assert.deepEqual(r.state,readFourthCombatPublication(after,b.c,100));
 for(const bad of [{...cmd,sourceRevision:cmd.sourceRevision+1},{...cmd,claimRevision:cmd.claimRevision+1},{...cmd,expectedBytes:after}])assert.throws(()=>commitFourthCombatPublication(m,bad,b.c,100),/stale retry/);
 assert.throws(()=>readPublishedContinuation(after,b.c,100));
 const raw=JSON.parse(after);
 for(const bad of [{...raw,extra:true},{...raw,source:after},{...raw,request:{...raw.request,profileId:'wrong'}}])assert.throws(()=>readFourthCombatPublication(canonical(bad),b.c,100));
 assert.throws(()=>readFourthCombatPublication(' '+after,b.c,100),/canonical/);
 let reads=0;const changed={...m,read:()=>++reads===1?after:before};
 assert.throws(()=>commitFourthCombatPublication(changed,cmd,b.c,100),/retry changed/);
 assert.equal(m.read(),after);assert.equal(m.writes(),w+1);
});
for(const lethal of [true,false])test('V17.2 fourth-start publication after '+(lethal?'combat death':'full extraction')+' retains all historical assets and rights',()=>{
 const {b,old,bytes}=terminalPublicationFixture(lethal),m=memory(bytes);
 const retire={...continuationRequest(old.projection.lifecycle,old.claimRevision,lethal?29:null),expectedBytes:bytes};
 commitContinuationPublication(m,retire,b.c,100);
 const before=m.read(),w=m.writes(),cmd=fourthPublicationCommand(b,before);
 assert.equal(cmd.sourceRevision,retire.sourceRevision+(lethal?1:0));
 const r=commitFourthCombatPublication(m,cmd,b.c,100);
 assert.equal(r.status,'committed');assert.equal(m.writes(),w+1);
 const after=m.read();assert.equal(after.length,before.length);
 assertFourthPublicationParity(b,before,r.state);
 assert.deepEqual(r.state,readFourthCombatPublication(after,b.c,100));
 const retry=commitFourthCombatPublication(m,cmd,b.c,100);
 assert.equal(retry.status,'already-committed');assert.deepEqual(retry.state,r.state);
 assert.equal(m.read(),after);assert.equal(m.writes(),w+1);
});
// V17.3a: real V5 oracle plus detached fourth combat and pickup replay.
import {replayFourthCombat,MAX_FOURTH_REPLAY_COMMANDS} from '../src/fourth-combat-replay.ts';
let fourthReplayCache;
function fourthReplayFixture(){
 if(fourthReplayCache)return fourthReplayCache;
 // The former fixed third-clear seed could produce NO gem in fourth 1F.
 // Try a small set of legal third-restart seeds with independently observed
 // fourth-run loot. Probe actual V5 combat first, not fabricated receipts or
 // forced drop chances. Only publish the selected real third/fourth history.
 const rich=richThirdFixture(),dead=rich.d.terminal.lifecycle,c=rich.c;
 let selectedPlan;
 for(const seed of [20,6,1,3]){
  const third=probeRun(dead,c,seed,false);
  if(!third)continue;
  const oracle={c,store:new MemoryLifecycleJournalStore(canonical(third.final),c)};
  apply(oracle,{kind:'retreat'});const started=apply(oracle,{kind:'start'}).journal;
  const actions=[];
  for(let i=0;i<MAX_FOURTH_REPLAY_COMMANDS-1;i++){
   const j=read(oracle),t=profileTowerSnapshot(j.save,c);
   const entries=j.rewards.pending.entries.filter(e=>e.fact.kind==='kill');
   const gear=entries.find(e=>e.equipment.length>0),gem=entries.find(e=>e.additional.some(x=>x.kind==='gem'));
   if(gear&&gem){
    const ids=[...new Set([gear.fact.receiptId,gem.fact.receiptId])].sort();
    selectedPlan={third,started,actions,final:j,ids};break;
   }
   if(t.phase!=='fighting')break;
   const action=command(t);actions.push(action);apply(oracle,action);
  }
  if(selectedPlan)break;
 }
 assert.ok(selectedPlan,'no actual fourth-run gear and gem after four legal third restart seeds');
 const m=memory(canonical(rich.d.envelope)),b={...rich,m};
 const restarted=commitSecondRestart(m,{kind:'gameplay',profileId:b.profileId,sourceRevision:dead.save.revision,claimRevision:rich.d.claimRevision,action:{kind:'restart',seed:selectedPlan.third.seed}},c,100).state;
 activateThirdScopeJournal(m,b.profileId,restarted.terminal.lifecycle.save.revision,restarted.claimRevision,c,100);
 for(const action of selectedPlan.third.actions)thirdRun(b,thirdCommand(b,action));
 const cleared=readThird(b),clearLifecycle=cleared.current.journal.base.lifecycle;
 assert.deepEqual(clearLifecycle,selectedPlan.third.final);
 const ordinary=clearLifecycle.rewards.pending.entries.filter(e=>e.fact.kind==='kill'&&cleared.remainingActiveReceiptIds.includes(e.fact.receiptId));
 assert.ok(ordinary.length>=2);
 richPickup(b,[ordinary[0].fact.receiptId]);
 const retired=commitSafeRetreat(m,thirdCommand(b,{kind:'retreat'}),c,100).state,terminal=m.read();
 commitContinuationPublication(m,{...continuationRequest(retired.lifecycle,retired.claimRevision,null),expectedBytes:terminal},c,100);
 const prepared=m.read();commitFourthCombatPublication(m,fourthPublicationCommand(b,prepared),c,100);
 const bytes=m.read(),start=readFourthCombatPublication(bytes,c,100).start,l=start.native.journal.base.lifecycle;
 assert.deepEqual(l,selectedPlan.started);
 const commands=selectedPlan.actions.map((action,i)=>({kind:'gameplay',profileId:l.save.profileId,sourceRevision:l.save.revision+i,claimRevision:start.claimRevision,action}));
 const final=selectedPlan.final,selected=selectedPlan.ids,entries=selected.map(id=>final.rewards.pending.entries.find(e=>e.fact.receiptId===id));
 const pickup={kind:'pickup',profileId:l.save.profileId,sourceRevision:final.save.revision,claimRevision:start.claimRevision,receiptIds:selected};
 return fourthReplayCache={b,bytes,start,commands,final,entries,pickup};
}
test('V17.3a real fourth combat and pickup retain three historical scopes and add exact gear gems and resources',()=>{
 const {b,bytes,start,commands,final,entries,pickup}=fourthReplayFixture(),w=b.m.writes();
 assert.ok(commands.length>0);assert.ok(start.claims.length>=3);
 const fighting=replayFourthCombat(bytes,commands,b.c,100).state;
 assert.deepEqual(fighting.native.journal.base.lifecycle,final);
 for(const k of ['inventory','resources','claims','claimRevision','expiredOrdinaryIds'])assert.deepEqual(fighting[k],start[k]);
 const r=replayFourthCombat(bytes,[...commands,pickup],b.c,100),s=r.state;
 assert.deepEqual(s.native.journal.base.lifecycle,final);
 assert.equal(s.claimRevision,start.claimRevision+1);assert.equal(r.pickupAck.claimRevision,s.claimRevision);
 const newItems=entries.flatMap(e=>e.equipment.map(x=>x.item)),newGems=entries.flatMap(e=>e.additional.filter(x=>x.kind==='gem').map(x=>x.gem));
 assert.ok(newItems.length>0&&newGems.length>0);
 const oldItems=[...start.inventory.equipment.items,...start.inventory.stash],allItems=[...s.inventory.equipment.items,...s.inventory.stash];
 assert.equal(allItems.length,oldItems.length+newItems.length);
 for(const item of [...oldItems,...newItems])assert.deepEqual(allItems.find(x=>x.id===item.id),item);
 assert.deepEqual(s.inventory.gems,[...start.inventory.gems,...newGems]);
 const resources={...start.resources};for(const e of entries)for(const a of e.additional)if(a.kind==='resource')resources[a.resource]=(resources[a.resource]??0)+a.amount;
 assert.deepEqual(s.resources,resources);assert.equal(s.claims.length,start.claims.length+pickup.receiptIds.length);
 for(const claim of start.claims)assert.deepEqual(s.claims.find(x=>x.receiptId===claim.receiptId),claim);
 assert.ok(pickup.receiptIds.every(id=>s.claims.some(x=>x.receiptId===id)&&!s.remainingActiveReceiptIds.includes(id)));
 assert.deepEqual(s.remainingArchivedReceiptIds,start.remainingArchivedReceiptIds);
 assert.equal(b.m.read(),bytes);assert.equal(b.m.writes(),w);
});
test('V17.3a detached replay rejects historical claims, stale identity, deferred actions and duplicate pickup',()=>{
 const {b,bytes,start,commands,pickup}=fourthReplayFixture(),w=b.m.writes();
 const head={kind:'pickup',profileId:pickup.profileId,sourceRevision:start.native.journal.base.revision,claimRevision:start.claimRevision};
 assert.ok(start.expiredOrdinaryIds.length>0);
 for(const id of [start.claims[0].receiptId,start.claims.at(-1).receiptId,start.expiredOrdinaryIds[0]])assert.throws(()=>replayFourthCombat(bytes,[{...head,receiptIds:[id]}],b.c,100),/historical or unavailable/);
 assert.throws(()=>replayFourthCombat(bytes,[{...commands[0],profileId:'wrong'}],b.c,100));
 assert.throws(()=>replayFourthCombat(bytes,[{...commands[0],sourceRevision:0}],b.c,100),/stale revision/);
 assert.throws(()=>replayFourthCombat(bytes,[{...commands[0],action:{kind:'advance'}}],b.c,100),/not enabled/);
 assert.throws(()=>replayFourthCombat(bytes,Array(MAX_FOURTH_REPLAY_COMMANDS+1).fill(commands[0]),b.c,100),/capacity/);
 assert.throws(()=>replayFourthCombat(bytes,[...commands,pickup,{...pickup,claimRevision:pickup.claimRevision+1}],b.c,100),/historical or unavailable/);
 assert.equal(b.m.read(),bytes);assert.equal(b.m.writes(),w);
});

// V17.3b: real four-scope fixture, flat durable successor and exact CAS.
import {FOURTH_COMBAT_SAVE_SCHEMA,readFourthCombatSave,commitFourthCombatSave} from '../src/fourth-combat-save.ts';
let fourthSaveCache;
function fourthSaveFixture(){
 if(fourthSaveCache)return fourthSaveCache;
 const f=fourthReplayFixture(),{b,bytes,commands,start,final}=f;
 assert.ok(commands.length>=2);
 const split=Math.max(1,Math.floor(commands.length/2)),m=memory(bytes);
 const first={expectedBytes:bytes,commands:commands.slice(0,split)};
 const a=commitFourthCombatSave(m,first,b.c,100);assert.equal(a.status,'committed');
 const intermediate=m.read();
 assert.deepEqual(a.state.state,replayFourthCombat(bytes,first.commands,b.c,100).state);
 assert.equal(a.state.state.claimRevision,start.claimRevision);
 // Reload into a fresh adapter, continue real combat from exactly that record.
 const cold=memory(intermediate),second={expectedBytes:intermediate,commands:commands.slice(split)};
 const r=commitFourthCombatSave(cold,second,b.c,100);assert.equal(r.status,'committed');
 assert.deepEqual(r.state.state.native.journal.base.lifecycle,final);
 assert.equal(cold.writes(),1);assert.equal(m.writes(),1);
 const combat=cold.read();assert.deepEqual(JSON.parse(combat),{...JSON.parse(bytes),schemaVersion:FOURTH_COMBAT_SAVE_SCHEMA,commands});
 assert.equal(r.state.anchor,bytes);
 return fourthSaveCache={...f,first,intermediate,combat,combatState:r.state};
}
test('V17.3b real fourth combat persists in successive atomic batches and cold reload retains exact history',()=>{
 const {b,bytes,start,commands,combat,combatState}=fourthSaveFixture();
 assert.equal(readFourthCombatSave(bytes,b.c,100).commands.length,0);
 const cold=readFourthCombatSave(combat,b.c,100);
 assert.deepEqual(cold,combatState);assert.deepEqual(cold.commands,commands);
 for(const k of ['inventory','resources','claims','claimRevision','expiredOrdinaryIds'])assert.deepEqual(cold.state[k],start[k]);
});
test('V17.3b fourth pickup is atomic under conflict, lost acknowledgement and exact retry',()=>{
 const {b,combat,pickup,bytes,commands}=fourthSaveFixture(),m=memory(combat),q={expectedBytes:combat,commands:[pickup]};
 assert.throws(()=>commitFourthCombatSave({...m,compareAndSwap:()=>false},q,b.c,100),/conflict/);
 assert.equal(m.read(),combat);assert.equal(m.writes(),0);
 const lost={...m,compareAndSwap:(a,z)=>{assert.ok(m.compareAndSwap(a,z));throw Error('fourth save lost ack');}};
 assert.throws(()=>commitFourthCombatSave(lost,q,b.c,100),/fourth save lost ack/);
 const after=m.read(),r=commitFourthCombatSave(m,q,b.c,100);
 assert.equal(r.status,'already-committed');assert.equal(m.writes(),1);
 assert.deepEqual(r.state,readFourthCombatSave(after,b.c,100));
 const oracle=replayFourthCombat(bytes,[...commands,pickup],b.c,100);
 assert.deepEqual(r.state.state,oracle.state);assert.deepEqual(r.state.pickupAck,oracle.pickupAck);
 assert.ok(pickup.receiptIds.every(id=>r.state.state.claims.some(x=>x.receiptId===id)&&!r.state.state.remainingActiveReceiptIds.includes(id)));
 assert.equal(m.read(),after);
});
test('V17.3b rejects stale, malformed, recursive, duplicate and over-capacity successor records without writes',()=>{
 const {b,bytes,first,combat,pickup}=fourthSaveFixture(),m=memory(combat),raw=JSON.parse(combat);
 assert.throws(()=>commitFourthCombatSave(m,first,b.c,100),/stale source bytes/);
 for(const bad of [{...raw,extra:true},{...raw,commands:[]},{...raw,commands:Array(MAX_FOURTH_REPLAY_COMMANDS+1).fill(first.commands[0])},{...raw,source:combat},{...raw,commands:[{...first.commands[0],profileId:'wrong'}]}])assert.throws(()=>readFourthCombatSave(canonical(bad),b.c,100));
 assert.throws(()=>readFourthCombatSave(' '+combat,b.c,100),/canonical/);
 assert.throws(()=>commitFourthCombatSave(m,{expectedBytes:combat,commands:[]},b.c,100),/capacity/);
 assert.throws(()=>commitFourthCombatSave(m,{expectedBytes:combat,commands:[{...pickup,receiptIds:[...pickup.receiptIds,pickup.receiptIds[0]]}]},b.c,100));
 assert.throws(()=>commitFourthCombatSave(m,{expectedBytes:combat,commands:[pickup,{...pickup,claimRevision:pickup.claimRevision+1}]},b.c,100),/historical or unavailable/);
 assert.equal(m.read(),combat);assert.equal(m.writes(),0);
});

// V18.1 detached generic same-encounter projection, not a new save writer.
import {projectMultiRunAssets} from '../src/multi-run-assets.ts';
test('V18.1 generic projection reproduces actual fourth-run historical assets and pickup exactly',()=>{
 const {b,bytes,start,commands,pickup}=fourthReplayFixture();
 const expected=replayFourthCombat(bytes,[...commands,pickup],b.c,100).state;
 assert.deepEqual(projectMultiRunAssets(start,canonical(expected.native.envelope),b.c,100),expected);
 assert.deepEqual(projectMultiRunAssets(start,canonical(start.native.envelope),b.c,100),start);
});
let fifthProjectionCache;
function fifthProjectionFixture(){
 if(fifthProjectionCache)return fifthProjectionCache;
 const {b,final}=fourthReplayFixture(),f={c:b.c,store:new MemoryLifecycleJournalStore(canonical(final),b.c)};
 // Actual V5 continuation oracle only: this does not migrate V18 history.
 for(let i=0;i<1500;i++){
  const l=read(f),t=profileTowerSnapshot(l.save,f.c);
  if(t.phase==='floor-cleared')break;
  assert.equal(t.phase,'fighting');apply(f,command(t));
 }
 assert.equal(profileTowerSnapshot(read(f).save,f.c).phase,'floor-cleared');
 apply(f,{kind:'retreat'});apply(f,{kind:'start'});
 const {m,v5}=migrate(f.store.read(),f.c);
 activateNativeClaimJournal(m,v5.save.profileId,v5.save.revision,0,f.c,100);
 const n=readNativeClaimJournal(m.read(),f.c,100),cov=n.journal.coverage;
 assert.equal(profileTowerSnapshot(n.journal.base.lifecycle.save,f.c).runNumber,5);
 const prior={native:n,inventory:cov.inventory,resources:cov.resources,claims:[],claimRevision:0,remainingActiveReceiptIds:[...cov.remainingActiveReceiptIds].sort(),remainingArchivedReceiptIds:[...cov.remainingArchivedReceiptIds].sort(),expiredOrdinaryIds:[]};
 for(let i=0;i<300;i++){
  const j=readNativeClaimJournal(m.read(),f.c,100).journal;
  const id=j.coverage.remainingActiveReceiptIds[0];
  if(id){
   const r=commitNativeClaimAction(m,{kind:'pickup',profileId:v5.save.profileId,sourceRevision:j.base.revision,claimRevision:0,receiptIds:[id]},f.c,100);
   return fifthProjectionCache={c:f.c,prior,bytes:m.read(),expected:r.state.journal.coverage};
  }
  const t=profileTowerSnapshot(j.base.lifecycle.save,f.c);assert.equal(t.phase,'fighting');
  commitNativeClaimAction(m,{kind:'gameplay',profileId:v5.save.profileId,sourceRevision:j.base.revision,claimRevision:0,action:command(t)},f.c,100);
 }
 throw Error('fifth native kill timeout');
}
test('V18.1 same-encounter projection accepts actual fifth-run native pickup without fixed four-run limit',()=>{
 const {c,prior,bytes,expected}=fifthProjectionFixture(),out=projectMultiRunAssets(prior,bytes,c,100);
 assert.equal(profileTowerSnapshot(out.native.journal.base.lifecycle.save,c).runNumber,5);
 for(const k of ['inventory','resources','claims'])assert.deepEqual(out[k],expected[k]);
 assert.equal(out.claimRevision,1);
 assert.deepEqual(out.remainingActiveReceiptIds,[...expected.remainingActiveReceiptIds].sort());
 assert.deepEqual(out.remainingArchivedReceiptIds,[...expected.remainingArchivedReceiptIds].sort());
});
test('V18.1 generic projection rejects cross-run, duplicate historical receipt and revision overflow',()=>{
 const {b,start,bytes,commands,pickup}=fourthReplayFixture(),next=replayFourthCombat(bytes,[...commands,pickup],b.c,100).state;
 const fifth=fifthProjectionFixture();
 assert.throws(()=>projectMultiRunAssets(start,fifth.bytes,b.c,100),/scope/);
 assert.throws(()=>projectMultiRunAssets({...start,claims:[...start.claims,start.claims[0]]},canonical(next.native.envelope),b.c,100),/historical partition/);
 assert.throws(()=>projectMultiRunAssets({...start,claimRevision:Number.MAX_SAFE_INTEGER},canonical(next.native.envelope),b.c,100),/revision overflow/);
 assert.throws(()=>projectMultiRunAssets({...start,expiredOrdinaryIds:[...start.expiredOrdinaryIds,pickup.receiptIds[0]]},canonical(next.native.envelope),b.c,100),/duplicate or expired/);
});

 // V18.2 bounded flat migration: reuse actual four-run fixtures, not caller balances.
import {MULTI_RUN_MIGRATION_SCHEMA,validateLegacyHistory,planMultiRunMigration,readMultiRunMigration,commitMultiRunMigration} from '../src/multi-run-migration.ts';
test('V18.2 schema 17 legacy anchor migrates without changing assets or rights and reconstructs exact source',()=>{
 const {b,bytes,start}=fourthReplayFixture(),m=memory(bytes);
 const evidence=validateLegacyHistory(bytes,b.c,100);
 assert.equal(evidence.legacySchema,17);assert.equal(evidence.originalBytes,bytes);assert.deepEqual(evidence.state,start);
 const planned=planMultiRunMigration(bytes,b.c,100);assert.equal(m.writes(),0);
 const r=commitMultiRunMigration(m,{expectedBytes:bytes},b.c,100);
 assert.equal(r.status,'migrated');assert.equal(m.writes(),1);assert.deepEqual(r.migration,planned);
 const raw=JSON.parse(m.read());assert.equal(raw.schemaVersion,MULTI_RUN_MIGRATION_SCHEMA);assert.equal(raw.legacySchema,17);
 assert.deepEqual(raw.commands,[]);assert.equal(raw.source,JSON.parse(bytes).source);
 const cold=readMultiRunMigration(m.read(),b.c,100);assert.deepEqual(cold,planned);
 assert.equal(cold.originalBytes,bytes);assert.deepEqual(cold.state,start);
 assert.equal(commitMultiRunMigration(m,{expectedBytes:bytes},b.c,100).status,'already-migrated');assert.equal(m.writes(),1);
});
test('V18.2 schema 18 actual pickup migrates with exact legacy bytes, gear, gems, resources and receipt partition',()=>{
 const {b,bytes,commands,pickup}=fourthReplayFixture();
 const source=canonical({...JSON.parse(bytes),schemaVersion:FOURTH_COMBAT_SAVE_SCHEMA,commands:[...commands,pickup]});
 const oracle=readFourthCombatSave(source,b.c,100).state,m=memory(source);
 const r=commitMultiRunMigration(m,{expectedBytes:source},b.c,100);
 assert.equal(r.status,'migrated');assert.equal(m.writes(),1);assert.equal(r.migration.originalBytes,source);
 assert.deepEqual(r.migration.state,oracle);
 const raw=JSON.parse(m.read());assert.equal(raw.legacySchema,18);assert.equal(raw.source,JSON.parse(source).source);
 assert.deepEqual(raw.commands,[...commands,pickup]);assert.deepEqual(Object.keys(raw).sort(),['commands','legacySchema','request','schemaVersion','source']);
 const cold=readMultiRunMigration(m.read(),b.c,100);
 assert.deepEqual(cold.state,oracle);assert.equal(cold.originalBytes,source);
 assert.ok(pickup.receiptIds.every(id=>cold.state.claims.some(x=>x.receiptId===id)&&!cold.state.remainingActiveReceiptIds.includes(id)));
});
test('V18.2 rejects forged legacy history, caller balances, malformed and recursive migration records',()=>{
 const {b,bytes,commands}=fourthReplayFixture(),m=memory(bytes),raw=JSON.parse(bytes);
 for(const bad of [{...raw,resources:{gold:999999}},{...raw,schemaVersion:18,commands:[]},{...raw,schemaVersion:18,commands:[{...commands[0],sourceRevision:0}]}])
  assert.throws(()=>validateLegacyHistory(canonical(bad),b.c,100));
 assert.throws(()=>validateLegacyHistory(' '+bytes,b.c,100),/canonical/);
 const next=planMultiRunMigration(bytes,b.c,100).bytes,n=JSON.parse(next);
 for(const bad of [{...n,inventory:{}},{...n,legacySchema:19},{...n,legacySchema:18},{...n,source:next},{...n,commands:[commands[0]]}])
  assert.throws(()=>readMultiRunMigration(canonical(bad),b.c,100));
 assert.throws(()=>readMultiRunMigration(' '+next,b.c,100),/canonical/);
 assert.throws(()=>commitMultiRunMigration(m,{expectedBytes:bytes,resources:{gold:999}},b.c,100),/request/);
 assert.equal(m.read(),bytes);assert.equal(m.writes(),0);
});
test('V18.2 migration CAS conflict preserves original and lost acknowledgement retries exactly once',()=>{
 const {b,bytes}=fourthReplayFixture(),m=memory(bytes),q={expectedBytes:bytes};
 assert.throws(()=>commitMultiRunMigration({...m,compareAndSwap:()=>false},q,b.c,100),/conflict/);
 assert.equal(m.read(),bytes);assert.equal(m.writes(),0);
 const lost={...m,compareAndSwap:(a,z)=>{assert.ok(m.compareAndSwap(a,z));throw Error('migration lost ack');}};
 assert.throws(()=>commitMultiRunMigration(lost,q,b.c,100),/lost ack/);
 const after=m.read(),r=commitMultiRunMigration(m,q,b.c,100);
 assert.equal(r.status,'already-migrated');assert.equal(m.writes(),1);
 assert.equal(r.migration.originalBytes,bytes);assert.equal(m.read(),after);
 assert.throws(()=>commitMultiRunMigration(m,{expectedBytes:'{}'},b.c,100));assert.equal(m.read(),after);
});

 // V18.3a generic detached retirement kernel. Trusted fixture projections only.
import {planMultiRunRetirement} from '../src/multi-run-retirement.ts';
function retirementProjection(native){
 const j=native.journal,c=j.coverage;
 return {native,inventory:c.inventory,resources:c.resources,claims:c.claims,claimRevision:j.claimRevision,remainingActiveReceiptIds:[...c.remainingActiveReceiptIds].sort(),remainingArchivedReceiptIds:[...c.remainingArchivedReceiptIds].sort(),expiredOrdinaryIds:[...c.expiredKillIds].sort()};
}
function retirementRequest(p,action,restartSeed){
 return {profileId:p.native.journal.coverage.profileId,sourceRevision:p.native.journal.base.revision,claimRevision:p.claimRevision,action,restartSeed};
}
test('V18.3a actual first-run death and restart retain claimed assets and expire only unclaimed ordinary rights',()=>{
 const b=setup(true),before=b.m.read(),w=b.m.writes(),p=retirementProjection(readNativeClaimJournal(before,b.c,100));
 const out=planMultiRunRetirement(p,retirementRequest(p,b.q.action,77),b.c,100);
 assert.equal(out.kind,'death');assert.equal(out.sourceRunNumber,1);
 assert.equal(b.m.read(),before);assert.equal(b.m.writes(),w);
 const oracle=commit(b).state;
 assert.deepEqual(out.terminal,oracle.lifecycle);
 const restarted=commitNativeRestart(b.m,{kind:'gameplay',profileId:b.q.profileId,sourceRevision:oracle.lifecycle.save.revision,claimRevision:oracle.claimRevision,action:{kind:'restart',seed:77}},b.c,100).state;
 assert.deepEqual(out.preparation,restarted.lifecycle);
 for(const k of ['inventory','resources','claims','claimRevision'])assert.deepEqual(out.state[k],p[k]);
 assert.deepEqual(out.state.expiredOrdinaryIds,[...oracle.expiredOrdinaryIds].sort());
 assert.ok(!out.state.expiredOrdinaryIds.includes(b.k));
 const t=profileTowerSnapshot(out.state.native.journal.base.lifecycle.save,b.c);
 assert.equal(t.runNumber,2);assert.equal(t.phase,'fighting');assert.equal(t.floor,1);
 assert.equal(out.state.native.journal.claimRevision,0);
 const paused=planMultiRunRetirement(p,{...retirementRequest(p,b.q.action,77),prepareOnly:true},b.c,100);
 assert.deepEqual(paused.state.native.journal.base.lifecycle,out.preparation);
 for(const k of ['inventory','resources','claims','claimRevision','expiredOrdinaryIds','remainingArchivedReceiptIds'])assert.deepEqual(paused.state[k],out.state[k]);
});
test('V18.3a same kernel handles actual third-run safe retreat with global historical assets and milestone rights',()=>{
 const b=richClearFixture(),m=memory(b.clearBytes),f={...b,m};
 richPickup(f,[b.ordinary[0].fact.receiptId]);
 const prior=readThird(f),p={native:prior.current,inventory:prior.inventory,resources:prior.resources,claims:prior.claims,claimRevision:prior.claimRevision,remainingActiveReceiptIds:prior.remainingActiveReceiptIds,remainingArchivedReceiptIds:prior.remainingArchivedReceiptIds,expiredOrdinaryIds:prior.expiredOrdinaryIds};
 const before=m.read(),w=m.writes(),out=planMultiRunRetirement(p,retirementRequest(p,{kind:'retreat'},null),b.c,100);
 assert.equal(m.read(),before);assert.equal(m.writes(),w);assert.equal(out.kind,'retreat');assert.equal(out.sourceRunNumber,3);
 const oracle=commitSafeRetreat(m,thirdCommand(f,{kind:'retreat'}),b.c,100).state;
 assert.deepEqual(out.terminal,oracle.lifecycle);assert.deepEqual(out.preparation,oracle.lifecycle);
 for(const k of ['inventory','resources','claims','claimRevision'])assert.deepEqual(out.state[k],oracle[k]);
 assert.deepEqual(out.state.expiredOrdinaryIds,oracle.expiredOrdinaryIds);assert.deepEqual(out.state.remainingArchivedReceiptIds,oracle.pendingMilestoneIds);
 assert.deepEqual(out.state.native.journal.base.lifecycle.save.survival,oracle.lifecycle.save.survival);
 const t=profileTowerSnapshot(out.state.native.journal.base.lifecycle.save,b.c);
 assert.equal(t.runNumber,4);assert.equal(t.floor,1);assert.equal(t.phase,'fighting');
});
test('V18.3a rejects stale identity, wrong restart mode and inconsistent historical rights without external writes',()=>{
 const b=setup(true),before=b.m.read(),w=b.m.writes(),p=retirementProjection(readNativeClaimJournal(before,b.c,100)),q=retirementRequest(p,b.q.action,77);
 for(const bad of [{...q,profileId:'wrong'},{...q,sourceRevision:q.sourceRevision-1},{...q,claimRevision:q.claimRevision+1},{...q,restartSeed:null}])assert.throws(()=>planMultiRunRetirement(p,bad,b.c,100));
 assert.throws(()=>planMultiRunRetirement({...p,claims:[...p.claims,p.claims[0]]},q,b.c,100),/historical partition/);
 assert.throws(()=>planMultiRunRetirement({...p,remainingActiveReceiptIds:['fake']},q,b.c,100),/rights parity/);
 assert.equal(b.m.read(),before);assert.equal(b.m.writes(),w);
});

 // V18.3b.1: detached bridge, validated schema19 only, existing real fixture.
import {replayMultiRunContinuation} from '../src/multi-run-continuation.ts';
test('V18.3b.1 canonical schema19 anchor replays real ordinary steps with exact global projection',()=>{
 const {b,bytes,commands}=fourthReplayFixture(),before=b.m.read(),w=b.m.writes();
 const migrated=planMultiRunMigration(bytes,b.c,100),batch=commands.slice(0,2);
 assert.equal(batch.length,2);
 const actual=replayMultiRunContinuation(migrated.bytes,batch,b.c,100),oracle=replayFourthCombat(bytes,batch,b.c,100);
 assert.deepEqual(actual.state,oracle.state);assert.deepEqual(actual.receipts,oracle.receipts);
 assert.equal(actual.pickupAck,null);assert.equal(actual.retirement,null);
 assert.equal(b.m.read(),before);assert.equal(b.m.writes(),w);
});
test('V18.3b.1 schema18 migration continues actual pickup using global rather than native local claim revision',()=>{
 const {b,combat,pickup,bytes,commands}=fourthSaveFixture(),m=memory(combat);
 const migrated=planMultiRunMigration(combat,b.c,100);
 const actual=replayMultiRunContinuation(migrated.bytes,[pickup],b.c,100);
 const oracle=replayFourthCombat(bytes,[...commands,pickup],b.c,100);
 assert.deepEqual(actual.state,oracle.state);assert.deepEqual(actual.pickupAck,oracle.pickupAck);
 assert.equal(actual.retirement,null);assert.equal(m.read(),combat);assert.equal(m.writes(),0);
});
test('V18.3b.1 bridge rejects noncanonical history, injected balances, stale revisions and premature retreat',()=>{
 const {b,bytes,start,commands}=fourthReplayFixture(),m=memory(bytes),migrated=planMultiRunMigration(bytes,b.c,100);
 const q=commands[0];
 assert.throws(()=>replayMultiRunContinuation(' '+migrated.bytes,[],b.c,100),/canonical/);
 assert.throws(()=>replayMultiRunContinuation(migrated.bytes,[{...q,inventory:{}}],b.c,100),/fields/);
 assert.throws(()=>replayMultiRunContinuation(migrated.bytes,Array(MAX_FOURTH_REPLAY_COMMANDS+1).fill(q),b.c,100),/capacity/);
 assert.throws(()=>replayMultiRunContinuation(migrated.bytes,[{...q,claimRevision:start.claimRevision+1}],b.c,100),/stale identity/);
 assert.throws(()=>replayMultiRunContinuation(migrated.bytes,[{kind:'retire',profileId:q.profileId,sourceRevision:q.sourceRevision,claimRevision:q.claimRevision,action:{kind:'retreat'},restartSeed:null}],b.c,100),/retreat/);
 assert.equal(m.read(),bytes);assert.equal(m.writes(),0);
});

 // V18.3b.2a: real extraction control/interrupt and resume from schema19.
function extractionContinuationCommand(p,actions){
 return {kind:'extract',profileId:p.native.journal.coverage.profileId,sourceRevision:p.native.journal.base.revision,claimRevision:p.claimRevision,actions};
}
test('V18.3b.2a actual begin and explicit cancel preserve schema19 assets and resume real native combat',()=>{
 const {b,bytes,start,commands}=fourthReplayFixture(),before=b.m.read(),w=b.m.writes(),m=planMultiRunMigration(bytes,b.c,100);
 const actions=[{kind:'begin-extraction'},{kind:'cancel-extraction'}],q=extractionContinuationCommand(start,actions);
 const f={c:b.c,store:new MemoryLifecycleJournalStore(canonical(start.native.journal.base.lifecycle),b.c)};
 for(const a of actions)apply(f,a);
 const resumed=replayMultiRunContinuation(m.bytes,[q],b.c,100);
 assert.deepEqual(resumed.state.native.journal.base.lifecycle,read(f));
 assert.equal(resumed.state.native.envelope.last,null);assert.deepEqual(resumed.receipts,[]);
 for(const k of ['inventory','resources','claims','claimRevision','remainingActiveReceiptIds','remainingArchivedReceiptIds','expiredOrdinaryIds'])assert.deepEqual(resumed.state[k],start[k]);
 const step={...commands[0],sourceRevision:commands[0].sourceRevision+2};apply(f,step.action);
 const continued=replayMultiRunContinuation(m.bytes,[q,step],b.c,100);
 assert.deepEqual(continued.state.native.journal.base.lifecycle,read(f));
 assert.equal(b.m.read(),before);assert.equal(b.m.writes(),w);
});
test('V18.3b.2a actual movement interrupts a channel and reproduces the lifecycle oracle',()=>{
 const {b,bytes,start}=fourthReplayFixture(),m=planMultiRunMigration(bytes,b.c,100);
 const actions=[{kind:'begin-extraction'},{kind:'step',movement:{x:1,y:0}}],q=extractionContinuationCommand(start,actions);
 const f={c:b.c,store:new MemoryLifecycleJournalStore(canonical(start.native.journal.base.lifecycle),b.c)};
 apply(f,actions[0]);assert.notEqual(profileTowerSnapshot(read(f).save,b.c).extractionStartedTick,null);
 const last=apply(f,actions[1]),result=replayMultiRunContinuation(m.bytes,[q],b.c,100),t=profileTowerSnapshot(result.state.native.journal.base.lifecycle.save,b.c);
 assert.equal(t.extractionStartedTick,null);assert.equal(t.phase,'fighting');assert.equal(t.runNumber,4);
 assert.deepEqual(result.state.native.journal.base.lifecycle,last.journal);assert.deepEqual(result.receipts,last.receipts);
 for(const k of ['inventory','resources','claims','claimRevision','expiredOrdinaryIds'])assert.deepEqual(result.state[k],start[k]);
});
test('V18.3b.2a rejects incomplete, repeated and over-budget channel commands without external writes',()=>{
 const {b,bytes,start}=fourthReplayFixture(),m=planMultiRunMigration(bytes,b.c,100),store=memory(m.bytes);
 const begin={kind:'begin-extraction'},cancel={kind:'cancel-extraction'};
 const q=extractionContinuationCommand(start,[begin,cancel]);
 assert.throws(()=>replayMultiRunContinuation(m.bytes,[{...q,actions:[begin]}],b.c,100),/sequence/);
 assert.throws(()=>commitMultiRunSave(store,{expectedBytes:m.bytes,commands:[{...q,prepareOnly:true}]},b.c,100),/preparation mode requires retirement/);
 assert.throws(()=>replayMultiRunContinuation(m.bytes,[{...q,actions:[begin,cancel,cancel]}],b.c,100),/end exactly once/);
 assert.throws(()=>replayMultiRunContinuation(m.bytes,[{...q,actions:[begin,begin]}],b.c,100),/sequence/);
 assert.throws(()=>replayMultiRunContinuation(m.bytes,Array(151).fill(q),b.c,100),/combined command capacity/);
 assert.throws(()=>replayMultiRunContinuation(m.bytes,[{...q,sourceRevision:q.sourceRevision+1}],b.c,100),/stale identity/);
 assert.equal(store.read(),m.bytes);assert.equal(store.writes(),0);
});

// V18.3b.2b: actual active-channel cursor is detached and never a normal successor.
import {projectMultiRunChannelAssets} from '../src/multi-run-assets.ts';
function terminalCursor(l,c){
 const {m}=migrate(canonical(l),c),n=activateNativeClaimJournal(m,l.save.profileId,l.save.revision,0,c,100).state;
 return retirementProjection(n);
}
test('V18.3b.2b active channel cursor preserves ordinary projection gate and actual lethal retirement',()=>{
 const f=fixture(1);apply(f,{kind:'start'});const anchor=terminalCursor(read(f),f.c);
 let before;
 for(let i=0;i<300;i++){
  const l=read(f),r=apply(f,{kind:'step'});if(profileTowerSnapshot(r.journal.save,f.c).phase==='defeated'){before=l;break;}
 }
 assert.ok(before,'actual lethal tick within bounded fixture');
 const oracle={c:f.c,store:new MemoryLifecycleJournalStore(canonical(before),f.c)};
 apply(oracle,{kind:'begin-extraction'});const channel=terminalCursor(read(oracle),f.c),bytes=canonical(channel.native.envelope);
 assert.throws(()=>projectMultiRunAssets(anchor,bytes,f.c,100),/scope/);
 assert.throws(()=>projectMultiRunChannelAssets(anchor,canonical(anchor.native.envelope),f.c,100),/scope/);
 const prior=projectMultiRunChannelAssets(anchor,bytes,f.c,100),final=apply(oracle,{kind:'step'}).journal;
 const result=planMultiRunRetirement(prior,retirementRequest(prior,{kind:'step'},77),f.c,100);
 assert.deepEqual(result.terminal,final);assert.equal(result.kind,'death');
 apply(oracle,{kind:'restart',seed:77});apply(oracle,{kind:'start'});assert.deepEqual(result.state.native.journal.base.lifecycle,read(oracle));
 for(const k of ['inventory','resources','claims','claimRevision'])assert.deepEqual(result.state[k],anchor[k]);
});

let fourthTerminalCache;
function fourthTerminalFixture(){
 if(fourthTerminalCache)return fourthTerminalCache;
 const f=fourthReplayFixture(),{b,bytes,commands,pickup}=f;
 const migration=planMultiRunMigration(bytes,b.c,100),picked=replayFourthCombat(bytes,[...commands,pickup],b.c,100).state;
 return fourthTerminalCache={...f,migration,picked};
}
function fourthTerminalPath(wantDeath){
 const f=fourthTerminalFixture(),{b,final,picked,commands,pickup}=f,oracle={c:b.c,store:new MemoryLifecycleJournalStore(canonical(final),b.c)};
 const batch=[...commands,pickup];
 while(batch.length<MAX_FOURTH_REPLAY_COMMANDS-4){
  const l=read(oracle),t=profileTowerSnapshot(l.save,b.c);
  if(t.phase==='floor-cleared'){
   assert.equal(wantDeath,false);return {f,batch,source:l,action:{kind:'retreat'}};
  }
  assert.equal(t.phase,'fighting');const a=wantDeath?{kind:'step'}:command(t),r=apply(oracle,a);
  if(profileTowerSnapshot(r.journal.save,b.c).phase==='defeated'){
   assert.equal(wantDeath,true);return {f,batch,source:l,action:a};
  }
  batch.push({kind:'gameplay',profileId:l.save.profileId,sourceRevision:l.save.revision,claimRevision:picked.claimRevision,action:a});
 }
 throw Error('fourth terminal path outside existing combined command budget');
}
function checkFourthTerminal(f,result,oracle,kind,receipts){
 const {b,picked}=f,r=result.retirement;assert.ok(r);assert.equal(r.kind,kind);assert.equal(r.sourceRunNumber,4);
 assert.deepEqual(r.terminal,read(oracle));assert.deepEqual(result.receipts,receipts);
 const seed=77;if(kind==='death')apply(oracle,{kind:'restart',seed});
 assert.deepEqual(r.preparation,read(oracle));apply(oracle,{kind:'start'});
 assert.deepEqual(result.state.native.journal.base.lifecycle,read(oracle));
 assert.equal(result.state.native.journal.claimRevision,0);assert.equal(profileTowerSnapshot(read(oracle).save,b.c).runNumber,5);
 for(const k of ['inventory','resources','claims','claimRevision'])assert.deepEqual(result.state[k],picked[k]);
 const claimed=new Set(picked.claims.map(x=>x.receiptId)),d=r.terminal.death??r.terminal.retreat;
 assert.deepEqual(result.state.expiredOrdinaryIds,[...new Set([...picked.expiredOrdinaryIds,...d.expiredKillIds.filter(id=>!claimed.has(id))])].sort());
 assert.deepEqual(result.state.remainingActiveReceiptIds,[]);
 assert.deepEqual(result.state.remainingArchivedReceiptIds,r.terminal.retention.entries.map(e=>e.fact.receiptId).filter(id=>!claimed.has(id)).sort());
}
test('V18.3b.2b real schema19 safe retreat after fourth clear preserves picked ownership and starts fifth combat',()=>{
 const {f,batch,source,action}=fourthTerminalPath(false),{b,migration,picked}=f,before=b.m.read(),w=b.m.writes();
 const oracle={c:b.c,store:new MemoryLifecycleJournalStore(canonical(source),b.c)},terminal=apply(oracle,action);
 const q={kind:'retire',profileId:source.save.profileId,sourceRevision:source.save.revision,claimRevision:picked.claimRevision,action,restartSeed:null};
 const result=replayMultiRunContinuation(migration.bytes,[...batch,q],b.c,100);
 checkFourthTerminal(f,result,oracle,'retreat',terminal.receipts);assert.equal(b.m.read(),before);assert.equal(b.m.writes(),w);
});
test('V18.3b.2b actual fourth death with and without extraction uses one retirement kernel and preserves ownership',()=>{
 const {f,batch,source,action}=fourthTerminalPath(true),{b,migration,picked}=f,before=b.m.read(),w=b.m.writes();
 const q={kind:'retire',profileId:source.save.profileId,sourceRevision:source.save.revision,claimRevision:picked.claimRevision,action,restartSeed:77};
 const direct={c:b.c,store:new MemoryLifecycleJournalStore(canonical(source),b.c)},dead=apply(direct,action);
 const result=replayMultiRunContinuation(migration.bytes,[...batch,q],b.c,100);checkFourthTerminal(f,result,direct,'death',dead.receipts);
 const actions=[{kind:'begin-extraction'},action],oracle={c:b.c,store:new MemoryLifecycleJournalStore(canonical(source),b.c)};
 const begin=apply(oracle,actions[0]),end=apply(oracle,action);
 const extract={kind:'extract',profileId:q.profileId,sourceRevision:q.sourceRevision,claimRevision:q.claimRevision,actions,restartSeed:77};
 const actual=replayMultiRunContinuation(migration.bytes,[...batch,extract],b.c,100);
 checkFourthTerminal(f,actual,oracle,'death',[...begin.receipts,...end.receipts]);
 assert.equal(b.m.read(),before);assert.equal(b.m.writes(),w);
});
// Select a real 90-tick channel using the authoritative profile simulation.
// Then independently replay the selected exact actions through V5 and schema19.
function fourthExtractionPath(f){
 const {b,start}=f,l=start.native.journal.base.lifecycle;
 for(const duration of [40,80,120,0])for(const movement of [{x:1,y:0},{x:-1,y:0},{x:0,y:1},{x:0,y:-1}]){
  let save=l.save,valid=true;const prefix=Array.from({length:duration},()=>({kind:'step',movement}));
  for(const a of prefix){save=prepareProfileTransaction(save,save.revision,a,b.c).save;if(profileTowerSnapshot(save,b.c).phase!=='fighting'){valid=false;break;}}
  if(!valid)continue;
  const actions=[{kind:'begin-extraction'},...Array.from({length:V14_TICKS},()=>({kind:'step'}))];
  for(let i=0;i<actions.length;i++){
   save=prepareProfileTransaction(save,save.revision,actions[i],b.c).save;const t=profileTowerSnapshot(save,b.c);
   if(i===V14_TICKS&&t.phase==='preparation')return {prefix,actions};
   if(t.phase!=='fighting'||t.extractionStartedTick===null)break;
  }
 }
 throw Error('no real fourth extraction within bounded movement search');
}
test('V18.3b.2b real full extraction from schema19 retires exactly once and permits fifth-run commands',()=>{
 const f=fourthReplayFixture(),{b,bytes,start}=f,before=b.m.read(),w=b.m.writes(),{prefix,actions}=fourthExtractionPath(f);
 const migration=planMultiRunMigration(bytes,b.c,100),oracle={c:b.c,store:new MemoryLifecycleJournalStore(canonical(start.native.journal.base.lifecycle),b.c)};
 const batch=prefix.map(action=>{const l=read(oracle),q={kind:'gameplay',profileId:l.save.profileId,sourceRevision:l.save.revision,claimRevision:start.claimRevision,action};apply(oracle,action);return q;});
 const source=read(oracle),q={kind:'extract',profileId:source.save.profileId,sourceRevision:source.save.revision,claimRevision:start.claimRevision,actions};
 const receipts=actions.flatMap(a=>apply(oracle,a).receipts);assert.equal(receipts.filter(r=>r.kind==='retreat').length,1);
 assert.equal(profileTowerSnapshot(read(oracle).save,b.c).phase,'preparation');
 // Use the public atomic writer for the normal full-extraction path, not
 // only detached replay. Retain the existing independent lifecycle oracle.
 const store=memory(migration.bytes),request={expectedBytes:migration.bytes,commands:[...batch,q]};
 const committed=commitMultiRunSave(store,request,b.c,100),last=committed.save.acknowledgements.at(-1);
 assert.equal(committed.status,'committed');assert.equal(store.writes(),1);
 assert.equal(committed.save.bytes,store.read());assert.equal(JSON.parse(store.read()).schemaVersion,MULTI_RUN_SAVE_SCHEMA);
 assert.equal(committed.save.acknowledgements.length,request.commands.length);
 const out={state:committed.save.state,...last};
 checkFourthTerminal({...f,picked:start},out,oracle,'retreat',receipts);
 const paused=replayMultiRunContinuation(migration.bytes,[...batch,{...q,prepareOnly:true}],b.c,100);
 assert.deepEqual(paused.state.native.journal.base.lifecycle,out.retirement.preparation);assert.deepEqual(paused.receipts,receipts);
 for(const k of ['inventory','resources','claims','claimRevision','remainingArchivedReceiptIds','expiredOrdinaryIds'])assert.deepEqual(paused.state[k],out.state[k]);
 const l=read(oracle),a={kind:'step'},step={kind:'gameplay',profileId:l.save.profileId,sourceRevision:l.save.revision,claimRevision:start.claimRevision,action:a};apply(oracle,a);
 const resumed=replayMultiRunContinuation(migration.bytes,[...batch,q,step],b.c,100);
 assert.deepEqual(resumed.state.native.journal.base.lifecycle,read(oracle));assert.equal(resumed.retirement,null);
 for(const k of ['inventory','resources','claims','claimRevision','expiredOrdinaryIds'])assert.deepEqual(resumed.state[k],out.state[k]);
 assert.equal(b.m.read(),before);assert.equal(b.m.writes(),w);
});

import {commitMultiRunSave,readMultiRunSave,MULTI_RUN_SAVE_SCHEMA} from '../src/multi-run-save.ts';
test('V18.3b.3 atomic batch preserves ACKs, cold reload, exact retry and faults',()=>{
 const {b,bytes,commands,pickup}=fourthReplayFixture(),migration=planMultiRunMigration(bytes,b.c,100),m=memory(migration.bytes);
 const batch=[...commands,pickup],q={expectedBytes:migration.bytes,commands:batch};
 const initial=readMultiRunSave(m.read(),b.c,100);assert.deepEqual(initial.state,migration.state);assert.deepEqual(initial.acknowledgements,[]);
 for(const store of [{read:m.read,compareAndSwap:()=>false},{read:m.read,compareAndSwap:()=>{throw Error('prewrite fault');}}]){
  assert.throws(()=>commitMultiRunSave(store,q,b.c,100),/conflict|prewrite fault/);assert.equal(m.read(),migration.bytes);assert.equal(m.writes(),0);
 }
 for(const bad of [{...q,inventory:{}},{...q,commands:[]},{...q,commands:[{...commands[0],sourceRevision:-1}]}]){
  assert.throws(()=>commitMultiRunSave(m,bad,b.c,100));assert.equal(m.writes(),0);
 }
 const lost={read:m.read,compareAndSwap:(a,z)=>{assert.equal(m.compareAndSwap(a,z),true);throw Error('lost ACK');}};
 assert.throws(()=>commitMultiRunSave(lost,q,b.c,100),/lost ACK/);assert.equal(m.writes(),1);
 assert.equal(JSON.parse(m.read()).schemaVersion,MULTI_RUN_SAVE_SCHEMA);
 const retry=commitMultiRunSave(m,q,b.c,100);assert.equal(retry.status,'already-committed');assert.equal(m.writes(),1);
 assert.deepEqual(retry.save.state,replayFourthCombat(bytes,batch,b.c,100).state);
 assert.equal(retry.save.acknowledgements.length,batch.length);assert.ok(retry.save.acknowledgements.at(-1).pickupAck);
 assert.deepEqual(readMultiRunSave(m.read(),b.c,100),retry.save);
 assert.throws(()=>commitMultiRunSave(m,{...q,commands:batch.slice(0,-1)},b.c,100),/stale/);assert.equal(m.writes(),1);
 assert.throws(()=>readMultiRunSave(' '+m.read(),b.c,100),/canonical/);
 assert.throws(()=>readMultiRunSave(canonical({...JSON.parse(m.read()),resources:{}}),b.c,100),/envelope/);
 assert.equal(migration.originalBytes,bytes);
});
test('V18.3b.3 actual lethal extraction and subsequent step retain retirement ACK; invalid terminal cannot write',()=>{
 const {f,batch,source,action}=fourthTerminalPath(true),{b,migration,picked}=f,m=memory(migration.bytes);
 const q={kind:'extract',profileId:source.save.profileId,sourceRevision:source.save.revision,claimRevision:picked.claimRevision,actions:[{kind:'begin-extraction'},action],restartSeed:77};
 const oracle={c:b.c,store:new MemoryLifecycleJournalStore(canonical(source),b.c)};
 const receipts=q.actions.flatMap(a=>apply(oracle,a).receipts);apply(oracle,{kind:'restart',seed:77});apply(oracle,{kind:'start'});
 const step={kind:'gameplay',profileId:q.profileId,sourceRevision:read(oracle).save.revision,claimRevision:q.claimRevision,action:{kind:'step'}};apply(oracle,step.action);
 const {restartSeed:_,...missing}=q;
 for(const bad of [missing,{...q,actions:[...q.actions,{kind:'step'}]}]){
  assert.throws(()=>commitMultiRunSave(m,{expectedBytes:m.read(),commands:[...batch,bad]},b.c,100),/terminal|seed/);assert.equal(m.writes(),0);
 }
 const request={expectedBytes:migration.bytes,commands:[...batch,q,step]},r=commitMultiRunSave(m,request,b.c,100);
 const a=r.save.acknowledgements;assert.equal(a.length,request.commands.length);assert.equal(a.at(-2).retirement.kind,'death');assert.deepEqual(a.at(-2).receipts,receipts);assert.equal(a.at(-1).retirement,null);
 assert.deepEqual(r.save.state.native.journal.base.lifecycle,read(oracle));assert.equal(m.writes(),1);
 assert.deepEqual(readMultiRunSave(m.read(),b.c,100),r.save);
});
test('V18.3b.3 explicit legacy schema18 migration, old backup and successor CAS semantics',()=>{
 const {b,combat,pickup}=fourthSaveFixture(),m=memory(combat);
 assert.throws(()=>readMultiRunSave(combat,b.c,100),/envelope/);
 const migration=commitMultiRunMigration(m,{expectedBytes:combat},b.c,100).migration;
 assert.equal(migration.originalBytes,combat);assert.equal(m.writes(),1);
 const q={expectedBytes:m.read(),commands:[pickup]},r=commitMultiRunSave(m,q,b.c,100);
 assert.equal(r.status,'committed');assert.equal(m.writes(),2);assert.ok(r.save.acknowledgements[0].pickupAck);
 assert.deepEqual(readMultiRunSave(m.read(),b.c,100),r.save);
 assert.equal(readMultiRunMigration(migration.bytes,b.c,100).originalBytes,combat);
 assert.throws(()=>commitMultiRunSave(m,{expectedBytes:migration.bytes,commands:[{...pickup,receiptIds:[]}]},b.c,100),/stale/);
 assert.equal(m.writes(),2);
});
test('V18.3b.3 legacy plus nested channel actions exactly 300; 301 is rejected without writing',()=>{
 const {b,bytes,commands}=fourthReplayFixture(),legacy=memory(bytes);
 commitFourthCombatSave(legacy,{expectedBytes:bytes,commands:[commands[0]]},b.c,100);
 const migration=planMultiRunMigration(legacy.read(),b.c,100),m=memory(migration.bytes),s=migration.state;
 const base={profileId:s.native.journal.coverage.profileId,claimRevision:s.claimRevision};
 const revision=s.native.journal.base.revision;
 const controls=Array.from({length:149},(_,i)=>({...base,kind:'extract',sourceRevision:revision+2*i,actions:[{kind:'begin-extraction'},{kind:'cancel-extraction'}]}));
 const step={...commands[1],sourceRevision:revision+298};
 const r=commitMultiRunSave(m,{expectedBytes:m.read(),commands:[...controls,step]},b.c,100);
 assert.equal(r.status,'committed');assert.equal(r.save.acknowledgements.length,150);assert.equal(m.writes(),1);
 const before=m.read(),extra={...step,sourceRevision:revision+299};
 assert.throws(()=>commitMultiRunSave(m,{expectedBytes:before,commands:[extra]},b.c,100),/combined command capacity/);
 assert.equal(m.read(),before);assert.equal(m.writes(),1);
});
test('V18.3b.3 actual successful extraction rejects surplus restart seed before any write',()=>{
 const f=fourthReplayFixture(),{b,bytes,start}=f,{prefix,actions}=fourthExtractionPath(f),migration=planMultiRunMigration(bytes,b.c,100),m=memory(migration.bytes);
 const source=start.native.journal.base.lifecycle.save,base={profileId:source.profileId,claimRevision:start.claimRevision};
 const batch=prefix.map((action,i)=>({...base,kind:'gameplay',sourceRevision:source.revision+i,action}));
 const q={...base,kind:'extract',sourceRevision:source.revision+prefix.length,actions,restartSeed:77};
 assert.throws(()=>commitMultiRunSave(m,{expectedBytes:m.read(),commands:[...batch,q]},b.c,100),/restart seed mode/);
 assert.equal(m.read(),migration.bytes);assert.equal(m.writes(),0);
});

// V18.3b.4: retain old auto-start semantics, but allow an explicit preparation
// stop so archived milestone rights are actually claimable via the existing API.
test('V18.3b.4 real retirement preparation permits archived pickup and explicit native start',()=>{
 const f=played(),{m,v5}=migrate(f.clear,f.c);activateNativeClaimJournal(m,v5.save.profileId,v5.save.revision,0,f.c,100);
 const p=retirementProjection(readNativeClaimJournal(m.read(),f.c,100));
 const q={...retirementRequest(p,{kind:'retreat'},null),prepareOnly:true};
 const r=planMultiRunRetirement(p,q,f.c,100),a=r.state,j=a.native.journal;
 assert.equal(profileTowerSnapshot(j.base.lifecycle.save,f.c).phase,'preparation');assert.deepEqual(j.base.lifecycle,r.preparation);
 assert.ok(a.remainingArchivedReceiptIds.length>0);assert.deepEqual(a.remainingActiveReceiptIds,[]);
 const id=a.remainingArchivedReceiptIds[0],store=memory(canonical(a.native.envelope));
 const pickup={kind:'pickup',profileId:q.profileId,sourceRevision:j.base.revision,claimRevision:0,receiptIds:[id]};
 commitNativeClaimAction(store,pickup,f.c,100);
 const picked=projectMultiRunAssets(a,store.read(),f.c,100);
 assert.equal(picked.claimRevision,a.claimRevision+1);assert.equal(picked.remainingArchivedReceiptIds.includes(id),false);
 commitNativeClaimAction(store,{kind:'gameplay',profileId:q.profileId,sourceRevision:j.base.revision,claimRevision:1,action:{kind:'start'}},f.c,100);
 const started=projectMultiRunAssets(a,store.read(),f.c,100);
 assert.equal(profileTowerSnapshot(started.native.journal.base.lifecycle.save,f.c).phase,'fighting');
 for(const k of ['inventory','resources','claims','claimRevision','remainingArchivedReceiptIds','expiredOrdinaryIds'])assert.deepEqual(started[k],picked[k]);
});
test('V18.3b.4 actual schema20 retirement reload, archived pickup and fifth combat preserve all rights',()=>{
 const {f,batch,source,action}=fourthTerminalPath(false),{b,migration,picked}=f,m=memory(migration.bytes);
 const q={kind:'retire',profileId:source.save.profileId,sourceRevision:source.save.revision,claimRevision:picked.claimRevision,action,restartSeed:null,prepareOnly:true};
 const retired=commitMultiRunSave(m,{expectedBytes:m.read(),commands:[...batch,q]},b.c,100),a=retired.save.state,j=a.native.journal;
 assert.equal(retired.status,'committed');assert.equal(m.writes(),1);assert.equal(profileTowerSnapshot(j.base.lifecycle.save,b.c).phase,'preparation');
 assert.deepEqual(readMultiRunSave(m.read(),b.c,100),retired.save);
 for(const k of ['inventory','resources','claims','claimRevision'])assert.deepEqual(a[k],picked[k]);
 assert.ok(a.remainingArchivedReceiptIds.length>0);assert.deepEqual(a.remainingActiveReceiptIds,[]);
 const id=a.remainingArchivedReceiptIds[0],entry=j.base.lifecycle.retention.entries.find(e=>e.fact.receiptId===id);assert.ok(entry);
 const pickup={kind:'pickup',profileId:q.profileId,sourceRevision:j.base.revision,claimRevision:a.claimRevision,receiptIds:[id]};
 const start={kind:'gameplay',profileId:q.profileId,sourceRevision:j.base.revision,claimRevision:a.claimRevision+1,action:{kind:'start'}};
 const before=m.read(),request={expectedBytes:before,commands:[pickup,start]},r=commitMultiRunSave(m,request,b.c,100),s=r.save.state;
 assert.equal(m.writes(),2);assert.equal(s.claimRevision,a.claimRevision+1);assert.equal(s.claims.length,a.claims.length+1);
 assert.equal(s.claims.filter(x=>x.receiptId===id).length,1);assert.deepEqual(s.remainingArchivedReceiptIds,a.remainingArchivedReceiptIds.filter(x=>x!==id));
 const t=profileTowerSnapshot(s.native.journal.base.lifecycle.save,b.c);assert.equal(t.phase,'fighting');assert.equal(t.runNumber,5);assert.equal(t.floor,1);
 const resources={...a.resources};for(const reward of entry.additional)if(reward.kind==='resource')resources[reward.resource]=(resources[reward.resource]??0)+reward.amount;
 assert.deepEqual(s.resources,resources);for(const old of [...a.inventory.equipment.items,...a.inventory.stash,...entry.equipment.map(x=>x.item)])assert.deepEqual([...s.inventory.equipment.items,...s.inventory.stash].find(x=>x.id===old.id),old);
 assert.deepEqual(s.inventory.gems,[...a.inventory.gems,...entry.additional.filter(x=>x.kind==='gem').map(x=>x.gem)]);assert.deepEqual(s.expiredOrdinaryIds,a.expiredOrdinaryIds);
 assert.equal(r.save.acknowledgements.length,2);assert.deepEqual(r.save.acknowledgements[0].pickupAck.receiptIds,[id]);assert.deepEqual(r.save.acknowledgements[1].receipts,[]);
 assert.deepEqual(readMultiRunSave(m.read(),b.c,100),r.save);
 const retry=commitMultiRunSave(m,request,b.c,100);assert.equal(retry.status,'already-committed');assert.deepEqual(retry.save,r.save);assert.equal(m.writes(),2);
 const final=m.read(),again={...pickup,sourceRevision:s.native.journal.base.revision,claimRevision:s.claimRevision};
 assert.throws(()=>commitMultiRunSave(m,{expectedBytes:final,commands:[again]},b.c,100),/historical or unavailable/);assert.equal(m.read(),final);assert.equal(m.writes(),2);
});
