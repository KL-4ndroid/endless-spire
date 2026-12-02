import test from 'node:test';
import assert from 'node:assert/strict';
import {createProfile,profileTowerSnapshot} from '../src/profile.ts';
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
test('explicit V5 preparation migration preserves all profile resources revision and empty entitlement',()=>{
  const f=fixture(),{m,v5}=verify(f.initial,f.c,0);assert.equal(v5.save.revision,0);assert.deepEqual(v5.save.profile.resources,{gold:7,'craft-shard':2});assert.equal(v5.last,null);assert.equal(m.writes(),1);
});
test('actual fighting migration preserves frozen encounter checkpoint and pending kill facts',()=>{
  const f=played(),{v5}=verify(f.fighting,f.c);assert.equal(profileTowerSnapshot(v5.save,f.c).phase,'fighting');assert.ok(v5.save.encounterGrowth);assert.ok(v5.rewards.pending.entries.length>0);assert.ok(v5.last);
});
test('actual cleared floor migration preserves all ordinary and first-clear entitlements',()=>{
  const f=played(),{v5}=verify(f.clear,f.c);assert.equal(v5.rewards.pending.entries.filter(e=>e.fact.kind==='kill').length,20);assert.equal(v5.rewards.pending.entries.filter(e=>e.fact.kind==='first-clear').length,1);assert.equal(v5.retention.entries.length,0);
});
test('actual retreat migration preserves expired receipt partition and archived earned milestone',()=>{
  const f=played(),{v5}=verify(f.retired,f.c);assert.ok(v5.retreat);assert.equal(v5.retreat.expiredKillIds.length,20);assert.equal(v5.retention.entries.length,1);assert.equal(v5.rewards.pending.entries.length,0);
});
test('actual defeated V5 migration preserves terminal disposition without restarting or payout',()=>{
  const f=fixture(1);apply(f,{kind:'start'});let killed=false;
  for(let i=0;i<1500;i++){
    const j=read(f),t=profileTowerSnapshot(j.save,f.c);
    if(t.phase==='defeated'){
      const {v5}=verify(f.store.read(),f.c);assert.ok(killed);assert.equal(v5.rewards,null);assert.ok(v5.death.expiredKillIds.length>0);assert.equal(v5.save.profile.deathCount,1);return;
    }
    const r=apply(f,killed?{kind:'step'}:command(t));killed ||=r.receipts.some(x=>x.kind==='kill');
  }throw Error('death timeout');
});
test('V6 reads never implicitly migrate V5 and legacy V3/V4 cannot shortcut migration',()=>{
  const f=fixture(),v4=new MemoryRewardJournalStore(f.legacy,f.c);activateRewardJournal(v4,0,f.c);
  assert.throws(()=>readClaimJournal(f.initial,f.c,100));
  for(const bytes of [f.legacy,v4.read()]){const m=memory(bytes);assert.throws(()=>migrateClaimJournal(m,0,f.c,100),/V5 migration/);assert.equal(m.read(),bytes);assert.equal(m.writes(),0);}
});
test('repeated migration and reload validate identical bytes with zero further writes',()=>{
  const f=played(),{m,r}=verify(f.clear,f.c),bytes=m.read();
  const retry=migrateClaimJournal(m,r.journal.revision,f.c,100);assert.equal(retry.status,'already-migrated');assert.deepEqual(retry.journal,r.journal);assert.equal(m.read(),bytes);assert.equal(m.writes(),1);
  const fresh=memory(bytes);assert.deepEqual(migrateClaimJournal(fresh,r.journal.revision,f.c,100).journal,r.journal);assert.equal(fresh.writes(),0);
});
test('stale revisions and invalid trusted capacity fail closed before writing',()=>{
  const f=fixture(),m=memory(f.initial);
  for(const rev of [-1,NaN,1])assert.throws(()=>migrateClaimJournal(m,rev,f.c,100),/revision/);
  for(const cap of [-1,10001,NaN])assert.throws(()=>migrateClaimJournal(m,0,f.c,cap));
  assert.equal(m.read(),f.initial);assert.equal(m.writes(),0);
  const {m:up}=verify(f.initial,f.c);assert.throws(()=>migrateClaimJournal(up,1,f.c,100),/revision/);assert.equal(up.writes(),1);
});
test('corrupted V6 version fields revision stash claims or lifecycle coverage reject',()=>{
  const f=played(),{m}=verify(f.clear,f.c),bytes=m.read();
  for(const change of [x=>x.schemaVersion=7,x=>x.extra=true,x=>x.revision++,x=>x.inventory.schemaVersion=2,x=>x.inventory.stash.push({id:'fake'}),x=>x.claims.push({claimId:'fake'}),x=>x.lifecycle.rewards.pending.entries.pop(),x=>x.lifecycle.save.profile.resources.gold=-1]){
    const x=JSON.parse(bytes);change(x);const bad=canonical(x),store=memory(bad);
    assert.throws(()=>readClaimJournal(bad,f.c,100));assert.throws(()=>migrateClaimJournal(store,readLifecycleJournal(f.clear,f.c).save.revision,f.c,100));assert.equal(store.writes(),0);assert.equal(store.read(),bad);
  }
});
test('compare-and-swap conflict and prewrite failure leave original V5 unchanged',()=>{
  const f=played(),m=memory(f.clear),rev=readLifecycleJournal(f.clear,f.c).save.revision;let calls=0;
  for(const failure of [()=>false,()=>{throw Error('prewrite');}]){const adapter={read:m.read,compareAndSwap:()=>{calls++;return failure();}};assert.throws(()=>migrateClaimJournal(adapter,rev,f.c,100));assert.equal(m.read(),f.clear);assert.equal(m.writes(),0);}
  assert.equal(calls,2);
});
test('lost migration acknowledgement recovers already migrated without a second write',()=>{
  const f=played(),m=memory(f.retired),rev=readLifecycleJournal(f.retired,f.c).save.revision;
  const adapter={read:m.read,compareAndSwap:(a,b)=>{assert.ok(m.compareAndSwap(a,b));throw Error('lost ack');}};
  assert.throws(()=>migrateClaimJournal(adapter,rev,f.c,100),/lost ack/);const bytes=m.read();
  assert.equal(migrateClaimJournal(m,rev,f.c,100).status,'already-migrated');assert.equal(m.writes(),1);assert.equal(m.read(),bytes);
});
test('V5 readers and gameplay writers cannot consume V6 or bypass pending guard',()=>{
  const f=played(),{m,v5}=verify(f.clear,f.c),bytes=m.read();
  assert.throws(()=>readLifecycleJournal(bytes,f.c));assert.throws(()=>commitLifecycleProfileAction(m,v5.save.revision,{kind:'advance'},f.c));
  assert.equal(m.read(),bytes);assert.equal(m.writes(),1);
  const old=new MemoryLifecycleJournalStore(f.clear,f.c);assert.throws(()=>commitLifecycleProfileAction(old,v5.save.revision,{kind:'advance'},f.c),/ordinary pending/);assert.equal(old.read(),f.clear);
});
