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

import {EXPERIENCE_RULE_VERSION,baseStatsAtLevel,evaluateKillExperience,xpToNextLevel,applyExperience,MAX_CHARACTER_LEVEL} from '../src/experience.ts';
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

function summonFixture(weak=false,summon=false){
  const definitions=expandedGems().map(d=>d.kind==='active'?{...d,minLevel:1,baseDamage:10000,manaCost:0,cooldownTicks:1,...(d.summon?{summon:{...d.summon,count:16,life:1e6,attackTicks:1}}:{})}:d);
  const content={version:'profile-fixture-v1',tree:createStarterTalentTree(),catalog:starterEquipmentCatalog(),definitions,bagCapacity:4,base:{maxLife:weak?1:1e6,maxMana:1e6,maxShield:0,armor:0,lifeRegen:0,manaRegen:0,moveSpeed:100,critChance:0,critMultiplier:1.5}};
  const gem={id:'g0',definitionId:summon?'summon-wisp':'piercing-shot',level:1,xp:0,quality:0};
  const item={id:'w',baseId:'storm-wand',itemLevel:1,rarity:'normal',affixes:[],graph:{itemId:'w',sockets:[{id:'s0',color:'white',gemId:'g0'}],links:[]}};
  const assets={equipment:{items:[item],bag:[],equipped:{weapon:'w'}},gems:[gem],resources:{gold:7}};
  return {content,assets,save:createProfile('p1',42,assets,content)};
}

function lifetime(p){let total=p.xp;for(let n=1;n<p.level;n++){const d=n-1;total+=100+35*d+5*d*d;}return total;}
function independentXP(f){
  const base=(10+2*(f.floor-1))*(f.enemyId.includes('-boss-')?6:f.enemyId.includes('-elite-')?3:1);
  const delta=f.preLevel-(2*f.floor-1),eff=delta<=2?100:delta<=5?85:delta<=9?50:15;
  const tier=[5,10,20,35,50].filter(x=>f.preFrontier>=x).length;
  return Math.floor(base*eff*(100+5*tier)/10000);
}
function auditedClear(s,c,frontier,expectedReplay){
  let a=tx(s,{kind:'start'},c).save,paid=0,bonusKills=0,seen=0,first=0;
  for(let i=0;i<1500;i++){
    if(snap(a,c).phase!=='fighting'){assert.ok(['floor-cleared','completed'].includes(snap(a,c).phase));assert.ok(seen>0);assert.equal(lifetime(a.profile)-lifetime(s.profile),paid);assert.equal(a.profile.earnedTalentPoints-s.profile.earnedTalentPoints,a.profile.level-s.profile.level);return {s:a,paid,bonusKills,first};}
    const t=tx(a,command(a,c),c),kills=t.settlementFacts.filter(f=>f.kind==='kill');
    assert.ok(t.settlementFacts.every(f=>f.preFrontier===frontier&&f.preLevel===a.profile.level&&f.replay===expectedReplay));
    const amount=kills.reduce((sum,f)=>sum+independentXP(f),0);
    assert.equal(lifetime(t.save.profile)-lifetime(a.profile),amount);
    bonusKills+=kills.filter(f=>independentXP(f)>independentXP({...f,preFrontier:0})).length;
    first+=t.receipts.filter(r=>r.kind==='first-clear').length;paid+=amount;seen+=kills.length;a=t.save;
  }throw Error('audited clear timeout');
}
test('real 5F threshold pays pre-clear rate, replay 5F and new 6F pay actual survival bonus',()=>{
  const {s,c}=enabled();let a=s;
  for(let f=1;f<=5;f++){const r=auditedClear(a,c,f-1,false);assert.equal(r.bonusKills,0);assert.equal(r.first,1);a=r.s;if(f<5)a=tx(a,{kind:'advance'},c).save;}
  assert.equal(a.survival.frontier,5);assert.equal(survivalMomentum(a.survival).tier,1);
  const replay=auditedClear(back(a,c,5),c,5,true);assert.equal(replay.first,0);assert.ok(replay.bonusKills>0);
  const next=auditedClear(tx(replay.s,{kind:'advance'},c).save,c,5,false);assert.equal(next.first,1);assert.ok(next.bonusKills>0);assert.equal(next.s.survival.frontier,6);assert.equal(next.s.profile.highestCleared,6);
  assert.deepEqual(next.s.profile.resources,s.profile.resources);
});
test('replay extraction final tick credits real projectile XP atomically, lost ack never pays twice',()=>{const {s,c}=enabled(1e6,1000);const cleared=checkedClear(s,c).s;let a=tx(back(cleared,c,1),{kind:'start'},c).save;for(let i=0;i<20;i++)a=tx(a,{kind:'step',movement:{x:1,y:0}},c).save;for(let i=0;i<80;i++)a=tx(a,{kind:'step'},c).save;for(let i=0;i<600;i++){const before=profileTowerSnapshot(a,c);if(before.phase!=='fighting')break;const e=before.arena.enemies.filter(x=>x.life>0).sort((x,y)=>Math.hypot(x.x-before.arena.player.x,x.y-before.arena.player.y)-Math.hypot(y.x-before.arena.player.x,y.y-before.arena.player.y))[0];const action=i%3===0&&e?{kind:'step',command:{skillId:'g0',aim:{x:e.x===before.arena.player.x&&e.y===before.arena.player.y?e.x+1:e.x,y:e.y}}}:{kind:'step'};const t=tx(a,action,c),after=profileTowerSnapshot(t.save,c);if(!action.command&&after.phase==='fighting'&&t.receipts.some(r=>r.kind==='kill')&&after.arena.life===before.arena.life&&after.arena.shield===before.arena.shield){assert.ok(t.receipts.every(r=>r.kind==='kill'&&r.id.includes('/replay-1/')));const raw=JSON.parse(a.run);raw.state.extractionStartedTick=before.arena.tick-EXTRACTION_TICKS+1;const p=restoreProfile(JSON.stringify({...a,run:JSON.stringify(raw)}),c),store=new MemoryProfileStore(createProfileJournal(p,c),c);const old=store.read(),action={kind:'step'};const fault=after=>({read:()=>store.read(),compareAndSwap:(x,y)=>{if(after)assert.ok(store.compareAndSwap(x,y));throw Error('fault');}});assert.throws(()=>commitProfileAction(fault(false),p.revision,action,c),/fault/);assert.equal(store.read(),old);assert.throws(()=>commitProfileAction(fault(true),p.revision,action,c),/fault/);const bytes=store.read(),r=commitProfileAction(new MemoryProfileStore(bytes,c),p.revision,action,c);assert.equal(r.status,'already-committed');assert.equal(profileTowerSnapshot(r.save,c).phase,'preparation');assert.deepEqual(r.receipts,[...t.receipts,{kind:'retreat',id:'p1/1/retreat'}]);assert.equal(r.save.ledger.retiredKills,t.save.ledger.retiredKills+t.save.ledger.activeKillIds.length);assert.deepEqual(r.save.ledger.activeKillIds,[]);const replay=commitProfileAction(new MemoryProfileStore(store.read(),c),p.revision,{kind:'step'},c);assert.equal(replay.status,'already-committed');assert.deepEqual(replay.receipts,r.receipts);assert.equal(r.save.survival.frontier,1);assert.deepEqual(growth(r.save.profile),growth(t.save.profile));assert.ok(t.save.profile.level>p.profile.level||t.save.profile.xp>p.profile.xp);assert.equal(r.save.encounterGrowth,null);assert.deepEqual(replay.save,r.save);assert.equal(store.read(),bytes);assert.deepEqual(r.save.profile.resources,cleared.profile.resources);assert.equal(snap(r.save,c).replaySerial,0);const forged=JSON.parse(store.read());const kill=forged.last.receipts.find(x=>x.kind==='kill');kill.id=kill.id.replace('/replay-1/','/replay-0/');assert.throws(()=>readProfileJournal(JSON.stringify(forged),c));return;}a=t.save;}throw Error('no nonlethal partial kill on an idle tick');});
test('actual kills cross final character level and then credit no excess, frozen build survives reload',()=>{
  const {s,c}=enabled(),n=MAX_CHARACTER_LEVEL-1;
  const initial=restoreProfile(edit(s,x=>{x.profile.level=n;x.profile.xp=xpToNextLevel(n)-1;x.profile.earnedTalentPoints=n-1;}),c);
  const active=tx(initial,{kind:'start'},c).save,p=until(active,c,(_b,t)=>t.receipts.some(r=>r.kind==='kill'));
  assert.equal(p.t.save.profile.level,MAX_CHARACTER_LEVEL);assert.equal(p.t.save.profile.xp,0);assert.equal(p.t.save.profile.earnedTalentPoints,MAX_CHARACTER_LEVEL-1);
  assert.equal(p.t.save.encounterGrowth.level,n);assert.equal(lifetime(p.t.save.profile)-lifetime(initial.profile),1);
  const restored=restoreProfile(exportProfile(p.t.save,c),c,'scan'),q=until(restored,c,(_b,t)=>t.receipts.some(r=>r.kind==='kill'));
  assert.deepEqual(growth(q.t.save.profile),growth(p.t.save.profile));assert.equal(q.t.save.encounterGrowth.level,n);
  assert.ok(q.t.save.ledger.activeKillIds.length>p.t.save.ledger.activeKillIds.length);
});
test('v1 active journal migration retains original encounter and latest acknowledgement, no backpay',()=>{
  const {legacy,legacyContent,c}=enabled();let a=tx(legacy,{kind:'start'},legacyContent).save;
  for(let i=0;i<500&&!a.ledger.activeKillIds.length;i++)a=tx(a,command(a,legacyContent),legacyContent).save;
  assert.ok(a.ledger.activeKillIds.length);const store=new MemoryProfileStore(createProfileJournal(a,legacyContent),legacyContent),act=command(a,legacyContent),rev=a.revision;
  const prior=commitProfileAction(store,rev,act,legacyContent),raw=JSON.parse(store.read());raw.schemaVersion=1;raw.save.schemaVersion=1;raw.save.survival.frontier=0;
  const tower=JSON.parse(raw.save.run);tower.schemaVersion=1;delete tower.state.extractionStartedTick;delete tower.state.ascentCleared;delete tower.state.replay;delete tower.state.replaySerial;raw.save.run=JSON.stringify(tower);
  const old=JSON.stringify(raw),opened=new MemoryProfileStore(old,c),ack=commitProfileAction(opened,rev,act,c);
  assert.equal(ack.status,'already-committed');assert.equal(ack.save.schemaVersion,3);assert.equal(ack.save.encounterGrowth.baseMode,'legacy');assert.deepEqual(ack.save.profile,prior.save.profile);assert.deepEqual(ack.save.ledger,prior.save.ledger);assert.deepEqual(ack.receipts,prior.receipts);assert.deepEqual(snap(ack.save,c),snap(prior.save,legacyContent));
  assert.equal(ack.save.profile.xp,0);assert.equal(JSON.parse(old).schemaVersion,1);
  const next=until(ack.save,c,(_b,t)=>t.receipts.some(r=>r.kind==='kill'));assert.equal(lifetime(next.t.save.profile),next.t.settlementFacts.filter(f=>f.kind==='kill').reduce((sum,f)=>sum+independentXP(f),0));
});
test('real owned summon kills grant XP once under enabled rules',()=>{
  const {save,content}=summonFixture(false,true),c={...content,experienceRules:EXPERIENCE_RULE_VERSION};
  let a=tx(restoreProfile(exportProfile(save,content),c),{kind:'start'},c).save;
  for(let i=0;i<1000;i++){
    const action=command(a,c),t=tx(a,action,c),facts=t.settlementFacts.filter(f=>f.kind==='kill');
    assert.equal(lifetime(t.save.profile)-lifetime(a.profile),facts.reduce((sum,f)=>sum+independentXP(f),0));
    if(facts.some(f=>f.sourceId.startsWith('minion:'))){
      const store=new MemoryProfileStore(createProfileJournal(a,c),c),r=commitProfileAction(store,a.revision,action,c),bytes=store.read();
      assert.deepEqual(r.save,t.save);assert.ok(lifetime(r.save.profile)>lifetime(a.profile));assert.equal(commitProfileAction(store,a.revision,action,c).status,'already-committed');assert.equal(store.read(),bytes);return;
    }a=t.save;if(snap(a,c).phase!=='fighting')break;
  }throw Error('no owned minion kill');
});
test('overlevel actual 1F kills pay attenuated XP, not full base or a second first-clear reward',()=>{
  const {s,c}=enabled(),high=restoreProfile(edit(s,x=>{x.profile.level=20;x.profile.earnedTalentPoints=19;}),c);
  const r=auditedClear(high,c,0,false);assert.equal(r.paid,20);assert.equal(r.first,1);assert.equal(r.s.profile.xp,20);
  const replay=auditedClear(back(r.s,c,1),c,1,true);assert.equal(replay.paid,20);assert.equal(replay.first,0);assert.equal(replay.s.profile.xp,40);assert.equal(replay.s.profile.earnedTalentPoints,19);
});
