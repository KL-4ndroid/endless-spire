import { canonical, check, object, parseCheckpoint, safeInt } from './checkpoint.ts';
import { DEATH_CLAIM_SCHEMA, MAX_DEATH_CLAIM_CHARS, readDeathClaimJournal } from './death-claim.ts';
import { encounterSeed, generateTowerFloor, MAX_REPLAY_SERIAL, TOWER_FLOORS } from './tower.ts';
import { readLifecycleJournal, MemoryLifecycleJournalStore, commitLifecycleProfileAction, type ProfileAtomicStore, type LifecycleJournal } from './profile-transaction.ts';
import { appendPendingRewards, emptyPendingRewards, type PendingEntry, type PendingContext, type PendingScope } from './pending-rewards.ts';
import { inventoryFromLegacy, planInventoryPlacement, exportInventory, type InventoryState } from './inventory.ts';
import { MAX_CLAIM_RECEIPTS, type ClaimRecord } from './reward-claim.ts';
import { profileTowerSnapshot, type ProfileContent, type ProfileAction, type SettlementFact, type Receipt } from './profile.ts';
import type { Item } from './equipment.ts';
import type { Gem } from './gems.ts';

// Provisional first-restart checkpoint only. Retired scope evidence and selected
// facts replace the old combat checkpoint. No continuous new-scope writer yet.
export const RESTART_CLAIM_SCHEMA=9;
export const MAX_RESTART_CLAIM_CHARS=MAX_DEATH_CLAIM_CHARS;
type Batch=Readonly<{receiptIds:readonly string[]}>;
type Retired=Readonly<{scope:PendingScope;retiredBefore:number;excludedKillIds:readonly string[];expiredKillIds:readonly string[];freshKillIds:readonly string[]}>;
type Envelope=Readonly<{schemaVersion:typeof RESTART_CLAIM_SCHEMA;lifecycle:string;retired:Retired;batches:readonly Batch[];ordinaryFacts:readonly SettlementFact[]}>;
export type RestartClaimState=Readonly<{envelope:Envelope;lifecycle:LifecycleJournal;claimRevision:number;inventory:InventoryState;resources:Readonly<Record<string,number>>;claims:readonly ClaimRecord[];expiredOrdinaryIds:readonly string[];pendingMilestoneIds:readonly string[]}>;
type RestartCommand=Readonly<{kind:'gameplay';profileId:string;sourceRevision:number;claimRevision:number;action:ProfileAction}>;
type Result=Readonly<{status:'committed'|'already-committed';state:RestartClaimState;receipts:readonly Receipt[]}>;
const same=(a:unknown,b:unknown)=>canonical(a)===canonical(b);
function exact(v:unknown,keys:string):asserts v is Record<string,unknown>{check(object(v)&&Object.keys(v).sort().join(',')===keys,'restart claim fields');}
function encode(e:Envelope){const text=canonical(e);check(text.length<=MAX_RESTART_CLAIM_CHARS,'restart claim size');return text;}
function sortedIds(raw:unknown,empty=true):string[]{check(Array.isArray(raw)&&(empty||raw.length>0)&&raw.length<=MAX_CLAIM_RECEIPTS&&raw.every(x=>typeof x==='string'&&x.length>0&&x.length<=256)&&new Set(raw).size===raw.length,'restart claim selection');const sorted=[...raw].sort() as string[];check(same(sorted,raw),'restart claim order');return sorted;}
export function readRestartClaimJournal(bytes:string,c:ProfileContent,stashCapacity:number):RestartClaimState{
  const raw=parseCheckpoint(bytes,MAX_RESTART_CLAIM_CHARS);exact(raw,'batches,lifecycle,ordinaryFacts,retired,schemaVersion');
  check(raw.schemaVersion===RESTART_CLAIM_SCHEMA&&typeof raw.lifecycle==='string','restart claim schema');
  const l=readLifecycleJournal(raw.lifecycle,c),p=l.save.profile,t=profileTowerSnapshot(l.save,c),last=l.last;
  check(canonical(l)===raw.lifecycle&&l.death===null&&l.retreat===undefined&&last!==null&&l.rewards!==null&&t.phase==='preparation'&&t.floor===1&&t.runNumber>1&&!t.replay&&l.save.survival.cycle>1&&l.save.survival.frontier===0&&l.save.ledger.activeKillIds.length===0&&l.rewards.pending.entries.length===0&&last.receipts.length===0&&last.revision===l.save.revision,'restart claim preparation lifecycle');
  const action:unknown=JSON.parse(last.action);exact(action,'kind,seed');check(action.kind==='restart'&&action.seed===t.runSeed,'restart claim acknowledgement');
  exact(raw.retired,'excludedKillIds,expiredKillIds,freshKillIds,retiredBefore,scope');
  exact(raw.retired.scope,'encounterSerial,floor,profileId,runNumber,runSeed');
  const scope=raw.retired.scope as unknown as PendingScope;
  check(scope.profileId===l.save.profileId&&scope.runNumber===t.runNumber-1&&safeInt(scope.runSeed,0,0xffffffff)&&safeInt(scope.floor,1,TOWER_FLOORS)&&safeInt(scope.encounterSerial,0,MAX_REPLAY_SERIAL),'restart retired scope');
  const excludedKillIds=sortedIds(raw.retired.excludedKillIds),expiredKillIds=sortedIds(raw.retired.expiredKillIds),freshKillIds=sortedIds(raw.retired.freshKillIds);
  const retiredBefore=raw.retired.retiredBefore;
  const all=[...excludedKillIds,...expiredKillIds];
  const prefix=scope.profileId+'/'+scope.runNumber+'/'+scope.floor+(scope.encounterSerial?'/replay-'+scope.encounterSerial:'')+'/kill/enemy:';
  const possible=new Set(generateTowerFloor(encounterSeed(scope.runSeed,scope.encounterSerial),scope.floor).plan.waves.flatMap(w=>w.enemies).map(e=>prefix+e.id));
  check(new Set(all).size===all.length&&all.every(id=>possible.has(id))&&freshKillIds.every(id=>expiredKillIds.includes(id)),'restart retired partition');
  check(safeInt(retiredBefore,0,Number.MAX_SAFE_INTEGER-all.length)&&retiredBefore+all.length===l.save.ledger.retiredKills,'restart retired count');
  const retired:Retired={scope,retiredBefore,excludedKillIds,expiredKillIds,freshKillIds};
  check(Array.isArray(raw.batches)&&raw.batches.length<=MAX_CLAIM_RECEIPTS,'restart claim batch capacity');
  const batches:Batch[]=raw.batches.map(b=>{exact(b,'receiptIds');return {receiptIds:sortedIds(b.receiptIds,false)};});
  const ids=batches.flatMap(b=>b.receiptIds),selected=new Set(ids);
  check(ids.length<=MAX_CLAIM_RECEIPTS&&selected.size===ids.length,'restart claim duplicate receipt');
  check(Array.isArray(raw.ordinaryFacts)&&raw.ordinaryFacts.length<=MAX_CLAIM_RECEIPTS,'restart claim fact capacity');
  const fresh=new Set(freshKillIds);
  const permitted=new Set(expiredKillIds.filter(id=>!fresh.has(id)));
  const ctx:PendingContext={scope,allowedReceiptIds:[...permitted],maxPreLevel:p.level,cycle:l.save.survival.cycle-1,maxPreFrontier:p.highestCleared,ownedItemIds:p.equipment.items.map(i=>i.id),ownedGemIds:p.gems.map(g=>g.id)};
  const entries=new Map<string,{entry:PendingEntry;source:ClaimRecord['source']}>();
  for(const e of l.retention.entries)entries.set(e.fact.receiptId,{entry:e,source:'archived'});
  const ordinaryFacts: SettlementFact[]=[];
  for(const f of raw.ordinaryFacts){
    check(object(f)&&f.kind==='kill'&&typeof f.receiptId==='string'&&permitted.has(f.receiptId)&&selected.has(f.receiptId)&&!entries.has(f.receiptId)&&safeInt(f.preLevel,1,p.level)&&safeInt(f.preFrontier,0,p.highestCleared),'restart claim fact identity');
    const fact=f as unknown as SettlementFact;
    const e=appendPendingRewards(emptyPendingRewards(scope),ctx,c.catalog,fact.preLevel,{cycle:ctx.cycle,frontier:fact.preFrontier},[fact]).entries[0];
    check(e!==undefined,'restart claim regenerated bundle');ordinaryFacts.push(e.fact);entries.set(e.fact.receiptId,{entry:e,source:'active'});
  }
  check(same(ordinaryFacts.map(f=>f.receiptId),ordinaryFacts.map(f=>f.receiptId).sort()),'restart claim fact order');
  const resources:Record<string,number>={...p.resources},items:Item[]=[],gems:Gem[]=[],claims:ClaimRecord[]=[];
  const rewardIds=new Set<string>();
  for(const {entry} of entries.values())for(const id of [...entry.equipment.map(e=>e.dropId),...entry.additional.map(a=>a.id)]){check(!rewardIds.has(id),'restart claim reward collision');rewardIds.add(id);}
  for(const id of ids){
    const found=entries.get(id);check(found!==undefined,'restart claim unknown receipt');const {entry,source}=found;
    claims.push({claimId:'claim-v1/'+id,receiptId:id,source,dropIds:entry.equipment.map(e=>e.dropId),itemIds:entry.equipment.map(e=>e.item.id),gemIds:entry.additional.flatMap(a=>a.kind==='gem'?[a.gem.id]:[]),rewardIds:entry.additional.map(a=>a.id)});
    for(const e of entry.equipment)items.push(e.item);
    for(const a of entry.additional){if(a.kind==='gem')gems.push(a.gem);else{check(a.resource==='gold'||a.resource==='craft-shard','restart claim resource');const prior=resources[a.resource]??0;check(safeInt(prior,0,Number.MAX_SAFE_INTEGER)&&safeInt(a.amount,1,Number.MAX_SAFE_INTEGER-prior),'restart claim resource overflow');resources[a.resource]=prior+a.amount;}}
  }
  check(Object.keys(resources).length<=128,'restart claim resource capacity');
  const ic={catalog:c.catalog,definitions:c.definitions,level:p.level,bagCapacity:c.bagCapacity,stashCapacity};
  const inventory=planInventoryPlacement(inventoryFromLegacy(p.equipment,p.gems,ic),items,gems,ic).state;
  exportInventory(inventory,ic);
  // All retained milestone gems must be disjoint from ordinary claimed gems.
  const ordinaryGemIds=new Set(ordinaryFacts.flatMap(f=>entries.get(f.receiptId)!.entry.additional.flatMap(a=>a.kind==='gem'?[a.gem.id]:[])));
  for(const e of l.retention.entries)for(const a of e.additional)if(a.kind==='gem')check(!ordinaryGemIds.has(a.gem.id),'restart claim archive gem collision');
  const envelope:Envelope={schemaVersion:RESTART_CLAIM_SCHEMA,lifecycle:raw.lifecycle,retired,batches,ordinaryFacts};
  check(encode(envelope)===bytes,'restart claim canonical envelope');
  return {envelope,lifecycle:l,claimRevision:batches.length,inventory,resources,claims:claims.sort((a,b)=>a.receiptId<b.receiptId?-1:a.receiptId>b.receiptId?1:0),expiredOrdinaryIds:expiredKillIds.filter(id=>!selected.has(id)),pendingMilestoneIds:l.retention.entries.map(e=>e.fact.receiptId).filter(id=>!selected.has(id))};
}
/** From one validated terminal checkpoint, execute the authoritative restart
 * on a private V5 store, then publish only after exact permanent parity. */
export function commitNativeRestart(store:ProfileAtomicStore,cmd:RestartCommand,c:ProfileContent,stashCapacity:number):Result{
  exact(cmd,'action,claimRevision,kind,profileId,sourceRevision');
  check(cmd.kind==='gameplay'&&typeof cmd.profileId==='string'&&object(cmd.action)&&cmd.action.kind==='restart'&&safeInt(cmd.sourceRevision,0,Number.MAX_SAFE_INTEGER-1)&&safeInt(cmd.claimRevision,0,MAX_CLAIM_RECEIPTS),'restart claim command');
  exact(cmd.action,'kind,seed');check(safeInt(cmd.action.seed,0,0xffffffff),'restart claim seed');
  const before=store.read(),raw=parseCheckpoint(before,MAX_RESTART_CLAIM_CHARS);
  if(raw.schemaVersion===RESTART_CLAIM_SCHEMA){
    const state=readRestartClaimJournal(before,c,stashCapacity);
    check(state.lifecycle.save.profileId===cmd.profileId&&state.lifecycle.save.revision===cmd.sourceRevision+1&&state.claimRevision===cmd.claimRevision&&state.lifecycle.last?.action===canonical(cmd.action)&&store.read()===before,'restart claim stale retry');return {status:'already-committed',state,receipts:[]};
  }
  check(raw.schemaVersion===DEATH_CLAIM_SCHEMA,'restart requires death checkpoint');
  const prior=readDeathClaimJournal(before,c,stashCapacity),l=prior.lifecycle,t=profileTowerSnapshot(l.save,c);
  check(l.save.profileId===cmd.profileId&&l.save.revision===cmd.sourceRevision&&prior.claimRevision===cmd.claimRevision,'restart claim identity/revision');
  check(l.death!==null&&l.last!==null,'restart claim disposition');
  const retired:Retired={scope:{profileId:l.save.profileId,runNumber:t.runNumber,runSeed:t.runSeed,floor:t.floor,encounterSerial:t.replaySerial},retiredBefore:l.save.ledger.retiredKills,excludedKillIds:l.death.excludedKillIds,expiredKillIds:l.death.expiredKillIds,freshKillIds:l.last.receipts.filter(r=>r.kind==='kill').map(r=>r.id).sort()};
  const scratch=new MemoryLifecycleJournalStore(prior.envelope.lifecycle,c),out=commitLifecycleProfileAction(scratch,cmd.sourceRevision,cmd.action,c);
  check(out.status==='committed'&&out.receipts.length===0&&same(out.journal.save.profile,l.save.profile)&&same(out.journal.save.survival,l.save.survival)&&same(out.journal.retention,l.retention)&&same(out.journal.save.ledger.firstClearIds,l.save.ledger.firstClearIds),'restart claim progression parity');
  const next=encode({schemaVersion:RESTART_CLAIM_SCHEMA,lifecycle:canonical(out.journal),retired,batches:prior.envelope.batches,ordinaryFacts:prior.envelope.ordinaryFacts}),state=readRestartClaimJournal(next,c,stashCapacity);
  check(same(state.inventory,prior.inventory)&&same(state.resources,prior.resources)&&same(state.claims,prior.claims)&&same(state.pendingMilestoneIds,prior.pendingMilestoneIds)&&same(state.expiredOrdinaryIds,prior.expiredOrdinaryIds),'restart claim asset parity');
  check(store.compareAndSwap(before,next),'restart claim compare-and-swap conflict');return {status:'committed',state,receipts:[]};
}
