import { canonical, check, safeInt } from './checkpoint.ts';
import { readClaimTransactions, MAX_CLAIM_TRANSACTION_CHARS } from './claim-transaction.ts';
import { planClaimCoverage, type ClaimCoverage } from './claim-coverage.ts';
import { commitLifecycleProfileAction, MemoryLifecycleJournalStore, type LifecycleJournal } from './profile-transaction.ts';
import { validateInventory, exportInventory } from './inventory.ts';
import type { ProfileAction, ProfileContent, Receipt } from './profile.ts';
import type { PendingEntry } from './pending-rewards.ts';

export const CLAIM_REBASE_VERSION=1;
export type ClaimRebaseCandidate=Readonly<{
  schemaVersion:typeof CLAIM_REBASE_VERSION;sourceRevision:number;claimRevision:number;
  lifecycle:LifecycleJournal;coverage:ClaimCoverage;receipts:readonly Receipt[];
  claimedCurrentKillIds:readonly string[];claimedRetiredKillIds:readonly string[];
}>;
const same=(a:unknown,b:unknown)=>canonical(a)===canonical(b);
const sorted=(xs:readonly string[])=>[...xs].sort();
function entries(l:LifecycleJournal):PendingEntry[]{return [...(l.rewards?.pending.entries??[]),...l.retention.entries];}
function partition(expected:readonly string[],parts:readonly (readonly string[])[],name:string){
  const all=parts.flat();check(new Set(all).size===all.length&&same(sorted(all),sorted(expected)),name+' rebase coverage');
}
/** One detached successor of a validated V6 snapshot. V5 successor is evidence,
 * not a live ownership/entitlement view. Actual V5 action executed on a private
 * memory store, without altering its existing guards. Already committed claims
 * are carried into the sole candidate asset view; the old receipt facts may
 * still exist as V5 evidence but never as live pending or expiry here.
 * Not a persisted format or recursively chainable journal. c.4b+ must make
 * the native transition and pickup publication atomic before enabling gameplay. */
export function planClaimLifecycleRebase(bytes:string,profileId:string,expectedSourceRevision:number,expectedClaimRevision:number,action:ProfileAction,c:ProfileContent,stashCapacity:number):ClaimRebaseCandidate{
  const j=readClaimTransactions(bytes,c,stashCapacity),old=j.base.lifecycle;
  check(safeInt(expectedSourceRevision,0,Number.MAX_SAFE_INTEGER-1)&&safeInt(expectedClaimRevision,0,Number.MAX_SAFE_INTEGER)&&old.save.profileId===profileId&&old.save.revision===expectedSourceRevision&&j.claimRevision===expectedClaimRevision,'rebase identity/revision');
  check(['start','step','retreat','begin-extraction','cancel-extraction','advance','backtrack','restart'].includes(action.kind),'rebase gameplay only');
  const store=new MemoryLifecycleJournalStore(canonical(old),c);
  const result=commitLifecycleProfileAction(store,expectedSourceRevision,action,c),next=result.journal;
  check(result.status==='committed'&&next.save.revision===expectedSourceRevision+1&&next.save.profileId===profileId,'rebase successor');
  const p=old.save.profile,q=next.save.profile;
  check(same(p.equipment,q.equipment)&&same(p.gems,q.gems)&&same(p.resources,q.resources),'legacy ownership changed');
  const context={catalog:c.catalog,definitions:c.definitions,level:q.level,bagCapacity:c.bagCapacity,stashCapacity};
  const inventory=validateInventory(j.coverage.inventory,context);
  check(same(inventory,j.coverage.inventory),'rebase ownership changed');exportInventory(inventory,context);
  // Construct an explicit read-only V6 projection of the successor V5 evidence,
  // never call reward activation or edit its coverage. It is still a V5 save
  // with legacy balances, while live balances are in the rebase coverage.
  const evidence=planClaimCoverage(canonical({...j.base,lifecycle:next,revision:next.save.revision}),next.save.revision,[],c,stashCapacity);
  const prior=new Map(entries(old).map(e=>[e.fact.receiptId,e])),fresh=new Map(entries(next).map(e=>[e.fact.receiptId,e]));
  const claimed=new Set(j.coverage.claims.map(r=>r.receiptId));
  const expired=new Set(evidence.expiredKillIds);
  const currentKills=new Set(next.save.ledger.activeKillIds);
  const claimedCurrentKillIds:string[]=[],claimedRetiredKillIds:string[]=[];
  for(const id of claimed){
    const e=prior.get(id);check(e!==undefined,'rebase claim evidence');
    const after=fresh.get(id);
    if(after)check(same(e,after),'rebase changed claimed bundle');
    if(e.fact.kind==='first-clear')check(after!==undefined,'rebase lost earned milestone');
    else{
      if(currentKills.has(id))claimedCurrentKillIds.push(id);
      else{check(next.save.ledger.retiredKills>old.save.ledger.retiredKills&&expired.has(id),'rebase lost claimed kill');claimedRetiredKillIds.push(id);}
      check(after!==undefined||expired.has(id),'rebase lost claimed evidence');
    }
  }
  for(const id of [...j.coverage.remainingActiveReceiptIds,...j.coverage.remainingArchivedReceiptIds]){
    const e=prior.get(id);check(e!==undefined,'rebase pending evidence');
    const after=fresh.get(id);
    check(after?same(e,after):e.fact.kind==='kill'&&expired.has(id),'rebase lost unclaimed entitlement');
  }
  const remainingActiveReceiptIds=evidence.remainingActiveReceiptIds.filter(id=>!claimed.has(id));
  const remainingArchivedReceiptIds=evidence.remainingArchivedReceiptIds.filter(id=>!claimed.has(id));
  const expiredKillIds=evidence.expiredKillIds.filter(id=>!claimed.has(id));
  const items=new Set([...inventory.equipment.items,...inventory.stash].map(i=>i.id)),gems=new Set(inventory.gems.map(g=>g.id));
  const identities=new Set(j.coverage.claims.flatMap(r=>[...r.dropIds,...r.rewardIds]));
  for(const id of [...remainingActiveReceiptIds,...remainingArchivedReceiptIds]){
    const e=fresh.get(id);check(e!==undefined,'rebase remaining entry');
    for(const drop of e.equipment){check(!items.has(drop.item.id)&&!identities.has(drop.dropId),'rebase item collision');items.add(drop.item.id);identities.add(drop.dropId);}
    for(const a of e.additional){check(!identities.has(a.id),'rebase reward collision');identities.add(a.id);if(a.kind==='gem'){check(!gems.has(a.gem.id),'rebase gem collision');gems.add(a.gem.id);}}
  }
  const expectedOrdinary=next.retreat?[...next.retreat.excludedKillIds,...next.retreat.expiredKillIds]:[...currentKills];
  const isKind=(id:string,kind:'kill'|'first-clear')=>fresh.get(id)?.fact.kind===kind;
  partition(expectedOrdinary,[remainingActiveReceiptIds.filter(id=>isKind(id,'kill')),claimedCurrentKillIds,claimedRetiredKillIds,evidence.historicalKillIds,expiredKillIds],'ordinary');
  const claimedClearIds=[...claimed].filter(id=>prior.get(id)?.fact.kind==='first-clear');
  partition(next.save.ledger.firstClearIds,[evidence.legacyFirstClearIds,remainingActiveReceiptIds.filter(id=>isKind(id,'first-clear')),remainingArchivedReceiptIds.filter(id=>isKind(id,'first-clear')),claimedClearIds],'first clear');
  const coverage:ClaimCoverage={...evidence,inventory,resources:j.coverage.resources,claims:j.coverage.claims,remainingActiveReceiptIds,remainingArchivedReceiptIds,expiredKillIds};
  const candidate:ClaimRebaseCandidate={schemaVersion:CLAIM_REBASE_VERSION,sourceRevision:expectedSourceRevision,claimRevision:expectedClaimRevision,lifecycle:next,coverage,receipts:result.receipts,claimedCurrentKillIds:sorted(claimedCurrentKillIds),claimedRetiredKillIds:sorted(claimedRetiredKillIds)};
  const text=canonical(candidate);check(text.length<=MAX_CLAIM_TRANSACTION_CHARS,'rebase size');return JSON.parse(text) as ClaimRebaseCandidate;
}
/** Verify all detached candidate fields against the original source and action.
 * Not a standalone reader, not a signature and not a proof of lifetime history. */
export function validateClaimLifecycleRebase(raw:unknown,bytes:string,profileId:string,sourceRevision:number,claimRevision:number,action:ProfileAction,c:ProfileContent,stashCapacity:number):ClaimRebaseCandidate{
  const expected=planClaimLifecycleRebase(bytes,profileId,sourceRevision,claimRevision,action,c,stashCapacity);
  check(same(raw,expected),'rebase recomputation mismatch');return expected;
}
