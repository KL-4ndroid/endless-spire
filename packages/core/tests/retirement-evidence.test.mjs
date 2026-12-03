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
import {planRetirementEvidence,validateRetirementEvidence} from '../src/retirement-evidence.ts';
const id=e=>e.fact.receiptId;
const copy=x=>JSON.parse(canonical(x));
function setup(bytes,c,cap=100){const {m,v5}=migrate(bytes,c,cap),b={m,c,cap,profileId:v5.save.profileId,rev:v5.save.revision};activateNativeClaimJournal(m,b.profileId,b.rev,0,c,cap);return b;}
const readNative=b=>readNativeClaimJournal(b.m.read(),b.c,b.cap).journal;
function pick(b,ids){const j=readNative(b);return commitNativeClaimAction(b.m,{kind:'pickup',profileId:b.profileId,sourceRevision:b.rev,claimRevision:j.claimRevision,receiptIds:ids},b.c,b.cap);}
function plan(b,a){return planRetirementEvidence(b.m.read(),b.profileId,b.rev,readNative(b).claimRevision,a,b.c,b.cap);}
function validate(b,a,x){return validateRetirementEvidence(x,b.m.read(),b.profileId,b.rev,readNative(b).claimRevision,a,b.c,b.cap);}
const retreat={kind:'retreat'};
test('retirement evidence partitions partially claimed real clear with unclaimed milestone',()=>{
  const f=played(),b=setup(f.clear,f.c),j=readNative(b),k=j.coverage.remainingActiveReceiptIds[0];pick(b,[k]);const before=b.m.read(),writes=b.m.writes(),r=plan(b,retreat);
  assert.equal(r.kind,'retreat');assert.equal(r.claimedOrdinary.length,1);assert.equal(r.claimedOrdinary[0].record.receiptId,k);assert.equal(r.expiredOrdinaryIds.length,19);assert.equal(r.pendingMilestoneIds.length,1);assert.equal(r.retiredKillsAfter-r.retiredKillsBefore,20);assert.deepEqual(validate(b,retreat,r),r);assert.equal(b.m.read(),before);assert.equal(b.m.writes(),writes);
});
test('retirement evidence retains all 21 claims and overflow inventory without reopening milestones',()=>{
  const f=played(),b=setup(f.clear,{...f.c,bagCapacity:0}),j=readNative(b);pick(b,j.coverage.remainingActiveReceiptIds);const before=readNative(b),r=plan(b,retreat);
  assert.equal(r.claimedOrdinary.length,20);assert.equal(r.claimedMilestones.length,1);assert.deepEqual(r.expiredOrdinaryIds,[]);assert.deepEqual(r.pendingMilestoneIds,[]);assert.deepEqual(r.successor.coverage.inventory,before.coverage.inventory);assert.ok(r.successor.coverage.inventory.stash.length>0);assert.deepEqual(r.successor.coverage.resources,before.coverage.resources);
});
test('retirement claimed resource evidence is independently summed from exact committed bundles',()=>{
  const f=played(),b=setup(f.clear,f.c),j=readNative(b);pick(b,j.coverage.remainingActiveReceiptIds);const r=plan(b,retreat),delta={};
  for(const {entry} of [...r.claimedOrdinary,...r.claimedMilestones])for(const a of entry.additional)if(a.kind==='resource')delta[a.resource]=(delta[a.resource]??0)+a.amount;
  assert.deepEqual(r.claimedResourceDelta,delta);for(const [k,n] of Object.entries(delta))assert.equal(r.successor.coverage.resources[k],(j.coverage.resources[k]??0)+n);
});
test('retirement with no pickup expires ordinary and retains milestone without payout',()=>{
  const f=played(),b=setup(f.clear,f.c),j=readNative(b),r=plan(b,retreat);assert.deepEqual(r.claimedOrdinary,[]);assert.deepEqual(r.claimedResourceDelta,{});assert.equal(r.expiredOrdinaryIds.length,20);assert.equal(r.pendingMilestoneIds.length,1);assert.deepEqual(r.successor.coverage.resources,j.coverage.resources);
});
test('retirement preserves archived claim provenance on another safe retreat',()=>{
  const f=played(),b=setup(f.retired,f.c),k=readNative(b).coverage.remainingArchivedReceiptIds[0];pick(b,[k]);const r=plan(b,retreat);
  assert.equal(r.claimedMilestones[0].record.source,'archived');assert.equal(r.claimedMilestones[0].record.receiptId,k);assert.deepEqual(r.pendingMilestoneIds,[]);assert.equal(r.retiredKillsAfter,r.retiredKillsBefore);
});
test('actual lethal tick retains prior claimed ordinary bundle distinct from expiry',()=>{
  const f=fixture(1);apply(f,{kind:'start'});let killed=false;
  for(let i=0;i<1500;i++){
    const j=read(f),t=profileTowerSnapshot(j.save,f.c),before=f.store.read(),a=killed?{kind:'step'}:command(t),out=apply(f,a);
    if(profileTowerSnapshot(out.journal.save,f.c).phase==='defeated'){
      assert.ok(killed);const b=setup(before,f.c),k=readNative(b).coverage.remainingActiveReceiptIds[0];pick(b,[k]);const r=plan(b,a);
      assert.equal(r.kind,'death');assert.equal(r.claimedOrdinary[0].record.receiptId,k);assert.ok(!r.expiredOrdinaryIds.includes(k));assert.equal(r.retiredKillsAfter,r.retiredKillsBefore);assert.equal(r.successor.lifecycle.save.profile.deathCount,1);assert.equal(r.successor.lifecycle.save.survival.frontier,0);assert.deepEqual(validate(b,a,r),r);return;
    }
    killed ||=out.receipts.some(x=>x.kind==='kill');
  }throw Error('death timeout');
});
test('retirement validation rejects altered evidence, balances, claimed bundles and successor',()=>{
  const f=played(),b=setup(f.clear,f.c),k=readNative(b).coverage.remainingActiveReceiptIds[0];pick(b,[k]);const r=plan(b,retreat),before=b.m.read();
  for(const change of [x=>x.claimedOrdinary.pop(),x=>x.claimedOrdinary[0].entry.fact.preLevel++,x=>x.expiredOrdinaryIds.push(k),x=>x.claimedResourceDelta.gold=999999,x=>x.pendingMilestoneIds.pop(),x=>x.successor.coverage.resources.gold++,x=>x.retiredKillsAfter++,x=>x.extra=true]){const raw=copy(r);change(raw);assert.throws(()=>validate(b,retreat,raw),/recomputation/);}
  assert.equal(b.m.read(),before);
});
test('retirement rejects stale/wrong identity, nonretirement action and normal combat step',()=>{
  const f=played(),b=setup(f.fighting,f.c),j=readNative(b),a=command(profileTowerSnapshot(j.base.lifecycle.save,b.c)),bytes=b.m.read();
  for(const [p,r,k] of [['other',b.rev,0],[b.profileId,b.rev+1,0],[b.profileId,b.rev,1]])assert.throws(()=>planRetirementEvidence(bytes,p,r,k,a,b.c,b.cap),/revision/);
  assert.throws(()=>plan(b,{kind:'advance'}),/retirement action/);assert.throws(()=>plan(b,a),/retirement transition/);assert.equal(b.m.read(),bytes);
});
test('retirement output is detached deterministic and not a native save or new writer',()=>{
  const f=played(),b=setup(f.clear,f.c),k=readNative(b).coverage.remainingActiveReceiptIds[0];pick(b,[k]);const r=plan(b,retreat),again=plan(b,retreat),bytes=b.m.read(),writes=b.m.writes();assert.deepEqual(r,again);r.claimedOrdinary.length=0;r.successor.coverage.resources.gold=-1;assert.deepEqual(plan(b,retreat),again);assert.throws(()=>readNativeClaimJournal(canonical(again),b.c,b.cap));assert.equal(b.m.read(),bytes);assert.equal(b.m.writes(),writes);
});
test('retirement evidence does not enable native retreat or bypass existing advance guard',()=>{
  const f=played(),b=setup(f.clear,f.c),j=readNative(b);pick(b,j.coverage.remainingActiveReceiptIds);const r=plan(b,retreat),before=b.m.read(),writes=b.m.writes();
  assert.equal(r.claimedOrdinary.length,20);for(const action of [retreat,{kind:'advance'}])assert.throws(()=>commitNativeClaimAction(b.m,{kind:'gameplay',profileId:b.profileId,sourceRevision:b.rev,claimRevision:readNative(b).claimRevision,action},b.c,b.cap),/not enabled/);
  assert.equal(b.m.read(),before);assert.equal(b.m.writes(),writes);
});
