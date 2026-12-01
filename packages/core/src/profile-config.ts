import { canonical, object } from './checkpoint.ts';
import { EquipmentInventory, SLOTS, type Slot } from './equipment.ts';
import type { PermanentProfile, ProfileContent } from './profile.ts';

export type ConfigurationAction=
  | Readonly<{kind:'talent-change';allocate:readonly string[];refund:readonly string[]}>
  | Readonly<{kind:'talent-reset'}>
  | Readonly<{kind:'equip';itemId:string;slot:Slot;confirmOffhandReturn:boolean}>
  | Readonly<{kind:'unequip';slot:Slot}>
  | Readonly<{kind:'socket';itemId:string;socketId:string;gemId:string|null}>;
function check(ok:unknown,msg:string):asserts ok{if(!ok)throw new RangeError('Profile configuration: '+msg);}
function exact(v:Record<string,unknown>,keys:string){check(Object.keys(v).sort().join(',')===keys,'fields');}
function id(v:unknown):v is string{return typeof v==='string'&&/^[A-Za-z0-9_-]{1,80}$/.test(v);}
function ids(v:unknown):v is string[]{return Array.isArray(v)&&v.length<=128&&v.every(id)&&new Set(v).size===v.length;}
export function parseConfigurationAction(value:unknown):ConfigurationAction{
  check(object(value),'action');
  switch(value.kind){
    case 'talent-change':exact(value,'allocate,kind,refund');check(ids(value.allocate)&&ids(value.refund)&&value.allocate.length+value.refund.length>0&&value.allocate.length+value.refund.length<=128,'talent IDs');break;
    case 'talent-reset':exact(value,'kind');break;
    case 'equip':exact(value,'confirmOffhandReturn,itemId,kind,slot');check(id(value.itemId)&&SLOTS.includes(value.slot as Slot)&&typeof value.confirmOffhandReturn==='boolean','equip');break;
    case 'unequip':exact(value,'kind,slot');check(SLOTS.includes(value.slot as Slot),'slot');break;
    case 'socket':exact(value,'gemId,itemId,kind,socketId');check(id(value.itemId)&&id(value.socketId)&&(value.gemId===null||id(value.gemId)),'socket');break;
    default:throw new RangeError('Profile configuration: unknown action');
  }
  const text=canonical(value);check(text.length<=4096,'action size');
  return JSON.parse(text) as ConfigurationAction;
}
/** Compare identities and intrinsic properties, ignoring only placement and gem attachment.
 * Configuration may never create, destroy, reroll, level, or spend an asset. */
function assetFingerprint(p:PermanentProfile):string{
  const items=p.equipment.items.map(i=>({...i,graph:{...i.graph,sockets:i.graph.sockets.map(({gemId,...s})=>s)}})).sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0);
  const gems=[...p.gems].sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0);
  return canonical({...p,talents:null,equipment:items,gems});
}
/** Internal pure configuration operation. The profile transaction owns phase and revision checks. */
export function configureProfile(p:PermanentProfile,raw:ConfigurationAction,c:ProfileContent):PermanentProfile{
  const a=parseConfigurationAction(raw),budget={level:p.level,earned:p.earnedTalentPoints};
  const inventory=new EquipmentInventory(c.catalog,c.definitions,p.gems,p.level,c.bagCapacity);
  let next:PermanentProfile;
  switch(a.kind){
    case 'talent-change':next={...p,talents:c.tree.change(p.talents,budget,{allocate:a.allocate,refund:a.refund})};break;
    case 'talent-reset':next={...p,talents:c.tree.reset(p.talents,budget)};break;
    case 'equip':{
      const item=p.equipment.items.find(i=>i.id===a.itemId);
      if(a.slot==='weapon'&&item&&c.catalog.base(item.baseId).twoHanded&&p.equipment.equipped.offhand)check(a.confirmOffhandReturn,'explicit offhand return confirmation required');
      next={...p,equipment:inventory.equip(p.equipment,a.itemId,a.slot)};break;
    }
    case 'unequip':next={...p,equipment:inventory.unequip(p.equipment,a.slot)};break;
    case 'socket':next={...p,equipment:inventory.socket(p.equipment,a.itemId,a.socketId,a.gemId??undefined)};break;
  }
  check(assetFingerprint(next)===assetFingerprint(p),'asset conservation');
  return next;
}
