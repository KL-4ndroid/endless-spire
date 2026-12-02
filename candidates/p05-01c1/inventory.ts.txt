import { canonical, check, object, parseCheckpoint, safeInt } from './checkpoint.ts';
import { EquipmentInventory, type EquipmentCatalog, type EquipmentState, type Item } from './equipment.ts';
import type { Gem, GemDefinition } from './gems.ts';

/** Detached ownership candidate only. Not a claim, save, or combat transaction. */
export const INVENTORY_SCHEMA_VERSION=1;
export const MAX_OWNED_ITEMS=10009;
export const MAX_OWNED_GEMS=10000;
export const MAX_INVENTORY_CHARS=72_000_000;
export type InventoryState=Readonly<{schemaVersion:typeof INVENTORY_SCHEMA_VERSION;equipment:EquipmentState;stash:readonly Item[];gems:readonly Gem[]}>;
export type InventoryContext=Readonly<{catalog:EquipmentCatalog;definitions:readonly GemDefinition[];level:number;bagCapacity:number;stashCapacity:number}>;
export type PlacementCandidate=Readonly<{state:InventoryState;bagIds:readonly string[];stashIds:readonly string[]}>;
const detach=<T>(v:T):T=>JSON.parse(canonical(v)) as T;
function exact(v:unknown,keys:string):asserts v is Record<string,unknown>{
  check(object(v)&&Object.keys(v).sort().join(',')===keys,'inventory fields');
}
export function validateInventory(raw:unknown,c:InventoryContext):InventoryState{
  check(safeInt(c.level,1,1000)&&safeInt(c.bagCapacity,0,10000)&&safeInt(c.stashCapacity,0,10000),'inventory context');
  exact(raw,'equipment,gems,schemaVersion,stash');
  check(raw.schemaVersion===INVENTORY_SCHEMA_VERSION,'inventory version');
  exact(raw.equipment,'bag,equipped,items');
  check(Array.isArray(raw.equipment.items)&&Array.isArray(raw.equipment.bag)&&object(raw.equipment.equipped)&&Array.isArray(raw.stash)&&Array.isArray(raw.gems),'inventory shape');
  check(raw.stash.length<=c.stashCapacity&&raw.equipment.items.length+raw.stash.length<=MAX_OWNED_ITEMS&&raw.gems.length<=MAX_OWNED_GEMS,'ownership capacity');
  const p=raw as unknown as InventoryState;
  const active=new EquipmentInventory(c.catalog,c.definitions,p.gems,c.level,c.bagCapacity).validate(p.equipment);
  const stored=new EquipmentInventory(c.catalog,c.definitions,p.gems,c.level,c.stashCapacity).validate({items:p.stash,bag:p.stash.map(i=>i.id),equipped:{}});
  const ids=new Set<string>(),socketed=new Set<string>();
  for(const i of [...active.items,...stored.items]){
    check(!ids.has(i.id),'duplicate item across partitions');ids.add(i.id);
    for(const s of i.graph.sockets)if(s.gemId!==undefined){check(!socketed.has(s.gemId),'duplicate gem across partitions');socketed.add(s.gemId);}
  }
  return detach({schemaVersion:INVENTORY_SCHEMA_VERSION,equipment:active,stash:stored.items,gems:p.gems});
}
/** Lossless projection of already validated legacy assets. Does not migrate a journal. */
export function inventoryFromLegacy(equipment:EquipmentState,gems:readonly Gem[],c:InventoryContext):InventoryState{
  return validateInventory({schemaVersion:INVENTORY_SCHEMA_VERSION,equipment,stash:[],gems},c);
}
export function exportInventory(state:InventoryState,c:InventoryContext):string{
  const text=canonical(validateInventory(state,c));check(text.length<=MAX_INVENTORY_CHARS,'inventory size');return text;
}
export function restoreInventory(text:string,c:InventoryContext):InventoryState{
  return validateInventory(parseCheckpoint(text,MAX_INVENTORY_CHARS),c);
}
/** Only plans placement of detached inputs. The caller must prove entitlement in a later atomic claim transaction. */
export function planInventoryPlacement(current:InventoryState,items:readonly Item[],gems:readonly Gem[],c:InventoryContext):PlacementCandidate{
  const clean=validateInventory(current,c);
  check(Array.isArray(items)&&Array.isArray(gems),'placement shape');
  check(clean.equipment.items.length+clean.stash.length+items.length<=MAX_OWNED_ITEMS&&clean.gems.length+gems.length<=MAX_OWNED_GEMS,'ownership capacity');
  const room=c.bagCapacity-clean.equipment.bag.length;
  const bagItems=items.slice(0,room),stashItems=items.slice(room);
  check(clean.stash.length+stashItems.length<=c.stashCapacity,'stash capacity');
  const bagIds=bagItems.map(i=>i.id),stashIds=stashItems.map(i=>i.id);
  const state=validateInventory({schemaVersion:INVENTORY_SCHEMA_VERSION,equipment:{items:[...clean.equipment.items,...bagItems],bag:[...clean.equipment.bag,...bagIds],equipped:clean.equipment.equipped},stash:[...clean.stash,...stashItems],gems:[...clean.gems,...gems]},c);
  return {state,bagIds,stashIds};
}
