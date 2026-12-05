import {canonical,check,object,parseCheckpoint,safeInt} from './checkpoint.ts';
import {readSafeRetreat,SAFE_RETREAT_SCHEMA,MAX_SAFE_RETREAT_CHARS} from './safe-retreat.ts';
import {readCombatExtraction,COMBAT_EXTRACTION_SCHEMA,MAX_COMBAT_EXTRACTION_CHARS} from './combat-extraction.ts';
import {MemoryLifecycleJournalStore,commitLifecycleProfileAction,type LifecycleJournal} from './profile-transaction.ts';
import {profileTowerSnapshot,type ProfileContent} from './profile.ts';
import {MAX_CLAIM_RECEIPTS,type ClaimRecord} from './reward-claim.ts';
import {validateInventory,exportInventory,type InventoryState} from './inventory.ts';

// Detached continuation projection, not a save schema or authorization to write.
// Recompute from exact committed V13/V14 proof. Do not import caller-supplied
// balances/claims, delete evidence, create an extra historical wrapper, or grant
// rewards. A later compact evidence reader and CAS writer must prove parity.
type Request=Readonly<{profileId:string;sourceRevision:number;claimRevision:number;restartSeed:number|null}>;
export type RetirementContinuation=Readonly<{
 kind:'safe-retreat'|'combat-retreat'|'combat-death';
 sourceRevision:number;claimRevision:number;sourceRunNumber:number;
 lifecycle:LifecycleJournal;inventory:InventoryState;resources:Readonly<Record<string,number>>;
 claims:readonly ClaimRecord[];pendingMilestoneIds:readonly string[];expiredOrdinaryIds:readonly string[];
}>;
const same=(a:unknown,b:unknown)=>canonical(a)===canonical(b);
const sorted=(a:readonly string[])=>[...a].sort();
export function planRetirementContinuation(bytes:string,q:Request,c:ProfileContent,cap:number):RetirementContinuation{
 check(object(q)&&Object.keys(q).sort().join(',')==='claimRevision,profileId,restartSeed,sourceRevision'&&typeof q.profileId==='string'&&q.profileId.length>0&&safeInt(q.sourceRevision,0,Number.MAX_SAFE_INTEGER-1)&&safeInt(q.claimRevision,0,3*MAX_CLAIM_RECEIPTS)&&(q.restartSeed===null||safeInt(q.restartSeed,0,0xffffffff)),'continuation request');
 const raw=parseCheckpoint(bytes,Math.max(MAX_SAFE_RETREAT_CHARS,MAX_COMBAT_EXTRACTION_CHARS));
 let kind:RetirementContinuation['kind'],l:LifecycleJournal,inventory:InventoryState,resources:RetirementContinuation['resources'],claims:RetirementContinuation['claims'],pending:readonly string[],expired:readonly string[],claimRevision:number,sourceRunNumber:number;
 if(raw.schemaVersion===SAFE_RETREAT_SCHEMA){
  const old=readSafeRetreat(bytes,c,cap);
  kind='safe-retreat';l=old.lifecycle;inventory=old.inventory;resources=old.resources;claims=old.claims;pending=old.pendingMilestoneIds;expired=old.expiredOrdinaryIds;claimRevision=old.claimRevision;
  sourceRunNumber=profileTowerSnapshot(old.source.current.journal.base.lifecycle.save,c).runNumber;
 }else{
  check(raw.schemaVersion===COMBAT_EXTRACTION_SCHEMA,'continuation terminal schema');
  const old=readCombatExtraction(bytes,c,cap);
  check(old.phase==='dead'||old.phase==='retreated','continuation requires retired encounter');
  kind=old.phase==='dead'?'combat-death':'combat-retreat';l=old.projection.lifecycle;inventory=old.inventory;resources=old.resources;claims=old.claims;pending=old.remainingArchivedReceiptIds;expired=old.expiredOrdinaryIds;claimRevision=old.claimRevision;
  sourceRunNumber=profileTowerSnapshot(old.source.current.journal.base.lifecycle.save,c).runNumber;
  check(old.remainingActiveReceiptIds.length===0,'continuation active rights');
 }
 check(l.save.profileId===q.profileId&&l.save.revision===q.sourceRevision&&claimRevision===q.claimRevision,'continuation identity/revision');
 const t=profileTowerSnapshot(l.save,c),dead=kind==='combat-death';
 check(t.extractionStartedTick===null&&(dead?t.phase==='defeated'&&t.runNumber===sourceRunNumber&&l.death!==null&&l.retreat===undefined:t.phase==='preparation'&&t.floor===1&&t.runNumber===sourceRunNumber+1&&l.death===null&&l.retreat!==undefined),'continuation source disposition');
 let next=l;
 if(dead){
  check(q.restartSeed!==null,'continuation death requires restart seed');
  const m=new MemoryLifecycleJournalStore(canonical(l),c),r=commitLifecycleProfileAction(m,q.sourceRevision,{kind:'restart',seed:q.restartSeed},c);
  check(r.status==='committed'&&r.receipts.length===0&&r.journal.save.revision===q.sourceRevision+1,'continuation restart acknowledgement');
  next=r.journal;
  check(next.save.ledger.retiredKills===l.save.ledger.retiredKills+l.save.ledger.activeKillIds.length,'continuation retired count');
 }else check(q.restartSeed===null,'continuation retreat already restarted');
 const u=profileTowerSnapshot(next.save,c);
 check(u.phase==='preparation'&&u.floor===1&&u.runNumber===sourceRunNumber+1&&u.extractionStartedTick===null&&u.arena===null&&(!dead||u.runSeed===q.restartSeed)&&next.death===null&&next.save.ledger.activeKillIds.length===0&&next.rewards!==null&&next.rewards.pending.entries.length===0,'continuation next preparation');
 check(next.save.profileId===l.save.profileId&&next.save.contentVersion===l.save.contentVersion&&same(next.save.profile,l.save.profile)&&same(next.save.survival,l.save.survival)&&same(next.save.ledger.firstClearIds,l.save.ledger.firstClearIds)&&same(next.retention,l.retention),'continuation progression parity');
 const consumed=new Set(claims.map(x=>x.receiptId)),expiredSet=new Set(expired),archived=new Set(next.retention.entries.map(x=>x.fact.receiptId));
 check(consumed.size===claims.length&&expiredSet.size===expired.length&&expired.every(id=>!consumed.has(id)&&!archived.has(id)),'continuation historical partition');
 const expected=sorted([...archived].filter(id=>!consumed.has(id)));
 check(same(sorted(pending),expected)&&new Set(pending).size===pending.length,'continuation milestone parity');
 const ctx={catalog:c.catalog,definitions:c.definitions,level:next.save.profile.level,bagCapacity:c.bagCapacity,stashCapacity:cap};
 check(same(validateInventory(inventory,ctx),inventory),'continuation inventory parity');exportInventory(inventory,ctx);
 return {kind,sourceRevision:q.sourceRevision,claimRevision,sourceRunNumber,lifecycle:next,inventory,resources,claims,pendingMilestoneIds:expected,expiredOrdinaryIds:sorted(expired)};
}
