import test from 'node:test';
import assert from 'node:assert/strict';
import {PENDING_REWARD_SCHEMA_VERSION,PENDING_REWARD_RULES,MAX_PENDING_RECEIPTS,MAX_PENDING_CHARS,emptyPendingRewards,appendPendingRewards,validatePendingRewards,exportPendingRewards,restorePendingRewards} from '../src/pending-rewards.ts';
import {generateTowerFloor,encounterSeed} from '../src/tower.ts';
import {starterEquipmentCatalog} from '../src/equipment.ts';
import {planEquipmentDrops} from '../src/loot.ts';
import {instantiateEquipmentDropsWithLegendary} from '../src/equipment-drop.ts';
import {planAdditionalRewards} from '../src/additional-rewards.ts';
const catalog=starterEquipmentCatalog();
const scope=(floor=10,serial=0,runNumber=1,runSeed=42,profileId='p1')=>({profileId,runNumber,runSeed,floor,encounterSerial:serial});
const survival={cycle:1,frontier:9};
function facts(sc,level=4,s=survival,includeClear=false){
  const {profileId,runNumber,runSeed,floor,encounterSerial}=sc,encounter=encounterSeed(runSeed,encounterSerial),replay=encounterSerial>0;
  const common={runNumber,runSeed,floor,replay,encounterSerial,encounterSeed:encounter,preLevel:level,preCycle:s.cycle,preFrontier:s.frontier};
  const f=generateTowerFloor(encounter,floor).plan.waves.flatMap(w=>w.enemies).map((e,i)=>({...common,kind:'kill',receiptId:profileId+'/'+runNumber+'/'+floor+(replay?'/replay-'+encounterSerial:'')+'/kill/enemy:'+e.id,enemyId:e.id,sourceId:i%2?'minion:wisp':'player'}));
  if(includeClear)f.push({...common,kind:'first-clear',receiptId:profileId+'/first-clear/'+floor});
  return f;
}
const context=(sc,f,extra={})=>({scope:sc,allowedReceiptIds:f.map(x=>x.receiptId),maxPreLevel:1000,cycle:1,maxPreFrontier:20,ownedItemIds:['starter'],ownedGemIds:['g0'],...extra});
const append=(p,c,f,level=4,s=survival)=>appendPendingRewards(p,c,catalog,level,s,f);
const validate=(p,c)=>validatePendingRewards(p,c,catalog);
const full=()=>{const sc=scope(),f=facts(sc,4,survival,true),c=context(sc,f),p=append(emptyPendingRewards(sc),c,f);return {sc,f,c,p};};
const copy=x=>JSON.parse(JSON.stringify(x));
test('versioned empty pending initialization never backfills historical ledger receipts',()=>{
  const sc=scope(),f=facts(sc),c=context(sc,f),p=emptyPendingRewards(sc);
  assert.equal(p.schemaVersion,PENDING_REWARD_SCHEMA_VERSION);assert.equal(p.rulesVersion,PENDING_REWARD_RULES);assert.deepEqual(p.entries,[]);
  assert.deepEqual(validate(p,c),p);assert.deepEqual(append(p,c,[]),p);assert.deepEqual(restorePendingRewards(exportPendingRewards(p,c,catalog),c,catalog),p);
});
test('complete bundles match existing exact detached planners for every eligible receipt',()=>{
  const {sc,f,c,p}=full();assert.equal(p.entries.length,f.length);
  const equipment=instantiateEquipmentDropsWithLegendary(sc.profileId,planEquipmentDrops(4,survival,f),catalog,[]);
  const additional=planAdditionalRewards(4,survival,f);
  const cmp=(a,b)=>a<b?-1:a>b?1:0;
  assert.deepEqual(p.entries.flatMap(e=>e.equipment).sort((a,b)=>cmp(a.dropId,b.dropId)),equipment);
  assert.deepEqual(p.entries.flatMap(e=>e.additional).sort((a,b)=>cmp(a.id,b.id)),additional);
  assert.deepEqual(validate(p,c),p);
});
test('first clear keeps independent complete bundle, no generated equipment, no replay entitlement',()=>{
  const {p}=full(),e=p.entries.find(e=>e.fact.kind==='first-clear');
  assert.deepEqual(e.equipment,[]);assert.equal(e.additional.find(a=>a.resource==='gold').amount,100);
  assert.equal(e.additional.find(a=>a.kind==='gem').gem.definitionId,'chain');
  const sc=scope(10,1),f=facts(sc,4,survival,true),c=context(sc,f);
  assert.throws(()=>append(emptyPendingRewards(sc),c,f),/receipt membership/);
});
test('partition/order determinism with multiple pre-tick levels and detached ownership',()=>{
  const sc=scope(),f=facts(sc),n=10,first=f.slice(0,n),next=f.slice(n).map(x=>({...x,preLevel:5})),c=context(sc,[...first,...next]);
  const initial=emptyPendingRewards(sc),a=append(initial,c,first),b=append(a,c,next,5);
  const x=append(append(initial,c,[...next].reverse(),5),c,[...first].reverse());
  assert.deepEqual(x,b);assert.deepEqual(initial.entries,[]);assert.equal(a.entries.length,n);
  assert.throws(()=>append(a,c,[next[0],first[0]],5),/mixed pre-tick/);
});
test('JSON round trip is exact, output detached, stale schema/rules fail closed',()=>{
  const {p,c}=full(),text=exportPendingRewards(p,c,catalog),restored=restorePendingRewards(text,c,catalog);
  assert.deepEqual(restored,p);assert.equal(exportPendingRewards(restored,c,catalog),text);
  restored.entries[0].additional[0].id='bad';assert.equal(exportPendingRewards(p,c,catalog),text);
  for(const x of [{...p,schemaVersion:2},{...p,rulesVersion:'unknown'},{...p,extra:true}])assert.throws(()=>validate(x,c));
  assert.throws(()=>restorePendingRewards(' '.repeat(MAX_PENDING_CHARS+1),c,catalog));
});
test('tampered generated values and omitted or extra bundle entries are rejected',()=>{
  const {p,c}=full(),itemIndex=p.entries.findIndex(e=>e.equipment.length),gemIndex=p.entries.findIndex(e=>e.additional.some(a=>a.kind==='gem'));
  assert.ok(itemIndex>=0&&gemIndex>=0);
  for(const alter of [x=>x.entries[0].additional.pop(),x=>x.entries[0].additional.push({kind:'resource',amount:1}),x=>x.entries[itemIndex].equipment[0].item.itemLevel++,x=>x.entries[gemIndex].additional.find(a=>a.kind==='gem').gem.quality++,x=>x.entries[0].additional.find(a=>a.resource==='gold').amount++,x=>x.entries.reverse()]){
    const x=copy(p);alter(x);assert.throws(()=>validate(x,c));
  }
  // Completeness across entire historical receipt bundles is intentionally NOT proved here.
  assert.equal(validate({...p,entries:p.entries.slice(1)},c).entries.length,p.entries.length-1);
});
test('mixed profile/run/floor/seed/replay and unauthorized receipt facts reject',()=>{
  const {sc,f,c,p}=full(),e=f[0];
  for(const patch of [{runNumber:2},{runSeed:99},{floor:9},{encounterSerial:1},{encounterSeed:1},{replay:true},{receiptId:e.receiptId.replace('p1/','p2/')},{enemyId:'fake'},{sourceId:'enemy:fake'},{extra:1}])
    assert.throws(()=>append(emptyPendingRewards(sc),c,[{...e,...patch}]));
  assert.throws(()=>validate(p,{...c,scope:scope(10,1)}));
  assert.throws(()=>validate(p,{...c,allowedReceiptIds:c.allowedReceiptIds.slice(1)}));
});
test('pre-reward context bounds and invalid external receipt membership fail closed',()=>{
  const {sc,f,c,p}=full();
  for(const extra of [{maxPreLevel:3},{cycle:2},{maxPreFrontier:8},{allowedReceiptIds:[...c.allowedReceiptIds,'fake']},{allowedReceiptIds:[c.allowedReceiptIds[0],c.allowedReceiptIds[0]]}])
    assert.throws(()=>validate(p,{...c,...extra}));
  assert.throws(()=>append(emptyPendingRewards(sc),c,[{...f[0],preCycle:2}],4,{cycle:2,frontier:9}));
  assert.throws(()=>append(emptyPendingRewards(sc),c,[{...f[0],preLevel:0}],0));
});
test('duplicates and collisions against owned assets fail without mutation or reroll',()=>{
  const {sc,f,c,p}=full(),bytes=JSON.stringify(p);
  const item=p.entries.flatMap(e=>e.equipment)[0].item.id,gem=p.entries.flatMap(e=>e.additional).find(a=>a.kind==='gem').gem.id;
  assert.throws(()=>validate(p,{...c,ownedItemIds:[...c.ownedItemIds,item]}),/collision/);
  assert.throws(()=>validate(p,{...c,ownedGemIds:[...c.ownedGemIds,gem]}),/collision/);
  assert.throws(()=>append(p,c,[f[0]]),/duplicate/);
  assert.throws(()=>append(emptyPendingRewards(sc),c,[f[0],f[0]]),/duplicate/);
  assert.equal(JSON.stringify(p),bytes);assert.deepEqual(c.ownedItemIds,['starter']);assert.deepEqual(c.ownedGemIds,['g0']);
});
test('all 20 floors bounded, maximum encounter holds complete 150 kills plus first clear',()=>{
  let count=0,items=0,rewards=0;
  for(let floor=1;floor<=20;floor++){
    const sc=scope(floor),f=facts(sc,4,survival,true),c=context(sc,f),p=append(emptyPendingRewards(sc),c,f);
    assert.equal(p.entries.length,f.length);assert.ok(p.entries.length<=MAX_PENDING_RECEIPTS);
    assert.ok(p.entries.every(e=>e.equipment.length<=3&&e.additional.length<=3));
    assert.deepEqual(restorePendingRewards(exportPendingRewards(p,c,catalog),c,catalog),p);
    if(floor===20)assert.equal(p.entries.length,151);
    count+=p.entries.length;items+=p.entries.flatMap(e=>e.equipment).length;rewards+=p.entries.flatMap(e=>e.additional).length;
  }
  console.log('pending reward coverage',JSON.stringify({floors:20,receipts:count,items,rewards}));
});
test('capacity and invalid scope reject, new replay and run identities stay separate',()=>{
  const {sc,f,c}=full(),initial=emptyPendingRewards(sc);
  assert.throws(()=>append(initial,c,Array.from({length:MAX_PENDING_RECEIPTS+1},()=>f[0])));
  assert.throws(()=>validate({...initial,entries:Array.from({length:MAX_PENDING_RECEIPTS+1},()=>({}))},c));
  for(const patch of [{profileId:'p/1'},{floor:21},{runNumber:0},{runSeed:-1},{encounterSerial:2**32}])assert.throws(()=>emptyPendingRewards({...sc,...patch}));
  const a=scope(10,1),b=scope(10,0,2),fa=facts(a),fb=facts(b);
  const pa=append(emptyPendingRewards(a),context(a,fa),fa),pb=append(emptyPendingRewards(b),context(b,fb),fb);
  const ids=p=>p.entries.flatMap(e=>[...e.equipment.map(x=>x.item.id),...e.additional.filter(x=>x.kind==='gem').map(x=>x.gem.id)]);
  assert.ok(ids(pa).every(id=>!ids(pb).includes(id)));
});
test('pure append uses caller authoritative membership, no profile mutation or payout API',()=>{
  const sc=scope(),f=facts(sc),c=context(sc,f),initial=emptyPendingRewards(sc),before=JSON.stringify({c,f,initial});
  const p=append(initial,c,f.slice(0,2));assert.equal(p.entries.length,2);
  assert.equal(JSON.stringify({c,f,initial}),before);
  assert.throws(()=>append(initial,{...c,allowedReceiptIds:[]},[f[0]]));
  assert.deepEqual(initial.entries,[]);
});
