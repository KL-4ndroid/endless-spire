import { canonical, check, object, parseCheckpoint, safeInt } from './checkpoint.ts';
import { readClaimTransactions, commitClaimTransaction, MAX_CLAIM_TRANSACTION_CHARS, type ClaimTransactionJournal, type ClaimAck } from './claim-transaction.ts';
import { planClaimLifecycleRebase } from './claim-rebase.ts';
import { commitExplicitPickup, type PickupCommand } from './explicit-pickup.ts';
import { profileTowerSnapshot, type ProfileAction, type ProfileContent, type Receipt } from './profile.ts';
import { MAX_CLAIM_RECEIPTS } from './reward-claim.ts';
import type { ProfileAtomicStore } from './profile-transaction.ts';

// Distinct staged envelope: old V5/V6 writers must fail closed. The inner
// V6 journal remains recomputable from actual encounter evidence and ordered
// claim batches. No retirement/compaction or browser persistence in this batch.
export const NATIVE_CLAIM_SCHEMA=7;
export const MAX_NATIVE_CLAIM_CHARS=MAX_CLAIM_TRANSACTION_CHARS*2+16384;
type GameCommand=Readonly<{kind:'gameplay';profileId:string;sourceRevision:number;claimRevision:number;action:ProfileAction}>;
export type NativeCommand=PickupCommand|GameCommand;
type Marker=Readonly<{kind:'pickup'|'gameplay';sourceRevision:number;claimRevision:number;payload:string}>;
type Envelope=Readonly<{schemaVersion:typeof NATIVE_CLAIM_SCHEMA;inner:string;last:Marker|null}>;
export type NativeClaimJournal=Readonly<{envelope:Envelope;journal:ClaimTransactionJournal}>;
type Result=Readonly<{status:'committed'|'already-committed';state:NativeClaimJournal;receipts:readonly Receipt[];pickupAck:ClaimAck|null}>;
const same=(a:unknown,b:unknown)=>canonical(a)===canonical(b);
function exact(v:unknown,keys:string):asserts v is Record<string,unknown>{check(object(v)&&Object.keys(v).sort().join(',')===keys,'native fields');}
function ids(raw:unknown):string[]{
  check(Array.isArray(raw)&&raw.length>0&&raw.length<=MAX_CLAIM_RECEIPTS&&raw.every(id=>typeof id==='string'&&id.length>0&&id.length<=256)&&new Set(raw).size===raw.length,'native pickup selection');
  return [...raw].sort() as string[];
}
function revisions(source:unknown,claim:unknown){check(safeInt(source,0,Number.MAX_SAFE_INTEGER-1)&&safeInt(claim,0,MAX_CLAIM_RECEIPTS),'native revision');}
function innerText(j:ClaimTransactionJournal){return canonical(j.batches.length?j:j.base);}
function encode(e:Envelope){const s=canonical(e);check(s.length<=MAX_NATIVE_CLAIM_CHARS,'native size');return s;}
function scratch(initial:string):ProfileAtomicStore{
  let value=initial;return {read:()=>value,compareAndSwap:(a,b)=>{if(value!==a)return false;value=b;return true;}};
}
export function readNativeClaimJournal(bytes:string,c:ProfileContent,stashCapacity:number):NativeClaimJournal{
  const raw=parseCheckpoint(bytes,MAX_NATIVE_CLAIM_CHARS);exact(raw,'inner,last,schemaVersion');
  check(raw.schemaVersion===NATIVE_CLAIM_SCHEMA&&typeof raw.inner==='string','native schema');
  const j=readClaimTransactions(raw.inner,c,stashCapacity);
  check(innerText(j)===raw.inner,'native canonical inner');
  if(raw.last!==null){
    const m=raw.last;exact(m,'claimRevision,kind,payload,sourceRevision');
    revisions(m.sourceRevision,m.claimRevision);
    check(typeof m.payload==='string'&&m.payload.length<=65536,'native payload');
    if(m.kind==='gameplay'){
      check(j.base.revision===Number(m.sourceRevision)+1&&j.claimRevision===m.claimRevision&&j.base.lifecycle.last?.revision===j.base.revision&&j.base.lifecycle.last?.action===m.payload,'native gameplay acknowledgement');
      const a:unknown=JSON.parse(m.payload);check(object(a)&&(a.kind==='start'||a.kind==='step'),'native gameplay marker');
    }else{
      check(m.kind==='pickup'&&j.base.revision===m.sourceRevision&&j.claimRevision===Number(m.claimRevision)+1&&canonical(j.batches.at(-1)?.receiptIds)===m.payload,'native pickup acknowledgement');
    }
  }
  const envelope=raw as unknown as Envelope;
  check(encode(envelope)===bytes,'native canonical envelope');
  return {envelope,journal:j};
}
/** Explicit V6 -> staged V7 migration; no payout, no implicit activation.
 * Existing V6 acknowledgements are not carried into the new command protocol. */
export function activateNativeClaimJournal(store:ProfileAtomicStore,profileId:string,sourceRevision:number,claimRevision:number,c:ProfileContent,stashCapacity:number):Readonly<{status:'migrated'|'already-migrated';state:NativeClaimJournal}>{
  revisions(sourceRevision,claimRevision);
  const previous=store.read(),raw=parseCheckpoint(previous,MAX_NATIVE_CLAIM_CHARS);
  if(raw.schemaVersion===NATIVE_CLAIM_SCHEMA){
    const state=readNativeClaimJournal(previous,c,stashCapacity);
    check(state.journal.coverage.profileId===profileId&&state.journal.base.revision===sourceRevision&&state.journal.claimRevision===claimRevision&&state.envelope.last===null,'native migration identity/revision');
    return {status:'already-migrated',state};
  }
  const j=readClaimTransactions(previous,c,stashCapacity);
  check(j.coverage.profileId===profileId&&j.base.revision===sourceRevision&&j.claimRevision===claimRevision,'native migration identity/revision');
  const next=encode({schemaVersion:NATIVE_CLAIM_SCHEMA,inner:innerText(j),last:null}),state=readNativeClaimJournal(next,c,stashCapacity);
  check(store.compareAndSwap(previous,next),'native migration conflict');return {status:'migrated',state};
}
function response(status:Result['status'],state:NativeClaimJournal):Result{
  const j=state.journal,m=state.envelope.last;check(m!==null,'native missing acknowledgement');
  if(m.kind==='gameplay'){const last=j.base.lifecycle.last;check(last!==null,'native missing gameplay acknowledgement');return {status,state,receipts:last.receipts,pickupAck:null};}
  const batch=j.batches.at(-1);check(batch!==undefined,'native missing pickup batch');
  const selected=new Set(batch.receiptIds);
  return {status,state,receipts:[],pickupAck:{profileId:j.coverage.profileId,sourceRevision:j.base.revision,claimRevision:j.claimRevision,receiptIds:[...batch.receiptIds],claims:j.coverage.claims.filter(x=>selected.has(x.receiptId))}};
}
/** Rebuild the V6 evidence on the successor of the SAME encounter.
 * Replay previous accepted claim batches privately, never publish them twice.
 * Bounded by existing per-encounter receipts, no history of individual ticks.
 * All retirement/death/extraction actions remain behind later gates. */
function successor(j:ClaimTransactionJournal,a:ProfileAction,c:ProfileContent,stashCapacity:number):string{
  const before=profileTowerSnapshot(j.base.lifecycle.save,c);
  check((a.kind==='start'&&before.phase==='preparation')||(a.kind==='step'&&before.phase==='fighting'&&before.extractionStartedTick===null),'native gameplay phase');
  const r=planClaimLifecycleRebase(innerText(j),j.coverage.profileId,j.base.revision,j.claimRevision,a,c,stashCapacity);
  const after=profileTowerSnapshot(r.lifecycle.save,c);
  check(['fighting','floor-cleared','completed'].includes(after.phase)&&after.extractionStartedTick===null&&before.runNumber===after.runNumber&&before.runSeed===after.runSeed&&before.floor===after.floor&&before.replaySerial===after.replaySerial&&before.replay===after.replay,'native retirement deferred');
  check(r.lifecycle.save.ledger.retiredKills===j.base.lifecycle.save.ledger.retiredKills&&same(r.lifecycle.retention,j.base.lifecycle.retention)&&same(r.lifecycle.rewards?.pending.scope,j.base.lifecycle.rewards?.pending.scope),'native scope changed');
  const m=scratch(canonical({...j.base,revision:r.lifecycle.save.revision,lifecycle:r.lifecycle}));
  for(let i=0;i<j.batches.length;i++){const b=j.batches[i]!;const x=commitClaimTransaction(m,j.coverage.profileId,r.lifecycle.save.revision,i,b.receiptIds,c,stashCapacity);check(x.status==='committed','native private replay');}
  const rebased=readClaimTransactions(m.read(),c,stashCapacity);
  check(same(rebased.coverage,r.coverage)&&same(rebased.batches,j.batches)&&rebased.claimRevision===j.claimRevision,'native rebase parity');
  return innerText(rebased);
}
export function commitNativeClaimAction(store:ProfileAtomicStore,cmd:NativeCommand,c:ProfileContent,stashCapacity:number):Result{
  check(object(cmd)&&(cmd.kind==='pickup'||cmd.kind==='gameplay'),'native command');
  exact(cmd,cmd.kind==='pickup'?'claimRevision,kind,profileId,receiptIds,sourceRevision':'action,claimRevision,kind,profileId,sourceRevision');
  revisions(cmd.sourceRevision,cmd.claimRevision);check(typeof cmd.profileId==='string'&&cmd.profileId.length>0,'native identity');
  let payload:string;
  if(cmd.kind==='pickup')payload=canonical(ids(cmd.receiptIds));
  else{check(object(cmd.action)&&(cmd.action.kind==='start'||cmd.action.kind==='step'),'native action not enabled');payload=canonical(cmd.action);check(payload.length<=4096,'native action size');}
  const marker:Marker={kind:cmd.kind,sourceRevision:cmd.sourceRevision,claimRevision:cmd.claimRevision,payload};
  const previous=store.read(),state=readNativeClaimJournal(previous,c,stashCapacity),j=state.journal;
  check(j.coverage.profileId===cmd.profileId,'native profile identity');
  if(same(state.envelope.last,marker)){check(store.read()===previous,'native retry changed');return response('already-committed',state);}
  check(j.base.revision===cmd.sourceRevision&&j.claimRevision===cmd.claimRevision,'native stale revision');
  let inner:string;
  if(cmd.kind==='pickup'){
    const m=scratch(state.envelope.inner),r=commitExplicitPickup(m,{...cmd,receiptIds:JSON.parse(payload) as string[]},c,stashCapacity);
    check(r.status==='committed','native pickup not new');inner=innerText(r.journal);
  }else inner=successor(j,JSON.parse(payload) as ProfileAction,c,stashCapacity);
  const next=encode({schemaVersion:NATIVE_CLAIM_SCHEMA,inner,last:marker}),nextState=readNativeClaimJournal(next,c,stashCapacity);
  check(store.compareAndSwap(previous,next),'native compare-and-swap conflict');return response('committed',nextState);
}
