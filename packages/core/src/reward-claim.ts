import { canonical, check, safeInt } from './checkpoint.ts';
import { readLifecycleJournal } from './profile-transaction.ts';
import type { ProfileContent } from './profile.ts';
import { inventoryFromLegacy, planInventoryPlacement, exportInventory, type InventoryContext, type PlacementCandidate } from './inventory.ts';
import type { PendingEntry } from './pending-rewards.ts';
import type { Item } from './equipment.ts';
import type { Gem } from './gems.ts';

export const CLAIM_CANDIDATE_VERSION=1;
export const MAX_CLAIM_RECEIPTS=171;
export type ClaimRecord=Readonly<{claimId:string;receiptId:string;source:'active'|'archived';dropIds:readonly string[];itemIds:readonly string[];gemIds:readonly string[];rewardIds:readonly string[]}>;
export type ClaimCandidate=Readonly<{schemaVersion:typeof CLAIM_CANDIDATE_VERSION;profileId:string;sourceRevision:number;placement:PlacementCandidate;resources:Readonly<Record<string,number>>;claims:readonly ClaimRecord[];remainingActiveReceiptIds:readonly string[];remainingArchivedReceiptIds:readonly string[]}>;
/** One detached plan against an entire validated, unconsumed V5 journal.
 * Not a grant or a new journal: replay against identical bytes yields the same
 * candidate, not another entitlement. Only c.3 may persist consumption+assets
 * atomically with CAS and claim coverage. Never chain candidates as balances.
 * Phase policy for actual pickup is deliberately deferred to c.4. */
export function planRewardClaim(journalBytes:string,expectedRevision:number,receiptIds:readonly string[],c:ProfileContent,stashCapacity:number):ClaimCandidate{
  const j=readLifecycleJournal(journalBytes,c),p=j.save.profile;
  check(safeInt(expectedRevision,0,Number.MAX_SAFE_INTEGER)&&expectedRevision===j.save.revision,'claim revision');
  check(Array.isArray(receiptIds)&&receiptIds.length>0&&receiptIds.length<=MAX_CLAIM_RECEIPTS&&receiptIds.every(id=>typeof id==='string'&&id.length>0&&id.length<=256),'claim selection');
  const selected=new Set(receiptIds);check(selected.size===receiptIds.length,'duplicate claim selection');
  const active=j.rewards?.pending.entries??[],archived=j.retention.entries;
  const entries=new Map<string,{entry:PendingEntry;source:ClaimRecord['source']}>();
  const identities=new Set<string>(),itemIds=new Set<string>(),gemIds=new Set<string>();
  for(const [source,list] of [['active',active],['archived',archived]] as const){
    for(const entry of list){
      const id=entry.fact.receiptId;check(!entries.has(id),'duplicate claim entitlement');entries.set(id,{entry,source});
      for(const e of entry.equipment){check(e.profileId===j.save.profileId&&!identities.has(e.dropId)&&!itemIds.has(e.item.id),'claim equipment identity');identities.add(e.dropId);itemIds.add(e.item.id);}
      for(const a of entry.additional){
        check(a.receiptId===id&&!identities.has(a.id),'claim reward identity');identities.add(a.id);
        if(a.kind==='gem'){check(!gemIds.has(a.gem.id),'claim gem identity');gemIds.add(a.gem.id);}
      }
    }
  }
  const context:InventoryContext={catalog:c.catalog,definitions:c.definitions,level:p.level,bagCapacity:c.bagCapacity,stashCapacity};
  const current=inventoryFromLegacy(p.equipment,p.gems,context);
  const resources:Record<string,number>={...p.resources};
  const items:Item[]=[],gems:Gem[]=[],claims:ClaimRecord[]=[];
  for(const receiptId of [...selected].sort()){
    const found=entries.get(receiptId);check(found!==undefined,'receipt not claimable');
    const {entry,source}=found;
    const record:ClaimRecord={claimId:'claim-v1/'+receiptId,receiptId,source,dropIds:entry.equipment.map(e=>e.dropId),itemIds:entry.equipment.map(e=>e.item.id),gemIds:entry.additional.flatMap(a=>a.kind==='gem'?[a.gem.id]:[]),rewardIds:entry.additional.map(a=>a.id)};
    for(const e of entry.equipment)items.push(e.item);
    for(const a of entry.additional){
      if(a.kind==='gem')gems.push(a.gem);
      else{
        check(a.resource==='gold'||a.resource==='craft-shard','unknown resource');
        const previous=Object.hasOwn(resources,a.resource)?resources[a.resource]!:0;
        check(safeInt(previous,0,Number.MAX_SAFE_INTEGER)&&safeInt(a.amount,1,Number.MAX_SAFE_INTEGER-previous),'claim resource overflow');
        resources[a.resource]=previous+a.amount;
      }
    }
    claims.push(record);
  }
  check(Object.keys(resources).length<=128,'claim resource capacity');
  const placement=planInventoryPlacement(current,items,gems,context);
  exportInventory(placement.state,context);
  return JSON.parse(canonical({schemaVersion:CLAIM_CANDIDATE_VERSION,profileId:j.save.profileId,sourceRevision:j.save.revision,placement,resources,claims,remainingActiveReceiptIds:active.map(e=>e.fact.receiptId).filter(id=>!selected.has(id)),remainingArchivedReceiptIds:archived.map(e=>e.fact.receiptId).filter(id=>!selected.has(id))})) as ClaimCandidate;
}
