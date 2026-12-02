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
const request=(b,store,ids,rev)=>commitClaimTransaction(store,b.j.save.profileId,b.rev,rev,ids,b.c,b.cap);
const allEntries=b=>[...(b.j.rewards?.pending.entries??[]),...b.j.retention.entries];
const ordered=xs=>[...xs].sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0);
function audit(b,j,ids){
  const selected=new Set(ids),entries=allEntries(b),taken=entries.filter(e=>selected.has(id(e))),p=b.j.save.profile;
  const items=[...p.equipment.items,...taken.flatMap(e=>e.equipment.map(x=>x.item))],gems=[...p.gems,...taken.flatMap(e=>e.additional.filter(x=>x.kind==='gem').map(x=>x.gem))],resources={...p.resources};
  for(const e of taken)for(const a of e.additional)if(a.kind==='resource')resources[a.resource]=(resources[a.resource]??0)+a.amount;
  const v=j.coverage,actual=[...v.inventory.equipment.items,...v.inventory.stash];
  assert.equal(new Set(actual.map(i=>i.id)).size,actual.length);assert.equal(new Set(v.inventory.gems.map(g=>g.id)).size,v.inventory.gems.length);
  assert.deepEqual(ordered(actual),ordered(items));assert.deepEqual(ordered(v.inventory.gems),ordered(gems));assert.deepEqual(v.resources,resources);
  assert.deepEqual(v.inventory.equipment.equipped,p.equipment.equipped);assert.deepEqual(j.base.lifecycle,b.j);
  assert.deepEqual(v.claims.map(x=>x.receiptId).sort(),[...selected].sort());
  assert.deepEqual(v.remainingActiveReceiptIds,(b.j.rewards?.pending.entries??[]).map(id).filter(x=>!selected.has(x)));
  assert.deepEqual(v.remainingArchivedReceiptIds,b.j.retention.entries.map(id).filter(x=>!selected.has(x)));
}
test('all 21 real clear receipts survive individual commits and fresh byte reloads',()=>{
  const f=played(),b=setup(f.clear,{...f.c,bagCapacity:1}),ids=allEntries(b).map(id).reverse(),taken=[];
  let previous=open(b).coverage.inventory;
  for(let i=0;i<ids.length;i++){
    const r=commit(b,[ids[i]],i);taken.push(ids[i]);const bytes=b.m.read();
    const fresh={...b,m:memory(bytes)},j=open(fresh);assert.deepEqual(j,r.journal);assert.equal(j.claimRevision,i+1);audit(b,j,taken);
    const v=j.coverage.inventory;assert.deepEqual(v.equipment.bag.slice(0,previous.equipment.bag.length),previous.equipment.bag);assert.deepEqual(v.stash.slice(0,previous.stash.length),previous.stash);assert.deepEqual(v.gems.slice(0,previous.gems.length),previous.gems);previous=v;
    const retry=commit(fresh,[ids[i]],i);assert.equal(retry.status,'already-committed');assert.deepEqual(retry.ack,r.ack);assert.equal(fresh.m.writes(),0);assert.equal(fresh.m.read(),bytes);
  }
  assert.equal(b.m.writes(),21);assert.equal(open(b).coverage.remainingActiveReceiptIds.length,0);assert.throws(()=>commit(b,[ids[0]],21),/claimable/);
});
test('actual competing disjoint writes allow one winner and later safe loser retry',()=>{
  const f=played(),b=setup(f.clear,f.c),[a,z]=allEntries(b).map(id);let winner,attempts=0;
  const contender={read:b.m.read,compareAndSwap:(expected,next)=>{attempts++;assert.equal(expected,b.bytes);winner=commit(b,[z],0);assert.notEqual(b.m.read(),expected);return b.m.compareAndSwap(expected,next);}};
  assert.throws(()=>request(b,contender,[a],0),/conflict/);assert.equal(attempts,1);assert.equal(b.m.writes(),1);audit(b,open(b),[z]);assert.deepEqual(open(b),winner.journal);
  assert.throws(()=>commit(b,[a],0),/stale/);const next=commit(b,[a],1);audit(b,next.journal,[z,a]);assert.equal(b.m.writes(),2);
});
test('actual competing identical batches converge to winner acknowledgement without extra grant',()=>{
  const f=played(),b=setup(f.clear,f.c),ids=allEntries(b).map(id).slice(0,2);let winner;
  const contender={read:b.m.read,compareAndSwap:(a,z)=>{winner=commit(b,[...ids].reverse(),0);return b.m.compareAndSwap(a,z);}};
  assert.throws(()=>request(b,contender,ids,0),/conflict/);const bytes=b.m.read(),retry=commit(b,ids,0);assert.equal(retry.status,'already-committed');assert.deepEqual(retry.ack,winner.ack);assert.equal(b.m.read(),bytes);assert.equal(b.m.writes(),1);audit(b,open(b),ids);
});
test('overlapping competitors cannot publish partial bundles or regrant consumed IDs',()=>{
  const f=played(),b=setup(f.clear,f.c),[a,z,k]=allEntries(b).map(id);
  const contender={read:b.m.read,compareAndSwap:(x,y)=>{commit(b,[z,k],0);return b.m.compareAndSwap(x,y);}};
  assert.throws(()=>request(b,contender,[a,z],0),/conflict/);const bytes=b.m.read();assert.throws(()=>commit(b,[a,z],1),/claimable/);assert.equal(b.m.read(),bytes);assert.equal(b.m.writes(),1);audit(b,open(b),[z,k]);assert.ok(open(b).coverage.remainingActiveReceiptIds.includes(a));
  audit(b,commit(b,[a],1).journal,[z,k,a]);
});
test('read failure and prepublication exceptions preserve committed bytes and retry safely',()=>{
  const f=played(),b=setup(f.clear,f.c),[a,z]=allEntries(b).map(id);commit(b,[a],0);const bytes=b.m.read();let writes=0;
  const readFault={read:()=>{throw Error('read fault');},compareAndSwap:()=>{writes++;return false;}};
  const preFault={read:b.m.read,compareAndSwap:(x,y)=>{assert.equal(x,bytes);audit(b,readClaimTransactions(y,b.c,b.cap),[a,z]);throw Error('prepublication fault');}};
  assert.throws(()=>request(b,readFault,[z],1),/read fault/);assert.throws(()=>request(b,preFault,[z],1),/prepublication fault/);assert.equal(writes,0);assert.equal(b.m.read(),bytes);assert.equal(b.m.writes(),1);audit(b,open(b),[a]);
  audit(b,commit(b,[z],1).journal,[a,z]);
});
test('alternating prewrite failures and lost acknowledgements across actual clear preserve conservation',()=>{
  const f=played(),b=setup(f.clear,f.c),ids=allEntries(b).map(id),taken=[];
  for(let i=0;i<ids.length;i+=3){
    const batch=ids.slice(i,i+3),rev=open(b).claimRevision,before=b.m.read();
    const pre={read:b.m.read,compareAndSwap:()=>{throw Error('before');}};
    assert.throws(()=>request(b,pre,batch,rev),/before/);assert.equal(b.m.read(),before);audit(b,open(b),taken);
    const post={read:b.m.read,compareAndSwap:(a,z)=>{assert.ok(b.m.compareAndSwap(a,z));throw Error('after');}};
    assert.throws(()=>request(b,post,batch,rev),/after/);taken.push(...batch);
    const bytes=b.m.read(),fresh={...b,m:memory(bytes)},r=commit(fresh,batch,rev);assert.equal(r.status,'already-committed');assert.equal(r.journal.claimRevision,rev+1);assert.equal(fresh.m.writes(),0);audit(b,r.journal,taken);assert.equal(b.m.read(),bytes);
  }
  assert.equal(b.m.writes(),7);assert.equal(open(b).coverage.claims.length,21);
});
test('retry after subsequent successful batch is stale and never returns an unrelated acknowledgement',()=>{
  const f=played(),b=setup(f.clear,f.c),[a,z]=allEntries(b).map(id);commit(b,[a],0);commit(b,[z],1);const bytes=b.m.read();
  assert.throws(()=>commit(b,[a],0),/stale/);assert.throws(()=>commit(b,[a],1),/stale/);assert.throws(()=>commit(b,[a],2),/claimable/);assert.equal(b.m.read(),bytes);assert.equal(b.m.writes(),2);audit(b,open(b),[a,z]);
});
test('capacity failure after a successful batch preserves prior assets and remaining entitlement',()=>{
  const f=played(),b=setup(f.clear,{...f.c,bagCapacity:1},0),entries=allEntries(b),withItems=entries.filter(e=>e.equipment.length===1);assert.ok(withItems.length>=2);
  const a=id(withItems[0]),z=id(withItems[1]);commit(b,[a],0);const bytes=b.m.read();assert.throws(()=>commit(b,[z],1),/capacity/);assert.equal(b.m.read(),bytes);assert.equal(b.m.writes(),1);audit(b,open(b),[a]);
});
test('resource overflow after a successful claim does not consume the overflowing bundle',()=>{
  const f=played(),j=readLifecycleJournal(f.clear,f.c),entries=j.rewards.pending.entries,clear=entries.find(e=>e.fact.kind==='first-clear'),other=entries.find(e=>e.fact.kind==='kill');
  assert.ok(clear&&other);
  const gold=e=>e.additional.filter(a=>a.kind==='resource'&&a.resource==='gold').reduce((n,a)=>n+a.amount,0);
  const first=gold(other),second=gold(clear);
  assert.ok(Number.isSafeInteger(first)&&first>=1);assert.equal(second,10);
  // The actual kill always grants gold. Leave exactly its award as headroom,
  // so that the first real transaction succeeds at MAX_SAFE_INTEGER.
  const altered=JSON.parse(f.clear);altered.save.profile.resources.gold=Number.MAX_SAFE_INTEGER-first;
  const b=setup(canonical(altered),f.c),r=commit(b,[id(other)],0);
  assert.equal(r.status,'committed');assert.equal(r.journal.coverage.resources.gold,Number.MAX_SAFE_INTEGER);audit(b,r.journal,[id(other)]);
  const bytes=b.m.read();let attempts=0;
  const guarded={read:b.m.read,compareAndSwap:(a,z)=>{attempts++;return b.m.compareAndSwap(a,z);}};
  assert.throws(()=>request(b,guarded,[id(clear)],1),/overflow/);
  assert.equal(attempts,0);assert.equal(b.m.read(),bytes);assert.equal(b.m.writes(),1);
  const reloaded=open({...b,m:memory(bytes)});assert.equal(reloaded.claimRevision,1);
  assert.equal(reloaded.coverage.resources.gold,Number.MAX_SAFE_INTEGER);
  assert.ok(reloaded.coverage.remainingActiveReceiptIds.includes(id(clear)));audit(b,reloaded,[id(other)]);
});
test('reloaded transaction rejects truncated bytes, cross-batch duplicates and modified placements before CAS',()=>{
  const f=played(),b=setup(f.clear,f.c),[a,z]=allEntries(b).map(id);commit(b,[a],0);commit(b,[z],1);const bytes=b.m.read(),corrupt=[bytes.slice(0,-1)];
  for(const change of [x=>x.batches[1].receiptIds=[a],x=>x.batches.push({receiptIds:[]}),x=>x.coverage.inventory.equipment.bag.push('fake'),x=>x.coverage.resources.gold++,x=>x.coverage.claims[0].source='archived',x=>x.base.lifecycle.save.revision++]){
    const x=JSON.parse(bytes);change(x);corrupt.push(canonical(x));
  }
  for(const raw of corrupt){const bad=memory(raw);assert.throws(()=>request(b,bad,['unknown'],2));assert.equal(bad.writes(),0);assert.equal(bad.read(),raw);}
  assert.equal(b.m.read(),bytes);audit(b,open(b),[a,z]);
});
test('archived earned milestone survives lost ack with expired ordinary rewards still unclaimable',()=>{
  const f=played(),b=setup(f.retired,f.c),[a]=allEntries(b).map(id);
  const post={read:b.m.read,compareAndSwap:(x,y)=>{assert.ok(b.m.compareAndSwap(x,y));throw Error('ack lost');}};
  assert.throws(()=>request(b,post,[a],0),/ack lost/);const bytes=b.m.read(),fresh={...b,m:memory(bytes)},r=commit(fresh,[a],0);assert.equal(r.status,'already-committed');audit(b,r.journal,[a]);
  for(const k of r.journal.coverage.expiredKillIds)assert.throws(()=>commit(fresh,[k],1),/claimable/);
  assert.equal(fresh.m.writes(),0);assert.equal(fresh.m.read(),bytes);assert.equal(r.journal.coverage.expiredKillIds.length,20);
});
test('returned journal and acknowledgement are detached from stored committed bytes',()=>{
  const f=played(),b=setup(f.clear,f.c),[a]=allEntries(b).map(id),r=commit(b,[a],0),bytes=b.m.read();
  r.journal.coverage.resources.gold=-1;r.journal.coverage.inventory.gems.length=0;r.ack.receiptIds.push('fake');r.journal.batches[0].receiptIds.push('fake');
  assert.equal(b.m.read(),bytes);const retry=commit(b,[a],0);assert.deepEqual(retry.ack.receiptIds,[a]);audit(b,retry.journal,[a]);assert.equal(b.m.writes(),1);
});
