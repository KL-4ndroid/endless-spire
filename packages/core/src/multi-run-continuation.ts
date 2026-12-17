import {canonical,check,object,parseCheckpoint,safeInt} from './checkpoint.ts';
import {FOURTH_COMBAT_PUBLICATION_SCHEMA,readFourthCombatPublication} from './fourth-combat-publication.ts';
import {MAX_FOURTH_REPLAY_COMMANDS} from './fourth-combat-replay.ts';
import {MAX_FOURTH_COMMAND_CHARS} from './fourth-combat-save.ts';
import {readMultiRunMigration,MAX_MULTI_RUN_MIGRATION_CHARS} from './multi-run-migration.ts';
import {projectMultiRunAssets,projectMultiRunChannelAssets,type MultiRunProjection} from './multi-run-assets.ts';
import {planMultiRunRetirement,type MultiRunRetirement} from './multi-run-retirement.ts';
import {activateNativeClaimJournal,commitNativeClaimAction,type NativeCommand} from './native-claim.ts';
import {planClaimLifecycleRebase} from './claim-rebase.ts';
import {rebuildClaimTransactions} from './claim-transaction.ts';
import {profileTowerSnapshot} from './profile.ts';
import {EXTRACTION_TICKS} from './tower.ts';
import type {ProfileAction,ProfileContent,Receipt} from './profile.ts';
import type {ProfileAtomicStore} from './profile-transaction.ts';
import type {ClaimAck} from './claim-transaction.ts';

// V18.3b first slice: detached reachable command history from canonical
// schema 19. No external writes, cached caller balances, new save schema,
// automatic death retry or floor transition. A terminal extraction uses the
// same retirement proof as a direct terminal action. V18.4 owns bounds.
type RetirementCommand=Readonly<{kind:'retire';profileId:string;sourceRevision:number;claimRevision:number;action:Extract<ProfileAction,{kind:'step'|'retreat'}>;restartSeed:number|null;prepareOnly?:true}>;
type ExtractionAction=Extract<ProfileAction,{kind:'begin-extraction'|'cancel-extraction'|'step'}>;
type ExtractionCommand=Readonly<{kind:'extract';profileId:string;sourceRevision:number;claimRevision:number;actions:readonly ExtractionAction[];restartSeed?:number;prepareOnly?:true}>;
type GameplayCommand=Readonly<Omit<Extract<NativeCommand,{kind:'gameplay'}>,'action'>&{action:Extract<ProfileAction,{kind:'step'|'start'}>}>;
export type MultiRunCommand=Extract<NativeCommand,{kind:'pickup'}>|GameplayCommand|RetirementCommand|ExtractionCommand;
export type MultiRunReplay=Readonly<{state:MultiRunProjection;receipts:readonly Receipt[];pickupAck:ClaimAck|null;retirement:MultiRunRetirement|null}>;
export type MultiRunAck=Readonly<Omit<MultiRunReplay,'state'>>;
const same=(a:unknown,b:unknown)=>canonical(a)===canonical(b);
function scratch(initial:string):ProfileAtomicStore{
 let value=initial;return {read:()=>value,compareAndSwap:(a,b)=>{if(a!==value)return false;value=b;return true;}};
}
function validatedCommands(raw:unknown):readonly MultiRunCommand[]{
 check(Array.isArray(raw)&&raw.length<=MAX_FOURTH_REPLAY_COMMANDS,'multi-run continuation command capacity');
 for(const q of raw){
  check(object(q)&&(q.kind==='gameplay'||q.kind==='pickup'||q.kind==='retire'||q.kind==='extract'),'multi-run continuation command');
  const baseKeys=q.kind==='pickup'?'claimRevision,kind,profileId,receiptIds,sourceRevision':q.kind==='retire'?'action,claimRevision,kind,profileId,restartSeed,sourceRevision':q.kind==='extract'?(Object.hasOwn(q,'restartSeed')?'actions,claimRevision,kind,profileId,restartSeed,sourceRevision':'actions,claimRevision,kind,profileId,sourceRevision'):'action,claimRevision,kind,profileId,sourceRevision';
  const hasPreparation=Object.hasOwn(q,'prepareOnly');
  check(!hasPreparation||((q.kind==='retire'||q.kind==='extract')&&q.prepareOnly===true),'multi-run continuation preparation mode');
  const keys=(hasPreparation?[...baseKeys.split(','),'prepareOnly'].sort().join(','):baseKeys);
  check(Object.keys(q).sort().join(',')===keys&&typeof q.profileId==='string'&&q.profileId.length>0&&safeInt(q.sourceRevision,0,Number.MAX_SAFE_INTEGER-1)&&safeInt(q.claimRevision,0,Number.MAX_SAFE_INTEGER),'multi-run continuation command fields');
  if(q.kind==='pickup')check(Array.isArray(q.receiptIds),'multi-run continuation pickup');
  else if(q.kind==='extract'){
   check(Array.isArray(q.actions)&&q.actions.length>=2&&q.actions.length<=EXTRACTION_TICKS+1&&q.actions.every((a,i)=>object(a)&&(i===0?a.kind==='begin-extraction':a.kind==='step'||a.kind==='cancel-extraction')&&canonical(a).length<=4096),'multi-run extraction action sequence');
   check(!Object.hasOwn(q,'restartSeed')||safeInt(q.restartSeed,0,0xffffffff),'multi-run extraction restart seed');
  }else check(object(q.action)&&(q.action.kind==='step'||(q.kind==='retire'&&q.action.kind==='retreat')||(q.kind==='gameplay'&&q.action.kind==='start')),'multi-run continuation action not enabled');
  if(q.kind==='retire')check(q.restartSeed===null||safeInt(q.restartSeed,0,0xffffffff),'multi-run continuation restart seed');
 }
 const bytes=canonical(raw);check(bytes.length<=MAX_FOURTH_COMMAND_CHARS,'multi-run continuation command size');
 return JSON.parse(bytes) as MultiRunCommand[];
}
/** Execute one complete channel inside detached memory.
 * Every control/tick uses the existing V5/V6 rebase, never invents receipts.
 * The local native marker is reset only after rebuilding the same encounter
 * with all original ordered claim batches; final global projection is checked.
 * Terminal ticks are recomputed by the existing retirement kernel from the
 * exact validated pre-tick channel cursor, never from caller-supplied assets. */
function endedExtraction(anchor:MultiRunProjection,state:MultiRunProjection,q:ExtractionCommand,c:ProfileContent,cap:number):Readonly<{state:MultiRunProjection;receipts:readonly Receipt[];retirement:MultiRunRetirement|null}>{
 const j=state.native.journal,l=j.base.lifecycle,t=profileTowerSnapshot(l.save,c);
 check(t.phase==='fighting'&&t.extractionStartedTick===null,'multi-run extraction source phase');
 let inner=state.native.envelope.inner,revision=j.base.revision;
 let receipts:Receipt[]=[];
 for(let i=0;i<q.actions.length;i++){
  const a=q.actions[i]!;
  const r=planClaimLifecycleRebase(inner,q.profileId,revision,j.claimRevision,a,c,cap),z=r.lifecycle,u=profileTowerSnapshot(z.save,c);
  check(z.save.revision===revision+1&&z.save.profileId===q.profileId&&z.save.contentVersion===l.save.contentVersion,'multi-run extraction successor identity');
  check(same(r.coverage.inventory,j.coverage.inventory)&&same(r.coverage.resources,j.coverage.resources)&&same(r.coverage.claims,j.coverage.claims),'multi-run extraction local asset parity');
  if(z.death!==null||z.retreat!==undefined){
   check(i>0&&i===q.actions.length-1&&a.kind==='step'&&u.extractionStartedTick===null,'multi-run extraction terminal must be last');
   check(z.death!==null?q.restartSeed!==undefined:q.restartSeed===undefined,'multi-run extraction restart seed mode');
   const m=scratch(inner),native=activateNativeClaimJournal(m,q.profileId,revision,j.claimRevision,c,cap);
   check(native.status==='migrated'&&native.state.envelope.last===null,'multi-run extraction terminal cursor');
   const prior=projectMultiRunChannelAssets(anchor,m.read(),c,cap);
   check(same(prior.inventory,state.inventory)&&same(prior.resources,state.resources)&&same(prior.claims,state.claims)&&prior.claimRevision===state.claimRevision&&same(prior.expiredOrdinaryIds,state.expiredOrdinaryIds)&&state.remainingActiveReceiptIds.every(id=>prior.remainingActiveReceiptIds.includes(id))&&same(prior.remainingArchivedReceiptIds,state.remainingArchivedReceiptIds),'multi-run extraction terminal global parity');
   const retirement=planMultiRunRetirement(prior,{profileId:q.profileId,sourceRevision:revision,claimRevision:q.claimRevision,action:a,restartSeed:q.restartSeed??null,...(q.prepareOnly?{prepareOnly:true as const}:{})},c,cap);
   check(same(retirement.terminal,z),'multi-run extraction terminal oracle parity');
   return {state:retirement.state,receipts:[...receipts,...r.receipts],retirement};
  }
  check(u.runNumber===t.runNumber&&u.runSeed===t.runSeed&&u.floor===t.floor&&u.replay===t.replay&&u.replaySerial===t.replaySerial&&z.death===null&&z.retreat===undefined&&['fighting','floor-cleared','completed'].includes(u.phase),'multi-run extraction same scope');
  const channeling=u.extractionStartedTick!==null;
  check(i===q.actions.length-1?!channeling:channeling,'multi-run extraction must end exactly once');
  if(i===0)check(r.receipts.length===0&&same(z.save.profile,l.save.profile)&&same(z.save.survival,l.save.survival)&&same(z.save.ledger,l.save.ledger),'multi-run extraction begin parity');
  if(a.kind==='cancel-extraction')check(u.phase==='fighting'&&!channeling&&r.receipts.length===0,'multi-run extraction cancel parity');
  if(channeling)check(u.arena!==null&&u.extractionStartedTick!==null&&u.arena.tick-u.extractionStartedTick<EXTRACTION_TICKS,'multi-run extraction tick bound');
  revision=z.save.revision;receipts.push(...r.receipts);
  const rebuilt=rebuildClaimTransactions(canonical({...j.base,revision,lifecycle:z}),j.batches,c,cap);
  check(same(rebuilt.coverage,r.coverage)&&same(rebuilt.batches,j.batches)&&rebuilt.claimRevision===j.claimRevision,'multi-run extraction rebase parity');
  inner=canonical(rebuilt.batches.length?rebuilt:rebuilt.base);
 }
 check(q.restartSeed===undefined,'multi-run extraction restart seed mode');
 check(q.prepareOnly===undefined,'multi-run extraction preparation mode requires retirement');
 const m=scratch(inner),native=activateNativeClaimJournal(m,q.profileId,revision,j.claimRevision,c,cap);
 check(native.status==='migrated'&&native.state.envelope.last===null,'multi-run extraction native resume');
 const next=projectMultiRunAssets(anchor,m.read(),c,cap);
 check(same(next.inventory,state.inventory)&&same(next.resources,state.resources)&&same(next.claims,state.claims)&&next.claimRevision===state.claimRevision&&same(next.expiredOrdinaryIds,state.expiredOrdinaryIds)&&state.remainingActiveReceiptIds.every(id=>next.remainingActiveReceiptIds.includes(id))&&same(next.remainingArchivedReceiptIds,state.remainingArchivedReceiptIds),'multi-run extraction global asset/rights parity');
 return {state:next,receipts,retirement:null};
}

/** The only input trust anchor is the canonical legacy migration proof.
 * Rebuild global and local claim revisions separately. Reset the encounter
 * anchor only after native retirement, never after a pickup or ordinary tick.
 * A terminal step uses an explicit retire command with the restart seed. */
export function replayMultiRunContinuationWithAcks(migrationBytes:string,commands:readonly MultiRunCommand[],c:ProfileContent,cap:number):MultiRunReplay & {acknowledgements:readonly MultiRunAck[]}{
 const batch=validatedCommands(commands);
 const raw=parseCheckpoint(migrationBytes,MAX_MULTI_RUN_MIGRATION_CHARS);
 check(Array.isArray(raw.commands)&&raw.commands.length+batch.reduce((n,q)=>n+(q.kind==='extract'?q.actions.length:1),0)<=MAX_FOURTH_REPLAY_COMMANDS&&canonical([...raw.commands,...batch]).length<=MAX_FOURTH_COMMAND_CHARS,'multi-run continuation combined command capacity');
 const migration=readMultiRunMigration(migrationBytes,c,cap);
 const legacyAnchor=canonical({schemaVersion:FOURTH_COMBAT_PUBLICATION_SCHEMA,source:raw.source,request:raw.request});
 let anchor:MultiRunProjection=readFourthCombatPublication(legacyAnchor,c,cap).start,state=migration.state;
 let receipts:readonly Receipt[]=[],pickupAck:ClaimAck|null=null,retirement:MultiRunRetirement|null=null;
 const acknowledgements:MultiRunAck[]=[];
 const ack=()=>acknowledgements.push({receipts,pickupAck,retirement});
 for(const q of batch){
  const j=state.native.journal;
  check(q.profileId===j.coverage.profileId&&q.sourceRevision===j.base.revision&&q.claimRevision===state.claimRevision&&state.claimRevision===anchor.claimRevision+j.claimRevision,'multi-run continuation stale identity/revision');
  receipts=[];pickupAck=null;retirement=null;
  if(q.kind==='extract'){
   const next=endedExtraction(anchor,state,q,c,cap);
   state=next.state;receipts=next.receipts;retirement=next.retirement;if(retirement!==null)anchor=state;ack();continue;
  }
  if(q.kind==='retire'){
   const {kind:_,...request}=q;
   retirement=planMultiRunRetirement(state,request,c,cap);
   state=retirement.state;anchor=state;receipts=retirement.terminal.last?.receipts??[];
   ack();continue;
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
  state=next;receipts=r.receipts;ack();
 }
 return {state,receipts,pickupAck,retirement,acknowledgements};
}

export function replayMultiRunContinuation(migrationBytes:string,commands:readonly MultiRunCommand[],c:ProfileContent,cap:number):MultiRunReplay{
 const {acknowledgements:_,...result}=replayMultiRunContinuationWithAcks(migrationBytes,commands,c,cap);
 return result;
}
