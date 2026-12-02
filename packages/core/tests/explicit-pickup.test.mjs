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
import {commitExplicitPickup} from '../src/explicit-pickup.ts';
import {readClaimTransactions} from '../src/claim-transaction.ts';
const id=e=>e.fact.receiptId;
function setup(bytes,c,cap=100){
  const {m,v5}=migrate(bytes,c,cap);
  const store=memory(m.read());
  return {store,c,cap,v5,bytes:store.read(),profileId:v5.save.profileId,sourceRevision:v5.save.revision};
}
const readV6=b=>readClaimTransactions(b.store.read(),b.c,b.cap);
const request=(b,ids,claimRevision=0)=>({kind:'pickup',profileId:b.profileId,sourceRevision:b.sourceRevision,claimRevision,receiptIds:ids});
const pickup=(b,ids,rev=0,store=b.store)=>commitExplicitPickup(store,request(b,ids,rev),b.c,b.cap);
const unchanged=b=>{assert.equal(b.store.read(),b.bytes);assert.equal(b.store.writes(),0);};
test('actual fighting pickup commits one whole bundle without advancing gameplay',()=>{
  const f=played(),b=setup(f.fighting,f.c),e=b.v5.rewards.pending.entries[0],k=id(e),r=pickup(b,[k]);
  assert.equal(r.status,'committed');assert.equal(b.store.writes(),1);assert.deepEqual(readV6(b),r.journal);
  assert.deepEqual(r.journal.base.lifecycle,b.v5);assert.equal(r.journal.claimRevision,1);
  assert.ok(!r.journal.coverage.remainingActiveReceiptIds.includes(k));
  const expected={...b.v5.save.profile.resources};
  for(const a of e.additional)if(a.kind==='resource')expected[a.resource]=(expected[a.resource]??0)+a.amount;
  assert.deepEqual(r.journal.coverage.resources,expected);
  assert.deepEqual(r.ack.claims[0].itemIds,e.equipment.map(x=>x.item.id));
  assert.deepEqual(r.ack.claims[0].gemIds,e.additional.filter(x=>x.kind==='gem').map(x=>x.gem.id));
});
test('actual cleared floor allows explicit complete bundle selection and overflow',()=>{
  const f=played(),b=setup(f.clear,{...f.c,bagCapacity:0}),ids=b.v5.rewards.pending.entries.map(id),r=pickup(b,ids);
  assert.equal(r.journal.coverage.claims.length,21);assert.deepEqual(r.journal.coverage.remainingActiveReceiptIds,[]);
  assert.ok(r.journal.coverage.inventory.stash.length>0);assert.deepEqual(r.journal.coverage.inventory.equipment.equipped,b.v5.save.profile.equipment.equipped);
  assert.deepEqual(r.journal.base.lifecycle.save,b.v5.save);
});
test('preparation permits archived milestone only and no implicit payout',()=>{
  const f=played(),b=setup(f.retired,f.c),k=id(b.v5.retention.entries[0]);assert.equal(readV6(b).coverage.claims.length,0);
  const r=pickup(b,[k]);assert.equal(r.ack.claims[0].source,'archived');assert.deepEqual(r.journal.coverage.remainingArchivedReceiptIds,[]);assert.equal(b.store.writes(),1);
});
test('preparation without archived entitlement rejects forged or future IDs',()=>{
  const f=played(),b=setup(f.initial,f.c),k=id(readLifecycleJournal(f.fighting,f.c).rewards.pending.entries[0]);assert.throws(()=>pickup(b,[k]),/entitlement/);unchanged(b);
});
test('active extraction rejects pickup before CAS',()=>{
  const f=played(),m=new MemoryLifecycleJournalStore(f.fighting,f.c),j=readLifecycleJournal(m.read(),f.c);
  commitLifecycleProfileAction(m,j.save.revision,{kind:'begin-extraction'},f.c);
  const b=setup(m.read(),f.c),k=id(b.v5.rewards.pending.entries[0]);assert.throws(()=>pickup(b,[k]),/phase/);unchanged(b);
});
test('actual defeated state rejects pickup even if old ordinary ID is supplied',()=>{
  const f=fixture(1);apply(f,{kind:'start'});let k;
  for(let i=0;i<1500;i++){const j=read(f),t=profileTowerSnapshot(j.save,f.c);k??=j.rewards?.pending.entries[0]?.fact.receiptId;
    if(t.phase==='defeated'){const b=setup(f.store.read(),f.c);assert.throws(()=>pickup(b,[k??'old-kill']),/phase/);unchanged(b);return;}
    apply(f,{kind:'step'});
  }throw Error('death timeout');
});
test('malformed, unknown, mixed and stale pickup requests fail without mutation',()=>{
  const f=played(),b=setup(f.clear,f.c),k=id(b.v5.rewards.pending.entries[0]),q=request(b,[k]);
  for(const raw of [{...q,kind:'claim'},{...q,amount:100},{...q,receiptIds:[]},{...q,receiptIds:[k,k]},{...q,receiptIds:[k,'fake']},{...q,profileId:'other'},{...q,sourceRevision:b.sourceRevision+1},{...q,claimRevision:1}]){
    assert.throws(()=>commitExplicitPickup(b.store,raw,b.c,b.cap));unchanged(b);
  }
});
test('lost acknowledgement retry is exact and old or consumed requests cannot grant again',()=>{
  const f=played(),b=setup(f.clear,f.c),[a,z]=b.v5.rewards.pending.entries.map(id);
  const fault={read:b.store.read,compareAndSwap:(x,y)=>{assert.ok(b.store.compareAndSwap(x,y));throw Error('lost ack');}};
  assert.throws(()=>pickup(b,[a],0,fault),/lost ack/);const bytes=b.store.read(),r=pickup(b,[a]);assert.equal(r.status,'already-committed');assert.equal(b.store.writes(),1);assert.equal(b.store.read(),bytes);
  assert.throws(()=>pickup(b,[z],0),/stale/);assert.throws(()=>pickup(b,[a],1),/claimable/);assert.equal(b.store.read(),bytes);
  assert.equal(pickup(b,[z],1).status,'committed');assert.equal(b.store.writes(),2);
});
test('competing writer cannot publish against previously validated snapshot',()=>{
  const f=played(),b=setup(f.clear,f.c),[a,z]=b.v5.rewards.pending.entries.map(id);let attempts=0;
  const race={read:b.store.read,compareAndSwap:(x,y)=>{attempts++;pickup(b,[z]);return b.store.compareAndSwap(x,y);}};
  assert.throws(()=>pickup(b,[a],0,race),/conflict/);assert.equal(attempts,1);assert.equal(b.store.writes(),1);assert.deepEqual(readV6(b).coverage.claims.map(x=>x.receiptId),[z]);
});
test('capacity failure preserves all original bytes and unclaimed rights',()=>{
  const f=played(),b=setup(f.clear,{...f.c,bagCapacity:0},0),ids=b.v5.rewards.pending.entries.map(id);
  assert.ok(b.v5.rewards.pending.entries.some(e=>e.equipment.length));assert.throws(()=>pickup(b,ids));unchanged(b);assert.equal(readV6(b).coverage.remainingActiveReceiptIds.length,21);
});
test('pickup prewrite fault leaves bytes untouched and retry can commit',()=>{
  const f=played(),b=setup(f.clear,f.c),k=id(b.v5.rewards.pending.entries[0]);
  const fault={read:b.store.read,compareAndSwap:()=>{throw Error('prewrite');}};assert.throws(()=>pickup(b,[k],0,fault),/prewrite/);unchanged(b);assert.equal(pickup(b,[k]).status,'committed');
});
test('returned result is detached from stored committed bytes',()=>{
  const f=played(),b=setup(f.clear,f.c),k=id(b.v5.rewards.pending.entries[0]),r=pickup(b,[k]),bytes=b.store.read();
  r.journal.coverage.resources.gold=-1;r.ack.receiptIds.push('fake');assert.equal(b.store.read(),bytes);assert.ok(readV6(b).coverage.resources.gold>=0);assert.deepEqual(pickup(b,[k]).ack.receiptIds,[k]);
});
