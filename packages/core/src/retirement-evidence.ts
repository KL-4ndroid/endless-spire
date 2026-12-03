import { canonical, check, safeInt } from './checkpoint.ts';
import { readNativeClaimJournal } from './native-claim.ts';
import { planClaimLifecycleRebase, type ClaimRebaseCandidate } from './claim-rebase.ts';
import { MAX_CLAIM_TRANSACTION_CHARS } from './claim-transaction.ts';
import { MAX_CLAIM_RECEIPTS, type ClaimRecord } from './reward-claim.ts';
import type { PendingEntry } from './pending-rewards.ts';
import { profileTowerSnapshot, type ProfileAction, type ProfileContent } from './profile.ts';

export const RETIREMENT_EVIDENCE_VERSION=1;
export const MAX_RETIREMENT_EVIDENCE_CHARS=MAX_CLAIM_TRANSACTION_CHARS+4_000_000;
type ResourceDelta=Readonly<Record<string,number>>;
type ClaimedBundle=Readonly<{record:ClaimRecord;entry:PendingEntry}>;
export type RetirementEvidence=Readonly<{
  schemaVersion:typeof RETIREMENT_EVIDENCE_VERSION;
  kind:'death'|'retreat';profileId:string;sourceRevision:number;claimRevision:number;successorRevision:number;
  claimedOrdinary:readonly ClaimedBundle[];claimedMilestones:readonly ClaimedBundle[];
  expiredOrdinaryIds:readonly string[];historicalOrdinaryIds:readonly string[];
  pendingMilestoneIds:readonly string[];legacyMilestoneIds:readonly string[];
  claimedResourceDelta:ResourceDelta;
  retiredKillsBefore:number;retiredKillsAfter:number;
  successor:ClaimRebaseCandidate;
}>;
const same=(a:unknown,b:unknown)=>canonical(a)===canonical(b);
const sorted=(xs:readonly string[])=>[...xs].sort();
function partition(expected:readonly string[],parts:readonly (readonly string[])[],label:string){
  const all=parts.flat();check(new Set(all).size===all.length&&same(sorted(all),sorted(expected)),'retirement '+label+' coverage');
}
/** Detached, bounded evidence for ONE actual death or retreat from a validated
 * V7 snapshot. No store writer, no compaction, no persistent schema. Claimed
 * ordinary bundles are retained even when the old pending entry disappears.
 * This is recomputable against the original committed bytes and exact action,
 * not a standalone proof of lifetime ownership or a grant authorization. */
export function planRetirementEvidence(bytes:string,profileId:string,sourceRevision:number,claimRevision:number,action:ProfileAction,c:ProfileContent,stashCapacity:number):RetirementEvidence{
  const state=readNativeClaimJournal(bytes,c,stashCapacity),j=state.journal,old=j.base.lifecycle;
  check(safeInt(sourceRevision,0,Number.MAX_SAFE_INTEGER-1)&&safeInt(claimRevision,0,MAX_CLAIM_RECEIPTS)&&j.coverage.profileId===profileId&&j.base.revision===sourceRevision&&j.claimRevision===claimRevision,'retirement identity/revision');
  check(action.kind==='step'||action.kind==='retreat','retirement action');
  const before=profileTowerSnapshot(old.save,c);
  check(old.rewards!==null&&before.phase!=='defeated','retirement source phase');
  const successor=planClaimLifecycleRebase(state.envelope.inner,profileId,sourceRevision,claimRevision,action,c,stashCapacity);
  const next=successor.lifecycle,after=profileTowerSnapshot(next.save,c);
  const death=next.death,retreat=next.retreat;
  const kind=death?'death':retreat?'retreat':null;
  check(kind!==null&&!(death&&retreat),'retirement transition required');
  if(kind==='death'){
    check(action.kind==='step'&&after.phase==='defeated'&&after.runNumber===before.runNumber&&after.floor===before.floor&&next.save.ledger.retiredKills===old.save.ledger.retiredKills,'retirement death scope');
  }else{
    check(after.phase==='preparation'&&after.floor===1&&after.runNumber===before.runNumber+1&&next.save.ledger.activeKillIds.length===0,'retirement retreat scope');
  }
  const disposition=death??retreat;check(disposition!==undefined&&disposition!==null,'retirement disposition');
  const sourceEntries=new Map([...old.rewards.pending.entries,...old.retention.entries].map(e=>[e.fact.receiptId,e]));
  const claimedOrdinary:ClaimedBundle[]=[],claimedMilestones:ClaimedBundle[]=[];
  const delta:Record<string,number>={};
  const itemMap=new Map([...successor.coverage.inventory.equipment.items,...successor.coverage.inventory.stash].map(i=>[i.id,i]));
  const gemMap=new Map(successor.coverage.inventory.gems.map(g=>[g.id,g]));
  for(const record of j.coverage.claims){
    const entry=sourceEntries.get(record.receiptId);check(entry!==undefined,'retirement missing claimed bundle');
    const bundle={record,entry};
    if(entry.fact.kind==='kill')claimedOrdinary.push(bundle);else claimedMilestones.push(bundle);
    for(const e of entry.equipment)check(same(itemMap.get(e.item.id)??null,e.item),'retirement owned item');
    for(const a of entry.additional){
      if(a.kind==='gem')check(same(gemMap.get(a.gem.id)??null,a.gem),'retirement owned gem');
      else{const n=delta[a.resource]??0;check(safeInt(a.amount,1,Number.MAX_SAFE_INTEGER-n),'retirement resource amount');delta[a.resource]=n+a.amount;}
    }
  }
  check(claimedOrdinary.length+claimedMilestones.length<=MAX_CLAIM_RECEIPTS,'retirement claim capacity');
  const balances:Record<string,number>={...old.save.profile.resources};
  for(const [key,n] of Object.entries(delta)){const prior=balances[key]??0;check(safeInt(prior,0,Number.MAX_SAFE_INTEGER-n),'retirement balance overflow');balances[key]=prior+n;}
  check(same(balances,j.coverage.resources)&&same(balances,successor.coverage.resources)&&same(j.coverage.inventory,successor.coverage.inventory)&&same(j.coverage.claims,successor.coverage.claims),'retirement asset conservation');
  const ordinaryIds=claimedOrdinary.map(x=>x.record.receiptId);
  const expiredOrdinaryIds=sorted(successor.coverage.expiredKillIds),historicalOrdinaryIds=sorted(successor.coverage.historicalKillIds);
  partition([...disposition.excludedKillIds,...disposition.expiredKillIds],[ordinaryIds,expiredOrdinaryIds,historicalOrdinaryIds],'ordinary');
  check(same(sorted(disposition.excludedKillIds),historicalOrdinaryIds)&&same(sorted(disposition.expiredKillIds),sorted([...ordinaryIds,...expiredOrdinaryIds])),'retirement expiry evidence');
  check(same(sorted(ordinaryIds),kind==='death'?successor.claimedCurrentKillIds:successor.claimedRetiredKillIds),'retirement claimed location');
  const pendingMilestoneIds=sorted(successor.coverage.remainingArchivedReceiptIds),legacyMilestoneIds=sorted(successor.coverage.legacyFirstClearIds);
  check(successor.coverage.remainingActiveReceiptIds.length===0,'retirement active rights');
  partition(next.save.ledger.firstClearIds,[pendingMilestoneIds,legacyMilestoneIds,claimedMilestones.map(x=>x.record.receiptId)],'milestone');
  if(kind==='retreat')check(next.save.ledger.retiredKills-old.save.ledger.retiredKills===ordinaryIds.length+expiredOrdinaryIds.length+historicalOrdinaryIds.length,'retirement count');
  const evidence:RetirementEvidence={schemaVersion:RETIREMENT_EVIDENCE_VERSION,kind,profileId,sourceRevision,claimRevision,successorRevision:next.save.revision,claimedOrdinary,claimedMilestones,expiredOrdinaryIds,historicalOrdinaryIds,pendingMilestoneIds,legacyMilestoneIds,claimedResourceDelta:delta,retiredKillsBefore:old.save.ledger.retiredKills,retiredKillsAfter:next.save.ledger.retiredKills,successor};
  const text=canonical(evidence);check(text.length<=MAX_RETIREMENT_EVIDENCE_CHARS,'retirement evidence size');return JSON.parse(text) as RetirementEvidence;
}
/** Recompute all evidence; source and action must be provided by trusted caller. */
export function validateRetirementEvidence(raw:unknown,bytes:string,profileId:string,sourceRevision:number,claimRevision:number,action:ProfileAction,c:ProfileContent,stashCapacity:number):RetirementEvidence{
  const expected=planRetirementEvidence(bytes,profileId,sourceRevision,claimRevision,action,c,stashCapacity);
  check(same(raw,expected),'retirement evidence recomputation mismatch');return expected;
}
