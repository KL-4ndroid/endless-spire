import {canonical,check,object,parseCheckpoint,safeInt} from './checkpoint.ts';
import {CONTINUATION_PUBLICATION_SCHEMA,MAX_CONTINUATION_PUBLICATION_CHARS,type PublishedContinuation} from './continuation-publication.ts';
import {planFourthCombatStart,type FourthCombatStart} from './fourth-combat-start.ts';
import {MAX_CLAIM_RECEIPTS} from './reward-claim.ts';
import type {ProfileContent} from './profile.ts';
import type {ProfileAtomicStore} from './profile-transaction.ts';

// One bounded fourth-start publication. Reuse the exact V16 terminal proof
// and retirement request, changing only the outer schema tag. No nested V16
// string, caller-supplied balances, independent native writer or tick history.
export const FOURTH_COMBAT_PUBLICATION_SCHEMA=17;
export const MAX_FOURTH_COMBAT_PUBLICATION_CHARS=MAX_CONTINUATION_PUBLICATION_CHARS;
type RetirementRequest=PublishedContinuation['envelope']['request'];
type StartRequest=Parameters<typeof planFourthCombatStart>[1];
type Command=Readonly<StartRequest&{expectedBytes:string}>;
type Envelope=Readonly<{schemaVersion:typeof FOURTH_COMBAT_PUBLICATION_SCHEMA;source:string;request:RetirementRequest}>;
export type PublishedFourthCombat=Readonly<{envelope:Envelope;sourceBytes:string;startRequest:StartRequest;start:FourthCombatStart}>;
type Result=Readonly<{status:'committed'|'already-committed';state:PublishedFourthCombat}>;
const same=(a:unknown,b:unknown)=>canonical(a)===canonical(b);
function validateStart(raw:unknown):StartRequest{
 check(object(raw)&&Object.keys(raw).sort().join(',')==='claimRevision,profileId,sourceRevision'&&typeof raw.profileId==='string'&&raw.profileId.length>0&&safeInt(raw.sourceRevision,0,Number.MAX_SAFE_INTEGER-1)&&safeInt(raw.claimRevision,0,3*MAX_CLAIM_RECEIPTS),'fourth publication start request');
 return {profileId:raw.profileId,sourceRevision:raw.sourceRevision,claimRevision:raw.claimRevision};
}
function validateRetirement(raw:unknown):RetirementRequest{
 check(object(raw)&&Object.keys(raw).sort().join(',')==='claimRevision,profileId,restartSeed,sourceRevision'&&typeof raw.profileId==='string'&&raw.profileId.length>0&&safeInt(raw.sourceRevision,0,Number.MAX_SAFE_INTEGER-1)&&safeInt(raw.claimRevision,0,3*MAX_CLAIM_RECEIPTS)&&(raw.restartSeed===null||safeInt(raw.restartSeed,0,0xffffffff)),'fourth publication retirement request');
 return {profileId:raw.profileId,sourceRevision:raw.sourceRevision,claimRevision:raw.claimRevision,restartSeed:raw.restartSeed};
}
function encode(e:Envelope|PublishedContinuation['envelope']):string{
 const bytes=canonical(e);check(bytes.length<=MAX_FOURTH_COMBAT_PUBLICATION_CHARS,'fourth publication size');return bytes;
}
function decode(bytes:string,schema:typeof CONTINUATION_PUBLICATION_SCHEMA|typeof FOURTH_COMBAT_PUBLICATION_SCHEMA){
 const raw=parseCheckpoint(bytes,MAX_FOURTH_COMBAT_PUBLICATION_CHARS);
 check(Object.keys(raw).sort().join(',')==='request,schemaVersion,source'&&raw.schemaVersion===schema&&typeof raw.source==='string','fourth publication envelope');
 const request=validateRetirement(raw.request),source=raw.source;
 const envelope:Envelope={schemaVersion:FOURTH_COMBAT_PUBLICATION_SCHEMA,source,request};
 const sourceBytes=encode({schemaVersion:CONTINUATION_PUBLICATION_SCHEMA,source,request});
 check((schema===CONTINUATION_PUBLICATION_SCHEMA?sourceBytes:encode(envelope))===bytes,'fourth publication canonical');
 // V16 already restarts a death exactly once; retreat already contains the
 // new preparation. V17.1 independently verifies this derived revision.
 const startRequest=validateStart({profileId:request.profileId,sourceRevision:request.sourceRevision+(request.restartSeed===null?0:1),claimRevision:request.claimRevision});
 return {envelope,sourceBytes,startRequest};
}
function reconstruct(decoded:ReturnType<typeof decode>,c:ProfileContent,cap:number):PublishedFourthCombat{
 const start=planFourthCombatStart(decoded.sourceBytes,decoded.startRequest,c,cap);
 return {...decoded,start};
}
export function readFourthCombatPublication(bytes:string,c:ProfileContent,cap:number):PublishedFourthCombat{
 return reconstruct(decode(bytes,FOURTH_COMBAT_PUBLICATION_SCHEMA),c,cap);
}
export function commitFourthCombatPublication(store:ProfileAtomicStore,cmd:Command,c:ProfileContent,cap:number):Result{
 check(object(cmd)&&Object.keys(cmd).sort().join(',')==='claimRevision,expectedBytes,profileId,sourceRevision'&&typeof cmd.expectedBytes==='string'&&cmd.expectedBytes.length<=MAX_CONTINUATION_PUBLICATION_CHARS,'fourth publication command');
 const request=validateStart({profileId:cmd.profileId,sourceRevision:cmd.sourceRevision,claimRevision:cmd.claimRevision});
 const before=store.read(),raw=parseCheckpoint(before,MAX_FOURTH_COMBAT_PUBLICATION_CHARS);
 if(raw.schemaVersion===FOURTH_COMBAT_PUBLICATION_SCHEMA){
  const decoded=decode(before,FOURTH_COMBAT_PUBLICATION_SCHEMA);
  check(decoded.sourceBytes===cmd.expectedBytes&&same(decoded.startRequest,request),'fourth publication stale retry');
  const state=reconstruct(decoded,c,cap);
  check(store.read()===before,'fourth publication retry changed');
  return {status:'already-committed',state};
 }
 check(before===cmd.expectedBytes,'fourth publication stale source bytes');
 const decoded=decode(before,CONTINUATION_PUBLICATION_SCHEMA);
 check(same(decoded.startRequest,request),'fourth publication identity/revision');
 const next=encode(decoded.envelope),state=reconstruct(decoded,c,cap);
 check(store.compareAndSwap(before,next),'fourth publication compare-and-swap conflict');
 return {status:'committed',state};
}
