import {canonical,check,object,parseCheckpoint} from './checkpoint.ts';
import {FOURTH_COMBAT_PUBLICATION_SCHEMA,MAX_FOURTH_COMBAT_PUBLICATION_CHARS} from './fourth-combat-publication.ts';
import {MAX_FOURTH_REPLAY_COMMANDS,replayFourthCombat} from './fourth-combat-replay.ts';
import type {NativeCommand} from './native-claim.ts';
import type {ProfileContent} from './profile.ts';
import type {ProfileAtomicStore} from './profile-transaction.ts';

// V17.3b bounded flat successor. Preserve the schema-17 retirement proof,
// append only actual native commands, and derive all balances on every read.
// No recursive predecessor bytes, caller-supplied balances, or new payout path.
export const FOURTH_COMBAT_SAVE_SCHEMA=18;
export const MAX_FOURTH_COMMAND_CHARS=2_000_000;
export const MAX_FOURTH_COMBAT_SAVE_CHARS=MAX_FOURTH_COMBAT_PUBLICATION_CHARS+MAX_FOURTH_COMMAND_CHARS+128;
type Command=Readonly<{expectedBytes:string;commands:readonly NativeCommand[]}>;
type History=Readonly<{anchor:string;commands:readonly NativeCommand[]}>;
type Projection=ReturnType<typeof replayFourthCombat>;
export type FourthCombatSave=Readonly<History&Projection>;
type CommitResult=Readonly<{status:'committed'|'already-committed';state:FourthCombatSave}>;

function commandList(raw:unknown,allowEmpty:boolean):readonly NativeCommand[]{
 check(Array.isArray(raw)&&(allowEmpty||raw.length>0)&&raw.length<=MAX_FOURTH_REPLAY_COMMANDS,'fourth save command capacity');
 for(const cmd of raw){
  check(object(cmd)&&(cmd.kind==='gameplay'||cmd.kind==='pickup'),'fourth save command');
  check(Object.keys(cmd).sort().join(',')===(cmd.kind==='gameplay'?'action,claimRevision,kind,profileId,sourceRevision':'claimRevision,kind,profileId,receiptIds,sourceRevision'),'fourth save command fields');
 }
 const bytes=canonical(raw);check(bytes.length<=MAX_FOURTH_COMMAND_CHARS,'fourth save command size');
 // Canonical snapshot also detaches mutable caller-owned command objects.
 return JSON.parse(bytes) as NativeCommand[];
}
function encode(history:History):string{
 const raw=parseCheckpoint(history.anchor,MAX_FOURTH_COMBAT_PUBLICATION_CHARS);
 const bytes=canonical({...raw,schemaVersion:FOURTH_COMBAT_SAVE_SCHEMA,commands:history.commands});
 check(bytes.length<=MAX_FOURTH_COMBAT_SAVE_CHARS,'fourth save size');return bytes;
}
function decode(bytes:string):History{
 const raw=parseCheckpoint(bytes,MAX_FOURTH_COMBAT_SAVE_CHARS);
 if(raw.schemaVersion===FOURTH_COMBAT_PUBLICATION_SCHEMA){
  check(Object.keys(raw).sort().join(',')==='request,schemaVersion,source'&&bytes.length<=MAX_FOURTH_COMBAT_PUBLICATION_CHARS&&canonical(raw)===bytes,'fourth save anchor');
  return {anchor:bytes,commands:[]};
 }
 check(raw.schemaVersion===FOURTH_COMBAT_SAVE_SCHEMA&&Object.keys(raw).sort().join(',')==='commands,request,schemaVersion,source'&&typeof raw.source==='string','fourth save envelope');
 const commands=commandList(raw.commands,false);
 const anchor=canonical({schemaVersion:FOURTH_COMBAT_PUBLICATION_SCHEMA,source:raw.source,request:raw.request});
 check(anchor.length<=MAX_FOURTH_COMBAT_PUBLICATION_CHARS,'fourth save anchor size');
 const history={anchor,commands};
 check(encode(history)===bytes,'fourth save canonical');return history;
}
function reconstruct(history:History,c:ProfileContent,cap:number):FourthCombatSave{
 return {...history,...replayFourthCombat(history.anchor,history.commands,c,cap)};
}
/** Accept schema 17 as the unmodified starting state; schema 18 requires
 * a nonempty canonical command history, independently replayed from 17. */
export function readFourthCombatSave(bytes:string,c:ProfileContent,cap:number):FourthCombatSave{
 return reconstruct(decode(bytes),c,cap);
}
/** One exact CAS per nonempty batch. Retry is recognized only when the
 * entire current record equals the exact successor of the supplied bytes.
 * A later successor, changed command or conflicting record is not a retry. */
export function commitFourthCombatSave(store:ProfileAtomicStore,cmd:Command,c:ProfileContent,cap:number):CommitResult{
 check(object(cmd)&&Object.keys(cmd).sort().join(',')==='commands,expectedBytes'&&typeof cmd.expectedBytes==='string','fourth save request');
 const batch=commandList(cmd.commands,false),before=store.read(),previous=decode(cmd.expectedBytes);
 const commands=commandList([...previous.commands,...batch],false),history={anchor:previous.anchor,commands},next=encode(history);
 check(before===cmd.expectedBytes||before===next,'fourth save stale source bytes');
 const state=reconstruct(history,c,cap);
 if(before===next){check(store.read()===before,'fourth save retry changed');return {status:'already-committed',state};}
 check(store.compareAndSwap(before,next),'fourth save compare-and-swap conflict');
 return {status:'committed',state};
}
