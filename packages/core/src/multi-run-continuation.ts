import {canonical,check,object,parseCheckpoint,safeInt} from './checkpoint.ts';
import {FOURTH_COMBAT_PUBLICATION_SCHEMA,readFourthCombatPublication} from './fourth-combat-publication.ts';
import {MAX_FOURTH_REPLAY_COMMANDS} from './fourth-combat-replay.ts';
import {MAX_FOURTH_COMMAND_CHARS} from './fourth-combat-save.ts';
import {readMultiRunMigration,MAX_MULTI_RUN_MIGRATION_CHARS} from './multi-run-migration.ts';
import {projectMultiRunAssets,type MultiRunProjection} from './multi-run-assets.ts';
import {planMultiRunRetirement,type MultiRunRetirement} from './multi-run-retirement.ts';
import {commitNativeClaimAction,type NativeCommand} from './native-claim.ts';
import type {ProfileAction,ProfileContent,Receipt} from './profile.ts';
import type {ProfileAtomicStore} from './profile-transaction.ts';
import type {ClaimAck} from './claim-transaction.ts';

// V18.3b first slice: detached reachable command history from canonical
// schema 19. No external writes, cached caller balances, new save schema,
// automatic death retry, extraction or floor transition. V18.4 owns bounds.
type RetirementCommand=Readonly<{kind:'retire';profileId:string;sourceRevision:number;claimRevision:number;action:Extract<ProfileAction,{kind:'step'|'retreat'}>;restartSeed:number|null}>;
export type MultiRunCommand=NativeCommand|RetirementCommand;
export type MultiRunReplay=Readonly<{state:MultiRunProjection;receipts:readonly Receipt[];pickupAck:ClaimAck|null;retirement:MultiRunRetirement|null}>;
const same=(a:unknown,b:unknown)=>canonical(a)===canonical(b);
function scratch(initial:string):ProfileAtomicStore{
 let value=initial;return {read:()=>value,compareAndSwap:(a,b)=>{if(a!==value)return false;value=b;return true;}};
}
function validatedCommands(raw:unknown):readonly MultiRunCommand[]{
 check(Array.isArray(raw)&&raw.length<=MAX_FOURTH_REPLAY_COMMANDS,'multi-run continuation command capacity');
 for(const q of raw){
  check(object(q)&&(q.kind==='gameplay'||q.kind==='pickup'||q.kind==='retire'),'multi-run continuation command');
  const keys=q.kind==='pickup'?'claimRevision,kind,profileId,receiptIds,sourceRevision':q.kind==='retire'?'action,claimRevision,kind,profileId,restartSeed,sourceRevision':'action,claimRevision,kind,profileId,sourceRevision';
  check(Object.keys(q).sort().join(',')===keys&&typeof q.profileId==='string'&&q.profileId.length>0&&safeInt(q.sourceRevision,0,Number.MAX_SAFE_INTEGER-1)&&safeInt(q.claimRevision,0,Number.MAX_SAFE_INTEGER),'multi-run continuation command fields');
  if(q.kind==='pickup')check(Array.isArray(q.receiptIds),'multi-run continuation pickup');
  else check(object(q.action)&&(q.action.kind==='step'||(q.kind==='retire'&&q.action.kind==='retreat')),'multi-run continuation action not enabled');
  if(q.kind==='retire')check(q.restartSeed===null||safeInt(q.restartSeed,0,0xffffffff),'multi-run continuation restart seed');
 }
 const bytes=canonical(raw);check(bytes.length<=MAX_FOURTH_COMMAND_CHARS,'multi-run continuation command size');
 return JSON.parse(bytes) as MultiRunCommand[];
}
/** The only input trust anchor is the canonical legacy migration proof.
 * Rebuild global and local claim revisions separately. Reset the encounter
 * anchor only after native retirement, never after a pickup or ordinary tick.
 * A terminal step uses an explicit retire command with the restart seed. */
export function replayMultiRunContinuation(migrationBytes:string,commands:readonly MultiRunCommand[],c:ProfileContent,cap:number):MultiRunReplay{
 const batch=validatedCommands(commands);
 const migration=readMultiRunMigration(migrationBytes,c,cap);
 const raw=parseCheckpoint(migrationBytes,MAX_MULTI_RUN_MIGRATION_CHARS);
 check(Array.isArray(raw.commands)&&raw.commands.length+batch.length<=MAX_FOURTH_REPLAY_COMMANDS&&canonical([...raw.commands,...batch]).length<=MAX_FOURTH_COMMAND_CHARS,'multi-run continuation combined command capacity');
 const legacyAnchor=canonical({schemaVersion:FOURTH_COMBAT_PUBLICATION_SCHEMA,source:raw.source,request:raw.request});
 let anchor:MultiRunProjection=readFourthCombatPublication(legacyAnchor,c,cap).start,state=migration.state;
 let receipts:readonly Receipt[]=[],pickupAck:ClaimAck|null=null,retirement:MultiRunRetirement|null=null;
 for(const q of batch){
  const j=state.native.journal;
  check(q.profileId===j.coverage.profileId&&q.sourceRevision===j.base.revision&&q.claimRevision===state.claimRevision&&state.claimRevision===anchor.claimRevision+j.claimRevision,'multi-run continuation stale identity/revision');
  receipts=[];pickupAck=null;retirement=null;
  if(q.kind==='retire'){
   const {kind:_,...request}=q;
   retirement=planMultiRunRetirement(state,request,c,cap);
   state=retirement.state;anchor=state;receipts=retirement.terminal.last?.receipts??[];
   continue;
  }
  if(q.kind==='pickup'){
   const allowed=new Set([...state.remainingActiveReceiptIds,...state.remainingArchivedReceiptIds]);
   check(q.receiptIds.every(id=>allowed.has(id)),'multi-run continuation historical or unavailable receipt');
  }
  const m=scratch(canonical(state.native.envelope));
  const r=commitNativeClaimAction(m,{...q,claimRevision:j.claimRevision},c,cap);
  check(r.status==='committed','multi-run continuation non-new command');
  const next=projectMultiRunAssets(anchor,m.read(),c,cap);
  if(q.kind==='gameplay'){
   check(same(next.inventory,state.inventory)&&same(next.resources,state.resources)&&same(next.claims,state.claims)&&next.claimRevision===state.claimRevision,'multi-run continuation gameplay asset parity');
  }else{
   check(r.pickupAck!==null&&next.claimRevision===state.claimRevision+1&&next.claims.length===state.claims.length+q.receiptIds.length,'multi-run continuation pickup parity');
   pickupAck={...r.pickupAck,claimRevision:next.claimRevision};
  }
  state=next;receipts=r.receipts;
 }
 return {state,receipts,pickupAck,retirement};
}
