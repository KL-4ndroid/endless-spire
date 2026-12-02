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
import {planClaimCoverage,validateClaimCoverage,restoreClaimCoverage} from '../src/claim-coverage.ts';
import {planRewardClaim} from '../src/reward-claim.ts';
const id=e=>e.fact.receiptId;
function basis(bytes,c,cap=100){const {m,v5}=migrate(bytes,c,cap);return {bytes:m.read(),j:v5,c,cap,rev:v5.save.revision};}
const plan=(b,ids=[])=>planClaimCoverage(b.bytes,b.rev,ids,b.c,b.cap);
const validate=(b,r)=>validateClaimCoverage(r,b.bytes,b.c,b.cap);
const copy=x=>JSON.parse(canonical(x));
import {readClaimTransactions,commitClaimTransaction} from '../src/claim-transaction.ts';
const open=b=>readClaimTransactions(b.m.read(),b.c,b.cap);
const commit=(b,ids,rev=open(b).claimRevision)=>commitClaimTransaction(b.m,b.j.save.profileId,b.rev,rev,ids,b.c,b.cap);
const setup=(bytes,c,cap=100)=>{const b=basis(bytes,c,cap);return {...b,m:memory(b.bytes)};};
test('migration-only V6 has zero claim transactions and no implicit write',()=>{
  const f=played(),b=setup(f.clear,f.c),j=open(b);assert.equal(j.claimRevision,0);assert.deepEqual(j.batches,[]);assert.deepEqual(j.coverage,plan(b));assert.equal(b.m.writes(),0);assert.equal(b.m.read(),b.bytes);
});
test('atomic actual full clear commits complete assets and consumes every entitlement',()=>{
  const f=played(),b=setup(f.clear,f.c),ids=b.j.rewards.pending.entries.map(id),r=commit(b,ids);
  assert.equal(r.status,'committed');assert.equal(r.journal.claimRevision,1);assert.deepEqual(r.journal.coverage,plan(b,ids));assert.deepEqual(r.journal.coverage.remainingActiveReceiptIds,[]);assert.equal(r.ack.claims.length,21);assert.equal(b.m.writes(),1);assert.deepEqual(open(b),r.journal);assert.deepEqual(r.journal.base.lifecycle,b.j);
});
test('actual separate batches retain earlier placements and preserve cumulative ownership',()=>{
  const f=played(),b=setup(f.clear,{...f.c,bagCapacity:1}),entries=b.j.rewards.pending.entries,withItems=entries.filter(e=>e.equipment.length>0).sort((a,z)=>id(a)<id(z)?-1:1);
  assert.ok(withItems.length>=2);
  const a=commit(b,[id(withItems.at(-1))]),earlier=a.journal.coverage.inventory;
  const r=commit(b,[id(withItems[0])]),now=r.journal.coverage.inventory;
  assert.equal(r.journal.claimRevision,2);assert.equal(earlier.equipment.bag.length,1);assert.deepEqual(now.equipment.bag,earlier.equipment.bag);assert.deepEqual(now.stash.slice(0,earlier.stash.length),earlier.stash);assert.deepEqual(now.equipment.items.slice(0,earlier.equipment.items.length),earlier.equipment.items);assert.deepEqual(now.gems.slice(0,earlier.gems.length),earlier.gems);
  assert.ok(withItems[0].equipment.every(e=>now.stash.some(i=>i.id===e.item.id)));assert.equal(b.m.writes(),2);assert.deepEqual(open(b),r.journal);
});
test('partial active claims retain other IDs and never regrant XP or change frozen build',()=>{
  const f=played(),b=setup(f.fighting,f.c),ids=b.j.rewards.pending.entries.map(id),r=commit(b,[ids[0]]);
  assert.deepEqual(r.journal.coverage.remainingActiveReceiptIds,ids.slice(1));assert.deepEqual(r.journal.base.lifecycle.save,b.j.save);assert.deepEqual(r.journal.coverage.inventory.equipment.equipped,b.j.save.profile.equipment.equipped);
});
test('archived first clear commits once after actual retreat, expired kills reject',()=>{
  const f=played(),b=setup(f.retired,f.c),k=id(b.j.retention.entries[0]),r=commit(b,[k]);
  assert.equal(r.ack.claims[0].source,'archived');assert.deepEqual(r.journal.coverage.remainingArchivedReceiptIds,[]);assert.equal(r.journal.coverage.resources.gold,b.j.save.profile.resources.gold+10);assert.equal(r.journal.coverage.expiredKillIds.length,20);
  const bytes=b.m.read();assert.throws(()=>commit(b,[k]),/claimable/);assert.throws(()=>commit(b,[r.journal.coverage.expiredKillIds[0]]),/claimable/);assert.equal(b.m.read(),bytes);assert.equal(b.m.writes(),1);
});
test('same last batch retry canonicalizes input and returns exact acknowledgement without write',()=>{
  const f=played(),b=setup(f.clear,f.c),ids=b.j.rewards.pending.entries.map(id).slice(0,2),r=commit(b,ids,0),bytes=b.m.read();
  const retry=commit(b,[...ids].reverse(),0);assert.equal(retry.status,'already-committed');assert.deepEqual(retry.ack,r.ack);assert.deepEqual(retry.journal,r.journal);assert.equal(b.m.writes(),1);assert.equal(b.m.read(),bytes);
});
test('stale different batch, duplicate selection and overlapping new batch reject atomically',()=>{
  const f=played(),b=setup(f.clear,f.c),ids=b.j.rewards.pending.entries.map(id);commit(b,[ids[0]],0);const bytes=b.m.read();
  assert.throws(()=>commit(b,[ids[1]],0),/stale/);assert.throws(()=>commit(b,[ids[0],ids[1]],1),/claimable/);assert.throws(()=>commit(b,[ids[1],ids[1]],1),/selection/);assert.throws(()=>commit(b,[],1),/selection/);assert.throws(()=>commit(b,['unknown'],1),/claimable/);assert.equal(b.m.read(),bytes);assert.equal(b.m.writes(),1);
});
test('source profile and gameplay revision are required; V5 cannot implicitly activate',()=>{
  const f=played(),b=setup(f.clear,f.c),ids=b.j.rewards.pending.entries.map(id);
  for(const [profile,rev] of [['other',b.rev],[b.j.save.profileId,b.rev+1]])assert.throws(()=>commitClaimTransaction(b.m,profile,rev,0,[ids[0]],b.c,b.cap),/source/);
  const v5=memory(f.clear);assert.throws(()=>commitClaimTransaction(v5,b.j.save.profileId,b.rev,0,[ids[0]],b.c,b.cap));assert.equal(v5.writes(),0);assert.equal(b.m.writes(),0);
});
test('full bag and stash reject entire claim without consuming any entitlement',()=>{
  const f=played(),b=setup(f.clear,{...f.c,bagCapacity:0},0),ids=b.j.rewards.pending.entries.map(id);
  assert.throws(()=>commit(b,ids,0),/capacity/);assert.equal(b.m.read(),b.bytes);assert.equal(b.m.writes(),0);assert.deepEqual(open(b).coverage.remainingActiveReceiptIds,ids);
});
test('CAS conflict leaves migration or committed state intact',()=>{
  const f=played(),b=setup(f.clear,f.c),ids=b.j.rewards.pending.entries.map(id);const bad={read:b.m.read,compareAndSwap:()=>false};
  assert.throws(()=>commitClaimTransaction(bad,b.j.save.profileId,b.rev,0,[ids[0]],b.c,b.cap),/conflict/);assert.equal(b.m.read(),b.bytes);
  commit(b,[ids[0]],0);const bytes=b.m.read();assert.throws(()=>commitClaimTransaction(bad,b.j.save.profileId,b.rev,1,[ids[1]],b.c,b.cap),/conflict/);assert.equal(b.m.read(),bytes);assert.equal(b.m.writes(),1);
});
test('lost ack after CAS recovers prior result on reload with no duplicate grant',()=>{
  const f=played(),b=setup(f.clear,f.c),ids=b.j.rewards.pending.entries.map(id).slice(0,2);
  const lost={read:b.m.read,compareAndSwap:(a,z)=>{assert.ok(b.m.compareAndSwap(a,z));throw Error('lost ack');}};
  assert.throws(()=>commitClaimTransaction(lost,b.j.save.profileId,b.rev,0,ids,b.c,b.cap),/lost ack/);const bytes=b.m.read(),reloaded={...b,m:memory(bytes)};
  const retry=commit(reloaded,ids,0);assert.equal(retry.status,'already-committed');assert.equal(retry.ack.claims.length,2);assert.equal(reloaded.m.writes(),0);assert.equal(reloaded.m.read(),bytes);assert.equal(b.m.writes(),1);
});
test('read-time recomputation rejects forged amounts ownership evidence and revision',()=>{
  const f=played(),b=setup(f.clear,f.c);commit(b,b.j.rewards.pending.entries.map(id));const bytes=b.m.read();
  for(const change of [x=>x.coverage.resources.gold++,x=>x.coverage.inventory.gems.pop(),x=>x.coverage.claims.pop(),x=>x.coverage.remainingActiveReceiptIds.push('fake'),x=>x.claimRevision++,x=>x.formatVersion=2,x=>x.batches[0].receiptIds.pop(),x=>x.batches[0].receiptIds.push(x.batches[0].receiptIds[0]),x=>x.base.lifecycle.rewards.pending.entries.pop(),x=>x.extra=true]){
    const raw=JSON.parse(bytes);change(raw);assert.throws(()=>readClaimTransactions(canonical(raw),b.c,b.cap));
  }
  assert.equal(b.m.read(),bytes);
});
test('committed variant is not writable by legacy or migration-only entry points',()=>{
  const f=played(),b=setup(f.clear,f.c);commit(b,b.j.rewards.pending.entries.map(id));const bytes=b.m.read();
  assert.throws(()=>readClaimJournal(bytes,b.c,b.cap));assert.throws(()=>migrateClaimJournal(b.m,b.rev,b.c,b.cap));assert.throws(()=>commitLifecycleProfileAction(b.m,b.rev,{kind:'advance'},b.c));assert.equal(b.m.read(),bytes);assert.equal(b.m.writes(),1);
});
