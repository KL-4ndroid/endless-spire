import { SeededRng } from './index.ts';
import { canonical, safeInt } from './checkpoint.ts';
import { generateTowerFloor, MAX_REPLAY_SERIAL, TOWER_FLOORS } from './tower.ts';
import { equipmentItemLevel, legendaryEligibility, type EquipmentDropPlan } from './loot.ts';
import { type EquipmentCatalog, type Item } from './equipment.ts';
import { generateDropSocketGraph } from './socket-drop.ts';
import { enabledLegendaryDefinition, previewLegendaryDrop } from './legendary.ts';

export const EQUIPMENT_INSTANCE_VERSION='equipment-instance-v2';
export const LEGENDARY_EQUIPMENT_INSTANCE_VERSION='equipment-instance-legendary-v1';
export type GeneratedEquipment=Readonly<{profileId:string;dropId:string;item:Item}>;
const cmp=(a:string,b:string)=>a<b?-1:a>b?1:0;
function check(ok:unknown,msg:string):asserts ok{if(!ok)throw new RangeError('Equipment drop: '+msg);}
const profilePattern=/^[A-Za-z0-9_-]{1,64}$/;
const itemPattern=/^[A-Za-z0-9_-]{1,80}$/;
const receiptPattern=/^([A-Za-z0-9_-]{1,64})\/([1-9][0-9]{0,15})\/([1-9][0-9]?)(?:\/replay-([1-9][0-9]{0,9}))?\/kill\/enemy:f([1-9][0-9]?)-(normal|elite|boss)-([0-9]{3})$/;
type Scope=Readonly<{profileId:string;runNumber:number;floor:number;serial:number;ordinal:number;drawIndex:number}>;
/** This is a pure internal transformation, not proof of historical ownership.
 * A trusted same-candidate planner supplies the plans. Reject malformed scope before instantiation. */
function scopeFor(profileId:string,p:EquipmentDropPlan):Scope{
  check(profilePattern.test(profileId)&&typeof p.receiptId==='string','profile or receipt');
  const m=receiptPattern.exec(p.receiptId);
  check(m&&m[1]===profileId,'receipt profile scope');
  const runNumber=Number(m[2]),floor=Number(m[3]),serial=m[4]===undefined?0:Number(m[4]),ordinal=Number(m[7]);
  check(safeInt(runNumber,1,Number.MAX_SAFE_INTEGER)&&safeInt(floor,1,TOWER_FLOORS)&&safeInt(serial,0,MAX_REPLAY_SERIAL)&&Number(m[5])===floor,'receipt bounds');
  const rank=m[6] as 'normal'|'elite'|'boss';
  // Current tower prototype has seed-independent enemy identity/rank composition.
  const tower=generateTowerFloor(0,floor);
  const enemy=tower.plan.waves.flatMap(w=>w.enemies)[ordinal];
  check(enemy&&enemy.id==='f'+floor+'-'+rank+'-'+m[7],'enemy scope');
  check(safeInt(p.drawIndex,0,rank==='boss'?2:rank==='elite'?1:0)&&p.id===p.receiptId+'/equipment/'+p.drawIndex,'drop identity');
  check(p.itemLevel===equipmentItemLevel(floor)&&p.legendaryEligible===legendaryEligibility(floor,rank),'item level or special eligibility');
  check(p.rarity==='normal'||p.rarity==='magic'||(p.rarity==='rare'&&floor>=3),'rarity');
  const min=p.rarity==='normal'?0:p.rarity==='magic'?1:3,max=p.rarity==='normal'?0:p.rarity==='magic'?2:6;
  check(safeInt(p.affixCount,min,max)&&safeInt(p.itemSeed,0,0xffffffff),'affix count or seed');
  return {profileId,runNumber,floor,serial,ordinal,drawIndex:p.drawIndex};
}
/** Exact reversible within a profile; global identity is (profileId,itemId).
 * Separate fixed-delimiter canonical base36 fields; no truncation or hash identity.
 * All old item IDs remain legal. Callers MUST check committed/pending IDs before insertion. */
export function equipmentItemId(profileId:string,p:EquipmentDropPlan):string{
  const s=scopeFor(profileId,p);
  const id='loot1-'+[s.runNumber,s.floor,s.serial,s.ordinal,s.drawIndex].map(x=>x.toString(36)).join('-');
  check(itemPattern.test(id),'item ID bounds');
  return id;
}
/** Independent private substreams. Adding socket RNG later cannot perturb base/affix rolls. */
function subSeed(seed:number,domain:number){return new SeededRng((seed^domain)>>>0).nextUint32();}
/** Generate detached non-legendary items without granting any asset.
 * Caller supplies every occupied committed/pending item ID within this profile.
 * A collision or impossible catalog fails the entire pure batch; no suffix, downgrade or reroll. */
export function instantiateEquipmentDrops(profileId:string,plans:readonly EquipmentDropPlan[],catalog:EquipmentCatalog,occupiedItemIds:readonly string[]):GeneratedEquipment[]{
  return instantiate(profileId,plans,catalog,occupiedItemIds,false);
}
/** Explicit new generation policy; only trusted same-candidate plans may reach this.
 * Winning boss draw zero replaces (never adds to) the ordinary draw. Neither API grants ownership.
 * Keep legacy v2 callers unchanged until atomic settlement explicitly adopts the new policy. */
export function instantiateEquipmentDropsWithLegendary(profileId:string,plans:readonly EquipmentDropPlan[],catalog:EquipmentCatalog,occupiedItemIds:readonly string[]):GeneratedEquipment[]{
  return instantiate(profileId,plans,catalog,occupiedItemIds,true);
}
function instantiate(profileId:string,plans:readonly EquipmentDropPlan[],catalog:EquipmentCatalog,occupiedItemIds:readonly string[],includeLegendary:boolean):GeneratedEquipment[]{
  check(typeof profileId==='string'&&profilePattern.test(profileId)&&Array.isArray(plans)&&plans.length<=453,'batch bounds');
  check(Array.isArray(occupiedItemIds)&&occupiedItemIds.length<=100000&&occupiedItemIds.every(id=>typeof id==='string'&&itemPattern.test(id)),'occupied item IDs');
  const occupied=new Set(occupiedItemIds);
  check(occupied.size===occupiedItemIds.length,'duplicate occupied item ID');
  const validated=plans.map(p=>({p,id:equipmentItemId(profileId,p)})).sort((a,b)=>cmp(a.p.id,b.p.id));
  for(const {id} of validated){check(!occupied.has(id),'item ID collision');occupied.add(id);}
  return validated.map(({p,id})=>{
    if(includeLegendary&&p.legendaryEligible&&p.drawIndex===0){
      const preview=previewLegendaryDrop(profileId,p,catalog);
      if(preview){
        const d=enabledLegendaryDefinition(preview.definitionId),base=catalog.base(d.baseId);
        const item:Item={id,baseId:d.baseId,itemLevel:p.itemLevel,rarity:'legendary',legendaryId:d.id,affixes:[],graph:generateDropSocketGraph(id,base.kind,p.itemLevel,p.itemSeed)};
        catalog.validateItem(item);
        return {profileId,dropId:p.id,item};
      }
    }
    const bases=catalog.dropBases(p.itemLevel,p.rarity,p.affixCount);
    const base=bases[Math.floor(new SeededRng(subSeed(p.itemSeed,0x243f6a88)).next()*bases.length)]!;
    const {affixes}=catalog.roll(base.id,p.itemLevel,p.rarity,p.affixCount,subSeed(p.itemSeed,0x85a308d3));
    const item:Item={id,baseId:base.id,itemLevel:p.itemLevel,rarity:p.rarity,affixes,graph:generateDropSocketGraph(id,base.kind,p.itemLevel,p.itemSeed)};
    catalog.validateItem(item);
    return {profileId,dropId:p.id,item};
  });
}

/** Validate an unmodified detached result by recomputation, not by trusting a claimed
 * preview or effect payload. Once socketed/crafted, owned items use inventory validators.
 * This is NOT a receipt proof, grant, or substitute for occupied-ID/atomic ledger checks. */
export function validateGeneratedEquipmentDrop(profileId:string,p:EquipmentDropPlan,catalog:EquipmentCatalog,value:unknown):GeneratedEquipment{
  const expected=instantiateEquipmentDropsWithLegendary(profileId,[p],catalog,[])[0]!;
  check(canonical(value)===canonical(expected),'generated equipment mismatch');
  return expected;
}
