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
test('empty coverage preserves every active and archived entitlement and legacy assets',()=>{
  const f=played();for(const bytes of [f.initial,f.fighting,f.clear,f.retired]){
    const b=basis(bytes,f.c),r=plan(b);assert.deepEqual(r.claims,[]);assert.deepEqual(r.inventory.equipment,b.j.save.profile.equipment);assert.deepEqual(r.inventory.gems,b.j.save.profile.gems);assert.deepEqual(r.resources,b.j.save.profile.resources);
    assert.deepEqual(r.remainingActiveReceiptIds,(b.j.rewards?.pending.entries??[]).map(id));assert.deepEqual(r.remainingArchivedReceiptIds,b.j.retention.entries.map(id));assert.deepEqual(validate(b,r),r);
  }
});
test('actual clear all bundles partition exactly and conserve equipment gems and resources',()=>{
  const f=played(),b=basis(f.clear,f.c),ids=b.j.rewards.pending.entries.map(id),r=plan(b,ids),expected=planRewardClaim(canonical(b.j),b.rev,ids,b.c,b.cap);
  assert.equal(r.claims.length,21);assert.deepEqual(r.claims,expected.claims);assert.deepEqual(r.inventory,expected.placement.state);assert.deepEqual(r.resources,expected.resources);assert.deepEqual(r.remainingActiveReceiptIds,[]);assert.deepEqual(r.remainingArchivedReceiptIds,[]);assert.deepEqual(r.legacyFirstClearIds,[]);assert.deepEqual(validate(b,r),r);
});
test('partial cumulative coverage preserves exact unclaimed ordinary and earned milestone IDs',()=>{
  const f=played(),b=basis(f.clear,f.c),entries=b.j.rewards.pending.entries,kill=entries.find(e=>e.fact.kind==='kill'),clear=entries.find(e=>e.fact.kind==='first-clear');
  const one=plan(b,[id(kill)]),two=plan(b,[id(kill),id(clear)]);
  assert.deepEqual(one.remainingActiveReceiptIds,entries.map(id).filter(x=>x!==id(kill)));assert.deepEqual(two.remainingActiveReceiptIds,entries.map(id).filter(x=>x!==id(kill)&&x!==id(clear)));assert.equal(two.resources.gold,one.resources.gold+10);assert.equal(two.claims.length,2);
  assert.deepEqual(plan(b,[id(clear),id(kill)]),two);assert.deepEqual(validate(b,two),two);
});
test('actual retreat separates expired ordinary rewards from archived claim entitlement',()=>{
  const f=played(),b=basis(f.retired,f.c),clear=b.j.retention.entries[0],r=plan(b,[id(clear)]);
  assert.equal(r.claims[0].source,'archived');assert.equal(r.claims[0].claimId,'claim-v1/'+id(clear));assert.equal(r.expiredKillIds.length,20);assert.deepEqual(r.expiredKillIds,b.j.retreat.expiredKillIds);assert.deepEqual(r.remainingArchivedReceiptIds,[]);assert.deepEqual(r.legacyFirstClearIds,[]);assert.throws(()=>plan(b,[r.expiredKillIds[0]]),/claimable/);
});
test('repeated encounter first-clear exclusion does not erase archived earned claim',()=>{
  const f=played(),s=new MemoryLifecycleJournalStore(f.retired,f.c);const j=readLifecycleJournal(s.read(),f.c);
  commitLifecycleProfileAction(s,j.save.revision,{kind:'start'},f.c);
  const b=basis(s.read(),f.c),clear=b.j.retention.entries[0];assert.ok(b.j.rewards.excludedReceiptIds.includes(id(clear)));
  const r=plan(b,[id(clear)]);assert.deepEqual(r.legacyFirstClearIds,[]);assert.equal(r.claims.length,1);assert.deepEqual(r.historicalKillIds,[]);assert.deepEqual(r.expiredKillIds,[]);assert.equal(r.retiredKillCount,20);
});
test('genuine pre-reward legacy kills become historical exclusions, not claimable',()=>{
  const f=fixture();let s=prepareProfileTransaction(f.s,0,{kind:'start'},f.c).save;
  for(let i=0;i<1500&&s.ledger.activeKillIds.length===0;i++)s=prepareProfileTransaction(s,s.revision,command(profileTowerSnapshot(s,f.c)),f.c).save;
  assert.ok(s.ledger.activeKillIds.length>0);const store=new MemoryLifecycleJournalStore(createProfileJournal(s,f.c),f.c);activateLifecycleJournal(store,s.revision,f.c);
  const b=basis(store.read(),f.c),r=plan(b);assert.deepEqual(r.historicalKillIds,[...s.ledger.activeKillIds].sort());assert.deepEqual(r.remainingActiveReceiptIds,[]);assert.throws(()=>plan(b,[r.historicalKillIds[0]]),/claimable/);
});
test('actual death separates expired kills from permanent assets',()=>{
  const f=fixture(1);apply(f,{kind:'start'});let killed=false;
  for(let i=0;i<1500;i++){const j=read(f),t=profileTowerSnapshot(j.save,f.c);if(t.phase==='defeated'){
    const b=basis(f.store.read(),f.c),r=plan(b);assert.ok(killed);assert.ok(r.expiredKillIds.length>0);assert.deepEqual(r.expiredKillIds,j.death.expiredKillIds);assert.deepEqual(r.resources,j.save.profile.resources);assert.throws(()=>plan(b,[r.expiredKillIds[0]]),/claimable/);return;
  }const out=apply(f,killed?{kind:'step'}:command(t));killed ||=out.receipts.some(x=>x.kind==='kill');}throw Error('death timeout');
});
test('duplicate unknown malformed and stale claim selection is rejected',()=>{
  const f=played(),b=basis(f.clear,f.c),k=id(b.j.rewards.pending.entries[0]);
  for(const ids of [[k,k],['unknown'],[null],[k,'unknown'],Array(172).fill(k)])assert.throws(()=>plan(b,ids));
  assert.throws(()=>planClaimCoverage(b.bytes,b.rev+1,[k],b.c,b.cap),/revision/);
});
test('coverage validator rejects missing extra forged or duplicated receipt evidence',()=>{
  const f=played(),b=basis(f.clear,f.c),r=plan(b,[id(b.j.rewards.pending.entries[0])]);
  for(const change of [x=>x.claims[0].claimId='fake',x=>x.claims[0].rewardIds.pop(),x=>x.claims.push(x.claims[0]),x=>x.remainingActiveReceiptIds.pop(),x=>x.remainingArchivedReceiptIds.push('fake'),x=>x.historicalKillIds.push(x.claims[0].receiptId),x=>x.expiredKillIds.push(x.claims[0].receiptId),x=>x.extra=true,x=>x.schemaVersion=2,x=>x.sourceRevision++,x=>x.profileId='other',x=>x.retiredKillCount++]){const bad=copy(r);change(bad);assert.throws(()=>validate(b,bad));}
});
test('coverage validator rejects altered ownership placement or resource amounts',()=>{
  const f=played(),b=basis(f.clear,f.c),r=plan(b,b.j.rewards.pending.entries.map(id));
  for(const change of [x=>x.resources.gold++,x=>x.resources.gold=-1,x=>x.inventory.gems.pop(),x=>x.inventory.equipment.items.pop(),x=>x.inventory.equipment.equipped={},x=>x.inventory.stash.push(x.inventory.equipment.items[0])]){const bad=copy(r);change(bad);assert.throws(()=>validate(b,bad));}
});
test('capacity rejection and detached reload do not mutate baseline or grant twice',()=>{
  const f=played(),b=basis(f.clear,f.c),ids=b.j.rewards.pending.entries.map(id),r=plan(b,ids),bytes=b.bytes;
  const zero=planClaimCoverage(b.bytes,b.rev,[],b.c,0);assert.deepEqual(zero.claims,[]);
  assert.throws(()=>planClaimCoverage(b.bytes,b.rev,ids,{...b.c,bagCapacity:0},0),/capacity/);
  const restored=restoreClaimCoverage(canonical(r),b.bytes,b.c,b.cap);assert.deepEqual(restored,r);restored.resources.gold=0;assert.notEqual(r.resources.gold,0);assert.deepEqual(plan(b,ids),r);assert.equal(b.bytes,bytes);
});
test('wrong snapshot cannot validate claim coverage; migration-only writer remains closed',()=>{
  const f=played(),b=basis(f.clear,f.c),r=plan(b,b.j.rewards.pending.entries.map(id)),after=basis(f.retired,f.c);
  assert.throws(()=>validate(after,r));const raw=JSON.parse(b.bytes);raw.claims=r.claims;
  assert.throws(()=>readClaimJournal(canonical(raw),b.c,b.cap),/migration-only/);
  const store=memory(b.bytes);assert.throws(()=>commitLifecycleProfileAction(store,b.rev,{kind:'advance'},b.c));assert.equal(store.writes(),0);
});
