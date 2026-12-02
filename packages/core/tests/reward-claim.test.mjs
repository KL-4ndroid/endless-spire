import test from 'node:test';
import assert from 'node:assert/strict';
import {createProfile,profileTowerSnapshot} from '../src/profile.ts';
import {createStarterTalentTree} from '../src/talent-content.ts';
import {starterEquipmentCatalog} from '../src/equipment.ts';
import {expandedGems} from '../src/gems.ts';
import {EXPERIENCE_RULE_VERSION} from '../src/experience.ts';
import {createProfileJournal,MemoryLifecycleJournalStore,activateLifecycleJournal,readLifecycleJournal,commitLifecycleProfileAction} from '../src/profile-transaction.ts';
import {planRewardClaim,MAX_CLAIM_RECEIPTS} from '../src/reward-claim.ts';
import {canonical} from '../src/checkpoint.ts';
let cached;
function fixture(){
  if(cached)return cached;
  const definitions=expandedGems().map(d=>d.kind==='active'?{...d,minLevel:1,baseDamage:10000,manaCost:0,cooldownTicks:1,...(d.summon?{summon:{...d.summon,count:16,life:1e6,attackTicks:1}}:{})}:d);
  const c={version:'reward-combat-fixture-v1',tree:createStarterTalentTree(),catalog:starterEquipmentCatalog(),definitions,experienceRules:EXPERIENCE_RULE_VERSION,bagCapacity:0,base:{maxLife:1e6,maxMana:1e6,maxShield:0,armor:0,lifeRegen:0,manaRegen:0,moveSpeed:100,critChance:0,critMultiplier:1.5}};
  const assets={equipment:{items:[{id:'w',baseId:'storm-wand',itemLevel:1,rarity:'normal',affixes:[],graph:{itemId:'w',sockets:[{id:'s0',color:'white',gemId:'g0'}],links:[]}}],bag:[],equipped:{weapon:'w'}},gems:[{id:'g0',definitionId:'piercing-shot',level:1,xp:0,quality:0}],resources:{gold:7}};
  const s=createProfile('p1',42,assets,c),store=new MemoryLifecycleJournalStore(createProfileJournal(s,c),c);
  activateLifecycleJournal(store,0,c);
  const apply=a=>commitLifecycleProfileAction(store,readLifecycleJournal(store.read(),c).save.revision,a,c);
  apply({kind:'start'});
  for(let i=0;i<1500;i++){
    const j=readLifecycleJournal(store.read(),c),t=profileTowerSnapshot(j.save,c);
    if(t.phase==='floor-cleared'){
      const bytes=store.read(),entries=j.rewards.pending.entries,ids=entries.map(e=>e.fact.receiptId),first=entries.find(e=>e.fact.kind==='first-clear'),kill=entries.find(e=>e.fact.kind==='kill');
      assert.ok(first&&kill);assert.equal(entries.length,21);
      apply({kind:'retreat'});
      cached={c,j,bytes,ids,entries,first,kill,retired:store.read(),after:readLifecycleJournal(store.read(),c)};return cached;
    }
    const a=t.arena,e=a.enemies.find(x=>x.life>0);
    apply(e?{kind:'step',command:{skillId:'g0',aim:{x:e.x===a.player.x&&e.y===a.player.y?e.x+1:e.x,y:e.y}}}:{kind:'step'});
  }throw Error('clear timeout');
}
const plan=(f,ids,cap=100)=>planRewardClaim(f.bytes,f.j.save.revision,ids,f.c,cap);
const id=e=>e.fact.receiptId;
const altered=(f,change)=>{const x=JSON.parse(f.bytes);change(x);return canonical(x);};
test('real enabled clear claims every equipment gem and resource exactly once in one candidate',()=>{
  const f=fixture(),r=plan(f,f.ids),p=f.j.save.profile,items=f.entries.flatMap(e=>e.equipment.map(x=>x.item)),gems=f.entries.flatMap(e=>e.additional.filter(a=>a.kind==='gem').map(a=>a.gem));
  assert.ok(items.length>0);assert.ok(gems.length>0);
  assert.deepEqual(r.placement.state.equipment,p.equipment);assert.deepEqual(r.placement.state.stash,items);
  assert.deepEqual(r.placement.state.gems,[...p.gems,...gems]);assert.deepEqual(r.placement.bagIds,[]);
  const expected={...p.resources};for(const e of f.entries)for(const a of e.additional)if(a.kind==='resource')expected[a.resource]=(expected[a.resource]??0)+a.amount;
  assert.deepEqual(r.resources,expected);assert.equal(r.claims.length,21);assert.equal(new Set(r.claims.map(x=>x.claimId)).size,21);
  assert.deepEqual(r.remainingActiveReceiptIds,[]);assert.deepEqual(r.remainingArchivedReceiptIds,[]);assert.equal(r.sourceRevision,f.j.save.revision);
  assert.equal(canonical(readLifecycleJournal(f.bytes,f.c)),canonical(f.j));assert.equal(Object.hasOwn(r,'save'),false);
});
test('selecting one receipt consumes its entire bundle only in candidate coverage',()=>{
  const f=fixture(),r=plan(f,[id(f.first)]),a=f.first.additional;
  assert.deepEqual(r.claims[0].rewardIds,a.map(x=>x.id));assert.equal(r.claims[0].claimId,'claim-v1/'+id(f.first));assert.equal(r.resources.gold,17);
  assert.deepEqual(r.remainingActiveReceiptIds,f.ids.filter(x=>x!==id(f.first)));assert.equal(r.claims[0].source,'active');
});
test('duplicate unknown empty oversized and non-string selections reject',()=>{
  const f=fixture(),k=id(f.kill);
  for(const ids of [[],[k,k],['fake'],[k,'fake'],[null],Array(MAX_CLAIM_RECEIPTS+1).fill(k),[k+'/resource/gold']])assert.throws(()=>plan(f,ids));
});
test('stale or invalid revision rejects without modifying source',()=>{
  const f=fixture();for(const n of [f.j.save.revision-1,f.j.save.revision+1,NaN,-1])assert.throws(()=>planRewardClaim(f.bytes,n,f.ids,f.c,100),/revision/);
  assert.equal(canonical(readLifecycleJournal(f.bytes,f.c)),canonical(f.j));
});
test('full bag routes actual drops to stash and insufficient stash rejects entire batch',()=>{
  const f=fixture(),r=plan(f,f.ids);assert.ok(r.placement.stashIds.length>0);assert.deepEqual(r.placement.stashIds,r.placement.state.stash.map(i=>i.id));
  assert.throws(()=>plan(f,f.ids,0),/capacity/);assert.deepEqual(plan(f,f.ids),r);
});
test('resource integer overflow rejects whole bundle; exact maximum is valid',()=>{
  const f=fixture(),limit=Number.MAX_SAFE_INTEGER;
  const over=altered(f,x=>{x.save.profile.resources.gold=limit;});
  assert.throws(()=>planRewardClaim(over,f.j.save.revision,[id(f.first)],f.c,100),/overflow/);
  const edge=altered(f,x=>{x.save.profile.resources.gold=limit-10;});
  assert.equal(planRewardClaim(edge,f.j.save.revision,[id(f.first)],f.c,100).resources.gold,limit);
});
test('resource namespace capacity rejects a new key but permits an existing key at 128 keys',()=>{
  const f=fixture(),entry=f.first;
  assert.equal(entry.additional.find(a=>a.kind==='resource'&&a.resource==='gold')?.amount,10);
  const keys=n=>Object.fromEntries(Array.from({length:n},(_,i)=>['r'+i,0]));
  const full=altered(f,x=>{x.save.profile.resources=keys(128);});
  assert.equal(Object.keys(readLifecycleJournal(full,f.c).save.profile.resources).length,128);
  assert.throws(()=>planRewardClaim(full,f.j.save.revision,[id(entry)],f.c,100),/claim resource capacity/);
  const existing=altered(f,x=>{x.save.profile.resources={gold:7,...keys(127)};});
  const r=planRewardClaim(existing,f.j.save.revision,[id(entry)],f.c,100);
  assert.equal(Object.keys(r.resources).length,128);assert.equal(r.resources.gold,17);
  assert.deepEqual(r.resources,{gold:17,...keys(127)});
  const spare=altered(f,x=>{x.save.profile.resources=keys(127);});
  const added=planRewardClaim(spare,f.j.save.revision,[id(entry)],f.c,100);
  assert.equal(Object.keys(added.resources).length,128);assert.equal(added.resources.gold,10);
  assert.deepEqual(added.resources,{gold:10,...keys(127)});
});
test('tampered pending amount or missing bundle fails authoritative validation',()=>{
  const f=fixture();
  for(const change of [x=>{x.rewards.pending.entries[0].additional[0].amount=99999;},x=>{x.rewards.pending.entries.pop();}]){
    assert.throws(()=>planRewardClaim(altered(f,change),f.j.save.revision,[id(f.kill)],f.c,100));
  }
});
test('actual retreat preserves archived milestone claim identity and rejects expired ordinary rewards',()=>{
  const f=fixture(),r=planRewardClaim(f.retired,f.after.save.revision,[id(f.first)],f.c,100),active=plan(f,[id(f.first)]);
  assert.equal(r.claims[0].source,'archived');assert.equal(r.claims[0].claimId,active.claims[0].claimId);assert.deepEqual(r.resources,active.resources);
  assert.deepEqual(r.remainingArchivedReceiptIds,[]);assert.throws(()=>planRewardClaim(f.retired,f.after.save.revision,[id(f.kill)],f.c,100),/claimable/);
});
test('input order does not reroll or duplicate awards; candidates never mutate journal or one another',()=>{
  const f=fixture(),a=plan(f,f.ids),b=plan(f,[...f.ids].reverse());
  assert.deepEqual(a,b);a.resources.gold=0;a.placement.state.stash[0].id='changed';assert.notEqual(b.resources.gold,0);assert.notEqual(b.placement.state.stash[0].id,'changed');
  assert.deepEqual(plan(f,f.ids),b);assert.equal(canonical(readLifecycleJournal(f.bytes,f.c)),canonical(f.j));
});
