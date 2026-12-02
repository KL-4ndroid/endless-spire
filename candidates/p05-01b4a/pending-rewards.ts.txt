import { canonical, object, parseCheckpoint, safeInt } from './checkpoint.ts';
import { MAX_CHARACTER_LEVEL } from './experience.ts';
import { encounterSeed, generateTowerFloor, MAX_REPLAY_SERIAL, TOWER_FLOORS } from './tower.ts';
import { LOOT_RULE_VERSION, planEquipmentDrops } from './loot.ts';
import { LEGENDARY_EQUIPMENT_INSTANCE_VERSION, instantiateEquipmentDropsWithLegendary, type GeneratedEquipment } from './equipment-drop.ts';
import { ADDITIONAL_REWARD_VERSION, planAdditionalRewards, type AdditionalReward } from './additional-rewards.ts';
import type { SettlementFact } from './profile.ts';
import type { SurvivalState } from './survival.ts';
import type { EquipmentCatalog } from './equipment.ts';

/** Detached encounter-local candidate only; not a profile schema or grant API. */
export const PENDING_REWARD_SCHEMA_VERSION=1;
export const MAX_PENDING_RECEIPTS=151;
export const MAX_PENDING_CHARS=2_000_000;
export const PENDING_REWARD_RULES=LOOT_RULE_VERSION+'/'+LEGENDARY_EQUIPMENT_INSTANCE_VERSION+'/'+ADDITIONAL_REWARD_VERSION;
export type PendingScope=Readonly<{profileId:string;runNumber:number;runSeed:number;floor:number;encounterSerial:number}>;
export type PendingEntry=Readonly<{fact:SettlementFact;equipment:readonly GeneratedEquipment[];additional:readonly AdditionalReward[]}>;
export type PendingRewards=Readonly<{schemaVersion:typeof PENDING_REWARD_SCHEMA_VERSION;rulesVersion:string;scope:PendingScope;entries:readonly PendingEntry[]}>;
/** Caller derives this from validated run/profile/ledger, not the serialized pending value.
 * allowedReceiptIds may include earlier receipts without pending entitlement (legacy migration).
 * Membership is necessary, not proof of historical reachability or completeness. */
export type PendingContext=Readonly<{scope:PendingScope;allowedReceiptIds:readonly string[];maxPreLevel:number;cycle:number;maxPreFrontier:number;ownedItemIds:readonly string[];ownedGemIds:readonly string[]}>;
const cmp=(a:string,b:string)=>a<b?-1:a>b?1:0;
function check(ok:unknown,msg:string):asserts ok{if(!ok)throw new RangeError('Pending rewards: '+msg);}
function fields(v:unknown,keys:string):asserts v is Record<string,unknown>{check(object(v)&&Object.keys(v).sort().join(',')===keys,'fields '+keys);}
function detach<T>(value:T):T{return JSON.parse(canonical(value)) as T;}
function validScope(scope:PendingScope):PendingScope{
  fields(scope,'encounterSerial,floor,profileId,runNumber,runSeed');
  check(typeof scope.profileId==='string'&&/^[A-Za-z0-9_-]{1,64}$/.test(scope.profileId),'profile scope');
  check(safeInt(scope.runNumber,1,Number.MAX_SAFE_INTEGER)&&safeInt(scope.runSeed,0,0xffffffff)&&safeInt(scope.floor,1,TOWER_FLOORS)&&safeInt(scope.encounterSerial,0,MAX_REPLAY_SERIAL),'encounter scope');
  return detach(scope);
}
function envelope(scope:PendingScope,entries:readonly PendingEntry[]):PendingRewards{
  return {schemaVersion:PENDING_REWARD_SCHEMA_VERSION,rulesVersion:PENDING_REWARD_RULES,scope,entries};
}
/** Empty explicitly; never regenerate historical kills/clears on initialization. */
export function emptyPendingRewards(scope:PendingScope):PendingRewards{return envelope(validScope(scope),[]);}
function occupied(ids:readonly string[],label:string){
  check(Array.isArray(ids)&&ids.length<=100000&&ids.every(id=>typeof id==='string'&&/^[A-Za-z0-9_-]{1,80}$/.test(id)),'invalid owned '+label+' IDs');
  const s=new Set(ids);check(s.size===ids.length,'duplicate owned '+label+' ID');return s;
}
function checkedContext(c:PendingContext){
  const scope=validScope(c.scope),seed=encounterSeed(scope.runSeed,scope.encounterSerial);
  check(safeInt(c.maxPreLevel,1,MAX_CHARACTER_LEVEL)&&safeInt(c.cycle,1,Number.MAX_SAFE_INTEGER)&&safeInt(c.maxPreFrontier,0,TOWER_FLOORS),'context counters');
  const floor=generateTowerFloor(seed,scope.floor);
  const prefix=scope.profileId+'/'+scope.runNumber+'/'+scope.floor+(scope.encounterSerial?'/replay-'+scope.encounterSerial:'')+'/kill/enemy:';
  const possible=new Set(floor.plan.waves.flatMap(w=>w.enemies).map(e=>prefix+e.id));
  if(!scope.encounterSerial)possible.add(scope.profileId+'/first-clear/'+scope.floor);
  check(Array.isArray(c.allowedReceiptIds)&&c.allowedReceiptIds.length<=MAX_PENDING_RECEIPTS&&c.allowedReceiptIds.every(id=>typeof id==='string'&&possible.has(id)),'invalid receipt membership');
  const allowed=new Set(c.allowedReceiptIds);check(allowed.size===c.allowedReceiptIds.length,'duplicate allowed receipt');
  return {scope,seed,allowed,items:occupied(c.ownedItemIds,'item'),gems:occupied(c.ownedGemIds,'gem')};
}
function checkedFact(raw:unknown,c:PendingContext,ctx:ReturnType<typeof checkedContext>):SettlementFact{
  check(object(raw)&&(raw.kind==='kill'||raw.kind==='first-clear'),'fact kind');
  fields(raw,raw.kind==='kill'?'encounterSeed,encounterSerial,enemyId,floor,kind,preCycle,preFrontier,preLevel,receiptId,replay,runNumber,runSeed,sourceId':'encounterSeed,encounterSerial,floor,kind,preCycle,preFrontier,preLevel,receiptId,replay,runNumber,runSeed');
  const {scope,seed,allowed}=ctx;
  check(typeof raw.receiptId==='string'&&allowed.has(raw.receiptId),'receipt not authorized');
  check(raw.runNumber===scope.runNumber&&raw.runSeed===scope.runSeed&&raw.floor===scope.floor&&raw.encounterSerial===scope.encounterSerial&&raw.encounterSeed===seed&&raw.replay===(scope.encounterSerial>0),'fact encounter mismatch');
  check(safeInt(raw.preLevel,1,c.maxPreLevel)&&raw.preCycle===c.cycle&&safeInt(raw.preFrontier,0,c.maxPreFrontier),'pre-reward bounds');
  if(raw.kind==='kill')check(typeof raw.enemyId==='string'&&raw.receiptId.endsWith('/kill/enemy:'+raw.enemyId)&&typeof raw.sourceId==='string'&&raw.sourceId.length<=256,'kill scope');
  else check(!scope.encounterSerial&&raw.receiptId===scope.profileId+'/first-clear/'+scope.floor,'clear scope');
  return detach(raw) as unknown as SettlementFact;
}
/** Recompute all complete receipt bundles, checking identities across pending and owned namespaces.
 * No partial pickup here; later inventory transactions need a separate explicit consumption contract. */
function build(c:PendingContext,catalog:EquipmentCatalog,facts:readonly unknown[]):PendingRewards{
  const ctx=checkedContext(c);check(Array.isArray(facts)&&facts.length<=MAX_PENDING_RECEIPTS,'receipt capacity');
  const seen=new Set<string>(),dropIds=new Set<string>(),entries:PendingEntry[]=[];
  for(const raw of facts){
    const f=checkedFact(raw,c,ctx);
    check(!seen.has(f.receiptId),'duplicate pending receipt');seen.add(f.receiptId);
    const s={cycle:f.preCycle,frontier:f.preFrontier};
    const plans=planEquipmentDrops(f.preLevel,s,[f]);
    const equipment=instantiateEquipmentDropsWithLegendary(ctx.scope.profileId,plans,catalog,[]);
    const additional=planAdditionalRewards(f.preLevel,s,[f]);
    for(const e of equipment){check(!ctx.items.has(e.item.id)&&!dropIds.has(e.dropId),'item/drop collision');ctx.items.add(e.item.id);dropIds.add(e.dropId);}
    for(const a of additional){
      check(!dropIds.has(a.id),'reward collision');dropIds.add(a.id);
      if(a.kind==='gem'){check(!ctx.gems.has(a.gem.id),'gem collision');ctx.gems.add(a.gem.id);}
    }
    entries.push({fact:f,equipment,additional});
  }
  return detach(envelope(ctx.scope,entries.sort((a,b)=>cmp(a.fact.receiptId,b.fact.receiptId))));
}
export function validatePendingRewards(raw:unknown,c:PendingContext,catalog:EquipmentCatalog):PendingRewards{
  fields(raw,'entries,rulesVersion,schemaVersion,scope');
  check(raw.schemaVersion===PENDING_REWARD_SCHEMA_VERSION&&raw.rulesVersion===PENDING_REWARD_RULES,'version mismatch');
  check(canonical(raw.scope)===canonical(validScope(c.scope)),'pending scope mismatch');
  check(Array.isArray(raw.entries)&&raw.entries.length<=MAX_PENDING_RECEIPTS,'receipt capacity');
  const facts=raw.entries.map(e=>{fields(e,'additional,equipment,fact');check(Array.isArray(e.equipment)&&e.equipment.length<=3&&Array.isArray(e.additional)&&e.additional.length<=3,'bundle capacity');return e.fact;});
  const expected=build(c,catalog,facts);
  check(canonical(raw)===canonical(expected),'pending reward recomputation mismatch');
  return expected;
}
/** Append only the new authoritative same-tick facts to an existing detached candidate.
 * Reject a duplicate rather than treating an acknowledgement as a new reward. */
export function appendPendingRewards(current:PendingRewards,c:PendingContext,catalog:EquipmentCatalog,preLevel:number,s:SurvivalState,facts:readonly SettlementFact[]):PendingRewards{
  const before=validatePendingRewards(current,c,catalog);
  check(Array.isArray(facts)&&facts.length<=MAX_PENDING_RECEIPTS&&facts.every(f=>f.preLevel===preLevel&&f.preCycle===s.cycle&&f.preFrontier===s.frontier),'mixed pre-tick facts');
  return build(c,catalog,[...before.entries.map(e=>e.fact),...facts]);
}
export function exportPendingRewards(value:PendingRewards,c:PendingContext,catalog:EquipmentCatalog):string{
  const text=canonical(validatePendingRewards(value,c,catalog));check(text.length<=MAX_PENDING_CHARS,'size');return text;
}
export function restorePendingRewards(text:string,c:PendingContext,catalog:EquipmentCatalog):PendingRewards{
  return validatePendingRewards(parseCheckpoint(text,MAX_PENDING_CHARS),c,catalog);
}
