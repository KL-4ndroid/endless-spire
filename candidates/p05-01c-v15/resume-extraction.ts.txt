import {canonical,check,safeInt} from './checkpoint.ts';
import {readCombatExtraction,MAX_COMBAT_EXTRACTION_CHARS} from './combat-extraction.ts';
import {readThirdScopeJournal,type ThirdScopeState} from './third-scope-claim.ts';
import {rebuildClaimTransactions} from './claim-transaction.ts';
import {activateNativeClaimJournal} from './native-claim.ts';
import {profileTowerSnapshot,type ProfileContent} from './profile.ts';
import type {ProfileAtomicStore} from './profile-transaction.ts';
import {MAX_CLAIM_RECEIPTS} from './reward-claim.ts';

// Same-encounter handoff only. The immutable V11 anchor survives; the bounded
// V14 channel history is discarded only after exact recomputation and parity.
// Caller must supply the exact committed source bytes, including for retry.
// Death and retreat change scope and must use a separate retirement protocol.
type ResumeCommand=Readonly<{profileId:string;sourceRevision:number;claimRevision:number;expectedBytes:string}>;
type Result=Readonly<{status:'committed'|'already-committed';state:ThirdScopeState}>;
const same=(a:unknown,b:unknown)=>canonical(a)===canonical(b);
function scratch(initial:string):ProfileAtomicStore{let value=initial;return {read:()=>value,compareAndSwap:(a,b)=>{if(value!==a)return false;value=b;return true;}};}
export function planExtractionResume(bytes:string,c:ProfileContent,cap:number):Readonly<{bytes:string;state:ThirdScopeState}>{
 const old=readCombatExtraction(bytes,c,cap),l=old.projection.lifecycle,j=old.source.current.journal,t=profileTowerSnapshot(l.save,c);
 check((old.phase==='interrupted'&&t.phase==='fighting'||old.phase==='cleared'&&['floor-cleared','completed'].includes(t.phase))&&t.extractionStartedTick===null&&l.death===null&&l.retreat===undefined,'resume requires same-encounter ended channel');
 const rebuilt=rebuildClaimTransactions(canonical({...j.base,revision:l.save.revision,lifecycle:l}),j.batches,c,cap);
 check(same(rebuilt.coverage,old.projection.coverage)&&same(rebuilt.batches,j.batches)&&rebuilt.claimRevision===j.claimRevision,'resume local parity');
 const m=scratch(canonical(rebuilt.batches.length?rebuilt:rebuilt.base));
 activateNativeClaimJournal(m,l.save.profileId,l.save.revision,j.claimRevision,c,cap);
 const next=canonical({...old.source.envelope,current:m.read(),claimRevision:old.claimRevision}),state=readThirdScopeJournal(next,c,cap);
 check(state.envelope.anchor===old.source.envelope.anchor&&same(state.current.journal.base.lifecycle,l)&&same(state.current.journal.batches,j.batches)&&state.current.envelope.last===null,'resume evidence parity');
 check(state.claimRevision===old.claimRevision&&same(state.inventory,old.inventory)&&same(state.resources,old.resources)&&same(state.claims,old.claims)&&same(state.expiredOrdinaryIds,old.expiredOrdinaryIds)&&same(state.remainingActiveReceiptIds,old.remainingActiveReceiptIds)&&same(state.remainingArchivedReceiptIds,old.remainingArchivedReceiptIds),'resume global parity');
 return {bytes:next,state};
}
export function commitExtractionResume(store:ProfileAtomicStore,cmd:ResumeCommand,c:ProfileContent,cap:number):Result{
 check(typeof cmd==='object'&&cmd!==null&&Object.keys(cmd).sort().join(',')==='claimRevision,expectedBytes,profileId,sourceRevision'&&typeof cmd.profileId==='string'&&cmd.profileId.length>0&&typeof cmd.expectedBytes==='string'&&cmd.expectedBytes.length<=MAX_COMBAT_EXTRACTION_CHARS&&safeInt(cmd.sourceRevision,0,Number.MAX_SAFE_INTEGER)&&safeInt(cmd.claimRevision,0,3*MAX_CLAIM_RECEIPTS),'resume command');
 const before=store.read(),next=planExtractionResume(cmd.expectedBytes,c,cap),j=next.state.current.journal;
 check(j.coverage.profileId===cmd.profileId&&j.base.revision===cmd.sourceRevision&&next.state.claimRevision===cmd.claimRevision,'resume identity/revision');
 if(before===next.bytes){check(store.read()===before,'resume retry changed');return {status:'already-committed',state:next.state};}
 check(before===cmd.expectedBytes,'resume stale source bytes');
 check(store.compareAndSwap(before,next.bytes),'resume compare-and-swap conflict');
 return {status:'committed',state:next.state};
}
