import test from 'node:test';
import assert from 'node:assert/strict';
import {EQUIPMENT_INSTANCE_VERSION,equipmentItemId,instantiateEquipmentDrops} from '../src/equipment-drop.ts';
import {EquipmentCatalog,EquipmentInventory,starterEquipmentCatalog} from '../src/equipment.ts';
import {planEquipmentDrops} from '../src/loot.ts';
import {generateTowerFloor,encounterSeed} from '../src/tower.ts';
import {starterGems,compileGemLinks} from '../src/gems.ts';
import {generateDropSocketGraph} from '../src/socket-drop.ts';
import {compileBuild} from '../src/build.ts';
import {createStarterTalentTree} from '../src/talent-content.ts';
const s={cycle:1,frontier:0};
const catalog=starterEquipmentCatalog();
function plans(floor=10,serial=0,runNumber=1,profileId='p1',runSeed=42){
  const seed=encounterSeed(runSeed,serial);
  const facts=generateTowerFloor(seed,floor).plan.waves.flatMap(w=>w.enemies).map(e=>({kind:'kill',receiptId:profileId+'/'+runNumber+'/'+floor+(serial?'/replay-'+serial:'')+'/kill/enemy:'+e.id,runNumber,runSeed,floor,replay:serial>0,encounterSerial:serial,encounterSeed:seed,preLevel:1,preCycle:1,preFrontier:0,enemyId:e.id,sourceId:'player'}));
  return planEquipmentDrops(1,s,facts);
}
const inst=(p,ids=[],profile='p1',c=catalog)=>instantiateEquipmentDrops(profile,p,c,ids);
const boss=()=>plans().find(p=>p.legendaryEligible);
const make=(rarity,affixCount,itemSeed=42)=>({...boss(),rarity,affixCount,itemSeed});
const affix=(id,side,extra={})=>({id,side,group:id,kinds:['weapon'],minItemLevel:1,weight:1,stat:'damage',operation:'increased',min:.1,max:.2,...extra});
test('instance version and deterministic detached plans preserve exact drop identity',()=>{
  assert.equal(EQUIPMENT_INSTANCE_VERSION,'equipment-instance-v2');const p=plans(),old=JSON.stringify(p),a=inst(p);
  assert.ok(a.length>=2);assert.deepEqual(a,inst(p));assert.equal(JSON.stringify(p),old);
  for(const g of a){const plan=p.find(x=>x.id===g.dropId);assert.equal(g.profileId,'p1');assert.equal(g.item.id,equipmentItemId('p1',plan));assert.equal(g.item.rarity,plan.rarity);assert.equal(g.item.itemLevel,plan.itemLevel);assert.equal(g.item.affixes.length,plan.affixCount);assert.deepEqual(g.item.graph,generateDropSocketGraph(g.item.id,catalog.base(g.item.baseId).kind,plan.itemLevel,plan.itemSeed));assert.deepEqual(compileGemLinks([],[],[g.item.graph],1),[]);}
  const snapshot=structuredClone(a);a[0].item.graph.sockets.push({id:'x',color:'red'});assert.deepEqual(inst(p),snapshot);
});
test('max scope is reversible and fits existing ID grammar without hashing',()=>{
  const profile='Z_-'.repeat(21)+'x',p=plans(20,0xffffffff,Number.MAX_SAFE_INTEGER,profile).find(x=>x.legendaryEligible),id=equipmentItemId(profile,p);
  assert.match(id,/^[A-Za-z0-9_-]{1,80}$/);assert.ok(p.id.length>80);
  const fields=id.split('-').slice(1).map(x=>parseInt(x,36));
  assert.deepEqual(fields,[Number.MAX_SAFE_INTEGER,20,0xffffffff,149,p.drawIndex]);
  assert.equal(inst([p],[],profile)[0].item.id,id);
});
test('identity differs by encounter run floor serial enemy and draw, never by RNG seed',()=>{
  const p=[...plans(10),...plans(10,1),...plans(10,2),...plans(10,0,2),...plans(20)],ids=p.map(x=>equipmentItemId('p1',x));
  assert.equal(new Set(ids).size,ids.length);const b=boss();assert.equal(equipmentItemId('p1',b),equipmentItemId('p1',{...b,itemSeed:(b.itemSeed+1)>>>0}));
});
test('profile namespace is explicit and wrong profile is rejected',()=>{
  const p=boss(),q={...p,receiptId:p.receiptId.replace('p1/','p2/'),id:p.id.replace('p1/','p2/')};
  assert.throws(()=>inst([q]));const a=inst([p])[0],b=inst([q],[],'p2')[0];
  assert.equal(a.item.id,b.item.id);assert.notEqual(a.profileId,b.profileId);assert.notEqual(a.dropId,b.dropId);
});
test('duplicate or previously occupied identities reject entire batch without mutation',()=>{
  const p=plans(),before=JSON.stringify(p),id=equipmentItemId('p1',p[0]),occupied=[id];
  assert.throws(()=>inst([p[0],p[0]]),/collision/);assert.throws(()=>inst(p,occupied),/collision/);assert.throws(()=>inst(p,['legacy','legacy']),/duplicate/);assert.deepEqual(occupied,[id]);assert.equal(JSON.stringify(p),before);
});
test('malformed scope, impossible count, rarity and floor or enemy mismatch reject',()=>{
  const p=boss(),bad=[{...p,id:'fake'},{...p,drawIndex:3},{...p,itemSeed:-1},{...p,itemLevel:1},{...p,legendaryEligible:false},{...p,rarity:'legendary'},{...p,rarity:'rare',affixCount:2},{...p,rarity:'normal',affixCount:1}];
  for(const q of bad)assert.throws(()=>inst([q]));
  for(const replacement of ['p1/01/10/kill/enemy:f10-boss-079','p1/1/10/kill/enemy:f10-normal-079','p1/1/10/kill/enemy:f10-boss-000','p1/1/10/replay-0/kill/enemy:f10-boss-079','p1/9007199254740992/10/kill/enemy:f10-boss-079']){assert.throws(()=>inst([{...p,receiptId:replacement,id:replacement+'/equipment/'+p.drawIndex}]));}
  const low=plans(1)[0];assert.ok(low);assert.throws(()=>inst([{...low,rarity:'rare',affixCount:3}]));
});
test('sorted output independent of input order or partition',()=>{
  const p=plans(),a=inst(p);assert.deepEqual(a,inst([...p].reverse()));
  assert.deepEqual(a,p.flatMap(x=>inst([x])).sort((x,y)=>x.dropId<y.dropId?-1:x.dropId>y.dropId?1:0));
});
test('all nine starter bases and legal rarity counts generate valid detached items',()=>{
  const seen=new Set();
  for(const [r,min,max] of [['normal',0,0],['magic',1,2],['rare',3,6]])for(let count=min;count<=max;count++)for(let seed=0;seed<100;seed++){
    const p=make(r,count,seed),g=inst([p])[0];seen.add(g.item.baseId);catalog.validateItem(g.item);assert.equal(g.item.affixes.length,count);
    assert.deepEqual(new EquipmentInventory(catalog,starterGems(),[],1,1).validate({items:[g.item],bag:[g.item.id],equipped:{}}).items,[g.item]);
  }
  assert.equal(seen.size,9);
});
test('eligible base pool is sorted, detached and excludes higher base requirement',()=>{
  const bases=[{id:'z',kind:'weapon',minLevel:20},{id:'b',kind:'weapon',minLevel:1},{id:'a',kind:'weapon',minLevel:1}];
  const c=new EquipmentCatalog(bases,[]),d=new EquipmentCatalog([...bases].reverse(),[]);
  assert.deepEqual(c.dropBases(19,'normal',0).map(b=>b.id),['a','b']);assert.deepEqual(c.dropBases(20,'normal',0).map(b=>b.id),['a','b','z']);
  c.dropBases(19,'normal',0)[0].id='changed';assert.equal(c.dropBases(19,'normal',0)[0].id,'a');
  const p=make('normal',0);assert.deepEqual(inst([p],[],'p1',c),inst([p],[],'p1',d));
});
test('incomplete or infeasible catalog fails closed rather than dropping a base or lowering rarity',()=>{
  const c=new EquipmentCatalog([{id:'w',kind:'weapon',minLevel:1},{id:'s',kind:'offhand',minLevel:1}],[affix('p','prefix')]);
  assert.throws(()=>inst([make('magic',1)],[],'p1',c),/infeasible/);
  const d=new EquipmentCatalog([{id:'w',kind:'weapon',minLevel:20}],[]);assert.throws(()=>inst([make('normal',0)],[],'p1',d),/no eligible/);
  const e=new EquipmentCatalog([{id:'w',kind:'weapon',minLevel:1}],[affix('p','prefix'),affix('s','suffix',{group:'p'})]);assert.throws(()=>e.dropBases(19,'magic',2),/infeasible/);
});
test('affix tier gates and independent base selection across rarity and count',()=>{
  for(let seed=0;seed<100;seed++){
    const a=inst([make('normal',0,seed)])[0],b=inst([make('rare',6,seed)])[0];assert.equal(a.item.baseId,b.item.baseId);
    const low=plans(3)[0];if(low){const g=inst([{...low,rarity:'rare',affixCount:6,itemSeed:seed}])[0];assert.ok(g.item.affixes.every(x=>x.affixId!=='power-2'));}
  }
});
test('generated modifiers actually compile on equip, not while only in bag',()=>{
  const g=inst([make('rare',6)])[0],item=g.item,b=catalog.base(item.baseId),slot=b.kind==='ring'?'ring1':b.kind;
  const inv=new EquipmentInventory(catalog,starterGems(),[],100,10),state={items:[item],bag:[item.id],equipped:{}};
  assert.deepEqual(inv.compile(state).modifiers,[]);assert.equal(inv.compile(inv.equip(state,item.id,slot)).modifiers.length,6);
  assert.deepEqual(state.bag,[item.id]);
});
