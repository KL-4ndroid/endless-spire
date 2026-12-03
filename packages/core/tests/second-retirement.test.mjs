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
