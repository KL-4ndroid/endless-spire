import test from 'node:test';
import assert from 'node:assert/strict';
import {EQUIPMENT_INSTANCE_VERSION,LEGENDARY_EQUIPMENT_INSTANCE_VERSION,equipmentItemId,instantiateEquipmentDrops,instantiateEquipmentDropsWithLegendary,validateGeneratedEquipmentDrop} from '../src/equipment-drop.ts';
import {EquipmentCatalog,EquipmentInventory,starterEquipmentCatalog} from '../src/equipment.ts';
import {legendaryDefinition,legendaryDefinitions,previewLegendaryDrop} from '../src/legendary.ts';
import {planEquipmentDrops} from '../src/loot.ts';
import {generateTowerFloor,encounterSeed} from '../src/tower.ts';
import {generateDropSocketGraph} from '../src/socket-drop.ts';
import {expandedGems,compileGemLinks} from '../src/gems.ts';
import {createStarterTalentTree} from '../src/talent-content.ts';
import {createProfile,exportProfile,restoreProfile,prepareProfileTransaction} from '../src/profile.ts';
const catalog=starterEquipmentCatalog(),definitions=expandedGems(),tree=createStarterTalentTree();
const base={maxLife:100,maxMana:100,maxShield:0,armor:0,lifeRegen:0,manaRegen:0,moveSpeed:100,critChance:0,critMultiplier:1.5};
const survival={cycle:1,frontier:0};
function plans(floor,runNumber=1,serial=0,profileId='p1',runSeed=42,rank='boss'){
  const seed=encounterSeed(runSeed,serial),enemies=generateTowerFloor(seed,floor).plan.waves.flatMap(w=>w.enemies);
  const e=enemies.find(e=>e.id.includes('-'+rank+'-'));assert.ok(e);
  const receiptId=profileId+'/'+runNumber+'/'+floor+(serial?'/replay-'+serial:'')+'/kill/enemy:'+e.id;
  return planEquipmentDrops(1,survival,[{kind:'kill',receiptId,runNumber,runSeed,floor,replay:serial>0,encounterSerial:serial,encounterSeed:seed,preLevel:1,preCycle:1,preFrontier:0,enemyId:e.id,sourceId:'player'}]);
}
const old=(p,ids=[],profile='p1',c=catalog)=>instantiateEquipmentDrops(profile,p,c,ids);
const inst=(p,ids=[],profile='p1',c=catalog)=>instantiateEquipmentDropsWithLegendary(profile,p,c,ids);
const preview=p=>previewLegendaryDrop('p1',p,catalog);
// Search bounded deterministic actual planner outputs, not hand-edited special rolls.
function samples(floor){
  const wins=new Map();let lose;
  for(let run=1;run<=2000&&(wins.size<(floor===10?2:4)||!lose);run++){
    const batch=plans(floor,run),p=batch[0],v=preview(p);
    if(v&&!wins.has(v.definitionId))wins.set(v.definitionId,{p,v,batch});
    if(!v&&!lose)lose={p,batch};
  }
  assert.equal(wins.size,floor===10?2:4);assert.ok(lose);return {wins,lose};
}
const ten=samples(10),twenty=samples(20),all=[...ten.wins.values(),...twenty.wins.values()];
test('explicit detached legendary policy preserves legacy API and nonwinning ordinary results',()=>{
  assert.equal(EQUIPMENT_INSTANCE_VERSION,'equipment-instance-v2');assert.equal(LEGENDARY_EQUIPMENT_INSTANCE_VERSION,'equipment-instance-legendary-v1');
  for(const {p,batch} of [ten.lose,twenty.lose]){assert.equal(preview(p),null);assert.deepEqual(inst(batch),old(batch));}
  for(const {p,batch} of all){const ordinary=old(batch);assert.notEqual(ordinary[0].item.rarity,'legendary');assert.deepEqual(old(batch),ordinary);assert.equal(inst(batch).length,batch.length);}
});
test('all four definitions instantiate from actual planner output with fixed base level ID and no random affix',()=>{
  for(const {p,v} of all){
    const [g]=inst([p]),d=legendaryDefinition(v.definitionId);
    assert.deepEqual(g,{profileId:'p1',dropId:p.id,item:{id:v.itemId,baseId:d.baseId,itemLevel:p.itemLevel,rarity:'legendary',legendaryId:d.id,affixes:[],graph:generateDropSocketGraph(v.itemId,d.kind,p.itemLevel,p.itemSeed)}});
    catalog.validateItem(g.item);assert.deepEqual(compileGemLinks([],[],[g.item.graph],1),[]);
    assert.ok(g.item.graph.sockets.every(s=>s.gemId===undefined));if(d.kind==='ring'||d.kind==='amulet')assert.deepEqual(g.item.graph.sockets,[]);
    assert.deepEqual(validateGeneratedEquipmentDrop('p1',p,catalog,JSON.parse(JSON.stringify(g))),g);
  }
  assert.deepEqual([...ten.wins.keys()].sort(),['rotbreath','splitfeather']);assert.deepEqual([...twenty.wins.keys()].sort(),['rotbreath','soul-ember','splitfeather','thunder-end']);
});
test('winning first draw replaces only that draw; all siblings stay exactly v2',()=>{
  for(const {batch,p} of all){const original=old(batch),g=inst(batch);assert.equal(g.length,original.length);assert.equal(g.filter(x=>x.item.rarity==='legendary').length,1);assert.equal(g[0].dropId,p.id);assert.equal(g[0].item.id,original[0].item.id);assert.deepEqual(g.slice(1),original.slice(1));assert.deepEqual(inst([...batch].reverse()),g);}
});
test('ordinary and elite scope, nonzero boss draw and ineligible floors never generate legendary',()=>{
  for(let floor=1;floor<=20;floor++){
    const p=plans(floor,1,0,'p1',42,'normal');assert.deepEqual(inst(p),old(p));
    if(floor%5===0&&floor%10!==0){const q=plans(floor,1,0,'p1',42,'elite');assert.deepEqual(inst(q),old(q));}
  }
  for(const {batch} of all)assert.deepEqual(inst(batch.slice(1)),old(batch.slice(1)));
});
test('malformed plan and occupied or duplicate IDs reject whole detached batch',()=>{
  const {p,batch}=all[0],id=equipmentItemId('p1',p),before=JSON.stringify(batch);
  for(const q of [{...p,legendaryEligible:false},{...p,itemLevel:1},{...p,rarity:'legendary',affixCount:0},{...p,id:'fake'},{...p,itemSeed:-1}])assert.throws(()=>inst([q]));
  assert.throws(()=>inst(batch,[id]),/collision/);assert.throws(()=>inst([...batch,p]),/collision/);assert.throws(()=>inst(batch,[], 'other'));
  assert.throws(()=>inst(batch,['occupied','occupied']),/duplicate/);assert.equal(JSON.stringify(batch),before);
});
test('generated record validation rejects forged outcome provenance effect and graph',()=>{
  const {p}=all[0],g=inst([p])[0],mutate=f=>{const q=structuredClone(g);f(q);return q;};
  for(const q of [mutate(q=>q.profileId='other'),mutate(q=>q.dropId='fake'),mutate(q=>q.item.id='fake'),mutate(q=>q.item.legendaryId='thunder-end'),mutate(q=>q.item.effect={kind:'fake'}),mutate(q=>q.item.affixes.push({affixId:'fake',value:1})),mutate(q=>q.item.graph.sockets.push({id:'fake',color:'white'})),{...g,extra:1},null,{},old([p])[0]])assert.throws(()=>validateGeneratedEquipmentDrop('p1',p,catalog,q));
  const q=twenty.lose.p;assert.deepEqual(validateGeneratedEquipmentDrop('p1',q,catalog,old([q])[0]),old([q])[0]);assert.throws(()=>validateGeneratedEquipmentDrop('p1',q,catalog,g));
});
test('fixed content fails closed for missing base or wrong two-handed legendary bow',()=>{
  const {p}=all[0],bases=legendaryDefinitions().map(d=>({id:d.baseId,kind:d.kind,minLevel:1,...(d.id==='splitfeather'?{twoHanded:true}:{})}));
  for(const c of [new EquipmentCatalog(bases.slice(1),[]),new EquipmentCatalog(bases.map(b=>b.id==='wind-bow'?{...b,twoHanded:false}:b),[]),new EquipmentCatalog(bases.map(b=>b.id==='rune-ring'?{...b,kind:'helmet'}:b),[])])assert.throws(()=>inst([p],[],'p1',c));
});
test('detached generation has stable scoped IDs across replay restart and profile, and independent copies',()=>{
  const {p}=all[0],seed=p.itemSeed;
  // Scope test keeps the winning item seed fixed to isolate identity, not historical entitlement.
  const results=[[1,0,'p1'],[1,1,'p1'],[2,0,'p1'],[1,0,'p2']].map(([run,serial,profile])=>{
    const q={...plans(10,run,serial,profile)[0],itemSeed:seed};return inst([q],[],profile)[0];
  });
  assert.ok(results.every(g=>g.item.rarity==='legendary'));assert.equal(new Set(results.map(g=>g.profileId+'/'+g.item.id)).size,4);assert.equal(new Set(results.map(g=>g.dropId)).size,4);
  const g=inst([p])[0],copy=structuredClone(g);g.item.affixes.push({affixId:'fake',value:1});g.item.graph.sockets.push({id:'fake',color:'white'});assert.deepEqual(inst([p])[0],copy);
});
test('generated legendary items enter existing inventory validation without granting gems or stacking weapon slots',()=>{
  const items=[...twenty.wins.values()].map(({p})=>inst([p])[0].item),by=Object.fromEntries(items.map(i=>[i.legendaryId,i]));
  const inv=new EquipmentInventory(catalog,definitions,[],1,8),state={items,bag:items.map(i=>i.id),equipped:{}};
  let s=inv.equip(state,by['splitfeather'].id,'weapon');s=inv.equip(s,by.rotbreath.id,'ring1');s=inv.equip(s,by['soul-ember'].id,'amulet');
  assert.equal(s.equipped.weapon,by.splitfeather.id);const swapped=inv.equip(s,by['thunder-end'].id,'weapon');
  assert.equal(swapped.equipped.weapon,by['thunder-end'].id);assert.ok(swapped.bag.includes(by.splitfeather.id));assert.throws(()=>inv.validate({...swapped,equipped:{...swapped.equipped,offhand:by.splitfeather.id},bag:[]}));
  assert.deepEqual(inv.validate(JSON.parse(JSON.stringify(swapped))),swapped);assert.deepEqual(state.bag,items.map(i=>i.id));
});
test('existing profile serialization retains generated legendary assets without enabling settlement',()=>{
  const items=[...twenty.wins.values()].map(({p})=>inst([p])[0].item);
  const w={id:'starter',baseId:'storm-wand',itemLevel:1,rarity:'normal',affixes:[],graph:{itemId:'starter',sockets:[{id:'s0',color:'white',gemId:'g0'}],links:[]}};
  const assets={equipment:{items:[w,...items],bag:items.map(i=>i.id),equipped:{weapon:'starter'}},gems:[{id:'g0',definitionId:'piercing-shot',level:1,xp:0,quality:0}],resources:{gold:7}};
  const c={version:'legendary-assets-fixture-v1',tree,catalog,definitions,base,bagCapacity:8},s=createProfile('p1',42,assets,c),text=exportProfile(s,c);
  const restored=restoreProfile(text,c);assert.deepEqual(restored,s);assert.equal(exportProfile(restored,c),text);
  const started=prepareProfileTransaction(s,s.revision,{kind:'start'},c);assert.deepEqual(started.save.profile.equipment,s.profile.equipment);assert.deepEqual(started.save.profile.gems,s.profile.gems);assert.deepEqual(started.save.profile.resources,s.profile.resources);assert.deepEqual(started.receipts,[]);
  assert.deepEqual(restoreProfile(exportProfile(started.save,c),c,'scan'),started.save);
  const bad=JSON.parse(text);bad.profile.equipment.items[1].legendaryId='fake';assert.throws(()=>restoreProfile(JSON.stringify(bad),c));
});
