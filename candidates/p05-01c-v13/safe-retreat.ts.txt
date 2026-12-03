import {canonical,check,object,parseCheckpoint,safeInt} from './checkpoint.ts';
import {readThirdScopeJournal,MAX_THIRD_SCOPE_CHARS,type ThirdScopeState} from './third-scope-claim.ts';
import {planRetirementEvidence} from './retirement-evidence.ts';
import {profileTowerSnapshot,type ProfileContent,type Receipt} from './profile.ts';
import type {LifecycleJournal,ProfileAtomicStore} from './profile-transaction.ts';
import {MAX_CLAIM_RECEIPTS,type ClaimRecord} from './reward-claim.ts';
import type {InventoryState} from './inventory.ts';

// Bounded safe-retreat proof for one validated V12 source. Retain exactly one
// source checkpoint, recompute its deterministic successor, never grant loot.
// No recursive writer, extraction channel or next-run activation yet.
export const SAFE_RETREAT_SCHEMA=13;
export const MAX_SAFE_RETREAT_CHARS=2*MAX_THIRD_SCOPE_CHARS+16384;
type Envelope=Readonly<{schemaVersion:typeof SAFE_RETREAT_SCHEMA;source:string;sourceRevision:number;claimRevision:number}>;
type Command=Readonly<{kind:'gameplay';profileId:string;sourceRevision:number;claimRevision:number;action:Readonly<{kind:'retreat'}>}>;
export type SafeRetreatState=Readonly<{envelope:Envelope;source:ThirdScopeState;lifecycle:LifecycleJournal;claimRevision:number;inventory:InventoryState;resources:Readonly<Record<string,number>>;claims:readonly ClaimRecord[];pendingMilestoneIds:readonly string[];expiredOrdinaryIds:readonly string[];receipts:readonly Receipt[]}>;
type Result=Readonly<{status:'committed'|'already-committed';state:SafeRetreatState;receipts:readonly Receipt[]}>;
const same=(a:unknown,b:unknown)=>canonical(a)===canonical(b);
const sorted=(ids:readonly string[])=>[...ids].sort();
function encode(e:Envelope){const text=canonical(e);check(text.length<=MAX_SAFE_RETREAT_CHARS,'safe retreat size');return text;}
function derive(e:Envelope,c:ProfileContent,cap:number):SafeRetreatState{
  const source=readThirdScopeJournal(e.source,c,cap),j=source.current.journal,l=j.base.lifecycle;
  const before=profileTowerSnapshot(l.save,c);
  check(l.save.revision===e.sourceRevision&&source.claimRevision===e.claimRevision,'safe retreat revision');
  check(['preparation','floor-cleared','completed'].includes(before.phase)&&before.extractionStartedTick===null,'safe retreat requires safe phase');
  const out=planRetirementEvidence(source.envelope.current,l.save.profileId,l.save.revision,j.claimRevision,{kind:'retreat'},c,cap);
  const next=out.successor.lifecycle,after=profileTowerSnapshot(next.save,c);
  check(out.kind==='retreat'&&next.retreat!==undefined&&next.death===null&&next.save.revision===l.save.revision+1&&next.save.profileId===l.save.profileId&&next.save.contentVersion===l.save.contentVersion,'safe retreat transition');
  check(after.phase==='preparation'&&after.floor===1&&after.runNumber===before.runNumber+1&&after.runSeed===((before.runSeed^Math.imul(after.runNumber,0x9e3779b9))>>>0)&&after.extractionStartedTick===null,'safe retreat next run');
  check(same(next.save.profile,l.save.profile)&&same(next.save.survival,l.save.survival)&&same(next.save.ledger.firstClearIds,l.save.ledger.firstClearIds)&&next.save.ledger.activeKillIds.length===0&&next.save.ledger.retiredKills===l.save.ledger.retiredKills+l.save.ledger.activeKillIds.length,'safe retreat progression parity');
  check(same(out.successor.coverage.inventory,j.coverage.inventory)&&same(out.successor.coverage.resources,j.coverage.resources)&&same(out.successor.coverage.claims,j.coverage.claims),'safe retreat local asset parity');
  const claimed=new Set(source.claims.map(r=>r.receiptId));
  const priorExpired=new Set(source.expiredOrdinaryIds);
  const expiredOrdinaryIds=sorted([...source.expiredOrdinaryIds,...out.expiredOrdinaryIds]);
  check(new Set(expiredOrdinaryIds).size===expiredOrdinaryIds.length&&expiredOrdinaryIds.every(id=>!claimed.has(id)),'safe retreat expired rights');
  const active=new Map((l.rewards?.pending.entries??[]).map(x=>[x.fact.receiptId,x.fact.kind]));
  const expectedExpired=sorted([...source.expiredOrdinaryIds,...source.remainingActiveReceiptIds.filter(id=>active.get(id)==='kill')]);
  check(same(expiredOrdinaryIds,expectedExpired),'safe retreat expiry parity');
  const pendingMilestoneIds=sorted(out.pendingMilestoneIds.filter(id=>!claimed.has(id)));
  const expectedMilestones=sorted([...source.remainingArchivedReceiptIds,...source.remainingActiveReceiptIds.filter(id=>active.get(id)==='first-clear')]);
  check(same(pendingMilestoneIds,expectedMilestones)&&new Set(pendingMilestoneIds).size===pendingMilestoneIds.length&&pendingMilestoneIds.every(id=>!claimed.has(id)&&!priorExpired.has(id)&&!expiredOrdinaryIds.includes(id)),'safe retreat milestone parity');
  const receipts=out.successor.receipts;
  check(receipts.length===1&&receipts[0]?.kind==='retreat'&&receipts[0].id===l.save.profileId+'/'+before.runNumber+'/retreat','safe retreat acknowledgement');
  return {envelope:e,source,lifecycle:next,claimRevision:source.claimRevision,inventory:source.inventory,resources:source.resources,claims:source.claims,pendingMilestoneIds,expiredOrdinaryIds,receipts};
}
export function readSafeRetreat(bytes:string,c:ProfileContent,cap:number):SafeRetreatState{
  const raw=parseCheckpoint(bytes,MAX_SAFE_RETREAT_CHARS);
  check(object(raw)&&Object.keys(raw).sort().join(',')==='claimRevision,schemaVersion,source,sourceRevision'&&raw.schemaVersion===SAFE_RETREAT_SCHEMA&&typeof raw.source==='string'&&safeInt(raw.sourceRevision,0,Number.MAX_SAFE_INTEGER-1)&&safeInt(raw.claimRevision,0,3*MAX_CLAIM_RECEIPTS),'safe retreat envelope');
  const e:Envelope={schemaVersion:SAFE_RETREAT_SCHEMA,source:raw.source,sourceRevision:raw.sourceRevision,claimRevision:raw.claimRevision};
  check(encode(e)===bytes,'safe retreat canonical');
  return derive(e,c,cap);
}
export function commitSafeRetreat(store:ProfileAtomicStore,cmd:Command,c:ProfileContent,cap:number):Result{
  check(object(cmd)&&Object.keys(cmd).sort().join(',')==='action,claimRevision,kind,profileId,sourceRevision'&&cmd.kind==='gameplay'&&typeof cmd.profileId==='string'&&object(cmd.action)&&Object.keys(cmd.action).join(',')==='kind'&&cmd.action.kind==='retreat'&&safeInt(cmd.sourceRevision,0,Number.MAX_SAFE_INTEGER-1)&&safeInt(cmd.claimRevision,0,3*MAX_CLAIM_RECEIPTS),'safe retreat command');
  const before=store.read(),raw=parseCheckpoint(before,MAX_SAFE_RETREAT_CHARS);
  if(raw.schemaVersion===SAFE_RETREAT_SCHEMA){
    const state=readSafeRetreat(before,c,cap);
    check(state.envelope.sourceRevision===cmd.sourceRevision&&state.claimRevision===cmd.claimRevision&&state.lifecycle.save.profileId===cmd.profileId&&store.read()===before,'safe retreat stale retry');
    return {status:'already-committed',state,receipts:state.receipts};
  }
  const e:Envelope={schemaVersion:SAFE_RETREAT_SCHEMA,source:before,sourceRevision:cmd.sourceRevision,claimRevision:cmd.claimRevision};
  const next=encode(e),state=readSafeRetreat(next,c,cap);
  check(state.lifecycle.save.profileId===cmd.profileId,'safe retreat profile identity');
  check(store.compareAndSwap(before,next),'safe retreat compare-and-swap conflict');
  return {status:'committed',state,receipts:state.receipts};
}
