import { SeededRng } from './index.ts';
import { equipmentItemId } from './equipment-drop.ts';
import type { EquipmentCatalog, ItemKind } from './equipment.ts';
import type { EquipmentDropPlan } from './loot.ts';

export const LEGENDARY_POLICY_VERSION='legendary-preview-v1';
export type LegendaryEffect=
  | Readonly<{kind:'attack-volley';scope:'socketed-attack-projectile';projectiles:3;stack:'replace'}>
  | Readonly<{kind:'poison-spread';scope:'owned-player-poison-kill';radius:35;maxTargets:6;recursive:false}>
  | Readonly<{kind:'summon-expiry-burst';scope:'owned-summon-natural-expiry';maxTargets:16;stack:'once'}>
  | Readonly<{kind:'chain-finale';scope:'socketed-lightning-projectile';radius:35;maxTargets:6;recursive:false}>;
export type LegendaryDefinition=Readonly<{id:string;name:string;baseId:string;kind:ItemKind;minFloor:10|20;effect:LegendaryEffect}>;
/** Trusted built-in definitions, not save-supplied effect scripts. Effect contracts are
 * provisional for balance. Enabled item IDs are explicitly gated. */
const definitions:readonly LegendaryDefinition[]=[
  {id:'splitfeather',name:'裂羽之弓',baseId:'wind-bow',kind:'weapon',minFloor:10,effect:{kind:'attack-volley',scope:'socketed-attack-projectile',projectiles:3,stack:'replace'}},
  {id:'rotbreath',name:'腐息之環',baseId:'rune-ring',kind:'ring',minFloor:10,effect:{kind:'poison-spread',scope:'owned-player-poison-kill',radius:35,maxTargets:6,recursive:false}},
  {id:'soul-ember',name:'魂燼墜飾',baseId:'ember-charm',kind:'amulet',minFloor:20,effect:{kind:'summon-expiry-burst',scope:'owned-summon-natural-expiry',maxTargets:16,stack:'once'}},
  {id:'thunder-end',name:'雷殛之杖',baseId:'storm-wand',kind:'weapon',minFloor:20,effect:{kind:'chain-finale',scope:'socketed-lightning-projectile',radius:35,maxTargets:6,recursive:false}}
];
const cmp=(a:string,b:string)=>a<b?-1:a>b?1:0;
function check(ok:unknown,msg:string):asserts ok{if(!ok)throw new RangeError('Legendary preview: '+msg);}
function copy(d:LegendaryDefinition):LegendaryDefinition{return {...d,effect:{...d.effect}};}
export function legendaryDefinitions():LegendaryDefinition[]{return [...definitions].sort((a,b)=>cmp(a.id,b.id)).map(copy);}
export function legendaryDefinition(id:string):LegendaryDefinition{
  const d=definitions.find(d=>d.id===id);check(d,'unknown definition');return copy(d);
}
/** Runtime activation is explicit; all four implemented definitions are enabled.
 * No caller-supplied effect or enable flag is accepted. */
export function enabledLegendaryDefinition(id:string):LegendaryDefinition{
  const d=legendaryDefinition(id);check(d.id==='splitfeather'||d.id==='rotbreath'||d.id==='soul-ember'||d.id==='thunder-end','effect not implemented');return d;
}
/** Fixed content validation; missing or mismatched bases reject instead of silently
 * reducing the pool. Existing equipment catalog need not accept legendary rarity yet. */
export function validateLegendaryContent(catalog:EquipmentCatalog):void{
  check(new Set(definitions.map(d=>d.id)).size===definitions.length,'duplicate definition');
  for(const d of definitions){const b=catalog.base(d.baseId);check(b.kind===d.kind&&b.minLevel<=2*d.minFloor-1&&(d.id!=='splitfeather'||b.twoHanded===true),'base mismatch '+d.id);}
}
/** All plan identity checks precede the special eligibility check. Only draw zero of a
 * true 10/20F boss has a separate chance; the planner remains the trusted fact boundary.
 * A plan is NOT proof of a historical kill or a grant token. */
export function eligibleLegendaryDefinitions(profileId:string,p:EquipmentDropPlan,catalog:EquipmentCatalog):LegendaryDefinition[]{
  equipmentItemId(profileId,p);
  if(!p.legendaryEligible||p.drawIndex!==0)return [];
  validateLegendaryContent(catalog);
  const floor=(p.itemLevel+1)/2;
  return legendaryDefinitions().filter(d=>d.minFloor<=floor);
}
export type LegendaryPreview=Readonly<{version:typeof LEGENDARY_POLICY_VERSION;profileId:string;dropId:string;itemId:string;definitionId:string;baseId:string;itemLevel:number}>;
function stream(seed:number,domain:number){return new SeededRng(new SeededRng((seed^domain)>>>0).nextUint32());}
/** Dry-run only. Provisional chance 2% at 10F, 4% at 20F, uniform eligible definitions.
 * No survival multiplier, no extra quantity, no modification of original plans or items.
 * Reused by explicit detached legendary instantiation; not a payout or grant API. */
export function previewLegendaryDrop(profileId:string,p:EquipmentDropPlan,catalog:EquipmentCatalog):LegendaryPreview|null{
  const pool=eligibleLegendaryDefinitions(profileId,p,catalog);
  if(!pool.length)return null;
  const chance=p.itemLevel===19?.02:.04;
  if(!stream(p.itemSeed,0x299f31d0).chance(chance))return null;
  const d=pool[Math.floor(stream(p.itemSeed,0x082efa98).next()*pool.length)]!;
  return {version:LEGENDARY_POLICY_VERSION,profileId,dropId:p.id,itemId:equipmentItemId(profileId,p),definitionId:d.id,baseId:d.baseId,itemLevel:p.itemLevel};
}
/** Preview records contain only IDs and provenance, never executable or caller-defined
 * effect data. Recompute from trusted plan; do not accept arbitrary alternate outcomes. */
export function validateLegendaryPreview(profileId:string,p:EquipmentDropPlan,catalog:EquipmentCatalog,value:unknown):LegendaryPreview|null{
  const expected=previewLegendaryDrop(profileId,p,catalog);
  if(expected===null){check(value===null,'unexpected preview');return null;}
  check(typeof value==='object'&&value!==null&&!Array.isArray(value),'preview object');
  const v=value as Record<string,unknown>,keys=Object.keys(expected) as (keyof LegendaryPreview)[];
  check(Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k)&&v[k]===expected[k]),'preview mismatch');
  return expected;
}
