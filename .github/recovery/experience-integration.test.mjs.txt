import test from 'node:test';
import assert from 'node:assert/strict';
import {createProfile,exportProfile,restoreProfile,profileTowerSnapshot,prepareProfileTransaction} from '../src/profile.ts';
import {createProfileJournal,readProfileJournal,MemoryProfileStore,commitProfileAction} from '../src/profile-transaction.ts';
import {survivalMomentum,qualifySurvivalClear} from '../src/survival.ts';
import {createStarterTalentTree} from '../src/talent-content.ts';
import {starterEquipmentCatalog} from '../src/equipment.ts';
import {expandedGems} from '../src/gems.ts';
function fixture(life=1e6,moveSpeed=100){
  const c={version:'survival-fixture-v1',tree:createStarterTalentTree(),catalog:starterEquipmentCatalog(),definitions:expandedGems().map(d=>d.kind==='active'?{...d,baseDamage:10000,manaCost:0,cooldownTicks:1}:d),bagCapacity:4,base:{maxLife:life,maxMana:1e6,maxShield:0,armor:0,lifeRegen:0,manaRegen:0,moveSpeed,critChance:0,critMultiplier:1.5}};
  const assets={equipment:{items:[{id:'w',baseId:'storm-wand',itemLevel:1,rarity:'normal',affixes:[],graph:{itemId:'w',sockets:[{id:'s0',color:'white',gemId:'g0'}],links:[]}}],bag:[],equipped:{weapon:'w'}},gems:[{id:'g0',definitionId:'piercing-shot',level:1,xp:0,quality:0}],resources:{gold:7}};
  return {c,s:createProfile('p1',42,assets,c)};
}
const tx=(s,a,c)=>prepareProfileTransaction(s,s.revision,a,c);
function command(s,c){const a=profileTowerSnapshot(s,c).arena,e=a.enemies.find(x=>x.life>0);return e?{kind:'step',command:{skillId:'g0',aim:{x:e.x===a.player.x&&e.y===a.player.y?e.x+1:e.x,y:e.y}}}:{kind:'step'};}
function clear(s,c){s=tx(s,{kind:'start'},c).save;const receipts=[],facts=[];for(let i=0;i<1500;i++){if(profileTowerSnapshot(s,c).phase!=='fighting'){assert.ok(['floor-cleared','completed'].includes(profileTowerSnapshot(s,c).phase));return {s,receipts,facts};}const t=tx(s,command(s,c),c);s=t.save;receipts.push(...t.receipts);facts.push(...t.settlementFacts);}throw Error('clear timeout');}
function climb(s,c,n){for(let i=1;i<=n;i++){s=clear(s,c).s;if(i<n)s=tx(s,{kind:'advance'},c).save;}return s;}
function die(s,c){s=tx(s,{kind:'start'},c).save;for(let i=0;i<500&&profileTowerSnapshot(s,c).phase==='fighting';i++)s=tx(s,{kind:'step'},c).save;assert.equal(profileTowerSnapshot(s,c).phase,'defeated');return s;}
function edit(s,fn){const x=JSON.parse(JSON.stringify(s));fn(x);return JSON.stringify(x);}
import {encounterSeed,MAX_REPLAY_SERIAL,TowerRun,EXTRACTION_TICKS} from '../src/tower.ts';
import {compileBuild} from '../src/build.ts';
const snap=(s,c)=>profileTowerSnapshot(s,c);
const back=(s,c,floor)=>tx(s,{kind:'backtrack',floor},c).save;
function build(s,c){const p=s.profile;return compileBuild({...c,talents:p.talents,budget:{level:p.level,earned:p.earnedTalentPoints},equipment:p.equipment,gems:p.gems});}

import {EXPERIENCE_RULE_VERSION,baseStatsAtLevel,evaluateKillExperience,xpToNextLevel,applyExperience} from '../src/experience.ts';
function enabled(life=1e6,moveSpeed=100){
  const {s,c}=fixture(life,moveSpeed),rules={...c,experienceRules:EXPERIENCE_RULE_VERSION};
  return {legacy:s,legacyContent:c,c:rules,s:restoreProfile(exportProfile(s,c),rules)};
}
const growth=p=>({level:p.level,xp:p.xp,earnedTalentPoints:p.earnedTalentPoints});
function until(s,c,predicate){
  for(let i=0;i<1000;i++){
    const action=command(s,c),t=tx(s,action,c);
    const expected=evaluateKillExperience(s.profile,s.survival,t.settlementFacts).growth;
    assert.deepEqual(growth(t.save.profile),expected);
    if(predicate(s,t))return {s,action,t};
    s=t.save;
    if(snap(s,c).phase!=='fighting')break;
  }throw Error('reward fixture not reached');
}
function checkedClear(s,c){
  let a=tx(s,{kind:'start'},c).save,requested=0,ids=[];
  for(let i=0;i<1500;i++){
    if(snap(a,c).phase!=='fighting'){assert.ok(['floor-cleared','completed'].includes(snap(a,c).phase));return {s:a,requested,ids};}
    const t=tx(a,command(a,c),c),award=evaluateKillExperience(a.profile,a.survival,t.settlementFacts);
    requested+=award.requestedXP;ids.push(...t.receipts.filter(r=>r.kind==='kill').map(r=>r.id));
    assert.deepEqual(growth(t.save.profile),award.growth);a=t.save;
  }throw Error('clear timeout');
}
test('enabled content creates v3 profile and journal, legacy compatibility remains explicit',()=>{
  const {s,c,legacy,legacyContent}=enabled();
  assert.equal(s.schemaVersion,3);assert.equal(s.experienceVersion,EXPERIENCE_RULE_VERSION);assert.equal(s.encounterGrowth,null);
  assert.deepEqual(s,createProfile(s.profileId,42,{equipment:s.profile.equipment,gems:s.profile.gems,resources:s.profile.resources},c));
  assert.deepEqual(s.profile,legacy.profile);assert.equal(legacy.schemaVersion,2);
  assert.equal(JSON.parse(createProfileJournal(s,c)).schemaVersion,3);
  assert.equal(JSON.parse(createProfileJournal(legacy,legacyContent)).schemaVersion,2);
  assert.throws(()=>restoreProfile(exportProfile(s,c),legacyContent),/experience content/);
});
test('real first-floor kills pay 200 XP across one level with no extra first-clear XP',()=>{
  const {s,c}=enabled(),r=checkedClear(s,c);assert.equal(r.ids.length,20);assert.equal(new Set(r.ids).size,20);
  assert.equal(r.requested,200);assert.deepEqual(growth(r.s.profile),{level:2,xp:100,earnedTalentPoints:1});
  assert.equal(r.s.profile.highestCleared,1);assert.equal(r.s.ledger.firstClearIds.length,1);
  assert.deepEqual(r.s.profile.resources,s.profile.resources);assert.equal(r.s.encounterGrowth.level,1);
});
test('actual in-combat level-up preserves frozen build, no instant refill, reload and next tick deterministic',()=>{
  const {s,c}=enabled(),a=tx(s,{kind:'start'},c).save;
  const p=until(a,c,(before,t)=>t.save.profile.level>before.profile.level);
  assert.equal(snap(p.t.save,c).phase,'fighting');assert.deepEqual(p.t.save.encounterGrowth,{level:1,earnedTalentPoints:0,baseMode:'scaled'});
  const direct=TowerRun.restoreCheckpoint(p.s.run,build(s,c));direct.step(p.action.command,p.action.movement);
  assert.deepEqual(snap(p.t.save,c),direct.snapshot());
  const restored=restoreProfile(exportProfile(p.t.save,c),c,'scan'),act=command(restored,c);
  assert.deepEqual(tx(p.t.save,act,c),prepareProfileTransaction(restored,restored.revision,act,c,'scan'));
  assert.throws(()=>tx(restored,{kind:'talent-change',allocate:['strength-1'],refund:[]},c),/preparation/);
});
test('next encounter uses new level base stats and permits earned point allocation',()=>{
  const {s,c}=enabled(),r=checkedClear(s,c).s;
  let a=tx(r,{kind:'advance'},c).save;assert.equal(a.encounterGrowth,null);
  a=tx(a,{kind:'talent-change',allocate:['strength-1'],refund:[]},c).save;
  assert.deepEqual(a.profile.talents.allocated,['strength-1']);
  const b=tx(a,{kind:'start'},c).save,p=a.profile;
  const direct=new TowerRun(42); // compare compiled resource maxima rather than using a different floor
  const compiled=compileBuild({...c,base:baseStatsAtLevel(c.base,p.level),talents:p.talents,budget:{level:p.level,earned:p.earnedTalentPoints},equipment:p.equipment,gems:p.gems});
  const exact=TowerRun.restoreCheckpoint(b.run,compiled);
  assert.deepEqual(snap(b,c),exact.snapshot());assert.equal(b.encounterGrowth.level,2);assert.equal(b.encounterGrowth.earnedTalentPoints,1);
  assert.ok(snap(b,c).arena.life>snap(tx(s,{kind:'start'},c).save,c).arena.life);
});
test('real kill CAS failure and lost level-up acknowledgement never duplicate XP',()=>{
  const {s,c}=enabled(),p=until(tx(s,{kind:'start'},c).save,c,(before,t)=>t.save.profile.level>before.profile.level),store=new MemoryProfileStore(createProfileJournal(p.s,c),c),old=store.read();
  const fault=after=>({read:()=>store.read(),compareAndSwap:(a,b)=>{if(after)assert.ok(store.compareAndSwap(a,b));throw Error('fault');}});
  assert.throws(()=>commitProfileAction(fault(false),p.s.revision,p.action,c),/fault/);assert.equal(store.read(),old);
  assert.throws(()=>commitProfileAction(fault(true),p.s.revision,p.action,c),/fault/);
  const bytes=store.read(),reopened=new MemoryProfileStore(bytes,c),ack=commitProfileAction(reopened,p.s.revision,p.action,c);
  assert.equal(ack.status,'already-committed');assert.deepEqual(ack.save,p.t.save);assert.deepEqual(ack.receipts,p.t.receipts);assert.equal(reopened.read(),bytes);
  assert.throws(()=>commitProfileAction(reopened,p.s.revision,{kind:'retreat'},c),/stale/);
});
test('death after earned XP retains growth and restart uses next fresh build',()=>{
  const {s,c}=enabled(1),a=checkedClear(s,c).s,p=growth(a.profile),b=die(tx(a,{kind:'advance'},c).save,c);
  assert.deepEqual(growth(b.profile),p);assert.equal(b.profile.deathCount,1);assert.deepEqual(b.survival,{cycle:2,frontier:0});
  const r=tx(restoreProfile(exportProfile(b,c),c),{kind:'restart',seed:42},c).save;
  assert.deepEqual(growth(r.profile),p);assert.equal(r.encounterGrowth,null);assert.equal(snap(r,c).floor,1);
  assert.equal(tx(r,{kind:'start'},c).save.encounterGrowth.level,p.level);
});
test('replay and safe retreat preserve earned growth and pay only new kills',()=>{
  const {s,c}=enabled(),a=checkedClear(s,c),b=checkedClear(back(a.s,c,1),c);
  assert.equal(b.ids.length,20);assert.ok(b.ids.every(id=>id.includes('/replay-1/')));assert.ok(b.requested>0);
  assert.deepEqual(growth(b.s.profile),applyExperience(growth(a.s.profile),b.requested).growth);
  assert.equal(b.s.survival.frontier,1);assert.equal(b.s.ledger.firstClearIds.length,1);
  const r=tx(b.s,{kind:'retreat'},c).save;assert.deepEqual(growth(r.profile),growth(b.s.profile));assert.equal(r.encounterGrowth,null);
  const d=checkedClear(r,c);assert.ok(d.ids.every(id=>id.startsWith('p1/2/1/')));assert.equal(d.s.ledger.firstClearIds.length,1);
});
test('v2 active migration preserves old build and receipts without retroactive payout',()=>{
  const {legacy,legacyContent,c}=enabled();let a=tx(legacy,{kind:'start'},legacyContent).save;
  for(let i=0;i<500&&!a.ledger.activeKillIds.length;i++)a=tx(a,command(a,legacyContent),legacyContent).save;
  assert.ok(a.ledger.activeKillIds.length);const old=exportProfile(a,legacyContent),b=restoreProfile(old,c);
  assert.equal(b.schemaVersion,3);assert.deepEqual(b.profile,a.profile);assert.deepEqual(b.ledger,a.ledger);assert.equal(b.run,a.run);
  assert.equal(b.encounterGrowth.baseMode,'legacy');assert.deepEqual(snap(b,c),snap(a,legacyContent));
  const p=until(b,c,(_before,t)=>t.receipts.some(r=>r.kind==='kill'));assert.ok(p.t.save.profile.xp>0);assert.equal(exportProfile(a,legacyContent),old);
});
test('v2 higher-level active journal migration keeps old base and historical acknowledgement',()=>{
  const {legacy,legacyContent,c}=enabled(),p=restoreProfile(edit(legacy,x=>{x.profile.level=4;x.profile.xp=17;x.profile.earnedTalentPoints=3;}),legacyContent);
  const store=new MemoryProfileStore(createProfileJournal(p,legacyContent),legacyContent);
  const a=commitProfileAction(store,p.revision,{kind:'start'},legacyContent),old=store.read();
  const migrated=new MemoryProfileStore(old,c),ack=commitProfileAction(migrated,p.revision,{kind:'start'},c);
  assert.equal(ack.status,'already-committed');assert.deepEqual(ack.save.profile,a.save.profile);
  assert.deepEqual(ack.save.encounterGrowth,{level:4,earnedTalentPoints:3,baseMode:'legacy'});
  assert.deepEqual(snap(ack.save,c),snap(a.save,legacyContent));assert.equal(JSON.parse(migrated.read()).schemaVersion,3);
  assert.equal(store.read(),old);
});
test('invalid enabled schema, growth or frozen identity fails closed; legacy bytes not discarded',()=>{
  const {s,c,legacy,legacyContent}=enabled(),a=tx(s,{kind:'start'},c).save;
  for(const mutate of [x=>x.experienceVersion='wrong',x=>x.encounterGrowth=null,x=>x.encounterGrowth.level=2,x=>x.encounterGrowth.earnedTalentPoints=1,x=>x.profile.xp=xpToNextLevel(1),x=>x.schemaVersion=2])assert.throws(()=>restoreProfile(edit(a,mutate),c));
  assert.throws(()=>restoreProfile(edit(s,x=>x.encounterGrowth={level:1,earnedTalentPoints:0,baseMode:'scaled'}),c));
  const raw=edit(legacy,x=>x.profile.xp=999),old=restoreProfile(raw,legacyContent);
  assert.throws(()=>restoreProfile(raw,c),/growth counters/);assert.equal(old.profile.xp,999);
  assert.throws(()=>createProfile('p1',42,{equipment:s.profile.equipment,gems:s.profile.gems,resources:s.profile.resources},{...c,experienceRules:'unknown'}));
});
