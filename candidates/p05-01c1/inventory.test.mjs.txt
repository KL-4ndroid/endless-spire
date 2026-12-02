import test from 'node:test';
import assert from 'node:assert/strict';
import { EquipmentCatalog, EquipmentInventory } from '../src/equipment.ts';
import { starterGems } from '../src/gems.ts';
import { inventoryFromLegacy, validateInventory, planInventoryPlacement, exportInventory, restoreInventory } from '../src/inventory.ts';

const catalog=new EquipmentCatalog([{id:'wand',kind:'weapon',minLevel:1},{id:'crown',kind:'helmet',minLevel:20}],[]);
const definitions=starterGems();
const gem=id=>({id,definitionId:'storm-bolt',level:1,xp:0,quality:0});
const item=(id,baseId='wand',gemId)=>({id,baseId,itemLevel:20,rarity:'normal',affixes:[],graph:{itemId:id,sockets:gemId?[{id:'s1',color:'blue',gemId}]:[],links:[]}});
const ctx=(bagCapacity=1,stashCapacity=2)=>({catalog,definitions,level:1,bagCapacity,stashCapacity});
const legacy={items:[item('equipped','wand','g1'),item('bag')],bag:['bag'],equipped:{weapon:'equipped'}};
const initial=(c=ctx())=>inventoryFromLegacy(legacy,[gem('g1')],c);
test('legacy projection preserves all existing assets and detached snapshots',()=>{
  const s=initial();assert.deepEqual(s.equipment,legacy);assert.deepEqual(s.gems,[gem('g1')]);assert.deepEqual(s.stash,[]);
  s.equipment.bag.push('changed');assert.deepEqual(legacy.bag,['bag']);
});
test('free bag space then overflow preserves ordered IDs and ownership',()=>{
  const c=ctx(2,2),s=initial(c),r=planInventoryPlacement(s,[item('a'),item('b'),item('c')],[],c);
  assert.deepEqual(r.bagIds,['a']);assert.deepEqual(r.stashIds,['b','c']);assert.deepEqual(r.state.equipment.bag,['bag','a']);assert.deepEqual(r.state.stash.map(i=>i.id),['b','c']);
  assert.equal(new Set([...r.state.equipment.items,...r.state.stash].map(i=>i.id)).size,5);assert.deepEqual(s,initial(c));
});
test('zero bag capacity routes every incoming item to persistent candidate stash',()=>{
  const c=ctx(0,2),s=inventoryFromLegacy({items:[],bag:[],equipped:{}},[],c),r=planInventoryPlacement(s,[item('a'),item('b')],[],c);
  assert.deepEqual(r.bagIds,[]);assert.deepEqual(r.stashIds,['a','b']);assert.deepEqual(r.state.equipment.items,[]);
});
test('stash capacity rejects whole placement without mutating existing state or inputs',()=>{
  const c=ctx(2,1),s=initial(c),incoming=[item('a'),item('b'),item('c')],before=JSON.stringify([s,incoming]);
  assert.throws(()=>planInventoryPlacement(s,incoming,[],c),/capacity/);assert.equal(JSON.stringify([s,incoming]),before);
});
test('duplicate and unassigned item references are rejected in every partition',()=>{
  const c=ctx(),s=initial(c);
  assert.throws(()=>validateInventory({...s,stash:[item('bag')]},c),/duplicate/);
  assert.throws(()=>validateInventory({...s,stash:[item('a'),item('a')]},c),/duplicate/);
  assert.throws(()=>validateInventory({...s,equipment:{...s.equipment,bag:[]}},c),/unassigned/);
  assert.throws(()=>planInventoryPlacement(s,[item('equipped')],[],c),/duplicate/);
});
test('socket gem ownership is global across equipment, bag and stash',()=>{
  const c=ctx(),s=initial(c);
  assert.throws(()=>planInventoryPlacement(s,[item('a','wand','g1')],[],c),/duplicate gem/);
  assert.throws(()=>planInventoryPlacement(s,[item('a','wand','missing')],[],c));
  assert.throws(()=>planInventoryPlacement(s,[],[gem('g1')],c));
  const r=planInventoryPlacement(s,[item('a','wand','g2')],[gem('g2')],c);
  assert.deepEqual(r.state.gems.map(g=>g.id),['g1','g2']);assert.equal(r.state.stash[0].graph.sockets[0].gemId,'g2');
});
test('stored higher-level items are legal but do not affect equipped Build',()=>{
  const c=ctx(),s=initial(c),r=planInventoryPlacement(s,[item('high','crown'),item('stash-wand','wand','g2')],[gem('g2')],c);
  const before=new EquipmentInventory(catalog,definitions,s.gems,1,1).compile(s.equipment);
  const after=new EquipmentInventory(catalog,definitions,r.state.gems,1,1).compile(r.state.equipment);
  assert.deepEqual(after,before);assert.deepEqual(r.state.stash.map(i=>i.id),['high','stash-wand']);
});
test('canonical roundtrip retains every overflow item and gem without schema reset',()=>{
  const c=ctx(),r=planInventoryPlacement(initial(c),[item('a','wand','g2')],[gem('g2')],c);
  const bytes=exportInventory(r.state,c);assert.deepEqual(restoreInventory(bytes,c),r.state);assert.equal(exportInventory(restoreInventory(bytes,c),c),bytes);
  assert.throws(()=>restoreInventory(bytes,ctx(1,0)),/capacity/);
});
test('malformed envelope, wrong version, capacity and unknown base fail closed',()=>{
  const c=ctx(),s=initial(c);
  for(const raw of [{...s,schemaVersion:2},{...s,extra:true},{...s,stash:null},{...s,equipment:{...s.equipment,extra:true}}])assert.throws(()=>validateInventory(raw,c));
  assert.throws(()=>validateInventory(s,ctx(-1,2)));assert.throws(()=>planInventoryPlacement(s,[item('a','unknown')],[],c));
});
test('candidate replay is deterministic, returned data detached, no implicit equip',()=>{
  const c=ctx(),s=initial(c),incoming=[item('a')],a=planInventoryPlacement(s,incoming,[],c),b=planInventoryPlacement(s,incoming,[],c);
  assert.deepEqual(a,b);assert.deepEqual(a.state.equipment.equipped,s.equipment.equipped);
  a.state.stash[0].id='changed';assert.equal(b.state.stash[0].id,'a');assert.equal(incoming[0].id,'a');
});
