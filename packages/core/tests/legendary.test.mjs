import test from 'node:test';
import assert from 'node:assert/strict';
import {LEGENDARY_POLICY_VERSION,legendaryDefinitions,legendaryDefinition,validateLegendaryContent,eligibleLegendaryDefinitions,previewLegendaryDrop,validateLegendaryPreview} from '../src/legendary.ts';
import {EquipmentCatalog,starterEquipmentCatalog} from '../src/equipment.ts';
import {equipmentItemId,instantiateEquipmentDrops} from '../src/equipment-drop.ts';
import {planEquipmentDrops} from '../src/loot.ts';
import {generateTowerFloor,encounterSeed} from '../src/tower.ts';
const catalog=starterEquipmentCatalog();
function plans(floor,serial=0,runNumber=1,profileId='p1',runSeed=42){
  const seed=encounterSeed(runSeed,serial);
  const facts=generateTowerFloor(seed,floor).plan.waves.flatMap(w=>w.enemies).map(e=>({kind:'kill',receiptId:profileId+'/'+runNumber+'/'+floor+(serial?'/replay-'+serial:'')+'/kill/enemy:'+e.id,runNumber,runSeed,floor,replay:serial>0,encounterSerial:serial,encounterSeed:seed,preLevel:1,preCycle:1,preFrontier:0,enemyId:e.id,sourceId:'player'}));
  return planEquipmentDrops(1,{cycle:1,frontier:0},facts);
}
const boss=(floor=10,serial=0,run=1,profile='p1')=>plans(floor,serial,run,profile).find(p=>p.legendaryEligible&&p.drawIndex===0);
const preview=(p,c=catalog,profile='p1')=>previewLegendaryDrop(profile,p,c);
function winning(floor=10){const b=boss(floor);for(let seed=0;seed<10000;seed++){const p={...b,itemSeed:seed},v=preview(p);if(v)return {p,v};}assert.fail('no fixed seed preview');}
test('trusted definition table fixed IDs, effects, base mapping and detached copies',()=>{
  assert.equal(LEGENDARY_POLICY_VERSION,'legendary-preview-v1');const defs=legendaryDefinitions();
  assert.deepEqual(defs.map(d=>d.id),['rotbreath','soul-ember','splitfeather','thunder-end']);
  assert.deepEqual(defs.map(d=>d.effect.kind),['poison-spread','summon-expiry-burst','attack-volley','chain-finale']);
  assert.equal(new Set(defs.map(d=>d.baseId)).size,4);validateLegendaryContent(catalog);
  defs[0].effect.maxTargets=999;defs[0].baseId='fake';assert.equal(legendaryDefinition('rotbreath').effect.maxTargets,6);assert.equal(legendaryDefinition('rotbreath').baseId,'rune-ring');
  for(const id of ['fake','__proto__','constructor'])assert.throws(()=>legendaryDefinition(id));
});
test('only actual 10F and 20F boss first draw has special pool and floor gates',()=>{
  for(let floor=1;floor<=20;floor++)for(const p of plans(floor)){
    const defs=eligibleLegendaryDefinitions('p1',p,catalog);
    if(p.legendaryEligible&&p.drawIndex===0)assert.deepEqual(defs.map(d=>d.id),floor===10?['rotbreath','splitfeather']:['rotbreath','soul-ember','splitfeather','thunder-end']);
    else assert.deepEqual(defs,[]);
  }
});
test('normal and elite enemies never qualify even with winning seed or forged flag',()=>{
  const {p}=winning(),normal=plans(10).find(x=>!x.legendaryEligible),elite=plans(5).find(x=>x.receiptId.includes('-elite-'));
  assert.ok(normal&&elite);
  for(const q of [normal,elite]){assert.equal(preview({...q,itemSeed:p.itemSeed}),null);assert.throws(()=>preview({...q,legendaryEligible:true,itemSeed:p.itemSeed}));}
});
test('malformed plan or receipt and wrong profile reject before eligibility',()=>{
  const b=boss(),p=plans(1)[0];
  for(const q of [{...b,id:'fake'},{...b,itemLevel:39},{...b,drawIndex:3},{...b,itemSeed:-1},{...b,legendaryEligible:false},{...p,id:'fake'}])assert.throws(()=>preview(q));
  assert.throws(()=>preview(b,catalog,'other'));
});
test('missing, wrong-kind and high-level legendary bases reject without shrinking pool',()=>{
  const defs=legendaryDefinitions(),bases=defs.map(d=>({id:d.baseId,kind:d.kind,minLevel:1}));
  for(const bad of [bases.slice(1),bases.map((b,i)=>i?b:{...b,kind:'helmet'}),bases.map((b,i)=>i?b:{...b,minLevel:40})]){
    const c=new EquipmentCatalog(bad,[]);assert.throws(()=>validateLegendaryContent(c));assert.throws(()=>preview(boss(),c));
  }
});
test('fixed seed preview distributions and eligible uniform selection',()=>{
  const n=8000;
  for(const floor of [10,20]){
    const b=boss(floor),counts=new Map();let wins=0;
    for(let seed=0;seed<n;seed++){const q=preview({...b,itemSeed:seed});if(q){wins++;counts.set(q.definitionId,(counts.get(q.definitionId)??0)+1);}}
    const chance=floor===10?.02:.04;assert.ok(Math.abs(wins/n-chance)<.009);assert.equal(counts.size,floor===10?2:4);
    for(const c of counts.values())assert.ok(Math.abs(c/wins-1/counts.size)<.13);
  }
});
test('preview deterministic, ordinary rarity and affix count do not affect special chance',()=>{
  const {p,v}=winning(20),before=JSON.stringify(p);
  assert.deepEqual(preview(p),v);assert.deepEqual(preview({...p,rarity:'normal',affixCount:0}),v);assert.deepEqual(preview({...p,rarity:'rare',affixCount:6}),v);
  assert.equal(JSON.stringify(p),before);assert.equal(v.itemId,equipmentItemId('p1',p));assert.equal(v.dropId,p.id);
});
test('replay, restart and profile scope preserve distinct provenance without extra draws',()=>{
  const {p}=winning(),all=[boss(10,0,1),boss(10,1,1),boss(10,0,2),boss(10,0,1,'p2')];
  const results=all.map((q,i)=>preview({...q,itemSeed:p.itemSeed},catalog,i===3?'p2':'p1'));
  assert.ok(results.every(Boolean));assert.equal(new Set(results.map(v=>v.dropId)).size,4);assert.equal(new Set(results.map(v=>v.profileId+'/'+v.itemId)).size,4);
  for(const q of plans(10).filter(x=>x.legendaryEligible&&x.drawIndex!==0))assert.equal(preview({...q,itemSeed:p.itemSeed}),null);
});
test('preview validator rejects injected effects, alternate identity and unearned result',()=>{
  const {p,v}=winning();assert.deepEqual(validateLegendaryPreview('p1',p,catalog,v),v);
  for(const q of [{...v,effect:{kind:'arbitrary'}},{...v,definitionId:'soul-ember'},{...v,baseId:'storm-wand'},{...v,itemId:'fake'},{...v,version:'other'},{...v,dropId:'fake'},null,[],{}])assert.throws(()=>validateLegendaryPreview('p1',p,catalog,q));
  const ordinary=plans(1)[0];assert.equal(validateLegendaryPreview('p1',ordinary,catalog,null),null);assert.throws(()=>validateLegendaryPreview('p1',ordinary,catalog,v));
});
test('dry-run preview does not enable legendary rarity, grant, alter normal generation or plan quantity',()=>{
  const {p}=winning(),ordinary=instantiateEquipmentDrops('p1',[p],catalog,[]),before=JSON.stringify(ordinary);
  assert.ok(preview(p));assert.equal(JSON.stringify(instantiateEquipmentDrops('p1',[p],catalog,[])),before);assert.equal(ordinary.length,1);
  assert.ok(['normal','magic','rare'].includes(ordinary[0].item.rarity));
  assert.throws(()=>instantiateEquipmentDrops('p1',[{...p,rarity:'legendary',affixCount:0}],catalog,[]));
  assert.throws(()=>catalog.validateItem({...ordinary[0].item,rarity:'legendary',affixes:[]}));
  assert.ok(plans(20).every(q=>['normal','magic','rare'].includes(q.rarity)));
});
