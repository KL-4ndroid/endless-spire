import test from 'node:test';
import assert from 'node:assert/strict';
import {createProfile,exportProfile,restoreProfile,profileTowerSnapshot,prepareProfileTransaction} from '../src/profile.ts';
import {createStarterTalentTree} from '../src/talent-content.ts';
import {starterEquipmentCatalog} from '../src/equipment.ts';
import {expandedGems} from '../src/gems.ts';
import {EXPERIENCE_RULE_VERSION} from '../src/experience.ts';
import {initializeEncounterRewards,prepareEncounterRewardTransaction,validateEncounterRewards} from '../src/encounter-rewards.ts';
import {planAdditionalRewards} from '../src/additional-rewards.ts';
import {planEquipmentDrops} from '../src/loot.ts';
import {instantiateEquipmentDropsWithLegendary} from '../src/equipment-drop.ts';
import {initializeFirstClearRetention,planFirstClearRetirement} from '../src/first-clear-retention.ts';
import {createProfileJournal,readProfileJournal,MemoryRewardJournalStore,activateRewardJournal,readRewardJournal,commitRewardProfileAction,MemoryLifecycleJournalStore,activateLifecycleJournal,readLifecycleJournal,commitLifecycleProfileAction,LIFECYCLE_JOURNAL_SCHEMA_VERSION} from '../src/profile-transaction.ts';
function fixture(summon=false,life=1e6){
  const definitions=expandedGems().map(d=>d.kind==='active'?{...d,minLevel:1,baseDamage:10000,manaCost:0,cooldownTicks:1,...(d.summon?{summon:{...d.summon,count:16,life:1e6,attackTicks:1}}:{})}:d);
  const c={version:'reward-combat-fixture-v1',tree:createStarterTalentTree(),catalog:starterEquipmentCatalog(),definitions,experienceRules:EXPERIENCE_RULE_VERSION,bagCapacity:4,base:{maxLife:life,maxMana:1e6,maxShield:0,armor:0,lifeRegen:0,manaRegen:0,moveSpeed:100,critChance:0,critMultiplier:1.5}};
  const assets={equipment:{items:[{id:'w',baseId:'storm-wand',itemLevel:1,rarity:'normal',affixes:[],graph:{itemId:'w',sockets:[{id:'s0',color:'white',gemId:'g0'}],links:[]}}],bag:[],equipped:{weapon:'w'}},gems:[{id:'g0',definitionId:summon?'summon-wisp':'piercing-shot',level:1,xp:0,quality:0}],resources:{gold:7}};
  return {c,s:createProfile('p1',42,assets,c)};
}
const snap=(s,c)=>profileTowerSnapshot(s,c);
const plain=(s,a,c)=>prepareProfileTransaction(s,s.revision,a,c);
const act=(s,p,a,c,mode='grid')=>prepareEncounterRewardTransaction(s,p,s.revision,a,c,mode);
function command(s,c){const a=snap(s,c).arena,e=a.enemies.find(x=>x.life>0);return e?{kind:'step',command:{skillId:'g0',aim:{x:e.x===a.player.x&&e.y===a.player.y?e.x+1:e.x,y:e.y}}}:{kind:'step'};}
const init=(s,c)=>initializeEncounterRewards(s,c);
const copy=x=>JSON.parse(JSON.stringify(x));
const keys=p=>p.pending.entries.map(e=>e.fact.receiptId);
const assets=s=>({equipment:s.profile.equipment,gems:s.profile.gems,resources:s.profile.resources,masteryIds:s.profile.masteryIds});
function firstKill(s,c){
  let t=act(s,init(s,c),{kind:'start'},c);
  for(let i=0;i<1000&&snap(t.save,c).phase==='fighting';i++){
    const before=t.save,prior=t.rewards,action=command(before,c),next=act(before,prior,action,c);
    if(next.settlementFacts.some(f=>f.kind==='kill'))return {before,prior,action,next};
    t=next;
  }throw Error('no owned kill');
}
function clear(s,c,p=init(s,c)){
  let t=snap(s,c).phase==='preparation'?act(s,p,{kind:'start'},c):{save:s,rewards:p};
  let kills=0;
  for(let i=0;i<1500;i++){
    if(snap(t.save,c).phase!=='fighting'){
      assert.ok(['floor-cleared','completed'].includes(snap(t.save,c).phase));
      return {...t,kills};
    }
    const before=t.save,prior=t.rewards,action=command(before,c),next=act(before,prior,action,c);
    const ordinary=plain(before,action,c);
    const {rewards,...candidate}=next;assert.deepEqual(candidate,ordinary);
    assert.deepEqual(assets(next.save),assets(before));
    const fresh=next.settlementFacts.map(f=>f.receiptId).sort();
    assert.deepEqual(keys(rewards).filter(id=>!keys(prior).includes(id)),fresh);
    const entries=rewards.pending.entries.filter(e=>fresh.includes(e.fact.receiptId));
    const plans=planEquipmentDrops(before.profile.level,before.survival,next.settlementFacts);
    assert.deepEqual(entries.flatMap(e=>e.equipment).sort((a,b)=>a.dropId.localeCompare(b.dropId)),instantiateEquipmentDropsWithLegendary(before.profileId,plans,c.catalog,before.profile.equipment.items.map(i=>i.id)).sort((a,b)=>a.dropId.localeCompare(b.dropId)));
    assert.deepEqual(entries.flatMap(e=>e.additional).sort((a,b)=>a.id.localeCompare(b.id)),planAdditionalRewards(before.profile.level,before.survival,next.settlementFacts).sort((a,b)=>a.id.localeCompare(b.id)));
    kills+=next.settlementFacts.filter(f=>f.kind==='kill').length;t=next;
  }throw Error('clear timeout');
}


const open=(store,c)=>readLifecycleJournal(store.read(),c);
const apply=(store,c,a)=>commitLifecycleProfileAction(store,open(store,c).save.revision,a,c);
const reOpen=(bytes,c)=>new MemoryLifecycleJournalStore(bytes,c);
const fault=(store,after)=>({read:()=>store.read(),compareAndSwap:(a,b)=>{if(after)assert.ok(store.compareAndSwap(a,b));throw Error('simulated fault');}});
function enabled(s,c){const store=reOpen(createProfileJournal(s,c),c);assert.equal(activateLifecycleJournal(store,s.revision,c).status,'activated');return store;}
let cache;
function lethal(){
  if(cache)return cache;
  const {s,c}=fixture(false,1),store=enabled(s,c);apply(store,c,{kind:'start'});
  let killed=false;
  for(let i=0;i<1500;i++){
    const j=open(store,c),action=killed?{kind:'step'}:command(j.save,c),direct=plain(j.save,action,c);
    if(snap(direct.save,c).phase==='defeated'){
      assert.ok(killed,'fixture must have ordinary pending before death');
      cache={s,c,bytes:store.read(),j,action,direct};return cache;
    }
    const r=apply(store,c,action);killed ||= r.receipts.some(x=>x.kind==='kill');
  }throw Error('death fixture not reached');
}
function dead(){const p=lethal(),store=reOpen(p.bytes,p.c),r=apply(store,p.c,p.action);return {...p,store,r};}
test('explicit lifecycle activation preserves legacy and V4 data; no implicit read upgrade',()=>{
  const {s,c}=fixture(),legacy=createProfileJournal(s,c),store=reOpen(legacy,c);
  assert.throws(()=>open(store,c));assert.equal(store.read(),legacy);
  const a=activateLifecycleJournal(store,0,c);assert.equal(a.journal.schemaVersion,LIFECYCLE_JOURNAL_SCHEMA_VERSION);assert.deepEqual(a.journal.save,s);assert.equal(a.journal.death,null);assert.deepEqual(a.journal.retention.entries,[]);
  const bytes=store.read();assert.equal(activateLifecycleJournal(store,0,c).status,'already-enabled');assert.equal(store.read(),bytes);assert.throws(()=>readRewardJournal(bytes,c));assert.throws(()=>readProfileJournal(bytes,c));
  const v4=new MemoryRewardJournalStore(legacy,c);activateRewardJournal(v4,0,c);commitRewardProfileAction(v4,0,{kind:'start'},c);
  const old=readRewardJournal(v4.read(),c),v5=reOpen(v4.read(),c),b=activateLifecycleJournal(v5,1,c);
  assert.deepEqual(b.journal.save,old.save);assert.deepEqual(b.journal.rewards,old.rewards);assert.deepEqual(b.journal.last,old.last);
  assert.equal(commitLifecycleProfileAction(v5,0,{kind:'start'},c).status,'already-committed');
});
test('actual lethal tick atomically expires all pending ordinary bundles, preserves XP and assets',()=>{
  const {s,c,j,direct,r}=dead(),out=r.journal;
  assert.equal(r.status,'committed');assert.deepEqual(out.save,direct.save);assert.deepEqual(r.receipts,direct.receipts);
  assert.equal(out.save.profile.deathCount,1);assert.deepEqual(out.save.survival,{cycle:2,frontier:0});
  assert.equal(out.rewards,null);assert.ok(out.death.expiredKillIds.length>0);
  assert.deepEqual(out.death.expiredKillIds,out.save.ledger.activeKillIds);assert.deepEqual(out.death.excludedKillIds,[]);
  assert.deepEqual(assets(out.save),assets(s));assert.equal(out.save.ledger.retiredKills,j.save.ledger.retiredKills);
  console.log('death disposition coverage',JSON.stringify({expired:out.death.expiredKillIds.length,finalTickKills:r.receipts.filter(r=>r.kind==='kill').length,deathCount:out.save.profile.deathCount,revision:out.save.revision}));
});
test('death write failure and lost acknowledgement recover exact committed result once',()=>{
  const {c,bytes,j,action,direct}=lethal(),store=reOpen(bytes,c);
  assert.throws(()=>commitLifecycleProfileAction(fault(store,false),j.save.revision,action,c),/fault/);assert.equal(store.read(),bytes);
  assert.throws(()=>commitLifecycleProfileAction(fault(store,true),j.save.revision,action,c),/fault/);
  const persisted=store.read(),reopened=reOpen(persisted,c),adapter={read:()=>reopened.read(),compareAndSwap:()=>{throw Error('unexpected write');}};
  const r=commitLifecycleProfileAction(adapter,j.save.revision,action,c);
  assert.equal(r.status,'already-committed');assert.deepEqual(r.journal.save,direct.save);assert.equal(r.journal.save.profile.deathCount,1);
  assert.equal(Object.hasOwn(r,'settlementFacts'),false);assert.equal(reopened.read(),persisted);
  assert.throws(()=>commitLifecycleProfileAction(reopened,j.save.revision,{kind:'step',movement:{x:1,y:0}},c),/stale/);
});
test('restart retires active ledger once, resets pending, preserves permanent state and death statistics',()=>{
  const {c,store,r}=dead(),before=r.journal,revision=before.save.revision,action={kind:'restart',seed:42};
  assert.throws(()=>apply(store,c,{kind:'step'}),/restart/);
  assert.throws(()=>commitLifecycleProfileAction(fault(store,true),revision,action,c),/fault/);
  const bytes=store.read(),reopened=reOpen(bytes,c),ack=commitLifecycleProfileAction(reopened,revision,action,c),j=ack.journal;
  assert.equal(ack.status,'already-committed');assert.equal(reopened.read(),bytes);assert.equal(snap(j.save,c).runNumber,2);assert.equal(snap(j.save,c).floor,1);assert.equal(snap(j.save,c).phase,'preparation');
  assert.deepEqual(j.save.profile,before.save.profile);assert.deepEqual(j.save.survival,before.save.survival);assert.deepEqual(j.save.ledger.activeKillIds,[]);
  assert.equal(j.save.ledger.retiredKills,before.save.ledger.retiredKills+before.save.ledger.activeKillIds.length);
  assert.equal(j.death,null);assert.deepEqual(j.rewards.pending.entries,[]);assert.deepEqual(j.retention,before.retention);
  apply(reopened,c,{kind:'start'});
  for(let i=0;i<500;i++){const a=open(reopened,c),t=apply(reopened,c,command(a.save,c));if(t.receipts.some(x=>x.kind==='kill')){assert.ok(t.receipts.filter(x=>x.kind==='kill').every(x=>x.id.startsWith('p1/2/1/')));return;}}
  throw Error('restart kill not reached');
});
test('terminal journal rejects omissions, overlapping expiry, stale revision and missing death ack',()=>{
  const {c,store}=dead(),good=JSON.parse(store.read());
  for(const alter of [x=>x.death.expiredKillIds.pop(),x=>x.death.excludedKillIds.push(x.death.expiredKillIds[0]),x=>x.death.revision--,x=>x.death=null,x=>x.last=null,x=>x.last.receipts=[],x=>x.rewards={},x=>delete x.retention]){
    const bad=copy(good);alter(bad);assert.throws(()=>readLifecycleJournal(JSON.stringify(bad),c));
  }
  assert.deepEqual(open(store,c),good);
});
test('activation at partial encounter excludes prior kills; terminal expiry partitions old and newly earned IDs',()=>{
  const {c,j}=lethal(),legacy=createProfileJournal(j.save,c),store=enabled(j.save,c);
  assert.ok(j.save.ledger.activeKillIds.length>0);
  assert.deepEqual(open(store,c).rewards.excludedReceiptIds,j.save.ledger.activeKillIds);
  const r=apply(store,c,{kind:'step'});assert.equal(snap(r.journal.save,c).phase,'defeated');
  assert.deepEqual(r.journal.death.excludedKillIds,j.save.ledger.activeKillIds);assert.deepEqual(r.journal.death.expiredKillIds,r.receipts.filter(x=>x.kind==='kill').map(x=>x.id).sort());assert.ok(legacy.length>0);
});
test('validated archived milestone survives actual later death and restart',()=>{
  const {s,c}=fixture(false,1),t=clear(s,c);
  const retention=planFirstClearRetirement(initializeFirstClearRetention(t.save,t.rewards,c),t.save,t.rewards,c);
  const next=plain(t.save,{kind:'advance'},c).save;
  // Explicit isolated fixture for an already-retired prior milestone: d.4
  // will provide the actual V5 advance transaction. No synthetic kill facts.
  const prepared={schemaVersion:5,save:next,last:null,rewards:init(next,c),retention,death:null};
  const store=reOpen(JSON.stringify(prepared),c);assert.deepEqual(open(store,c).retention,retention);
  apply(store,c,{kind:'start'});let r;
  for(let i=0;i<1500;i++){r=apply(store,c,{kind:'step'});if(r.journal.death)break;}
  assert.ok(r?.journal.death);assert.deepEqual(r.journal.retention,retention);
  const restart=apply(store,c,{kind:'restart',seed:42}).journal;
  assert.deepEqual(restart.retention,retention);assert.deepEqual(restart.rewards.excludedReceiptIds,['p1/first-clear/1']);assert.deepEqual(assets(restart.save),assets(s));
});
test('activation CAS conflict and unsupported lifecycle cannot overwrite saved data',()=>{
  const {s,c}=fixture(),store=enabled(s,c),bytes=store.read();
  assert.throws(()=>apply(store,c,{kind:'advance'}),/floor not cleared/);assert.equal(store.read(),bytes);
  const old=reOpen(createProfileJournal(s,c),c),adapter={read:()=>old.read(),compareAndSwap:()=>false};
  assert.throws(()=>activateLifecycleJournal(adapter,0,c),/compare-and-swap/);assert.equal(old.read(),createProfileJournal(s,c));
});

test('same-tick owned kill and lethal damage preserve earned XP and expire fresh ordinary rewards exactly once',()=>{
  // Locate a real kill + player-damage tick in deterministic combat using a
  // high-life fixture, then reduce only pre-tick life at that validated checkpoint.
  // The engine, not synthetic receipts, resolves the lethal replay.
  let found;
  const {s,c}=fixture();
  for(const [idle,cadence] of [[80,3],[100,2],[120,5],[60,1],[160,7]]){
    let p=plain(s,{kind:'start'},c).save;
    for(let i=0;i<idle;i++)p=plain(p,{kind:'step'},c).save;
    for(let i=0;i<600&&snap(p,c).phase==='fighting';i++){
      const before=snap(p,c).arena;
      const targets=before.enemies.filter(e=>e.life>0).sort((a,b)=>Math.hypot(b.x-before.player.x,b.y-before.player.y)-Math.hypot(a.x-before.player.x,a.y-before.player.y));
      const e=targets[0],action=i%cadence===0&&e?{kind:'step',command:{skillId:'g0',aim:{x:e.x===before.player.x&&e.y===before.player.y?e.x+1:e.x,y:e.y}}}:{kind:'step'};
      const t=plain(p,action,c),after=snap(t.save,c).arena;
      if(t.receipts.some(r=>r.kind==='kill')&&after.life<before.life&&after.life>0){
        const raw=JSON.parse(exportProfile(p,c)),tower=JSON.parse(raw.run),arena=JSON.parse(tower.arenaCheckpoint);
        arena.state.life=Math.min(1,(before.life-after.life)/2);
        tower.arenaCheckpoint=JSON.stringify(arena);raw.run=JSON.stringify(tower);
        const low=restoreProfile(JSON.stringify(raw),c),direct=plain(low,action,c);
        if(snap(direct.save,c).phase==='defeated'&&direct.receipts.some(r=>r.kind==='kill')){
          found={low,action,direct,healthy:t};break;
        }
      }
      p=t.save;
    }
    if(found)break;
  }
  assert.ok(found,'must observe actual same-tick lethal damage and owned kill');
  const {low,action,direct,healthy}=found,store=enabled(low,c),prior=open(store,c),bytes=store.read();
  const fresh=direct.receipts.filter(r=>r.kind==='kill').map(r=>r.id).sort();
  assert.ok(fresh.length>0);assert.deepEqual(fresh,healthy.receipts.filter(r=>r.kind==='kill').map(r=>r.id).sort());
  assert.equal(direct.receipts.filter(r=>r.kind==='death').length,1);assert.equal(direct.receipts.filter(r=>r.kind==='first-clear').length,0);
  assert.ok(direct.save.profile.level>low.profile.level||direct.save.profile.xp>low.profile.xp);
  assert.equal(direct.save.profile.level,healthy.save.profile.level);assert.equal(direct.save.profile.xp,healthy.save.profile.xp);
  assert.throws(()=>commitLifecycleProfileAction(fault(store,false),low.revision,action,c),/fault/);assert.equal(store.read(),bytes);
  assert.throws(()=>commitLifecycleProfileAction(fault(store,true),low.revision,action,c),/fault/);
  const persisted=store.read(),reopened=reOpen(persisted,c),ack=commitLifecycleProfileAction(reopened,low.revision,action,c);
  assert.equal(ack.status,'already-committed');assert.deepEqual(ack.journal.save,direct.save);assert.deepEqual(ack.receipts,direct.receipts);
  assert.deepEqual(ack.journal.death.expiredKillIds,fresh);assert.deepEqual(ack.journal.death.excludedKillIds,prior.rewards.excludedReceiptIds.filter(id=>low.ledger.activeKillIds.includes(id)));
  assert.equal(ack.journal.rewards,null);assert.equal(ack.journal.save.profile.deathCount,low.profile.deathCount+1);assert.deepEqual(ack.journal.retention,prior.retention);
  assert.deepEqual(assets(ack.journal.save),assets(low));assert.equal(reopened.read(),persisted);
  console.log('same-tick death kill coverage',JSON.stringify({finalTickKills:fresh.length,expired:ack.journal.death.expiredKillIds.length,revision:ack.journal.save.revision}));
});

import {EXTRACTION_TICKS} from '../src/tower.ts';
test('safe preparation retreat is one CAS, fresh scope and idempotent acknowledgement',()=>{
  const {s,c}=fixture(),store=enabled(s,c),action={kind:'retreat'},bytes=store.read();
  assert.throws(()=>commitLifecycleProfileAction(fault(store,false),0,action,c),/fault/);assert.equal(store.read(),bytes);
  assert.throws(()=>commitLifecycleProfileAction(fault(store,true),0,action,c),/fault/);
  const persisted=store.read(),reopened=reOpen(persisted,c),ack=commitLifecycleProfileAction(reopened,0,action,c),j=ack.journal;
  assert.equal(ack.status,'already-committed');assert.deepEqual(j.save,plain(s,action,c).save);assert.equal(snap(j.save,c).runNumber,2);
  assert.deepEqual(j.retreat.expiredKillIds,[]);assert.deepEqual(j.retreat.excludedKillIds,[]);assert.deepEqual(j.save.survival,s.survival);
  assert.equal(reopened.read(),persisted);assert.equal(apply(reopened,c,{kind:'start'}).journal.retreat,undefined);
});
let clearRetreatCache;
function clearRetreatFixture(){
  if(clearRetreatCache)return clearRetreatCache;
  const {s,c}=fixture(),store=enabled(s,c);apply(store,c,{kind:'start'});
  for(let i=0;i<1500;i++){const j=open(store,c);if(snap(j.save,c).phase==='floor-cleared'){clearRetreatCache={s,c,bytes:store.read(),j};return clearRetreatCache;}apply(store,c,command(j.save,c));}
  throw Error('clear timeout');
}
test('actual V5 clear then retreat archives first-clear and expires ordinary drops atomically',()=>{
  const {s,c,bytes,j}=clearRetreatFixture(),store=reOpen(bytes,c),r=apply(store,c,{kind:'retreat'}),out=r.journal;
  assert.deepEqual(out.save,plain(j.save,{kind:'retreat'},c).save);assert.deepEqual(out.retention.entries,j.rewards.pending.entries.filter(e=>e.fact.kind==='first-clear'));
  assert.equal(out.retreat.expiredKillIds.length,20);assert.deepEqual(out.retreat.expiredKillIds,j.save.ledger.activeKillIds);assert.deepEqual(out.rewards.pending.entries,[]);
  assert.deepEqual(out.save.survival,j.save.survival);assert.deepEqual(assets(out.save),assets(s));assert.equal(out.save.profile.deathCount,0);
  assert.deepEqual(open(reOpen(store.read(),c),c),out);
  console.log('safe retreat coverage',JSON.stringify({expired:out.retreat.expiredKillIds.length,retained:out.retention.entries.length,frontier:out.save.survival.frontier}));
});
test('begin/cancel extraction persists channel, preserves pending and rejects unsafe direct retreat',()=>{
  const {s,c}=fixture(),store=enabled(s,c);apply(store,c,{kind:'start'});
  for(let i=0;i<20;i++)apply(store,c,{kind:'step',movement:{x:1,y:0}});
  const before=open(store,c),bytes=store.read();assert.throws(()=>apply(store,c,{kind:'retreat'}));assert.equal(store.read(),bytes);
  const begun=apply(store,c,{kind:'begin-extraction'}).journal;
  assert.equal(snap(begun.save,c).extractionStartedTick,snap(begun.save,c).arena.tick);assert.deepEqual(begun.rewards.pending,before.rewards.pending);
  const reopened=reOpen(store.read(),c);assert.deepEqual(open(reopened,c),begun);const ack=commitLifecycleProfileAction(reopened,before.save.revision,{kind:'begin-extraction'},c);assert.equal(ack.status,'already-committed');
  const cancelled=apply(reopened,c,{kind:'cancel-extraction'}).journal;assert.equal(snap(cancelled.save,c).extractionStartedTick,null);assert.deepEqual(cancelled.rewards.pending,before.rewards.pending);
  apply(reopened,c,{kind:'begin-extraction'});const moved=apply(reopened,c,{kind:'step',movement:{x:1,y:0}}).journal;assert.equal(snap(moved.save,c).extractionStartedTick,null);assert.equal(moved.retreat,undefined);
});
let extractionCache;
function extractionFixture(){
  if(extractionCache)return extractionCache;
  // Match the previously accepted real projectile/extraction fixture; only
  // set the channel start in a validated checkpoint, not kill/XP receipts.
  const original=fixture(),c={...original.c,base:{...original.c.base,moveSpeed:1000}},s=restoreProfile(exportProfile(original.s,original.c),c);
  const cleared=clear(s,c).save;let p=plain(plain(cleared,{kind:'backtrack',floor:1},c).save,{kind:'start'},c).save;
  for(let i=0;i<20;i++)p=plain(p,{kind:'step',movement:{x:1,y:0}},c).save;
  for(let i=0;i<80;i++)p=plain(p,{kind:'step'},c).save;
  for(let i=0;i<600&&snap(p,c).phase==='fighting';i++){
    const before=snap(p,c).arena,e=before.enemies.filter(x=>x.life>0).sort((x,y)=>Math.hypot(x.x-before.player.x,x.y-before.player.y)-Math.hypot(y.x-before.player.x,y.y-before.player.y))[0];
    const action=i%3===0&&e?{kind:'step',command:{skillId:'g0',aim:{x:e.x===before.player.x&&e.y===before.player.y?e.x+1:e.x,y:e.y}}}:{kind:'step'},t=plain(p,action,c),after=snap(t.save,c);
    if(!action.command&&after.phase==='fighting'&&t.receipts.some(r=>r.kind==='kill')&&after.arena.life===before.life&&after.arena.shield===before.shield){
      const raw=JSON.parse(p.run);raw.state.extractionStartedTick=before.tick-EXTRACTION_TICKS+1;
      const low=restoreProfile(JSON.stringify({...p,run:JSON.stringify(raw)}),c),direct=plain(low,{kind:'step'},c);
      assert.equal(snap(direct.save,c).phase,'preparation');extractionCache={c,low,direct,healthy:t};return extractionCache;
    }
    p=t.save;
  }throw Error('no real final-tick extraction kill');
}
test('real replay extraction final tick awards XP and expires fresh kills; lost ack exactly once',()=>{
  const {c,low,direct,healthy}=extractionFixture(),store=enabled(low,c),before=open(store,c),bytes=store.read(),action={kind:'step'};
  const fresh=direct.receipts.filter(r=>r.kind==='kill').map(r=>r.id).sort();assert.ok(fresh.length>0);assert.ok(fresh.every(id=>id.includes('/replay-1/')));
  assert.throws(()=>commitLifecycleProfileAction(fault(store,false),low.revision,action,c),/fault/);assert.equal(store.read(),bytes);
  assert.throws(()=>commitLifecycleProfileAction(fault(store,true),low.revision,action,c),/fault/);
  const persisted=store.read(),reopened=reOpen(persisted,c),ack=commitLifecycleProfileAction(reopened,low.revision,action,c),j=ack.journal;
  assert.equal(ack.status,'already-committed');assert.deepEqual(j.save,direct.save);assert.deepEqual(ack.receipts,direct.receipts);
  assert.deepEqual(j.retreat.expiredKillIds,fresh);assert.deepEqual(j.retreat.excludedKillIds,before.save.ledger.activeKillIds);
  assert.equal(j.save.profile.xp,healthy.save.profile.xp);assert.equal(j.save.profile.level,healthy.save.profile.level);assert.deepEqual(j.save.survival,low.survival);
  assert.deepEqual(j.retention,before.retention);assert.equal(j.save.profile.deathCount,low.profile.deathCount);assert.deepEqual(assets(j.save),assets(low));assert.equal(reopened.read(),persisted);
  console.log('extraction final kill coverage',JSON.stringify({fresh:fresh.length,expired:j.retreat.expiredKillIds.length,excluded:j.retreat.excludedKillIds.length,frontier:j.save.survival.frontier}));
});
// Exercise the global retirement kernel on the real final-tick projectile
// fixture. Its channel cursor is a test checkpoint, NOT a public save anchor.
import {canonical} from '../src/checkpoint.ts';
import {migrateClaimJournal} from '../src/claim-journal.ts';
import {activateNativeClaimJournal} from '../src/native-claim.ts';
import {planMultiRunRetirement} from '../src/multi-run-retirement.ts';
test('V18.3b.3 terminal tick fresh ordinary rights are globally expired, never granted',()=>{
  const {c,low,direct}=extractionFixture(),source=enabled(low,c);let bytes=source.read();
  const memory={read:()=>bytes,compareAndSwap:(a,b)=>{if(a!==bytes)return false;bytes=b;return true;}};
  migrateClaimJournal(memory,low.revision,c,100);
  const native=activateNativeClaimJournal(memory,low.profileId,low.revision,0,c,100).state,j=native.journal,v=j.coverage;
  const prior={native,inventory:v.inventory,resources:v.resources,claims:v.claims,claimRevision:j.claimRevision,remainingActiveReceiptIds:[...v.remainingActiveReceiptIds].sort(),remainingArchivedReceiptIds:[...v.remainingArchivedReceiptIds].sort(),expiredOrdinaryIds:[...v.expiredKillIds].sort()};
  const before=bytes,fresh=direct.receipts.filter(r=>r.kind==='kill').map(r=>r.id).sort();assert.ok(fresh.length>0);
  const out=planMultiRunRetirement(prior,{profileId:low.profileId,sourceRevision:low.revision,claimRevision:prior.claimRevision,action:{kind:'step'},restartSeed:null},c,100);
  assert.equal(out.kind,'retreat');assert.deepEqual(out.terminal.save,direct.save);assert.deepEqual(out.terminal.last.receipts,direct.receipts);
  assert.deepEqual(out.state.expiredOrdinaryIds,[...new Set([...prior.expiredOrdinaryIds,...prior.remainingActiveReceiptIds.filter(id=>id.includes('/kill/')),...fresh])].sort());
  assert.deepEqual(out.state.remainingActiveReceiptIds,[]);
  assert.deepEqual(out.state.remainingArchivedReceiptIds,prior.remainingArchivedReceiptIds);
  for(const key of ['inventory','resources','claims','claimRevision'])assert.deepEqual(out.state[key],prior[key]);
  assert.equal(bytes,before);assert.equal(canonical(prior.native.envelope),before);
});
test('retreat disposition rejects wrong scope, duplicate or omitted receipt and bad retired count',()=>{
  const {c,bytes}=clearRetreatFixture(),store=reOpen(bytes,c);apply(store,c,{kind:'retreat'});const good=JSON.parse(store.read());
  for(const alter of [x=>x.retreat.expiredKillIds.pop(),x=>x.retreat.excludedKillIds.push(x.retreat.expiredKillIds[0]),x=>x.retreat.scope.runSeed++,x=>x.retreat.scope.floor=20,x=>x.retreat.revision--,x=>x.retreat.retiredBefore++,x=>x.retreat.expiredKillIds[0]='fake']){
    const bad=copy(good);alter(bad);assert.throws(()=>readLifecycleJournal(JSON.stringify(bad),c));
  }assert.deepEqual(open(store,c),good);
});
test('lethal damage cancels extraction with death precedence, not retreat',()=>{
  const {c,j,action}=lethal(),raw=JSON.parse(j.save.run);raw.state.extractionStartedTick=snap(j.save,c).arena.tick-EXTRACTION_TICKS+1;
  const low=restoreProfile(JSON.stringify({...j.save,run:JSON.stringify(raw)}),c),store=enabled(low,c),out=apply(store,c,action).journal;
  assert.equal(snap(out.save,c).phase,'defeated');assert.ok(out.death);assert.equal(out.retreat,undefined);assert.equal(out.save.profile.deathCount,1);assert.equal(out.save.survival.frontier,0);
});
test('nonlethal player damage cancels channel without retiring rewards',()=>{
  const {s,c}=fixture();let p=plain(s,{kind:'start'},c).save;
  for(let i=0;i<500;i++){
    const b=snap(p,c).arena,t=plain(p,{kind:'step'},c),a=snap(t.save,c).arena;
    if(a.life<b.life&&b.tick>=EXTRACTION_TICKS){
      const raw=JSON.parse(p.run);raw.state.extractionStartedTick=b.tick-EXTRACTION_TICKS+1;
      const low=restoreProfile(JSON.stringify({...p,run:JSON.stringify(raw)}),c),store=enabled(low,c),out=apply(store,c,{kind:'step'}).journal;
      assert.equal(snap(out.save,c).phase,'fighting');assert.equal(snap(out.save,c).extractionStartedTick,null);assert.equal(out.retreat,undefined);assert.equal(out.death,null);assert.equal(out.save.ledger.retiredKills,low.ledger.retiredKills);return;
    }p=t.save;
  }throw Error('no actual nonlethal damage');
});

test('newly earned ordinary pending blocks advance and backtrack without mutating bytes or acknowledgement',()=>{
  const {c,bytes,j}=clearRetreatFixture(),store=reOpen(bytes,c);
  assert.equal(j.rewards.pending.entries.filter(e=>e.fact.kind==='kill').length,20);
  for(const action of [{kind:'advance'},{kind:'backtrack',floor:1}]){
    let writes=0;const adapter={read:()=>store.read(),compareAndSwap:()=>{writes++;return false;}};
    assert.throws(()=>commitLifecycleProfileAction(adapter,j.save.revision,action,c),/ordinary pending rewards require pickup/);
    assert.equal(writes,0);assert.equal(store.read(),bytes);assert.deepEqual(open(store,c),j);
  }
});
test('historical clear activation allows advance once with no history payout and preserves exact permanent profile',()=>{
  const {c,j}=clearRetreatFixture(),store=enabled(j.save,c),before=open(store,c),action={kind:'advance'};
  assert.equal(before.rewards.pending.entries.length,0);assert.equal(before.retention.legacyThroughFloor,1);
  const bytes=store.read();assert.throws(()=>commitLifecycleProfileAction(fault(store,false),j.save.revision,action,c),/fault/);assert.equal(store.read(),bytes);
  assert.throws(()=>commitLifecycleProfileAction(fault(store,true),j.save.revision,action,c),/fault/);
  const persisted=store.read(),reopened=reOpen(persisted,c),ack=commitLifecycleProfileAction(reopened,j.save.revision,action,c),out=ack.journal;
  assert.equal(ack.status,'already-committed');assert.deepEqual(out.save,plain(j.save,action,c).save);
  assert.equal(snap(out.save,c).floor,2);assert.equal(out.save.ledger.retiredKills,j.save.ledger.retiredKills+20);
  assert.deepEqual(out.retention,before.retention);assert.deepEqual(out.rewards.pending.entries,[]);assert.deepEqual(out.save.profile,j.save.profile);
  assert.equal(reopened.read(),persisted);assert.throws(()=>apply(reopened,c,{kind:'advance'}),/floor not cleared/);
});
test('safe backtrack uses new replay scope, no forward skip or repeat milestone',()=>{
  const {c,j}=clearRetreatFixture(),store=enabled(j.save,c),advanced=apply(store,c,{kind:'advance'}).journal;
  const bytes=store.read();assert.throws(()=>apply(store,c,{kind:'backtrack',floor:2}),/backtrack target/);assert.equal(store.read(),bytes);
  const action={kind:'backtrack',floor:1},replay=apply(store,c,action).journal;
  assert.deepEqual(replay.save,plain(advanced.save,action,c).save);assert.equal(snap(replay.save,c).replay,true);assert.equal(replay.rewards.pending.scope.encounterSerial,1);
  assert.deepEqual(replay.save.survival,advanced.save.survival);assert.deepEqual(replay.retention,advanced.retention);
  apply(store,c,{kind:'start'});
  for(let i=0;i<1500;i++){const a=open(store,c);if(snap(a.save,c).phase==='floor-cleared'){
    assert.deepEqual(a.save.ledger.firstClearIds,advanced.save.ledger.firstClearIds);assert.deepEqual(a.save.survival,advanced.save.survival);assert.deepEqual(a.retention,advanced.retention);assert.equal(a.rewards.pending.entries.length,20);
    assert.ok(a.rewards.pending.entries.every(e=>e.fact.kind==='kill'&&e.fact.receiptId.includes('/replay-1/')));
    const bytes=store.read();assert.throws(()=>apply(store,c,{kind:'advance'}),/ordinary pending rewards require pickup/);assert.equal(store.read(),bytes);
    console.log('safe transition replay coverage',JSON.stringify({floor:1,replaySerial:1,ordinary:a.rewards.pending.entries.length,frontier:a.save.survival.frontier}));return;
  }apply(store,c,command(a.save,c));}throw Error('replay clear timeout');
});
test('preparation configuration preserves intrinsic assets, reward coverage and reloads exact ack',()=>{
  const {c,j}=clearRetreatFixture(),store=enabled(j.save,c);apply(store,c,{kind:'advance'});
  for(const action of [{kind:'talent-change',allocate:['strength-1'],refund:[]},{kind:'talent-reset'},{kind:'socket',itemId:'w',socketId:'s0',gemId:null},{kind:'socket',itemId:'w',socketId:'s0',gemId:'g0'},{kind:'unequip',slot:'weapon'},{kind:'equip',itemId:'w',slot:'weapon',confirmOffhandReturn:false}]){
    const before=open(store,c),expected=plain(before.save,action,c),ack=apply(store,c,action),out=ack.journal;
    assert.deepEqual(out.save,expected.save);assert.deepEqual(out.rewards.pending,before.rewards.pending);assert.deepEqual(out.retention,before.retention);
    assert.deepEqual(out.save.profile.gems,before.save.profile.gems);assert.deepEqual(out.save.profile.resources,before.save.profile.resources);assert.deepEqual(out.save.ledger,before.save.ledger);
    assert.deepEqual(open(reOpen(store.read(),c),c),out);
    assert.equal(commitLifecycleProfileAction(store,before.save.revision,action,c).status,'already-committed');
  }
  const ready=open(store,c);assert.equal(ready.save.profile.equipment.equipped.weapon,'w');assert.deepEqual(ready.save.profile.equipment,j.save.profile.equipment);
  const started=apply(store,c,{kind:'start'}).journal;assert.ok(started.save.encounterGrowth);assert.equal(snap(started.save,c).phase,'fighting');
});
test('configuration failures and combat-phase changes cannot consume rewards or mutate store',()=>{
  const {s,c}=fixture(),store=enabled(s,c),bytes=store.read();
  for(const action of [{kind:'socket',itemId:'w',socketId:'bad',gemId:'g0'},{kind:'equip',itemId:'missing',slot:'weapon',confirmOffhandReturn:false},{kind:'talent-change',allocate:['strength-2'],refund:[]}]){
    assert.throws(()=>apply(store,c,action));assert.equal(store.read(),bytes);
  }
  apply(store,c,{kind:'start'});const fighting=store.read();
  for(const action of [{kind:'talent-reset'},{kind:'unequip',slot:'weapon'},{kind:'socket',itemId:'w',socketId:'s0',gemId:null},{kind:'restart',seed:9}]){
    assert.throws(()=>apply(store,c,action));assert.equal(store.read(),fighting);
  }
});
test('archived first-clear survives legal safe transitions and configuration after real retreat',()=>{
  const {c,bytes}=clearRetreatFixture(),store=reOpen(bytes,c),retreated=apply(store,c,{kind:'retreat'}).journal;
  assert.equal(retreated.retention.entries.length,1);
  apply(store,c,{kind:'talent-reset'});apply(store,c,{kind:'start'});
  // A previous earned milestone must remain archived even on a new run.
  const j=open(store,c);assert.deepEqual(j.retention,retreated.retention);assert.deepEqual(j.rewards.excludedReceiptIds,['p1/first-clear/1']);
  assert.equal(j.save.profile.highestCleared,1);assert.equal(j.save.profile.deathCount,0);
});

 // b.5b independent legacy and enabled terminal paths: never discard V5 pending.
import {generateTowerFloor} from '../src/tower.ts';
let terminalLegacy;
function legacyToFinalFloor(){
  if(terminalLegacy)return terminalLegacy;
  const {s,c}=fixture();
  let p=s;
  const history=[];
  for(let floor=1;floor<20;floor++){
    assert.equal(snap(p,c).floor,floor);
    assert.equal(snap(p,c).phase,'preparation');
    p=plain(p,{kind:'start'},c).save;
    for(let tick=0;tick<1500&&snap(p,c).phase==='fighting';tick++)p=plain(p,command(p,c),c).save;
    const t=snap(p,c),total=generateTowerFloor(t.runSeed,floor).total;
    assert.equal(t.phase,'floor-cleared');assert.equal(t.arena.waveProgress.defeated,total);assert.equal(t.ownedKills,total);
    assert.equal(p.profile.highestCleared,floor);history.push(total);
    p=plain(p,{kind:'advance'},c).save;
  }
  assert.equal(snap(p,c).floor,20);assert.equal(p.ledger.firstClearIds.length,19);
  return terminalLegacy={s,c,p,history};
}
test('b.5b actual legacy 1-20F completion then first V5 activation permits atomic completed restart',()=>{
  const {s,c,p,history}=legacyToFinalFloor();
  let q=plain(p,{kind:'start'},c).save;
  for(let tick=0;tick<1500&&snap(q,c).phase==='fighting';tick++)q=plain(q,command(q,c),c).save;
  const final=snap(q,c),total=generateTowerFloor(final.runSeed,20).total;
  assert.equal(final.phase,'completed');assert.equal(final.floor,20);
  assert.equal(final.arena.waveProgress.defeated,total);assert.equal(final.ownedKills,total);
  assert.equal(q.profile.highestCleared,20);assert.equal(q.ledger.firstClearIds.length,20);
  assert.deepEqual(assets(q),assets(s));
  const store=enabled(q,c),before=open(store,c),action={kind:'restart',seed:43};
  assert.equal(before.retention.legacyThroughFloor,20);assert.equal(before.rewards.pending.entries.length,0);
  const bytes=store.read();assert.throws(()=>apply(store,c,{kind:'advance'}));assert.equal(store.read(),bytes);
  assert.throws(()=>commitLifecycleProfileAction(fault(store,false),q.revision,action,c),/fault/);assert.equal(store.read(),bytes);
  assert.throws(()=>commitLifecycleProfileAction(fault(store,true),q.revision,action,c),/fault/);
  const persisted=store.read(),reopened=reOpen(persisted,c),ack=commitLifecycleProfileAction(reopened,q.revision,action,c),out=ack.journal;
  assert.equal(ack.status,'already-committed');assert.deepEqual(out.save,plain(q,action,c).save);
  assert.deepEqual(out.save.profile,q.profile);assert.deepEqual(out.save.survival,q.survival);
  assert.deepEqual(out.retention,before.retention);assert.equal(out.rewards.pending.entries.length,0);
  assert.equal(out.save.ledger.retiredKills,q.ledger.retiredKills+total);
  assert.deepEqual(out.save.ledger.activeKillIds,[]);assert.deepEqual(out.save.ledger.firstClearIds,q.ledger.firstClearIds);
  assert.equal(snap(out.save,c).floor,1);assert.equal(snap(out.save,c).phase,'preparation');assert.equal(snap(out.save,c).runNumber,final.runNumber+1);
  assert.equal(reopened.read(),persisted);
  console.log('b.5b actual legacy ascent coverage',JSON.stringify({floors:history.length+1,kills:history.reduce((a,b)=>a+b,0)+total,terminalKills:total,highest:out.save.profile.highestCleared}));
});
test('b.5b actual reward-enabled 20F Boss and first-clear bundles survive reload and block premature restart',()=>{
  const {c,p}=legacyToFinalFloor(),store=enabled(p,c),initial=open(store,c);
  assert.equal(initial.retention.legacyThroughFloor,19);
  apply(store,c,{kind:'start'});
  for(let tick=0;tick<1500;tick++){
    const before=open(store,c),t=snap(before.save,c);
    if(t.phase!=='fighting')break;
    apply(store,c,command(before.save,c));
  }
  const end=open(store,c),final=snap(end.save,c),floor=generateTowerFloor(final.runSeed,20),total=floor.total;
  assert.equal(final.phase,'completed');assert.equal(final.arena.waveProgress.defeated,total);assert.equal(final.ownedKills,total);
  assert.equal(end.save.profile.highestCleared,20);
  const entries=end.rewards.pending.entries,ordinary=entries.filter(e=>e.fact.kind==='kill'),milestones=entries.filter(e=>e.fact.kind==='first-clear');
  assert.equal(ordinary.length,total);assert.deepEqual(ordinary.map(e=>e.fact.receiptId).sort(),end.save.ledger.activeKillIds.slice().sort());
  const bossId=floor.plan.waves.flatMap(w=>w.enemies).find(e=>e.boss).id,boss=ordinary.find(e=>e.fact.enemyId===bossId);
  assert.ok(boss);assert.ok(boss.equipment.length>=2&&boss.equipment.length<=3);
  assert.equal(boss.additional.filter(r=>r.kind==='gem').length,1);
  assert.equal(boss.additional.find(r=>r.kind==='resource'&&r.resource==='craft-shard').amount,2);
  assert.ok(boss.additional.find(r=>r.kind==='resource'&&r.resource==='gold').amount>0);
  assert.equal(milestones.length,1);assert.equal(milestones[0].fact.receiptId,'p1/first-clear/20');
  assert.equal(milestones[0].equipment.length,0);
  assert.equal(milestones[0].additional.find(r=>r.kind==='gem').gem.definitionId,'summon-wisp');
  assert.equal(milestones[0].additional.find(r=>r.kind==='resource'&&r.resource==='gold').amount,200);
  assert.equal(milestones[0].additional.find(r=>r.kind==='resource'&&r.resource==='craft-shard').amount,4);
  assert.deepEqual(end.retention,initial.retention);assert.deepEqual(assets(end.save),assets(p));
  const bytes=store.read(),reopened=reOpen(bytes,c);assert.deepEqual(open(reopened,c),end);
  assert.equal(activateLifecycleJournal(reopened,end.save.revision,c).status,'already-enabled');assert.equal(reopened.read(),bytes);
  let writes=0;const adapter={read:()=>reopened.read(),compareAndSwap:()=>{writes++;return false;}};
  assert.throws(()=>commitLifecycleProfileAction(adapter,end.save.revision,{kind:'restart',seed:43},c),/ordinary pending rewards require pickup/);
  assert.equal(writes,0);assert.equal(reopened.read(),bytes);assert.deepEqual(open(reopened,c),end);
  console.log('b.5b terminal reward coverage',JSON.stringify({ordinary:ordinary.length,bossEquipment:boss.equipment.length,bossAdditional:boss.additional.length,milestones:milestones.length,guardWrites:writes}));
});

// b.5c: actual journal actions only; never modify the run/checkpoint or
// initialize an already-enabled reward envelope to make a transition legal.
function reloadedCommit(store,c,action){
  const prior=open(store,c),r=apply(store,c,action);
  assert.equal(r.status,'committed');
  const bytes=store.read(),reopened=reOpen(bytes,c);
  assert.deepEqual(open(reopened,c),r.journal);
  const adapter={read:()=>reopened.read(),compareAndSwap:()=>{throw Error('duplicate acknowledgement attempted write');}};
  const ack=commitLifecycleProfileAction(adapter,prior.save.revision,action,c);
  assert.equal(ack.status,'already-committed');assert.deepEqual(ack.journal,r.journal);assert.deepEqual(ack.receipts,r.receipts);
  assert.equal(reopened.read(),bytes);
  return {store:reopened,r};
}
test('b.5c natural 90 tick extraction with positive pending rewards and reloads retires exact scope',()=>{
  const original=fixture(),c={...original.c,base:{...original.c.base,moveSpeed:1000}},s=restoreProfile(exportProfile(original.s,original.c),c);
  let store=enabled(s,c);apply(store,c,{kind:'start'});
  for(let i=0;i<500;i++){
    const j=open(store,c);
    if(j.rewards.pending.entries.some(e=>e.fact.kind==='kill'))break;
    assert.equal(snap(j.save,c).phase,'fighting');apply(store,c,command(j.save,c));
  }
  assert.ok(open(store,c).rewards.pending.entries.some(e=>e.fact.kind==='kill'));
  // Move away from the active wave before beginning an uninterrupted channel.
  for(let i=0;i<80;i++)apply(store,c,{kind:'step',movement:{x:1,y:0}});
  const prior=open(store,c),start=snap(prior.save,c);
  assert.equal(start.phase,'fighting');assert.equal(start.extractionStartedTick,null);
  assert.ok(prior.rewards.pending.entries.some(e=>e.fact.kind==='kill'));
  const begun=reloadedCommit(store,c,{kind:'begin-extraction'});store=begun.store;
  assert.equal(snap(begun.r.journal.save,c).extractionStartedTick,start.arena.tick);
  const ids=new Set(prior.save.ledger.activeKillIds);
  let final;
  for(let tick=1;tick<=EXTRACTION_TICKS;tick++){
    const before=open(store,c),action={kind:'step'},direct=plain(before.save,action,c);
    const x=reloadedCommit(store,c,action);store=x.store;final=x.r.journal;
    assert.deepEqual(final.save,direct.save);assert.deepEqual(x.r.receipts,direct.receipts);
    for(const receipt of x.r.receipts.filter(r=>r.kind==='kill')){assert.ok(!ids.has(receipt.id));ids.add(receipt.id);}
    assert.deepEqual(assets(final.save),assets(s));assert.deepEqual(final.retention,prior.retention);
    if(tick<EXTRACTION_TICKS){
      const t=snap(final.save,c);assert.equal(t.phase,'fighting');assert.equal(t.arena.tick,start.arena.tick+tick);
      assert.equal(t.extractionStartedTick,start.arena.tick);assert.equal(t.arena.life,start.arena.life);assert.equal(t.arena.shield,start.arena.shield);
      assert.equal(final.retreat,undefined);assert.deepEqual(final.rewards.pending.entries.map(e=>e.fact.receiptId).sort(),[...ids].sort());
    }else{
      assert.equal(x.r.receipts.filter(r=>r.kind==='retreat').length,1);assert.equal(snap(final.save,c).phase,'preparation');
      assert.equal(snap(final.save,c).floor,1);assert.equal(snap(final.save,c).runNumber,start.runNumber+1);
    }
  }
  assert.ok(final.retreat);assert.deepEqual(final.retreat.scope,prior.rewards.pending.scope);
  assert.deepEqual(final.retreat.expiredKillIds,[...ids].sort());assert.deepEqual(final.retreat.excludedKillIds,[]);
  assert.equal(final.save.ledger.retiredKills,prior.save.ledger.retiredKills+ids.size);assert.deepEqual(final.save.ledger.activeKillIds,[]);
  assert.deepEqual(final.save.survival,prior.save.survival);assert.deepEqual(final.rewards.pending.entries,[]);
  assert.equal(final.save.profile.deathCount,prior.save.profile.deathCount);
  assert.notDeepEqual(final.rewards.pending.scope,prior.rewards.pending.scope);
  console.log('b.5c natural extraction coverage',JSON.stringify({ticks:EXTRACTION_TICKS,expired:ids.size,reloads:EXTRACTION_TICKS+1,run:snap(final.save,c).runNumber}));
});
test('b.5c actual clear during active channel cancels extraction and preserves every reward',()=>{
  const {s,c}=fixture();let store=enabled(s,c);apply(store,c,{kind:'start'});
  for(let i=0;i<1500;i++){
    const before=open(store,c),action=command(before.save,c),direct=plain(before.save,action,c);
    if(snap(direct.save,c).phase==='floor-cleared'){
      const channel=reloadedCommit(store,c,{kind:'begin-extraction'});store=channel.store;
      const prior=channel.r.journal;assert.equal(snap(prior.save,c).extractionStartedTick,snap(prior.save,c).arena.tick);
      const expected=plain(prior.save,action,c),r=reloadedCommit(store,c,action);store=r.store;
      const out=r.r.journal,t=snap(out.save,c);
      assert.deepEqual(out.save,expected.save);assert.deepEqual(r.r.receipts,expected.receipts);
      assert.equal(t.phase,'floor-cleared');assert.equal(t.extractionStartedTick,null);assert.equal(t.runNumber,1);
      assert.equal(out.retreat,undefined);assert.equal(out.death,null);assert.equal(r.r.receipts.filter(x=>x.kind==='retreat').length,0);
      assert.equal(out.save.survival.frontier,1);assert.equal(out.save.profile.highestCleared,1);
      const entries=out.rewards.pending.entries,ordinary=entries.filter(e=>e.fact.kind==='kill'),first=entries.filter(e=>e.fact.kind==='first-clear');
      assert.equal(ordinary.length,generateTowerFloor(t.runSeed,1).total);assert.equal(first.length,1);
      assert.deepEqual(ordinary.map(e=>e.fact.receiptId).sort(),out.save.ledger.activeKillIds.slice().sort());
      for(const entry of prior.rewards.pending.entries)assert.deepEqual(entries.find(e=>e.fact.receiptId===entry.fact.receiptId),entry);
      assert.deepEqual(out.rewards.pending.scope,prior.rewards.pending.scope);assert.deepEqual(out.retention,prior.retention);
      assert.equal(out.save.ledger.retiredKills,prior.save.ledger.retiredKills);assert.deepEqual(assets(out.save),assets(s));
      const bytes=store.read();assert.throws(()=>apply(store,c,{kind:'advance'}),/ordinary pending rewards require pickup/);assert.equal(store.read(),bytes);
      console.log('b.5c clear cancellation coverage',JSON.stringify({ordinary:ordinary.length,firstClear:first.length,channelStarted:snap(prior.save,c).extractionStartedTick,input:!!action.command,retired:out.save.ledger.retiredKills}));
      return;
    }
    apply(store,c,action);
  }
  throw Error('no actual clear during channel');
});
test('b.5c one continuously enabled journal retains earned milestone across clear retreat death restart and repeated clear',()=>{
  const {s,c}=fixture(false,1);let store=enabled(s,c);
  const kills=new Set(),firsts=new Set();
  function step(action,reload=false){
    const before=open(store,c),direct=plain(before.save,action,c);
    const x=reload?reloadedCommit(store,c,action):{store,r:apply(store,c,action)};store=x.store;
    const r=x.r,j=r.journal;assert.deepEqual(j.save,direct.save);assert.deepEqual(r.receipts,direct.receipts);
    for(const receipt of r.receipts){
      if(receipt.kind==='kill'){assert.ok(!kills.has(receipt.id));kills.add(receipt.id);}
      if(receipt.kind==='first-clear'){assert.ok(!firsts.has(receipt.id));firsts.add(receipt.id);}
    }
    assert.equal(j.save.ledger.retiredKills+j.save.ledger.activeKillIds.length,kills.size);
    assert.deepEqual(j.save.ledger.firstClearIds.slice().sort(),[...firsts].sort());
    assert.deepEqual(assets(j.save),assets(s));assert.equal(j.retention.legacyThroughFloor,0);
    return j;
  }
  function clearLive(){
    step({kind:'start'},true);
    for(let i=0;i<1500;i++){
      const j=open(store,c);
      if(snap(j.save,c).phase==='floor-cleared')return j;
      assert.equal(snap(j.save,c).phase,'fighting');step(command(j.save,c));
    }throw Error('actual clear timeout');
  }
  const first=clearLive();assert.equal(firsts.size,1);
  const earned=first.rewards.pending.entries.find(e=>e.fact.kind==='first-clear');assert.ok(earned);
  const retired=step({kind:'retreat'},true);
  assert.deepEqual(retired.retention.entries,[earned]);assert.deepEqual(retired.retreat.expiredKillIds,first.save.ledger.activeKillIds);
  assert.deepEqual(retired.save.survival,first.save.survival);assert.equal(retired.save.profile.highestCleared,1);
  const archive=retired.retention;
  step({kind:'start'},true);
  let dead;
  for(let i=0;i<1500;i++){
    const j=step({kind:'step'});
    assert.deepEqual(j.retention,archive);
    if(j.death){dead=j;break;}
  }
  assert.ok(dead);assert.equal(snap(dead.save,c).phase,'defeated');assert.equal(dead.save.profile.deathCount,1);
  assert.deepEqual(dead.save.survival,{cycle:2,frontier:0});assert.equal(dead.save.profile.highestCleared,1);
  const restarted=step({kind:'restart',seed:42},true);assert.deepEqual(restarted.retention,archive);
  assert.equal(snap(restarted.save,c).floor,1);assert.equal(snap(restarted.save,c).runNumber,3);
  const repeated=clearLive();assert.equal(firsts.size,1);assert.deepEqual(repeated.retention,archive);
  assert.deepEqual(repeated.save.survival,{cycle:2,frontier:1});
  assert.equal(repeated.rewards.pending.entries.filter(e=>e.fact.kind==='first-clear').length,0);
  const again=step({kind:'retreat'},true);
  assert.deepEqual(again.retention,archive);assert.equal(again.save.profile.deathCount,1);
  assert.deepEqual(again.save.survival,repeated.save.survival);assert.deepEqual(again.save.ledger.activeKillIds,[]);
  assert.equal(again.save.ledger.retiredKills,kills.size);assert.deepEqual(again.rewards.pending.entries,[]);
  assert.deepEqual(open(reOpen(store.read(),c),c),again);
  console.log('b.5c continuous lifecycle coverage',JSON.stringify({kills:kills.size,firstClears:firsts.size,retained:archive.entries.length,deaths:again.save.profile.deathCount,run:snap(again.save,c).runNumber}));
});


// b.5d: fault injection is confined to in-memory CAS adapters. All
// rewards and receipts originate from real profile/journal transitions.
test('b.5d pending clear retreat handles CAS conflict, prewrite fault and lost acknowledgement with exact asset conservation',()=>{
  const {s,c,bytes,j}=clearRetreatFixture(),store=reOpen(bytes,c),action={kind:'retreat'};
  const expected=plain(j.save,action,c),ordinary=j.rewards.pending.entries.filter(e=>e.fact.kind==='kill'),milestones=j.rewards.pending.entries.filter(e=>e.fact.kind==='first-clear');
  assert.ok(ordinary.length>0);assert.equal(milestones.length,1);
  let attempts=0;
  const conflict={read:()=>store.read(),compareAndSwap:(old,next)=>{attempts++;assert.equal(old,bytes);assert.notEqual(next,old);return false;}};
  assert.throws(()=>commitLifecycleProfileAction(conflict,j.save.revision,action,c),/compare-and-swap conflict/);
  assert.equal(attempts,1);assert.equal(store.read(),bytes);
  assert.throws(()=>commitLifecycleProfileAction(fault(store,false),j.save.revision,action,c),/fault/);assert.equal(store.read(),bytes);
  assert.throws(()=>commitLifecycleProfileAction(fault(store,true),j.save.revision,action,c),/fault/);
  const persisted=store.read(),reopened=reOpen(persisted,c),out=open(reopened,c);
  assert.deepEqual(out.save,expected.save);assert.deepEqual(out.last.receipts,expected.receipts);
  assert.deepEqual(out.retention.entries,milestones);assert.deepEqual(out.retreat.expiredKillIds,ordinary.map(e=>e.fact.receiptId).sort());
  assert.deepEqual(out.retreat.excludedKillIds,[]);assert.equal(out.save.ledger.retiredKills,j.save.ledger.retiredKills+ordinary.length);
  assert.deepEqual(out.save.profile,j.save.profile);assert.deepEqual(out.save.survival,j.save.survival);assert.deepEqual(assets(out.save),assets(s));
  let retries=0;const adapter={read:()=>reopened.read(),compareAndSwap:()=>{retries++;return false;}};
  for(let i=0;i<3;i++){const ack=commitLifecycleProfileAction(adapter,j.save.revision,action,c);assert.equal(ack.status,'already-committed');assert.deepEqual(ack.journal,out);assert.deepEqual(ack.receipts,expected.receipts);}
  assert.throws(()=>commitLifecycleProfileAction(adapter,j.save.revision,{kind:'advance'},c),/stale/);
  assert.equal(retries,0);assert.equal(reopened.read(),persisted);
  console.log('b.5d retreat atomicity coverage',JSON.stringify({ordinary:ordinary.length,retained:milestones.length,conflictAttempts:attempts,retryWrites:retries}));
});
test('b.5d actual competing same-revision combat action wins CAS without loser receipts or overwrite',()=>{
  const {s,c}=fixture(),store=enabled(s,c);apply(store,c,{kind:'start'});
  let prepared;
  for(let i=0;i<500;i++){
    const j=open(store,c),action=command(j.save,c),direct=plain(j.save,action,c);
    if(direct.receipts.some(r=>r.kind==='kill')){prepared={j,action,direct};break;}
    apply(store,c,action);
  }
  assert.ok(prepared);const {j,action}=prepared,bytes=store.read(),winner={kind:'step',movement:{x:1,y:0}};
  assert.notDeepEqual(winner,action);
  const expected=plain(j.save,winner,c);
  let attempts=0,winning;
  const racing={read:()=>store.read(),compareAndSwap:(old,next)=>{
    attempts++;assert.equal(old,bytes);assert.notEqual(next,old);
    winning=commitLifecycleProfileAction(store,j.save.revision,winner,c);
    assert.equal(winning.status,'committed');return store.compareAndSwap(old,next);
  }};
  assert.throws(()=>commitLifecycleProfileAction(racing,j.save.revision,action,c),/compare-and-swap conflict/);
  assert.equal(attempts,1);assert.ok(winning);
  const persisted=store.read(),reopened=reOpen(persisted,c),out=open(reopened,c);
  assert.deepEqual(out,winning.journal);assert.deepEqual(out.save,expected.save);assert.deepEqual(winning.receipts,expected.receipts);
  assert.deepEqual(assets(out.save),assets(s));
  const adapter={read:()=>reopened.read(),compareAndSwap:()=>{throw Error('unexpected retry write');}};
  assert.throws(()=>commitLifecycleProfileAction(adapter,j.save.revision,action,c),/stale/);
  const ack=commitLifecycleProfileAction(adapter,j.save.revision,winner,c);assert.equal(ack.status,'already-committed');
  assert.deepEqual(ack.journal,out);assert.deepEqual(ack.receipts,winning.receipts);assert.equal(reopened.read(),persisted);
  console.log('b.5d concurrent CAS coverage',JSON.stringify({attempts,winningReceipts:winning.receipts.length,losingCandidateReceipts:prepared.direct.receipts.length,revision:out.save.revision}));
});
test('b.5d malformed active and retained rewards are rejected before any store write',()=>{
  const {c,bytes,j}=clearRetreatFixture(),store=reOpen(bytes,c),active=JSON.parse(bytes);
  const attacks=[
    x=>x.rewards.pending.entries.pop(),
    x=>x.rewards.pending.entries.push(copy(x.rewards.pending.entries[0])),
    x=>x.rewards.pending.scope.runSeed=(x.rewards.pending.scope.runSeed+1)>>>0,
    x=>x.rewards.pending.entries.find(e=>e.fact.kind==='kill').additional.find(r=>r.kind==='resource'&&r.resource==='gold').amount++,
    x=>x.rewards.pending.entries.find(e=>e.fact.kind==='kill').fact.preCycle++,
    x=>x.rewards.pending.entries.find(e=>e.fact.kind==='first-clear').additional.find(r=>r.kind==='resource'&&r.resource==='gold').amount++,
    x=>x.last.revision--,
    x=>x.rewards.revision--
  ];
  let writes=0;
  function rejected(raw,action){
    const bad=JSON.stringify(raw),adapter={read:()=>bad,compareAndSwap:()=>{writes++;return false;}};
    assert.throws(()=>readLifecycleJournal(bad,c));
    assert.throws(()=>commitLifecycleProfileAction(adapter,raw.save.revision,action,c));
  }
  for(const alter of attacks){const bad=copy(active);alter(bad);rejected(bad,{kind:'retreat'});}
  assert.equal(store.read(),bytes);assert.deepEqual(open(store,c),j);
  apply(store,c,{kind:'retreat'});const retired=store.read(),archive=JSON.parse(retired);
  const archiveAttacks=[
    x=>x.retention.entries.pop(),
    x=>x.retention.entries.push(copy(x.retention.entries[0])),
    x=>x.retention.entries[0].additional.find(r=>r.kind==='resource'&&r.resource==='gold').amount++,
    x=>x.retention.entries[0].fact.preCycle=x.save.survival.cycle+1,
    x=>x.retreat.expiredKillIds.pop(),
    x=>x.retreat.retiredBefore++
  ];
  for(const alter of archiveAttacks){const bad=copy(archive);alter(bad);rejected(bad,{kind:'start'});}
  assert.equal(writes,0);assert.equal(store.read(),retired);assert.deepEqual(open(store,c),readLifecycleJournal(retired,c));
  console.log('b.5d corruption rejection coverage',JSON.stringify({active:attacks.length,archived:archiveAttacks.length,writes}));
});
