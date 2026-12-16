import {canonical,check,object,parseCheckpoint} from './checkpoint.ts';
import {MULTI_RUN_MIGRATION_SCHEMA,MAX_MULTI_RUN_MIGRATION_CHARS} from './multi-run-migration.ts';
import {MAX_FOURTH_REPLAY_COMMANDS} from './fourth-combat-replay.ts';
import {MAX_FOURTH_COMMAND_CHARS} from './fourth-combat-save.ts';
import {replayMultiRunContinuationWithAcks,type MultiRunCommand,type MultiRunAck} from './multi-run-continuation.ts';
import type {MultiRunProjection} from './multi-run-assets.ts';
import type {ProfileAtomicStore} from './profile-transaction.ts';
import type {ProfileContent} from './profile.ts';
export type {MultiRunCommand,MultiRunAck} from './multi-run-continuation.ts';

// One persisted record, no cached balances or ACK authority. The flat legacy
// proof is unchanged; batch boundaries recover all ACKs of the last CAS.
export const MULTI_RUN_SAVE_SCHEMA=20;
export const MAX_MULTI_RUN_SAVE_CHARS=MAX_MULTI_RUN_MIGRATION_CHARS+MAX_FOURTH_COMMAND_CHARS+2048;
type History=Readonly<{migration:string;batches:readonly (readonly MultiRunCommand[])[]}>;
export type MultiRunSave=Readonly<{bytes:string;state:MultiRunProjection;acknowledgements:readonly MultiRunAck[]}>;
export type MultiRunSaveRequest=Readonly<{expectedBytes:string;commands:readonly MultiRunCommand[]}>;
export type MultiRunSaveResult=Readonly<{status:'committed'|'already-committed';save:MultiRunSave}>;
function batches(raw:unknown):History['batches']{
 check(Array.isArray(raw)&&raw.length<=MAX_FOURTH_REPLAY_COMMANDS&&raw.every(b=>Array.isArray(b)&&b.length>0&&b.length<=MAX_FOURTH_REPLAY_COMMANDS),'multi-run save batch shape');
 check(raw.reduce((n,b)=>n+b.length,0)<=MAX_FOURTH_REPLAY_COMMANDS,'multi-run save command capacity');
 const text=canonical(raw);check(text.length<=MAX_FOURTH_COMMAND_CHARS+1024,'multi-run save batch size');
 return JSON.parse(text) as History['batches'];
}
function encode(h:History):string{
 const raw=parseCheckpoint(h.migration,MAX_MULTI_RUN_MIGRATION_CHARS);
 const text=canonical({...raw,schemaVersion:MULTI_RUN_SAVE_SCHEMA,batches:h.batches});
 check(text.length<=MAX_MULTI_RUN_SAVE_CHARS,'multi-run save size');return text;
}
function decode(bytes:string):History{
 const raw=parseCheckpoint(bytes,MAX_MULTI_RUN_SAVE_CHARS);
 if(raw.schemaVersion===MULTI_RUN_MIGRATION_SCHEMA)return {migration:bytes,batches:[]};
 check(raw.schemaVersion===MULTI_RUN_SAVE_SCHEMA&&Object.keys(raw).sort().join(',')==='batches,commands,legacySchema,request,schemaVersion,source','multi-run save envelope');
 const {batches:stored,...anchor}=raw;
 const h={migration:canonical({...anchor,schemaVersion:MULTI_RUN_MIGRATION_SCHEMA}),batches:batches(stored)};
 check(h.batches.length>0&&encode(h)===bytes,'multi-run save canonical');return h;
}
function reconstruct(bytes:string,h:History,c:ProfileContent,cap:number):MultiRunSave{
 const r=replayMultiRunContinuationWithAcks(h.migration,h.batches.flat(),c,cap);
 const n=h.batches.at(-1)?.length??0;
 return {bytes,state:r.state,acknowledgements:n?r.acknowledgements.slice(-n):[]};
}
/** Read-only cold reload. Schema 19 is accepted without implicit rewriting;
 * schemas 17/18 must explicitly migrate through the existing migration API. */
export function readMultiRunSave(bytes:string,c:ProfileContent,cap:number):MultiRunSave{
 return reconstruct(bytes,decode(bytes),c,cap);
}
/** Nonempty command batch = one CAS and one ordered ACK array. Exact retry
 * of the most recent whole batch returns historical evidence, not a grant.
 * A later successor or changed batch is stale. On adapter exception reload
 * and retry the identical expected bytes and commands; never auto-rebase. */
export function commitMultiRunSave(store:ProfileAtomicStore,q:MultiRunSaveRequest,c:ProfileContent,cap:number):MultiRunSaveResult{
 check(object(q)&&Object.keys(q).sort().join(',')==='commands,expectedBytes'&&typeof q.expectedBytes==='string','multi-run save request');
 const before=store.read(),prior=decode(q.expectedBytes),nextHistory={migration:prior.migration,batches:batches([...prior.batches,q.commands])};
 const next=encode(nextHistory);
 check(before===q.expectedBytes||before===next,'multi-run save stale source bytes');
 // Replay all reachable history; candidate ACKs are derived, never supplied.
 // Decode the candidate as well, proving cold-reload shape before any write.
 const save=reconstruct(next,decode(next),c,cap);
 if(before===next){check(store.read()===before,'multi-run save retry changed');return {status:'already-committed',save};}
 check(store.compareAndSwap(before,next),'multi-run save compare-and-swap conflict');
 return {status:'committed',save};
}
