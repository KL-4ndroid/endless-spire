import {canonical,check,object,parseCheckpoint,safeInt} from './checkpoint.ts';
import {MAX_SAFE_RETREAT_CHARS} from './safe-retreat.ts';
import {MAX_COMBAT_EXTRACTION_CHARS} from './combat-extraction.ts';
import {planRetirementContinuation,type RetirementContinuation} from './retirement-continuation.ts';
import type {ProfileAtomicStore} from './profile-transaction.ts';
import type {ProfileContent} from './profile.ts';
import {MAX_CLAIM_RECEIPTS} from './reward-claim.ts';

// One-time fourth-preparation publication gate, NOT a general lifecycle writer.
// Preserve the exact terminal evidence. No derived balances in the envelope;
// no recursive source or gameplay after activation. A later general ledger must
// retain equivalent historical ownership evidence before discarding this proof.
export const CONTINUATION_PUBLICATION_SCHEMA=16;
const MAX_SOURCE_CHARS=Math.max(MAX_SAFE_RETREAT_CHARS,MAX_COMBAT_EXTRACTION_CHARS);
export const MAX_CONTINUATION_PUBLICATION_CHARS=2*MAX_SOURCE_CHARS+16384;
type Request=Parameters<typeof planRetirementContinuation>[1];
type Command=Readonly<Request&{expectedBytes:string}>;
type Envelope=Readonly<{schemaVersion:typeof CONTINUATION_PUBLICATION_SCHEMA;source:string;request:Request}>;
export type PublishedContinuation=Readonly<{envelope:Envelope;continuation:RetirementContinuation}>;
type Result=Readonly<{status:'committed'|'already-committed';state:PublishedContinuation}>;
const same=(a:unknown,b:unknown)=>canonical(a)===canonical(b);
function validateRequest(raw:unknown):Request{
 check(object(raw)&&Object.keys(raw).sort().join(',')==='claimRevision,profileId,restartSeed,sourceRevision'&&typeof raw.profileId==='string'&&raw.profileId.length>0&&safeInt(raw.sourceRevision,0,Number.MAX_SAFE_INTEGER-1)&&safeInt(raw.claimRevision,0,3*MAX_CLAIM_RECEIPTS)&&(raw.restartSeed===null||safeInt(raw.restartSeed,0,0xffffffff)),'publication request');
 return {profileId:raw.profileId,sourceRevision:raw.sourceRevision,claimRevision:raw.claimRevision,restartSeed:raw.restartSeed};
}
function encode(e:Envelope){const bytes=canonical(e);check(bytes.length<=MAX_CONTINUATION_PUBLICATION_CHARS,'publication size');return bytes;}
export function readPublishedContinuation(bytes:string,c:ProfileContent,cap:number):PublishedContinuation{
 const raw=parseCheckpoint(bytes,MAX_CONTINUATION_PUBLICATION_CHARS);
 check(object(raw)&&Object.keys(raw).sort().join(',')==='request,schemaVersion,source'&&raw.schemaVersion===CONTINUATION_PUBLICATION_SCHEMA&&typeof raw.source==='string'&&raw.source.length<=MAX_SOURCE_CHARS,'publication envelope');
 const request=validateRequest(raw.request),envelope:Envelope={schemaVersion:CONTINUATION_PUBLICATION_SCHEMA,source:raw.source,request};
 check(encode(envelope)===bytes,'publication canonical');
 const continuation=planRetirementContinuation(envelope.source,request,c,cap);
 check(continuation.sourceRunNumber===3,'publication bounded fourth preparation');
 return {envelope,continuation};
}
export function commitContinuationPublication(store:ProfileAtomicStore,cmd:Command,c:ProfileContent,cap:number):Result{
 check(object(cmd)&&Object.keys(cmd).sort().join(',')==='claimRevision,expectedBytes,profileId,restartSeed,sourceRevision'&&typeof cmd.expectedBytes==='string'&&cmd.expectedBytes.length<=MAX_SOURCE_CHARS,'publication command');
 const request=validateRequest({profileId:cmd.profileId,sourceRevision:cmd.sourceRevision,claimRevision:cmd.claimRevision,restartSeed:cmd.restartSeed});
 const before=store.read(),raw=parseCheckpoint(before,MAX_CONTINUATION_PUBLICATION_CHARS);
 if(raw.schemaVersion===CONTINUATION_PUBLICATION_SCHEMA){
  const state=readPublishedContinuation(before,c,cap);
  check(state.envelope.source===cmd.expectedBytes&&same(state.envelope.request,request)&&store.read()===before,'publication stale retry');
  return {status:'already-committed',state};
 }
 check(before===cmd.expectedBytes,'publication stale source bytes');
 const next=encode({schemaVersion:CONTINUATION_PUBLICATION_SCHEMA,source:before,request}),state=readPublishedContinuation(next,c,cap);
 check(store.compareAndSwap(before,next),'publication compare-and-swap conflict');return {status:'committed',state};
}
