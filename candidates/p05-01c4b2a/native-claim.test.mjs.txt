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
import {activateNativeClaimJournal,readNativeClaimJournal,commitNativeClaimAction} from '../src/native-claim.ts';
import {commitExplicitPickup} from '../src/explicit-pickup.ts';
import {readClaimTransactions} from '../src/claim-transaction.ts';
const id=e=>e.fact.receiptId;
const state=b=>readNativeClaimJournal(b.m.read(),b.c,b.cap);
function setup(bytes,c,cap=100){
  const {m,v5}=migrate(bytes,c,cap),b={m,c,cap,profileId:v5.save.profileId};
  const x=activateNativeClaimJournal(m,b.profileId,v5.save.revision,0,c,cap);
  assert.equal(x.status,'migrated');return b;
}
function req(b,a){const j=state(b).journal;return {kind:'gameplay',profileId:b.profileId,sourceRevision:j.base.revision,claimRevision:j.claimRevision,action:a};}
function pick(b,ids){const j=state(b).journal;return {kind:'pickup',profileId:b.profileId,sourceRevision:j.base.revision,claimRevision:j.claimRevision,receiptIds:ids};}
const commit=(b,q,m=b.m)=>commitNativeClaimAction(m,q,b.c,b.cap);
const step=b=>req(b,command(profileTowerSnapshot(state(b).journal.base.lifecycle.save,b.c)));
const assets=j=>({inventory:j.coverage.inventory,resources:j.coverage.resources,claims:j.coverage.claims});
test('explicit native activation preserves previously committed V6 batches and assets',()=>{
  const f=played(),{m,v5}=migrate(f.fighting,f.c),k=id(v5.rewards.pending.entries[0]);
  const old=commitExplicitPickup(m,{kind:'pickup',profileId:v5.save.profileId,sourceRevision:v5.save.revision,claimRevision:0,receiptIds:[k]},f.c,100).journal;
  const x=activateNativeClaimJournal(m,v5.save.profileId,v5.save.revision,1,f.c,100);
  assert.deepEqual(x.state.journal,old);const bytes=m.read(),writes=m.writes();
  assert.equal(activateNativeClaimJournal(m,v5.save.profileId,v5.save.revision,1,f.c,100).status,'already-migrated');assert.equal(m.writes(),writes);assert.equal(m.read(),bytes);
  assert.throws(()=>readClaimTransactions(bytes,f.c,100));
});
test('native start and consecutive real combat ticks use existing reader after each reload',()=>{
  const f=fixture(),b=setup(f.initial,f.c),q=req(b,{kind:'start'});assert.equal(commit(b,q).status,'committed');
  for(let i=0;i<5;i++){const before=state(b).journal,r=commit(b,step(b));assert.equal(r.state.journal.base.revision,before.base.revision+1);assert.deepEqual(state(b),r.state);assert.equal(r.state.journal.claimRevision,0);}
});
test('real pickup then gameplay retains committed ownership and never reopens claimed ID',()=>{
  const f=played(),b=setup(f.fighting,{...f.c,bagCapacity:0}),j=state(b).journal,k=id(j.base.lifecycle.rewards.pending.entries[0]);
  const first=commit(b,pick(b,[k])),before=assets(first.state.journal),q=step(b),r=commit(b,q);
  assert.deepEqual(assets(r.state.journal),before);assert.ok(!r.state.journal.coverage.remainingActiveReceiptIds.includes(k));assert.deepEqual(state(b),r.state);
  assert.throws(()=>commit(b,pick(b,[k])),/claimable/);
});
test('alternating actual steps and pickups retain chronological claim batches and exact resource sum',()=>{
  const f=played(),b=setup(f.fighting,f.c),initial=state(b).journal;let claimed=[],gold=initial.coverage.resources.gold,steps=0;
  while(claimed.length<3&&steps<1500){
    let j=state(b).journal,k=j.coverage.remainingActiveReceiptIds.find(x=>!claimed.includes(x));
    if(k){const e=j.base.lifecycle.rewards.pending.entries.find(x=>id(x)===k);gold+=e.additional.filter(x=>x.kind==='resource'&&x.resource==='gold').reduce((a,x)=>a+x.amount,0);commit(b,pick(b,[k]));claimed.push(k);assert.equal(state(b).journal.coverage.resources.gold,gold);}
    j=state(b).journal;if(profileTowerSnapshot(j.base.lifecycle.save,b.c).phase!=='fighting')break;
    const before=assets(j);commit(b,step(b));assert.deepEqual(assets(state(b).journal),before);steps++;
  }
  assert.equal(claimed.length,3);assert.deepEqual(state(b).journal.batches.map(x=>x.receiptIds[0]),claimed);assert.ok(steps>0);
});
test('same-scope clear transition preserves claims and exposes new first-clear once',()=>{
  const f=played(),j=readLifecycleJournal(f.clear,f.c);
  // Replay actual final clear from the original fixture with native commits
  // only near the boundary, using V5 as the independent comparison path.
  const g=fixture();apply(g,{kind:'start'});let before,a;
  for(let i=0;i<1500;i++){const x=read(g),t=profileTowerSnapshot(x.save,g.c);a=command(t);before=g.store.read();const out=apply(g,a);if(profileTowerSnapshot(out.journal.save,g.c).phase==='floor-cleared')break;}
  assert.equal(read(g).save.revision,j.save.revision);
  const b=setup(before,g.c),k=state(b).journal.coverage.remainingActiveReceiptIds[0];assert.ok(k);const pre=commit(b,pick(b,[k])).state.journal;
  const out=commit(b,req(b,a)).state.journal;assert.equal(profileTowerSnapshot(out.base.lifecycle.save,b.c).phase,'floor-cleared');assert.deepEqual(assets(out),assets(pre));
  assert.equal(out.base.lifecycle.save.revision,j.save.revision);const clear=out.base.lifecycle.rewards.pending.entries.find(x=>x.fact.kind==='first-clear');assert.ok(clear);assert.ok(out.coverage.remainingActiveReceiptIds.includes(id(clear)));
  assert.equal(commit(b,pick(b,[id(clear)])).pickupAck.claims.length,1);assert.throws(()=>commit(b,pick(b,[id(clear)])),/claimable/);
});
test('archived milestone claimed in preparation stays owned after native start',()=>{
  const f=played(),b=setup(f.retired,f.c),k=state(b).journal.coverage.remainingArchivedReceiptIds[0];assert.ok(k);
  const pre=commit(b,pick(b,[k])).state.journal,r=commit(b,req(b,{kind:'start'}));assert.deepEqual(assets(r.state.journal),assets(pre));assert.deepEqual(r.state.journal.coverage.remainingArchivedReceiptIds,[]);
});
test('gameplay lost acknowledgement can retry exact command with zero extra writes',()=>{
  const f=fixture(),b=setup(f.initial,f.c),q=req(b,{kind:'start'}),fault={read:b.m.read,compareAndSwap:(a,z)=>{assert.ok(b.m.compareAndSwap(a,z));throw Error('lost ack');}};
  assert.throws(()=>commit(b,q,fault),/lost ack/);const bytes=b.m.read(),writes=b.m.writes(),r=commit(b,q);assert.equal(r.status,'already-committed');assert.equal(b.m.writes(),writes);assert.equal(b.m.read(),bytes);
  assert.throws(()=>commit(b,{...q,action:{kind:'step'}}),/stale/);
});
test('pickup retry is scoped to last native operation and cannot masquerade after gameplay',()=>{
  const f=played(),b=setup(f.fighting,f.c),k=state(b).journal.coverage.remainingActiveReceiptIds[0],q=pick(b,[k]);
  const r=commit(b,q);assert.deepEqual(commit(b,q).pickupAck,r.pickupAck);commit(b,step(b));const bytes=b.m.read();
  assert.throws(()=>commit(b,q),/stale/);assert.throws(()=>commit(b,{...pick(b,[k]),claimRevision:0}),/stale/);assert.equal(b.m.read(),bytes);
});
test('competing gameplay and pickup writers preserve winning commit only',()=>{
  const f=played(),b=setup(f.fighting,f.c),k=state(b).journal.coverage.remainingActiveReceiptIds[0],q=step(b),p=pick(b,[k]);let winner;
  const race={read:b.m.read,compareAndSwap:(a,z)=>{winner=commit(b,p);return b.m.compareAndSwap(a,z);}};
  assert.throws(()=>commit(b,q,race),/conflict/);assert.deepEqual(state(b),winner.state);assert.throws(()=>commit(b,q),/stale/);
  assert.equal(commit(b,step(b)).status,'committed');
});
test('native rejects retirement, configuration and wrong identity without writes',()=>{
  const f=played(),b=setup(f.clear,f.c),bytes=b.m.read(),writes=b.m.writes();
  for(const a of [{kind:'advance'},{kind:'retreat'},{kind:'restart',seed:1},{kind:'backtrack',floor:1},{kind:'equip',itemId:'w'},{kind:'begin-extraction'}])assert.throws(()=>commit(b,req(b,a)),/not enabled/);
  assert.throws(()=>commit(b,{...pick(b,[state(b).journal.coverage.remainingActiveReceiptIds[0]]),profileId:'other'}),/identity/);
  assert.equal(b.m.read(),bytes);assert.equal(b.m.writes(),writes);
});
test('actual lethal successor is rejected before publication until death integration',()=>{
  const f=fixture(1);apply(f,{kind:'start'});
  for(let i=0;i<1500;i++){const before=f.store.read(),out=apply(f,{kind:'step'});
    if(profileTowerSnapshot(out.journal.save,f.c).phase==='defeated'){const b=setup(before,f.c),bytes=b.m.read(),writes=b.m.writes();assert.throws(()=>commit(b,req(b,{kind:'step'})),/retirement deferred/);assert.equal(b.m.read(),bytes);assert.equal(b.m.writes(),writes);return;}
  }throw Error('death timeout');
});
test('native reader rejects modified inner balances and inconsistent acknowledgement; return detached',()=>{
  const f=played(),b=setup(f.fighting,f.c),k=state(b).journal.coverage.remainingActiveReceiptIds[0],r=commit(b,pick(b,[k])),bytes=b.m.read();
  const a=JSON.parse(bytes);a.last.claimRevision++;assert.throws(()=>readNativeClaimJournal(canonical(a),b.c,b.cap),/acknowledgement/);
  const z=JSON.parse(bytes),inner=JSON.parse(z.inner);inner.coverage.resources.gold++;z.inner=canonical(inner);assert.throws(()=>readNativeClaimJournal(canonical(z),b.c,b.cap),/recomputation/);
  r.state.journal.coverage.resources.gold=-1;assert.equal(b.m.read(),bytes);assert.ok(state(b).journal.coverage.resources.gold>=0);
});
