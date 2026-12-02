import { canonical, check, object, safeInt } from './checkpoint.ts';
import { readClaimTransactions, commitClaimTransaction, type ClaimTransactionResult } from './claim-transaction.ts';
import { MAX_CLAIM_RECEIPTS } from './reward-claim.ts';
import { profileTowerSnapshot, type ProfileContent } from './profile.ts';
import type { ProfileAtomicStore } from './profile-transaction.ts';

export type PickupCommand=Readonly<{kind:'pickup';profileId:string;sourceRevision:number;claimRevision:number;receiptIds:readonly string[]}>;
/** Staged explicit pickup for a validated immutable V6 gameplay snapshot.
 * The entire receipt bundle is consumed by the existing whole-record CAS.
 * Phase and entitlement come only from stored evidence, never from the UI.
 * No spatial radius, automatic pickup, lifecycle successor or V5 guard change. */
export function commitExplicitPickup(store:ProfileAtomicStore,raw:PickupCommand,c:ProfileContent,stashCapacity:number):ClaimTransactionResult{
  check(object(raw)&&Object.keys(raw).sort().join(',')==='claimRevision,kind,profileId,receiptIds,sourceRevision'&&raw.kind==='pickup','pickup command fields');
  check(typeof raw.profileId==='string'&&raw.profileId.length>0&&safeInt(raw.sourceRevision,0,Number.MAX_SAFE_INTEGER)&&safeInt(raw.claimRevision,0,MAX_CLAIM_RECEIPTS),'pickup identity/revision');
  check(Array.isArray(raw.receiptIds)&&raw.receiptIds.length>0&&raw.receiptIds.length<=MAX_CLAIM_RECEIPTS&&raw.receiptIds.every(id=>typeof id==='string'&&id.length>0&&id.length<=256)&&new Set(raw.receiptIds).size===raw.receiptIds.length,'pickup selection');
  const ids=[...raw.receiptIds].sort(),profileId=raw.profileId,sourceRevision=raw.sourceRevision,claimRevision=raw.claimRevision;
  const previous=store.read(),j=readClaimTransactions(previous,c,stashCapacity),l=j.base.lifecycle;
  check(j.coverage.profileId===profileId&&j.base.revision===sourceRevision,'pickup source identity/revision');
  const t=profileTowerSnapshot(l.save,c);
  const active=t.phase==='floor-cleared'||t.phase==='completed'||(t.phase==='fighting'&&t.extractionStartedTick===null);
  const archived=t.phase==='preparation';
  check(active||archived,'pickup phase');
  // Include evidence of consumed IDs for exact lost-ack retry; the claim writer
  // still rejects all new requests for consumed IDs or stale revisions.
  const eligible=new Set((active?(l.rewards?.pending.entries??[]):l.retention.entries)
    .filter(e=>t.phase!=='fighting'||e.fact.kind==='kill').map(e=>e.fact.receiptId));
  check(ids.every(id=>eligible.has(id)),'pickup entitlement or phase');
  // Pin validation and actual CAS to identical bytes; do not reread an
  // unchecked snapshot before committing. Only the underlying store publishes.
  const pinned:ProfileAtomicStore={read:()=>previous,compareAndSwap:(before,next)=>{
    check(before===previous,'pickup snapshot changed');
    return store.compareAndSwap(before,next);
  }};
  const result=commitClaimTransaction(pinned,profileId,sourceRevision,claimRevision,ids,c,stashCapacity);
  if(result.status==='already-committed')check(store.read()===previous,'pickup retry snapshot changed');
  return result;
}
