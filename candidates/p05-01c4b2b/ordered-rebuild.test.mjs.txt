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
  const f=fixture();apply(f,{kind:'start'});let fighting,preClear,clearAction;
  for(let i=0;i<1500;i++){
    const j=read(f),t=profileTowerSnapshot(j.save,f.c);
    if(t.phase==='floor-cleared'){
      assert.ok(fighting);const clear=f.store.read();assert.equal(j.rewards.pending.entries.length,21);
      apply(f,{kind:'retreat'});cache={...f,fighting,clear,preClear,clearAction,retired:f.store.read()};return cache;
    }
    assert.equal(t.phase,'fighting');if(j.rewards.pending.entries.length&&!fighting)fighting=f.store.read();preClear=f.store.read();clearAction=command(t);apply(f,clearAction);
  }throw Error('clear timeout');
}
import {rebuildClaimTransactions,readClaimTransactions,commitClaimTransaction} from '../src/claim-transaction.ts';
import {planClaimLifecycleRebase} from '../src/claim-rebase.ts';
import {activateNativeClaimJournal,readNativeClaimJournal,commitNativeClaimAction} from '../src/native-claim.ts';
const id=e=>e.fact.receiptId;
function basis(bytes,c,cap=100){const {m,v5}=migrate(bytes,c,cap);return {bytes:m.read(),c,cap,v5,rev:v5.save.revision,profileId:v5.save.profileId};}
const batch=ids=>({receiptIds:[...ids].sort()});
const all=b=>[...(b.v5.rewards?.pending.entries??[]),...b.v5.retention.entries].map(id);
const rebuild=(b,batches)=>rebuildClaimTransactions(b.bytes,batches,b.c,b.cap);
function oldReplay(b,batches){
  const m=memory(b.bytes);
  for(let i=0;i<batches.length;i++)assert.equal(commitClaimTransaction(m,b.profileId,b.rev,i,batches[i].receiptIds,b.c,b.cap).status,'committed');
  return {j:readClaimTransactions(m.read(),b.c,b.cap),bytes:m.read(),writes:m.writes()};
}
function parity(b,batches){
  const old=oldReplay(b,batches),next=rebuild(b,batches);
  assert.deepEqual(next,old.j);assert.equal(canonical(next.batches.length?next:next.base),old.bytes);
  assert.deepEqual(readClaimTransactions(old.bytes,b.c,b.cap),next);
  return next;
}
test('ordered reconstruction zero and single batches match prior transaction bytes',()=>{
  const f=played(),b=basis(f.clear,f.c);parity(b,[]);parity(b,[batch(all(b).slice(0,1))]);
});
test('reverse chronological 21 real claims preserve exact bag stash gem order and balances',()=>{
  const f=played(),b=basis(f.clear,{...f.c,bagCapacity:1}),batches=all(b).reverse().map(x=>batch([x])),r=parity(b,batches);
  assert.equal(r.claimRevision,21);assert.ok(r.coverage.inventory.stash.length>0);assert.deepEqual(r.coverage.remainingActiveReceiptIds,[]);
  assert.deepEqual(r.batches,batches);
});
test('unequal sized ordered batches retain exact chronological placement',()=>{
  const f=played(),b=basis(f.clear,{...f.c,bagCapacity:0}),ids=all(b).reverse(),batches=[batch(ids.slice(0,7)),batch(ids.slice(7,9)),batch(ids.slice(9))];
  const r=parity(b,batches);assert.equal(r.claimRevision,3);assert.equal(r.coverage.claims.length,21);
});
test('archived milestone reconstruction preserves archive provenance',()=>{
  const f=played(),b=basis(f.retired,f.c),r=parity(b,[batch(all(b))]);assert.equal(r.coverage.claims[0].source,'archived');assert.deepEqual(r.coverage.remainingArchivedReceiptIds,[]);
});
test('reconstruction rejects malformed unordered duplicate or unknown receipts',()=>{
  const f=played(),b=basis(f.clear,f.c),[a,z]=all(b).sort();
  for(const raw of [null,{},[{}],[{receiptIds:[a],extra:true}],[{receiptIds:[]}],[{receiptIds:[z,a]}],[batch([a,a])],[batch([a]),batch([a])],[batch(['fake'])],Array.from({length:172},()=>batch([a]))])assert.throws(()=>rebuild(b,raw));
});
test('reconstruction rejects nonmigration base and insufficient capacity without publication',()=>{
  const f=played(),b=basis(f.clear,{...f.c,bagCapacity:0},0),ids=all(b),bytes=b.bytes;assert.throws(()=>rebuild(b,[batch(ids)]));
  const good=basis(f.clear,f.c),old=oldReplay(good,[batch(all(good).slice(0,1))]);
  assert.throws(()=>rebuildClaimTransactions(old.bytes,[],good.c,good.cap));assert.equal(b.bytes,bytes);
});
test('reconstructed result is detached from caller batch arrays',()=>{
  const f=played(),b=basis(f.clear,f.c),batches=[batch(all(b).slice(0,2))],r=rebuild(b,batches),text=canonical(r);
  batches[0].receiptIds.push('fake');batches.push(batch(['other']));assert.equal(canonical(r),text);
  r.coverage.resources.gold=-1;assert.ok(rebuild(b,[batch(all(b).slice(0,2))]).coverage.resources.gold>=0);
});
function native(b,batches){
  const old=oldReplay(b,batches),m=memory(old.bytes);
  activateNativeClaimJournal(m,b.profileId,b.rev,batches.length,b.c,b.cap);return m;
}
function game(b,j,action){return {kind:'gameplay',profileId:b.profileId,sourceRevision:j.base.revision,claimRevision:j.claimRevision,action};}
function expectedStep(b,j,action){
  const r=planClaimLifecycleRebase(canonical(j.batches.length?j:j.base),b.profileId,j.base.revision,j.claimRevision,action,b.c,b.cap);
  const next={...b,bytes:canonical({...j.base,revision:r.lifecycle.save.revision,lifecycle:r.lifecycle}),rev:r.lifecycle.save.revision};
  const old=oldReplay(next,j.batches);
  assert.deepEqual(old.j.coverage,r.coverage);
  return {j:old.j,bytes:canonical({schemaVersion:7,inner:old.bytes,last:{kind:'gameplay',sourceRevision:j.base.revision,claimRevision:j.claimRevision,payload:canonical(action)}}),receipts:r.receipts};
}
test('dense preclear native successor is byte identical to sequential replay oracle',()=>{
  const f=played(),b=basis(f.preClear,{...f.c,bagCapacity:1}),batches=all(b).reverse().map(x=>batch([x]));assert.ok(batches.length>=10);
  const m=native(b,batches),j=readNativeClaimJournal(m.read(),b.c,b.cap).journal,q=game(b,j,f.clearAction),expected=expectedStep(b,j,q.action),writes=m.writes();
  const actual=commitNativeClaimAction(m,q,b.c,b.cap);assert.equal(m.read(),expected.bytes);assert.deepEqual(actual.state.journal,expected.j);assert.deepEqual(actual.receipts,expected.receipts);assert.equal(m.writes(),writes+1);
  assert.equal(profileTowerSnapshot(actual.state.journal.base.lifecycle.save,b.c).phase,'floor-cleared');
  assert.equal(commitNativeClaimAction(m,q,b.c,b.cap).status,'already-committed');assert.equal(m.writes(),writes+1);
});
test('successive real native combat ticks match old replay oracle with reload and new pickups',()=>{
  const f=played(),b=basis(f.fighting,f.c),m=native(b,[]);let pickups=0;
  for(let i=0;i<12;i++){
    let j=readNativeClaimJournal(m.read(),b.c,b.cap).journal,t=profileTowerSnapshot(j.base.lifecycle.save,b.c);if(t.phase!=='fighting')break;
    const k=j.coverage.remainingActiveReceiptIds[0];
    if(k){commitNativeClaimAction(m,{kind:'pickup',profileId:b.profileId,sourceRevision:j.base.revision,claimRevision:j.claimRevision,receiptIds:[k]},b.c,b.cap);pickups++;}
    j=readNativeClaimJournal(m.read(),b.c,b.cap).journal;const a=command(t),q=game(b,j,a),expected=expectedStep(b,j,a);const out=commitNativeClaimAction(m,q,b.c,b.cap);
    assert.equal(m.read(),expected.bytes);assert.deepEqual(out.state.journal,expected.j);assert.deepEqual(readNativeClaimJournal(m.read(),b.c,b.cap),out.state);
  }
  assert.ok(pickups>=1);
});
test('batch reconstruction benchmark reports actual timings without flaky speed threshold',()=>{
  const f=played(),b=basis(f.clear,{...f.c,bagCapacity:1}),batches=all(b).reverse().map(x=>batch([x]));
  const t0=performance.now(),old=oldReplay(b,batches),t1=performance.now(),next=rebuild(b,batches),t2=performance.now();
  assert.deepEqual(next,old.j);assert.equal(old.writes,21);
  console.log('C4B2B_REBUILD_METRICS '+JSON.stringify({batches:batches.length,oldPrivateWrites:old.writes,newPrivateWrites:0,oldReplayMs:t1-t0,singleRebuildMs:t2-t1}));
});
