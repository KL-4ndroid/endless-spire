import test from 'node:test';
import assert from 'node:assert/strict';
import {planEquipmentDrops} from '../src/loot.ts';
import {equipmentItemId,instantiateEquipmentDrops,instantiateEquipmentDropsWithLegendary,validateGeneratedEquipmentDrop} from '../src/equipment-drop.ts';
import {EquipmentCatalog,EquipmentInventory,starterEquipmentCatalog} from '../src/equipment.ts';
import {generateTowerFloor,encounterSeed} from '../src/tower.ts';
import {legendaryDefinition,previewLegendaryDrop} from '../src/legendary.ts';
import {expandedGems,compileGemLinks} from '../src/gems.ts';
import {createStarterTalentTree} from '../src/talent-content.ts';
import {createProfile,exportProfile,restoreProfile} from '../src/profile.ts';

const catalog=starterEquipmentCatalog(),definitions=expandedGems();
const cmp=(a,b)=>a<b?-1:a>b?1:0;
const ordinary=p=>instantiateEquipmentDrops('p1',p,catalog,[]);
const generate=(p,occupied=[])=>instantiateEquipmentDropsWithLegendary('p1',p,catalog,occupied);
const kinds=['weapon','offhand','helmet','chest','gloves','boots','amulet','ring'];
const colors=['red','green','blue','purple','white'];
const baseIds=['wind-bow','storm-wand','guard-shield','iron-helm','woven-coat','grip-gloves','trail-boots','ember-charm','rune-ring'];
const groups={'power-1':'power','power-2':'power',vigor:'vigor',focus:'focus',keen:'keen',fury:'fury',renew:'renew',guard:'guard',barrier:'barrier',swift:'swift',trail:'trail',voltage:'voltage'};
const suffixes=new Set(['keen','fury','renew','swift','trail']);
function context(floor,runNumber,serial,runSeed,frontier){
  const seed=encounterSeed(runSeed,serial),s={cycle:1,frontier};
  const facts=generateTowerFloor(seed,floor).plan.waves.flatMap(w=>w.enemies).map((e,i)=>({kind:'kill',receiptId:'p1/'+runNumber+'/'+floor+(serial?'/replay-'+serial:'')+'/kill/enemy:'+e.id,runNumber,runSeed,floor,replay:serial>0,encounterSerial:serial,encounterSeed:seed,preLevel:1,preCycle:1,preFrontier:frontier,enemyId:e.id,sourceId:i%2?'minion:wisp':'player'}));
  return {floor,s,facts,p:planEquipmentDrops(1,s,facts)};
}
// All 20 floors, three fixed independent encounter contexts, mixed owner sources.
// These are generated encounter facts, not proof of actual kills or reward entitlement.
const matrix=[];
for(let floor=1;floor<=20;floor++)for(const [run,serial,seed,frontier] of [[1,0,42,0],[2,0,9137,10],[3,7,123456,20]]){
  const c=context(floor,run,serial,seed,frontier);
  matrix.push({...c,g:generate(c.p),v2:ordinary(c.p)});
}
const all=matrix.flatMap(c=>c.g);
const cap=(kind,level)=>Math.min(kind==='ring'||kind==='amulet'?0:kind==='weapon'||kind==='chest'?4:kind==='helmet'||kind==='offhand'?3:2,level>=19?4:level>=9?3:2);
function validateGraph(item){
  const g=item.graph,k=catalog.base(item.baseId).kind;
  assert.equal(g.itemId,item.id);assert.ok(g.sockets.length<=cap(k,item.itemLevel));
  assert.deepEqual(g.sockets.map(s=>s.id),g.sockets.map((_,i)=>'s'+i));
  assert.ok(g.sockets.every(s=>colors.includes(s.color)&&!Object.hasOwn(s,'gemId')));
  const edges=new Set();
  for(const [a,b] of g.links){assert.match(a,/^s[0-3]$/);assert.equal(b,'s'+(Number(a.slice(1))+1));assert.ok(g.sockets.some(s=>s.id===a)&&g.sockets.some(s=>s.id===b));assert.ok(!edges.has(a));edges.add(a);}
  assert.deepEqual(compileGemLinks([],[],[g],1),[]);
}
test('all twenty floors and sixty actual planner batches preserve scoped identities and rank quantity bounds',()=>{
  const ids=new Set(),dropIds=new Set(),ranks=new Set(),floors=new Set();
  for(const c of matrix){
    assert.equal(c.g.length,c.p.length);floors.add(c.floor);
    const by=new Map(c.p.map(p=>[p.id,p])),qty=new Map();
    for(const g of c.g){
      const p=by.get(g.dropId);assert.ok(p);assert.equal(g.profileId,'p1');assert.equal(g.item.id,equipmentItemId('p1',p));assert.equal(g.item.itemLevel,2*c.floor-1);
      assert.ok(!ids.has(g.item.id)&&!dropIds.has(g.dropId));ids.add(g.item.id);dropIds.add(g.dropId);
      qty.set(p.receiptId,(qty.get(p.receiptId)??0)+1);
    }
    for(const f of c.facts){
      const rank=f.enemyId.split('-')[1],n=qty.get(f.receiptId)??0;ranks.add(rank);
      const [min,max]=rank==='boss'?[2,3]:rank==='elite'?[1,2]:[0,1];assert.ok(n>=min&&n<=max);
    }
  }
  assert.equal(floors.size,20);assert.equal(matrix.length,60);assert.deepEqual([...ranks].sort(),['boss','elite','normal']);assert.ok(all.length>500);
  console.log('equipment acceptance coverage',JSON.stringify({batches:matrix.length,facts:matrix.reduce((n,c)=>n+c.facts.length,0),items:all.length,ranks:[...ranks],floors:floors.size}));
});
test('full matrix ordinary and special generation obeys independent rarity and affix rules',()=>{
  const bases=new Set(),rarities=new Set(),counts=new Set();
  for(const c of matrix)for(const [i,g] of c.g.entries()){
    const p=c.p.find(p=>p.id===g.dropId),item=g.item,old=c.v2[i].item;
    assert.equal(c.v2[i].dropId,g.dropId);assert.equal(old.rarity,p.rarity);assert.equal(old.affixes.length,p.affixCount);
    assert.equal(p.legendaryEligible,(c.floor===10||c.floor===20)&&p.receiptId.includes('-boss-'));
    for(const a of [old,item]){
      catalog.validateItem(a);bases.add(a.baseId);rarities.add(a.rarity);
      if(a.rarity==='legendary'){const d=legendaryDefinition(a.legendaryId);assert.equal(a.baseId,d.baseId);assert.ok(c.floor>=d.minFloor);assert.equal(a.affixes.length,0);continue;}
      counts.add(a.affixes.length);
      const [min,max]=a.rarity==='normal'?[0,0]:a.rarity==='magic'?[1,2]:[3,6];assert.ok(a.affixes.length>=min&&a.affixes.length<=max);
      if(c.floor<3)assert.notEqual(a.rarity,'rare');
      const gs=a.affixes.map(x=>groups[x.affixId]);assert.ok(gs.every(Boolean));assert.equal(new Set(gs).size,gs.length);
      const n=a.affixes.filter(x=>suffixes.has(x.affixId)).length,limit=a.rarity==='magic'?1:3;
      assert.ok(n<=limit&&a.affixes.length-n<=limit);
      if(a.itemLevel<10)assert.ok(a.affixes.every(x=>x.affixId!=='power-2'));
    }
  }
  assert.deepEqual([...bases].sort(),[...baseIds].sort());assert.ok(['normal','magic','rare'].every(r=>rarities.has(r)));
  console.log('equipment affix coverage',JSON.stringify({bases:[...bases].sort(),rarities:[...rarities].sort(),counts:[...counts].sort()}));
});
test('full matrix sockets are bounded independently by kind and level and contain no granted gems',()=>{
  const seen=new Set(),tiers=new Set(),socketColors=new Set();
  for(const c of matrix)for(const g of [...c.g,...c.v2]){
    validateGraph(g.item);seen.add(catalog.base(g.item.baseId).kind);tiers.add(g.item.itemLevel>=19?4:g.item.itemLevel>=9?3:2);
    for(const s of g.item.graph.sockets)socketColors.add(s.color);
  }
  assert.deepEqual([...seen].sort(),[...kinds].sort());assert.deepEqual([...tiers].sort(),[2,3,4]);assert.deepEqual([...socketColors].sort(),[...colors].sort());
});
test('same seed, reversed fact order and partitioned plan generation preserve complete records',()=>{
  for(const c of matrix){
    assert.deepEqual(planEquipmentDrops(1,c.s,[...c.facts].reverse()),c.p);
    assert.deepEqual(generate([...c.p].reverse()),c.g);
    const n=Math.floor(c.p.length/2);
    assert.deepEqual([...generate(c.p.slice(0,n)),...generate(c.p.slice(n))].sort((a,b)=>cmp(a.dropId,b.dropId)),c.g);
  }
});
test('special replacement never alters ordinary siblings or legacy API across matrix',()=>{
  for(const c of matrix)for(const [i,g] of c.g.entries()){
    const p=c.p.find(p=>p.id===g.dropId),old=c.v2[i];
    if(p.legendaryEligible&&p.drawIndex===0){
      const win=previewLegendaryDrop('p1',p,catalog);
      if(win){assert.equal(g.item.rarity,'legendary');assert.equal(g.item.legendaryId,win.definitionId);assert.equal(g.item.id,old.item.id);continue;}
    }
    assert.deepEqual(g,old);
  }
  // Guaranteed coverage of both winning floor pools already established by the
  // deterministic bounded searches in legendary-generation.test.mjs.
});
test('detached recomputation and occupied IDs fail closed across low mid and top floor batches',()=>{
  for(const c of matrix.filter(c=>[1,5,10,20].includes(c.floor)&&c.facts[0].runNumber===1)){
    assert.ok(c.g.length);const g=c.g[0],p=c.p.find(p=>p.id===g.dropId),copy=JSON.stringify(c.p);
    assert.deepEqual(validateGeneratedEquipmentDrop('p1',p,catalog,JSON.parse(JSON.stringify(g))),g);
    assert.throws(()=>generate(c.p,[g.item.id]),/collision/);assert.throws(()=>generate([...c.p,p]),/collision/);
    const forged=structuredClone(g);forged.item.graph.itemId='wrong';assert.throws(()=>validateGeneratedEquipmentDrop('p1',p,catalog,forged));
    assert.throws(()=>generate([{...p,itemLevel:p.itemLevel+1}]));
    assert.equal(JSON.stringify(c.p),copy);
  }
  const p=matrix.find(c=>c.floor===20).p[0],bad=new EquipmentCatalog([{id:'only',kind:'weapon',minLevel:100}],[]);
  assert.throws(()=>instantiateEquipmentDrops('p1',[p],bad,[]));
});
test('generated assets fit legitimate inventory slots, conserve items, and reject wrong slot and malformed graph',()=>{
  const items=baseIds.map(id=>all.find(g=>g.item.baseId===id&&g.item.rarity!=='legendary').item);
  const inv=new EquipmentInventory(catalog,definitions,[],20,items.length);
  const initial={items,bag:items.map(i=>i.id),equipped:{}};
  let state=inv.validate(initial);
  for(const item of items){
    const kind=catalog.base(item.baseId).kind,slot=kind==='ring'?'ring1':kind;
    state=inv.equip(state,item.id,slot);assert.equal(state.equipped[slot],item.id);
    state=inv.unequip(state,slot);assert.ok(state.bag.includes(item.id));assert.deepEqual(state.items,initial.items);
    const badSlot=kind==='weapon'?'helmet':'weapon';assert.throws(()=>inv.equip(state,item.id,badSlot));
  }
  const item=items.find(i=>i.graph.sockets.length>0);assert.ok(item);
  const bad=structuredClone(initial);bad.items.find(i=>i.id===item.id).graph.links.push(['missing',item.graph.sockets[0].id]);
  assert.throws(()=>inv.validate(bad));assert.deepEqual(inv.validate(JSON.parse(JSON.stringify(initial))),initial);
});
test('generated ordinary assets survive profile round trip without payout, new gems or resource mutation',()=>{
  const items=baseIds.map(id=>all.find(g=>g.item.baseId===id&&g.item.rarity!=='legendary').item);
  const starter={id:'starter',baseId:'storm-wand',itemLevel:1,rarity:'normal',affixes:[],graph:{itemId:'starter',sockets:[{id:'s0',color:'white',gemId:'g0'}],links:[]}};
  const assets={equipment:{items:[starter,...items],bag:items.map(i=>i.id),equipped:{weapon:'starter'}},gems:[{id:'g0',definitionId:'piercing-shot',level:1,xp:0,quality:0}],resources:{gold:7}};
  const content={version:'equipment-acceptance-fixture-v1',tree:createStarterTalentTree(),catalog,definitions,base:{maxLife:100,maxMana:100,maxShield:0,armor:0,lifeRegen:0,manaRegen:0,moveSpeed:100,critChance:0,critMultiplier:1.5},bagCapacity:20};
  const profile=createProfile('p1',42,assets,content),saved=exportProfile(profile,content),restored=restoreProfile(saved,content);
  assert.deepEqual(restored,profile);assert.equal(exportProfile(restored,content),saved);
  assert.deepEqual(restored.profile.equipment,profile.profile.equipment);assert.deepEqual(restored.profile.gems,profile.profile.gems);assert.deepEqual(restored.profile.resources,profile.profile.resources);
  const bad=JSON.parse(saved);bad.profile.equipment.items[1].graph.itemId='wrong';assert.throws(()=>restoreProfile(JSON.stringify(bad),content));
});
