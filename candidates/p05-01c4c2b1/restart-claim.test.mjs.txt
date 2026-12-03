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
test('actual death restarts at 1F with exact permanent assets and independently reloads compact evidence',()=>{
 const b=restartSetup(),old=b.m.read(),w=b.m.writes(),r=restart(b),s=r.state,t=profileTowerSnapshot(s.lifecycle.save,b.c);
 assert.equal(r.status,'committed');assert.equal(t.phase,'preparation');assert.equal(t.floor,1);assert.equal(t.runNumber,2);assert.equal(t.runSeed,77);assert.equal(b.m.writes(),w+1);assert.deepEqual(r.receipts,[]);assert.deepEqual(s.inventory,b.dead.inventory);assert.deepEqual(s.resources,b.dead.resources);assert.deepEqual(s.claims,b.dead.claims);assert.deepEqual(s.lifecycle.save.profile,b.dead.lifecycle.save.profile);assert.deepEqual(s.lifecycle.save.survival,b.dead.lifecycle.save.survival);assert.deepEqual(s.lifecycle.retention,b.dead.lifecycle.retention);assert.equal(s.lifecycle.save.ledger.retiredKills,b.dead.lifecycle.save.ledger.retiredKills+b.dead.lifecycle.save.ledger.activeKillIds.length);assert.deepEqual(readRestartClaimJournal(b.m.read(),b.c,100),s);assert.ok(b.m.read().length<old.length);assert.ok(!b.m.read().includes('defeated'));console.log('RESTART_COMPACT '+JSON.stringify({before:old.length,after:b.m.read().length,retired:s.lifecycle.save.ledger.retiredKills,claims:s.claims.length}));
});
test('zero claims restart preserves legacy balance with no payout',()=>{const b=restartSetup(false),r=restart(b);assert.deepEqual(r.state.claims,[]);assert.deepEqual(r.state.resources,b.dead.resources);assert.deepEqual(r.state.expiredOrdinaryIds,b.dead.expiredOrdinaryIds);assert.deepEqual(r.receipts,[]);});
test('lost restart acknowledgement exact retry performs no additional write',()=>{const b=restartSetup();assert.throws(()=>restart(b,{read:b.m.read,compareAndSwap:(a,z)=>{assert.ok(b.m.compareAndSwap(a,z));throw Error('lost ack');}}),/lost ack/);const w=b.m.writes(),bytes=b.m.read();assert.equal(restart(b).status,'already-committed');assert.equal(b.m.writes(),w);assert.equal(b.m.read(),bytes);assert.throws(()=>restart(b,b.m,{...b.restart,action:{kind:'restart',seed:78}}),/stale/);});
test('restart failure and competing CAS preserve source checkpoint',()=>{const b=restartSetup(),bytes=b.m.read(),w=b.m.writes();assert.throws(()=>restart(b,{read:b.m.read,compareAndSwap:()=>{throw Error('before write');}}),/before write/);assert.throws(()=>restart(b,{read:b.m.read,compareAndSwap:()=>false}),/conflict/);assert.equal(b.m.read(),bytes);assert.equal(b.m.writes(),w);});
test('restart checkpoint rejects corrupt scope, partition, claim identity and old writers',()=>{const b=restartSetup();restart(b);const bytes=b.m.read();for(const change of [x=>x.retired.scope.runNumber++,x=>x.retired.retiredBefore++,x=>x.retired.expiredKillIds.push('fake'),x=>x.retired.freshKillIds.push(b.k),x=>x.ordinaryFacts=[],x=>x.batches.push(x.batches[0]),x=>x.extra=true]){const x=JSON.parse(bytes);change(x);assert.throws(()=>readRestartClaimJournal(canonical(x),b.c,100));}assert.throws(()=>readDeathClaimJournal(bytes,b.c,100));assert.throws(()=>readNativeClaimJournal(bytes,b.c,100));assert.throws(()=>commitNativeClaimAction(b.m,{...b.restart,sourceRevision:b.restart.sourceRevision+1,action:{kind:'start'}},b.c,100));assert.equal(b.m.read(),bytes);});
test('restart rejects nonterminal source and stale identity or revision',()=>{const live=setup(),before=live.m.read();assert.throws(()=>commitNativeRestart(live.m,{...live.q,action:{kind:'restart',seed:77}},live.c,100),/requires death/);assert.equal(live.m.read(),before);const b=restartSetup(),bytes=b.m.read();for(const q of [{...b.restart,profileId:'other'},{...b.restart,sourceRevision:b.restart.sourceRevision+1},{...b.restart,claimRevision:0},{...b.restart,action:{kind:'restart',seed:-1}}])assert.throws(()=>restart(b,b.m,q));assert.equal(b.m.read(),bytes);});

test('restart retains multiple ordered ordinary claims with zero bag capacity',()=>{
 const f=deathFixture(),c={...f.c,bagCapacity:0},{m,v5}=migrate(f.bytes,c),profileId=v5.save.profileId,sourceRevision=v5.save.revision;activateNativeClaimJournal(m,profileId,sourceRevision,0,c,100);
 const ids=readNativeClaimJournal(m.read(),c,100).journal.coverage.remainingActiveReceiptIds;assert.ok(ids.length>=2);
 const ordered=[...ids].reverse();for(let i=0;i<ordered.length;i++)commitNativeClaimAction(m,{kind:'pickup',profileId,sourceRevision,claimRevision:i,receiptIds:[ordered[i]]},c,100);
 const dead=commitNativeDeath(m,{kind:'gameplay',profileId,sourceRevision,claimRevision:ordered.length,action:f.a},c,100).state;
 const q={kind:'gameplay',profileId,sourceRevision:dead.lifecycle.save.revision,claimRevision:dead.claimRevision,action:{kind:'restart',seed:77}};
 const r=commitNativeRestart(m,q,c,100).state;assert.deepEqual(r.inventory,dead.inventory);assert.deepEqual(r.resources,dead.resources);assert.deepEqual(r.claims,dead.claims);assert.deepEqual(r.envelope.batches,dead.envelope.batches);assert.deepEqual(readRestartClaimJournal(m.read(),c,100),r);
 assert.ok(r.envelope.ordinaryFacts.length>=2);assert.deepEqual(r.expiredOrdinaryIds.filter(k=>ordered.includes(k)),[]);assert.deepEqual(r.inventory.equipment.bag,[]);
});
test('restart preserves both claimed and unclaimed archived milestone rights through actual later death',()=>{
 const f=fixture(50);apply(f,{kind:'start'});let cleared=false;
 for(let i=0;i<1500;i++){const t=profileTowerSnapshot(read(f).save,f.c);if(t.phase==='floor-cleared'){cleared=true;break;}assert.equal(t.phase,'fighting');apply(f,command(t));}
 assert.ok(cleared);apply(f,{kind:'retreat'});apply(f,{kind:'start'});
 let lethalBytes,lethalAction;
 for(let i=0;i<1500;i++){const before=f.store.read(),a={kind:'step'},out=apply(f,a);if(profileTowerSnapshot(out.journal.save,f.c).phase==='defeated'){lethalBytes=before;lethalAction=a;break;}}
 assert.ok(lethalBytes);const {m,v5}=migrate(lethalBytes,f.c),profileId=v5.save.profileId,sourceRevision=v5.save.revision,ids=v5.retention.entries.map(e=>e.fact.receiptId);assert.equal(ids.length,1);
 // Rebuild the archived claim at the real lethal boundary, not a full V9 combat replay.
 for(const claimed of [false,true]){
  const batches=claimed?[{receiptIds:ids}]:[],j=rebuildClaimTransactions(m.read(),batches,f.c,100),s=memory(canonical(j.batches.length?j:j.base));activateNativeClaimJournal(s,profileId,sourceRevision,batches.length,f.c,100);
  const d=commitNativeDeath(s,{kind:'gameplay',profileId,sourceRevision,claimRevision:batches.length,action:lethalAction},f.c,100).state;
  const r=commitNativeRestart(s,{kind:'gameplay',profileId,sourceRevision:d.lifecycle.save.revision,claimRevision:d.claimRevision,action:{kind:'restart',seed:77}},f.c,100).state;
  assert.equal(profileTowerSnapshot(r.lifecycle.save,f.c).floor,1);assert.equal(profileTowerSnapshot(r.lifecycle.save,f.c).runNumber,3);assert.deepEqual(r.inventory,d.inventory);assert.deepEqual(r.resources,d.resources);assert.deepEqual(r.claims,d.claims);assert.deepEqual(r.lifecycle.retention,d.lifecycle.retention);assert.deepEqual(r.pendingMilestoneIds,claimed?[]:ids);assert.deepEqual(r.lifecycle.save.ledger.firstClearIds,ids);assert.deepEqual(readRestartClaimJournal(s.read(),f.c,100),r);
  if(claimed)assert.equal(r.claims[0].source,'archived');else assert.deepEqual(r.claims,[]);
 }
});
test('restart rejects cross-scope ordinary facts and fresh lethal receipt claims',()=>{
 const b=restartSetup();restart(b);const bytes=b.m.read();for(const change of [x=>x.ordinaryFacts[0].runNumber++,x=>x.ordinaryFacts[0].runSeed++,x=>x.ordinaryFacts[0].floor++,x=>x.ordinaryFacts[0].encounterSerial++,x=>x.retired.freshKillIds=[b.k]]){const x=JSON.parse(bytes);change(x);assert.throws(()=>readRestartClaimJournal(canonical(x),b.c,100));}assert.equal(b.m.read(),bytes);
});
