import { canonical, check, object, parseCheckpoint, safeInt } from './checkpoint.ts';
import { MAX_NATIVE_CLAIM_CHARS, readNativeClaimJournal } from './native-claim.ts';
import { planRetirementEvidence } from './retirement-evidence.ts';
import { readLifecycleJournal, type ProfileAtomicStore, type LifecycleJournal } from './profile-transaction.ts';
import { appendPendingRewards, emptyPendingRewards, type PendingEntry, type PendingContext } from './pending-rewards.ts';
import { inventoryFromLegacy, planInventoryPlacement, exportInventory, type InventoryState } from './inventory.ts';
import { MAX_CLAIM_RECEIPTS, type ClaimRecord } from './reward-claim.ts';
import { profileTowerSnapshot, type ProfileContent, type ProfileAction, type SettlementFact, type Receipt } from './profile.ts';
import type { Item } from './equipment.ts';
import type { Gem } from './gems.ts';

// Provisional terminal-only schema. No old V7 snapshot or tick history is kept.
// A death checkpoint is independently recomputable, not a lifetime signature.
export const DEATH_CLAIM_SCHEMA=8;
export const MAX_DEATH_CLAIM_CHARS=MAX_NATIVE_CLAIM_CHARS;
type Batch=Readonly<{receiptIds:readonly string[]}>;
type Envelope=Readonly<{schemaVersion:typeof DEATH_CLAIM_SCHEMA;lifecycle:string;batches:readonly Batch[];ordinaryFacts:readonly SettlementFact[]}>;
export type DeathClaimState=Readonly<{envelope:Envelope;lifecycle:LifecycleJournal;claimRevision:number;inventory:InventoryState;resources:Readonly<Record<string,number>>;claims:readonly ClaimRecord[];expiredOrdinaryIds:readonly string[];pendingMilestoneIds:readonly string[]}>;
type DeathCommand=Readonly<{kind:'gameplay';profileId:string;sourceRevision:number;claimRevision:number;action:ProfileAction}>;
type Result=Readonly<{status:'committed'|'already-committed';state:DeathClaimState;receipts:readonly Receipt[]}>;
const same=(a:unknown,b:unknown)=>canonical(a)===canonical(b);
function exact(v:unknown,keys:string):asserts v is Record<string,unknown>{check(object(v)&&Object.keys(v).sort().join(',')===keys,'death claim fields');}
function encode(e:Envelope){const text=canonical(e);check(text.length<=MAX_DEATH_CLAIM_CHARS,'death claim size');return text;}
function claimIds(raw:unknown):string[]{check(Array.isArray(raw)&&raw.length>0&&raw.length<=MAX_CLAIM_RECEIPTS&&raw.every(x=>typeof x==='string'&&x.length>0&&x.length<=256)&&new Set(raw).size===raw.length,'death claim selection');const sorted=[...raw].sort() as string[];check(same(sorted,raw),'death claim order');return sorted;}
export function readDeathClaimJournal(bytes:string,c:ProfileContent,stashCapacity:number):DeathClaimState{
  const raw=parseCheckpoint(bytes,MAX_DEATH_CLAIM_CHARS);exact(raw,'batches,lifecycle,ordinaryFacts,schemaVersion');
  check(raw.schemaVersion===DEATH_CLAIM_SCHEMA&&typeof raw.lifecycle==='string','death claim schema');
  const l=readLifecycleJournal(raw.lifecycle,c),p=l.save.profile,t=profileTowerSnapshot(l.save,c),death=l.death,last=l.last;
  check(canonical(l)===raw.lifecycle&&death!==null&&last!==null&&l.rewards===null&&t.phase==='defeated'&&l.save.survival.cycle>1,'death claim terminal lifecycle');
  check(Array.isArray(raw.batches)&&raw.batches.length<=MAX_CLAIM_RECEIPTS,'death claim batch capacity');
  const batches:Batch[]=raw.batches.map(b=>{exact(b,'receiptIds');return {receiptIds:claimIds(b.receiptIds)};});
  const ids=batches.flatMap(b=>b.receiptIds),selected=new Set(ids);
  check(ids.length<=MAX_CLAIM_RECEIPTS&&selected.size===ids.length,'death claim duplicate receipt');
  check(Array.isArray(raw.ordinaryFacts)&&raw.ordinaryFacts.length<=MAX_CLAIM_RECEIPTS,'death claim fact capacity');
  const scope={profileId:l.save.profileId,runNumber:t.runNumber,runSeed:t.runSeed,floor:t.floor,encounterSerial:t.replaySerial};
  const fresh=new Set(last.receipts.filter(r=>r.kind==='kill').map(r=>r.id));
  const permitted=new Set(death.expiredKillIds.filter(id=>!fresh.has(id)));
  const ctx:PendingContext={scope,allowedReceiptIds:[...permitted],maxPreLevel:p.level,cycle:l.save.survival.cycle-1,maxPreFrontier:p.highestCleared,ownedItemIds:p.equipment.items.map(i=>i.id),ownedGemIds:p.gems.map(g=>g.id)};
  const entries=new Map<string,{entry:PendingEntry;source:ClaimRecord['source']}>();
  for(const e of l.retention.entries)entries.set(e.fact.receiptId,{entry:e,source:'archived'});
  const ordinaryFacts: SettlementFact[]=[];
  for(const f of raw.ordinaryFacts){
    check(object(f)&&f.kind==='kill'&&typeof f.receiptId==='string'&&permitted.has(f.receiptId)&&selected.has(f.receiptId)&&!entries.has(f.receiptId)&&safeInt(f.preLevel,1,p.level)&&safeInt(f.preFrontier,0,p.highestCleared),'death claim fact identity');
    const fact=f as unknown as SettlementFact;
    const e=appendPendingRewards(emptyPendingRewards(scope),ctx,c.catalog,fact.preLevel,{cycle:ctx.cycle,frontier:fact.preFrontier},[fact]).entries[0];
    check(e!==undefined,'death claim regenerated bundle');ordinaryFacts.push(e.fact);entries.set(e.fact.receiptId,{entry:e,source:'active'});
  }
  check(same(ordinaryFacts.map(f=>f.receiptId),ordinaryFacts.map(f=>f.receiptId).sort()),'death claim fact order');
  const resources:Record<string,number>={...p.resources},items:Item[]=[],gems:Gem[]=[],claims:ClaimRecord[]=[];
  const rewardIds=new Set<string>();
  for(const {entry} of entries.values())for(const id of [...entry.equipment.map(e=>e.dropId),...entry.additional.map(a=>a.id)]){check(!rewardIds.has(id),'death claim reward collision');rewardIds.add(id);}
  for(const id of ids){
    const found=entries.get(id);check(found!==undefined,'death claim unknown receipt');const {entry,source}=found;
    claims.push({claimId:'claim-v1/'+id,receiptId:id,source,dropIds:entry.equipment.map(e=>e.dropId),itemIds:entry.equipment.map(e=>e.item.id),gemIds:entry.additional.flatMap(a=>a.kind==='gem'?[a.gem.id]:[]),rewardIds:entry.additional.map(a=>a.id)});
    for(const e of entry.equipment)items.push(e.item);
    for(const a of entry.additional){if(a.kind==='gem')gems.push(a.gem);else{check(a.resource==='gold'||a.resource==='craft-shard','death claim resource');const prior=resources[a.resource]??0;check(safeInt(prior,0,Number.MAX_SAFE_INTEGER)&&safeInt(a.amount,1,Number.MAX_SAFE_INTEGER-prior),'death claim resource overflow');resources[a.resource]=prior+a.amount;}}
  }
  check(Object.keys(resources).length<=128,'death claim resource capacity');
  const ic={catalog:c.catalog,definitions:c.definitions,level:p.level,bagCapacity:c.bagCapacity,stashCapacity};
  const inventory=planInventoryPlacement(inventoryFromLegacy(p.equipment,p.gems,ic),items,gems,ic).state;
  exportInventory(inventory,ic);
  // All retained milestone gems must be disjoint from ordinary claimed gems.
  const ordinaryGemIds=new Set(ordinaryFacts.flatMap(f=>entries.get(f.receiptId)!.entry.additional.flatMap(a=>a.kind==='gem'?[a.gem.id]:[])));
  for(const e of l.retention.entries)for(const a of e.additional)if(a.kind==='gem')check(!ordinaryGemIds.has(a.gem.id),'death claim archive gem collision');
  const envelope:Envelope={schemaVersion:DEATH_CLAIM_SCHEMA,lifecycle:raw.lifecycle,batches,ordinaryFacts};
  check(encode(envelope)===bytes,'death claim canonical envelope');
  return {envelope,lifecycle:l,claimRevision:batches.length,inventory,resources,claims:claims.sort((a,b)=>a.receiptId<b.receiptId?-1:a.receiptId>b.receiptId?1:0),expiredOrdinaryIds:death.expiredKillIds.filter(id=>!selected.has(id)),pendingMilestoneIds:l.retention.entries.map(e=>e.fact.receiptId).filter(id=>!selected.has(id))};
}
/** Only an actual lethal step can move V7 to this terminal checkpoint.
 * No independent payout, no resurrection/restart, and no legacy writer enabled. */
export function commitNativeDeath(store:ProfileAtomicStore,cmd:DeathCommand,c:ProfileContent,stashCapacity:number):Result{
  exact(cmd,'action,claimRevision,kind,profileId,sourceRevision');
  check(cmd.kind==='gameplay'&&typeof cmd.profileId==='string'&&object(cmd.action)&&cmd.action.kind==='step'&&safeInt(cmd.sourceRevision,0,Number.MAX_SAFE_INTEGER-1)&&safeInt(cmd.claimRevision,0,MAX_CLAIM_RECEIPTS),'death claim command');
  const before=store.read(),raw=parseCheckpoint(before,MAX_DEATH_CLAIM_CHARS);
  if(raw.schemaVersion===DEATH_CLAIM_SCHEMA){const state=readDeathClaimJournal(before,c,stashCapacity);check(state.lifecycle.save.profileId===cmd.profileId&&state.lifecycle.save.revision===cmd.sourceRevision+1&&state.claimRevision===cmd.claimRevision&&state.lifecycle.last?.action===canonical(cmd.action)&&store.read()===before,'death claim stale retry');return {status:'already-committed',state,receipts:state.lifecycle.last.receipts};}
  const prior=readNativeClaimJournal(before,c,stashCapacity),e=planRetirementEvidence(before,cmd.profileId,cmd.sourceRevision,cmd.claimRevision,cmd.action,c,stashCapacity);
  check(e.kind==='death','death claim lethal action');
  const next=encode({schemaVersion:DEATH_CLAIM_SCHEMA,lifecycle:canonical(e.successor.lifecycle),batches:prior.journal.batches,ordinaryFacts:e.claimedOrdinary.map(b=>b.entry.fact).sort((a,b)=>a.receiptId<b.receiptId?-1:a.receiptId>b.receiptId?1:0)}),state=readDeathClaimJournal(next,c,stashCapacity);
  check(same(state.inventory,e.successor.coverage.inventory)&&same(state.resources,e.successor.coverage.resources)&&same(state.claims,e.successor.coverage.claims)&&same(state.expiredOrdinaryIds,e.expiredOrdinaryIds)&&same([...state.pendingMilestoneIds].sort(),e.pendingMilestoneIds),'death claim asset/rights parity');
  check(store.compareAndSwap(before,next),'death claim compare-and-swap conflict');return {status:'committed',state,receipts:e.successor.receipts};
}
