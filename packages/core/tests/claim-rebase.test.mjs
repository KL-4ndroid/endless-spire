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
import {planClaimLifecycleRebase,validateClaimLifecycleRebase} from '../src/claim-rebase.ts';
const rebase=(b,a,rev=open(b).claimRevision)=>planClaimLifecycleRebase(b.m.read(),b.j.save.profileId,b.rev,rev,a,b.c,b.cap);
const verifyRebase=(b,a,r)=>validateClaimLifecycleRebase(r,b.m.read(),b.j.save.profileId,b.rev,open(b).claimRevision,a,b.c,b.cap);
function compareLegacy(b,a,r){
  const m=new MemoryLifecycleJournalStore(canonical(b.j),b.c),x=commitLifecycleProfileAction(m,b.rev,a,b.c);
  assert.deepEqual(r.lifecycle,x.journal);assert.deepEqual(r.receipts,x.receipts);assert.equal(r.coverage.sourceRevision,b.rev+1);
  assert.deepEqual(r.coverage.inventory,open(b).coverage.inventory);assert.deepEqual(r.coverage.resources,open(b).coverage.resources);assert.deepEqual(r.coverage.claims,open(b).coverage.claims);
  assert.deepEqual(verifyRebase(b,a,r),r);
}
test('explicit zero-claim preparation start matches real V5 successor without writing source',()=>{
  const f=fixture(),b=setup(f.initial,f.c),a={kind:'start'},r=rebase(b,a);
  compareLegacy(b,a,r);assert.equal(profileTowerSnapshot(r.lifecycle.save,b.c).phase,'fighting');assert.deepEqual(r.coverage.claims,[]);assert.equal(b.m.writes(),0);assert.equal(b.m.read(),b.bytes);
});
test('real fighting step preserves earlier claim and recomputes actual gameplay receipts',()=>{
  const f=played(),b=setup(f.fighting,f.c),k=id(b.j.rewards.pending.entries[0]);commit(b,[k]);const bytes=b.m.read(),a=command(profileTowerSnapshot(b.j.save,b.c)),r=rebase(b,a);
  compareLegacy(b,a,r);assert.deepEqual(r.claimedCurrentKillIds,[k]);assert.deepEqual(r.claimedRetiredKillIds,[]);assert.ok(!r.coverage.remainingActiveReceiptIds.includes(k));assert.ok(r.lifecycle.rewards.pending.entries.some(e=>id(e)===k));assert.equal(b.m.read(),bytes);assert.equal(b.m.writes(),1);
});
test('real clear retreat keeps claimed ordinary assets and expires only unclaimed kills',()=>{
  const f=played(),b=setup(f.clear,f.c),kills=b.j.rewards.pending.entries.filter(e=>e.fact.kind==='kill'),k=id(kills[0]),a={kind:'retreat'};
  commit(b,[k]);const r=rebase(b,a);compareLegacy(b,a,r);assert.deepEqual(r.claimedRetiredKillIds,[k]);assert.deepEqual(r.claimedCurrentKillIds,[]);assert.deepEqual(r.coverage.expiredKillIds,kills.slice(1).map(id).sort());assert.equal(r.coverage.remainingArchivedReceiptIds.length,1);assert.equal(r.lifecycle.save.ledger.retiredKills,20);
});
test('claimed milestone transferred to archive evidence is not available a second time',()=>{
  const f=played(),b=setup(f.clear,f.c),e=b.j.rewards.pending.entries.find(x=>x.fact.kind==='first-clear'),k=id(e),a={kind:'retreat'};
  commit(b,[k]);const r=rebase(b,a);compareLegacy(b,a,r);assert.ok(r.lifecycle.retention.entries.some(x=>id(x)===k));assert.deepEqual(r.coverage.remainingArchivedReceiptIds,[]);assert.equal(r.coverage.claims[0].receiptId,k);assert.equal(r.coverage.expiredKillIds.length,20);assert.deepEqual(r.coverage.legacyFirstClearIds,[]);
});
test('all 21 actual claims survive retirement and no ordinary receipt is both claimed and expired',()=>{
  const f=played(),b=setup(f.clear,{...f.c,bagCapacity:0}),ids=b.j.rewards.pending.entries.map(id);commit(b,ids);
  const a={kind:'retreat'},r=rebase(b,a);compareLegacy(b,a,r);
  assert.equal(r.claimedRetiredKillIds.length,20);assert.equal(r.coverage.claims.length,21);assert.deepEqual(r.coverage.expiredKillIds,[]);assert.deepEqual(r.coverage.remainingActiveReceiptIds,[]);assert.deepEqual(r.coverage.remainingArchivedReceiptIds,[]);assert.ok(r.coverage.inventory.stash.length>0);
});
test('archived claim survives next real start without reopening first-clear entitlement',()=>{
  const f=played(),b=setup(f.retired,f.c),k=id(b.j.retention.entries[0]);commit(b,[k]);const a={kind:'start'},r=rebase(b,a);
  compareLegacy(b,a,r);assert.equal(r.coverage.claims[0].source,'archived');assert.deepEqual(r.coverage.remainingArchivedReceiptIds,[]);assert.ok(r.lifecycle.retention.entries.some(e=>id(e)===k));assert.equal(r.coverage.retiredKillCount,20);
});
test('actual lethal tick carries previously claimed kill while excluding it from death expiry',()=>{
  const f=fixture(1);apply(f,{kind:'start'});let killed=false;
  for(let i=0;i<1500;i++){
    const j=read(f),t=profileTowerSnapshot(j.save,f.c),before=f.store.read(),a=killed?{kind:'step'}:command(t),out=apply(f,a);
    if(profileTowerSnapshot(out.journal.save,f.c).phase==='defeated'){
      assert.ok(killed);const b=setup(before,f.c),k=id(b.j.rewards.pending.entries[0]);commit(b,[k]);const r=rebase(b,a);
      compareLegacy(b,a,r);assert.ok(r.lifecycle.death.expiredKillIds.includes(k));assert.ok(!r.coverage.expiredKillIds.includes(k));assert.deepEqual(r.claimedCurrentKillIds,[k]);assert.equal(r.lifecycle.save.profile.deathCount,1);assert.deepEqual(r.coverage.remainingActiveReceiptIds,[]);return;
    }
    killed ||=out.receipts.some(x=>x.kind==='kill');
  }throw Error('death timeout');
});
test('unclaimed actual retreat preserves archive and all expired ordinary IDs',()=>{
  const f=played(),b=setup(f.clear,f.c),a={kind:'retreat'},r=rebase(b,a);compareLegacy(b,a,r);
  assert.equal(r.coverage.expiredKillIds.length,20);assert.equal(r.coverage.remainingArchivedReceiptIds.length,1);assert.deepEqual(r.coverage.claims,[]);assert.equal(b.m.writes(),0);
});
test('old guard still rejects advance even when projected claims cover all rewards',()=>{
  const f=played(),b=setup(f.clear,f.c);commit(b,b.j.rewards.pending.entries.map(id));const bytes=b.m.read();
  assert.throws(()=>rebase(b,{kind:'advance'}),/ordinary pending/);assert.equal(b.m.read(),bytes);assert.equal(b.m.writes(),1);
});
test('rebase rejects stale revision wrong profile and configuration commands',()=>{
  const f=played(),b=setup(f.clear,f.c),a={kind:'retreat'},bytes=b.m.read();
  for(const [profile,source,claim] of [['other',b.rev,0],[b.j.save.profileId,b.rev+1,0],[b.j.save.profileId,b.rev,1]])assert.throws(()=>planClaimLifecycleRebase(bytes,profile,source,claim,a,b.c,b.cap),/revision/);
  assert.throws(()=>rebase(b,{kind:'equip',itemId:'w'}),/gameplay only/);assert.equal(b.m.writes(),0);
});
test('rebase validation rejects modified asset balances, pending rights or successor data',()=>{
  const f=played(),b=setup(f.clear,f.c),k=id(b.j.rewards.pending.entries[0]),a={kind:'retreat'};commit(b,[k]);const r=rebase(b,a),bytes=b.m.read();
  for(const change of [x=>x.coverage.resources.gold++,x=>x.coverage.claims.pop(),x=>x.coverage.remainingArchivedReceiptIds.push('fake'),x=>x.claimedRetiredKillIds.push('fake'),x=>x.lifecycle.save.revision++,x=>x.claimRevision++,x=>x.extra=true]){
    const raw=copy(r);change(raw);assert.throws(()=>verifyRebase(b,a,raw),/recomputation/);
  }
  assert.equal(b.m.read(),bytes);
});
test('candidate is deterministic detached and cannot be mistaken for a committed journal',()=>{
  const f=played(),b=setup(f.clear,f.c),a={kind:'retreat'},k=id(b.j.rewards.pending.entries[0]);commit(b,[k]);const bytes=b.m.read(),r=rebase(b,a),again=rebase(b,a);
  assert.deepEqual(r,again);r.coverage.resources.gold=-1;r.coverage.claims.length=0;assert.deepEqual(rebase(b,a),again);assert.throws(()=>readClaimTransactions(canonical(again),b.c,b.cap));assert.equal(b.m.read(),bytes);assert.equal(b.m.writes(),1);
});
