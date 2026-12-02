import { canonical, check, object, parseCheckpoint, safeInt } from './checkpoint.ts';
import { readClaimJournal, claimJournalInventory } from './claim-journal.ts';
import { planRewardClaim, MAX_CLAIM_RECEIPTS, type ClaimRecord } from './reward-claim.ts';
import { MAX_INVENTORY_CHARS, type InventoryState } from './inventory.ts';
import type { ProfileContent } from './profile.ts';

export const CLAIM_COVERAGE_VERSION=1;
export const MAX_CLAIM_COVERAGE_CHARS=MAX_INVENTORY_CHARS+2_000_000;
export type ClaimCoverage=Readonly<{
  schemaVersion:typeof CLAIM_COVERAGE_VERSION;profileId:string;sourceRevision:number;
  inventory:InventoryState;resources:Readonly<Record<string,number>>;claims:readonly ClaimRecord[];
  remainingActiveReceiptIds:readonly string[];remainingArchivedReceiptIds:readonly string[];
  historicalKillIds:readonly string[];expiredKillIds:readonly string[];
  legacyFirstClearIds:readonly string[];retiredKillCount:number
}>;
const equal=(a:unknown,b:unknown)=>canonical(a)===canonical(b);
const sorted=(ids:readonly string[])=>[...ids].sort();
function partition(expected:readonly string[],parts:readonly (readonly string[])[],label:string){
  const all=parts.flat();check(new Set(all).size===all.length&&equal(sorted(all),sorted(expected)),label+' coverage');
}
function selection(ids:readonly string[]){
  check(Array.isArray(ids)&&ids.length<=MAX_CLAIM_RECEIPTS&&ids.every(id=>typeof id==='string'&&id.length>0&&id.length<=256)&&new Set(ids).size===ids.length,'coverage selection');
}
/** Detached cumulative projection against one immutable, migration-only V6
 * lifecycle. All claimed IDs are replayed from original entitlements; no caller
 * supplies balances or reward amounts. V5 source entries are evidence, not a
 * second claimable balance. No write, gameplay action, phase permission, or
 * cross-lifecycle ledger yet. Older retired kills only have a count in V5. */
export function planClaimCoverage(baseBytes:string,expectedRevision:number,claimedReceiptIds:readonly string[],c:ProfileContent,stashCapacity:number):ClaimCoverage{
  const j=readClaimJournal(baseBytes,c,stashCapacity),l=j.lifecycle,p=l.save.profile;
  check(safeInt(expectedRevision,0,Number.MAX_SAFE_INTEGER)&&expectedRevision===j.revision,'coverage revision');
  selection(claimedReceiptIds);
  const active=l.rewards?.pending.entries??[],archived=l.retention.entries;
  const available=[...active,...archived],entitlements=new Map(available.map(e=>[e.fact.receiptId,e]));
  check(entitlements.size===available.length,'duplicate entitlement');
  const drops=new Set<string>(),items=new Set(p.equipment.items.map(i=>i.id)),gems=new Set(p.gems.map(g=>g.id));
  for(const entry of available){
    for(const e of entry.equipment){check(e.profileId===l.save.profileId&&!drops.has(e.dropId)&&!items.has(e.item.id),'coverage equipment identity');drops.add(e.dropId);items.add(e.item.id);}
    for(const a of entry.additional){
      check(a.receiptId===entry.fact.receiptId&&!drops.has(a.id),'coverage reward identity');drops.add(a.id);
      if(a.kind==='gem'){check(!gems.has(a.gem.id),'coverage gem identity');gems.add(a.gem.id);}
    }
  }
  const plan=claimedReceiptIds.length?planRewardClaim(canonical(l),j.revision,claimedReceiptIds,c,stashCapacity):null;
  const claims=plan?.claims??[],remainingActiveReceiptIds=plan?.remainingActiveReceiptIds??active.map(e=>e.fact.receiptId),remainingArchivedReceiptIds=plan?.remainingArchivedReceiptIds??archived.map(e=>e.fact.receiptId);
  const consumed=claims.map(x=>x.receiptId);
  partition(available.map(e=>e.fact.receiptId),[remainingActiveReceiptIds,remainingArchivedReceiptIds,consumed],'entitlement');
  const activeKills=new Set(l.save.ledger.activeKillIds),retired=l.retreat;
  const historicalKillIds=sorted(l.death?.excludedKillIds??retired?.excludedKillIds??(l.rewards?.excludedReceiptIds??[]).filter(id=>activeKills.has(id)));
  const expiredKillIds=sorted(l.death?.expiredKillIds??retired?.expiredKillIds??[]);
  const expectedKills=retired?[...retired.excludedKillIds,...retired.expiredKillIds]:[...activeKills];
  const isKill=(id:string)=>entitlements.get(id)?.fact.kind==='kill';
  partition(expectedKills,[remainingActiveReceiptIds.filter(isKill),consumed.filter(isKill),historicalKillIds,expiredKillIds],'ordinary kill');
  const legacyFirstClearIds=l.save.ledger.firstClearIds.slice(0,l.retention.legacyThroughFloor);
  const isClear=(id:string)=>entitlements.get(id)?.fact.kind==='first-clear';
  partition(l.save.ledger.firstClearIds,[legacyFirstClearIds,remainingActiveReceiptIds.filter(isClear),remainingArchivedReceiptIds.filter(isClear),consumed.filter(isClear)],'first clear');
  // A first-clear exclusion in a later encounter is only a scope marker; earned
  // archived entitlement must not be counted as legacy or expired again.
  const result:ClaimCoverage={schemaVersion:CLAIM_COVERAGE_VERSION,profileId:l.save.profileId,sourceRevision:j.revision,inventory:plan?.placement.state??claimJournalInventory(baseBytes,c,stashCapacity),resources:plan?.resources??p.resources,claims,remainingActiveReceiptIds,remainingArchivedReceiptIds,historicalKillIds,expiredKillIds,legacyFirstClearIds,retiredKillCount:l.save.ledger.retiredKills};
  const text=canonical(result);check(text.length<=MAX_CLAIM_COVERAGE_CHARS,'coverage size');return JSON.parse(text) as ClaimCoverage;
}
/** Recompute every field from the trusted baseline and selected receipt IDs.
 * Canonical equality is consistency validation, not a signature or historical
 * reachability proof against coordinated edits of the trusted baseline. */
export function validateClaimCoverage(raw:unknown,baseBytes:string,c:ProfileContent,stashCapacity:number):ClaimCoverage{
  check(object(raw)&&Object.keys(raw).sort().join(',')==='claims,expiredKillIds,historicalKillIds,inventory,legacyFirstClearIds,profileId,remainingActiveReceiptIds,remainingArchivedReceiptIds,resources,retiredKillCount,schemaVersion,sourceRevision','coverage fields');
  check(raw.schemaVersion===CLAIM_COVERAGE_VERSION&&safeInt(raw.sourceRevision,0,Number.MAX_SAFE_INTEGER)&&Array.isArray(raw.claims)&&raw.claims.length<=MAX_CLAIM_RECEIPTS,'coverage header');
  const ids=raw.claims.map(x=>{check(object(x)&&typeof x.receiptId==='string','coverage receipt');return x.receiptId;});
  const expected=planClaimCoverage(baseBytes,raw.sourceRevision,ids,c,stashCapacity);
  const text=canonical(raw);check(text.length<=MAX_CLAIM_COVERAGE_CHARS&&text===canonical(expected),'coverage recomputation mismatch');
  return expected;
}
export function restoreClaimCoverage(text:string,baseBytes:string,c:ProfileContent,stashCapacity:number):ClaimCoverage{
  return validateClaimCoverage(parseCheckpoint(text,MAX_CLAIM_COVERAGE_CHARS),baseBytes,c,stashCapacity);
}
