import {canonical,check,object,parseCheckpoint,safeInt} from './checkpoint.ts';
import {readThirdScopeJournal,MAX_THIRD_SCOPE_CHARS,type ThirdScopeState} from './third-scope-claim.ts';
import {planClaimLifecycleRebase,type ClaimRebaseCandidate} from './claim-rebase.ts';
import {rebuildClaimTransactions} from './claim-transaction.ts';
import {profileTowerSnapshot,type ProfileAction,type ProfileContent,type Receipt} from './profile.ts';
import {EXTRACTION_TICKS} from './tower.ts';
import type {ProfileAtomicStore} from './profile-transaction.ts';
import {MAX_CLAIM_RECEIPTS} from './reward-claim.ts';

// Isolated bounded, single-channel proof. Replay only the accepted control/tick
// actions against the immutable V12 anchor. No pickup during the channel and no
// live successor writer after it ends. Performance and terminal gates pending.
export const COMBAT_EXTRACTION_SCHEMA=14;
export const MAX_COMBAT_EXTRACTION_CHARS=2*MAX_THIRD_SCOPE_CHARS+1_000_000;
type Action=Extract<ProfileAction,{kind:'begin-extraction'|'cancel-extraction'|'step'}>;
type Command=Readonly<{kind:'gameplay';profileId:string;sourceRevision:number;claimRevision:number;action:Action}>;
type Envelope=Readonly<{schemaVersion:typeof COMBAT_EXTRACTION_SCHEMA;source:string;actions:readonly Action[];claimRevision:number}>;
type Phase='channeling'|'interrupted'|'cleared'|'retreated'|'dead';
export type CombatExtractionState=Readonly<{envelope:Envelope;source:ThirdScopeState;projection:ClaimRebaseCandidate;phase:Phase;claimRevision:number;inventory:ThirdScopeState['inventory'];resources:ThirdScopeState['resources'];claims:ThirdScopeState['claims'];remainingActiveReceiptIds:readonly string[];remainingArchivedReceiptIds:readonly string[];expiredOrdinaryIds:readonly string[]}>;
type Result=Readonly<{status:'committed'|'already-committed';state:CombatExtractionState;receipts:readonly Receipt[]}>;
const same=(a:unknown,b:unknown)=>canonical(a)===canonical(b);
const sorted=(ids:readonly string[])=>[...ids].sort();
function action(raw:unknown):Action{
 check(object(raw)&&(raw.kind==='begin-extraction'||raw.kind==='cancel-extraction'||raw.kind==='step'),'extraction action');
 check(canonical(raw).length<=4096,'extraction action size');
 if(raw.kind!=='step')check(Object.keys(raw).join(',')==='kind','extraction control fields');
 return raw as Action; // V5 validates the exact step command and all nested fields.
}
function encode(e:Envelope){const s=canonical(e);check(s.length<=MAX_COMBAT_EXTRACTION_CHARS,'extraction size');return s;}
export function readCombatExtraction(bytes:string,c:ProfileContent,cap:number):CombatExtractionState{
 const raw=parseCheckpoint(bytes,MAX_COMBAT_EXTRACTION_CHARS);
 check(object(raw)&&Object.keys(raw).sort().join(',')==='actions,claimRevision,schemaVersion,source'&&raw.schemaVersion===COMBAT_EXTRACTION_SCHEMA&&typeof raw.source==='string'&&Array.isArray(raw.actions)&&raw.actions.length>=1&&raw.actions.length<=EXTRACTION_TICKS+1&&safeInt(raw.claimRevision,0,3*MAX_CLAIM_RECEIPTS),'extraction envelope');
 const actions=raw.actions.map(action);check(actions[0]?.kind==='begin-extraction'&&actions.slice(1).every(a=>a.kind==='step'||a.kind==='cancel-extraction'),'extraction action sequence');
 const source=readThirdScopeJournal(raw.source,c,cap),j=source.current.journal,l=j.base.lifecycle,t=profileTowerSnapshot(l.save,c);
 check(t.phase==='fighting'&&t.extractionStartedTick===null&&source.claimRevision===raw.claimRevision,'extraction source phase/revision');
 const priorIds=new Set(source.prior.claims.map(r=>r.receiptId)),priorExpired=new Set(source.expiredOrdinaryIds);
 let inner=source.current.envelope.inner,revision=l.save.revision,projection:ClaimRebaseCandidate|undefined,phase:Phase='channeling';
 for(const [i,a] of actions.entries()){
  check(phase==='channeling','extraction already ended');
  const next=planClaimLifecycleRebase(inner,l.save.profileId,revision,j.claimRevision,a,c,cap),z=next.lifecycle,u=profileTowerSnapshot(z.save,c);
  check(z.save.revision===revision+1&&z.save.profileId===l.save.profileId&&z.save.contentVersion===l.save.contentVersion,'extraction successor identity');
  check(same(next.coverage.inventory,j.coverage.inventory)&&same(next.coverage.resources,j.coverage.resources)&&same(next.coverage.claims,j.coverage.claims),'extraction local asset parity');
  const retreated=next.receipts.some(r=>r.kind==='retreat'),dead=u.phase==='defeated';
  if(retreated){
   check(!dead&&a.kind==='step'&&z.retreat!==undefined&&z.death===null&&u.phase==='preparation'&&u.floor===1&&u.runNumber===t.runNumber+1&&u.extractionStartedTick===null&&same(z.save.survival,l.save.survival)&&z.save.profile.deathCount===l.save.profile.deathCount,'extraction retreat parity');phase='retreated';
  }else{
   check(u.runNumber===t.runNumber&&u.runSeed===t.runSeed&&u.floor===t.floor&&u.replaySerial===t.replaySerial&&u.replay===t.replay,'extraction same scope');
   if(dead){check(a.kind==='step'&&z.death!==null&&z.retreat===undefined&&u.extractionStartedTick===null&&z.save.profile.deathCount===l.save.profile.deathCount+1&&z.save.survival.frontier===0&&z.save.survival.cycle===l.save.survival.cycle+1,'extraction death parity');phase='dead';}
   else if(u.phase==='floor-cleared'||u.phase==='completed'){check(u.extractionStartedTick===null,'extraction clear parity');phase='cleared';}
   else {check(u.phase==='fighting','extraction fighting phase');phase=u.extractionStartedTick===null?'interrupted':'channeling';}
  }
  if(i===0)check(phase==='channeling'&&next.receipts.length===0&&same(z.save.profile,l.save.profile)&&same(z.save.survival,l.save.survival)&&same(z.save.ledger,l.save.ledger),'extraction begin parity');
  if(a.kind==='cancel-extraction')check(phase==='interrupted'&&next.receipts.length===0,'extraction cancel parity');
  if(phase==='channeling')check(u.arena!==null&&u.extractionStartedTick!==null&&u.arena.tick-u.extractionStartedTick<EXTRACTION_TICKS,'extraction tick bound');
  // Verify pending reward identities globally against the retired scopes. The
  // same-scope rebase already validates collisions with current owned assets.
  const itemIds=new Set([...source.prior.inventory.equipment.items,...source.prior.inventory.stash].map(x=>x.id)),gemIds=new Set(source.prior.inventory.gems.map(x=>x.id)),rewardIds=new Set(source.prior.claims.flatMap(x=>[...x.dropIds,...x.rewardIds]));
  for(const e of [...(z.rewards?.pending.entries??[]),...z.retention.entries]){
   const id=e.fact.receiptId;check(!priorExpired.has(id),'extraction expired entitlement');
   if(priorIds.has(id)){check(e.fact.kind==='first-clear'&&l.retention.entries.some(old=>same(old,e)),'extraction prior evidence');continue;}
   for(const d of e.equipment){check(!itemIds.has(d.item.id)&&!rewardIds.has(d.dropId),'extraction item collision');itemIds.add(d.item.id);rewardIds.add(d.dropId);}
   for(const r of e.additional){check(!rewardIds.has(r.id),'extraction reward collision');rewardIds.add(r.id);if(r.kind==='gem'){check(!gemIds.has(r.gem.id),'extraction gem collision');gemIds.add(r.gem.id);}}
  }
  projection=next;revision=z.save.revision;
  if(phase==='channeling'){
   const rebuilt=rebuildClaimTransactions(canonical({...j.base,revision,lifecycle:z}),j.batches,c,cap);
   check(same(rebuilt.coverage,next.coverage)&&rebuilt.claimRevision===j.claimRevision&&same(rebuilt.batches,j.batches),'extraction rebase parity');
   inner=canonical(rebuilt.batches.length?rebuilt:rebuilt.base);
  }
 }
 check(projection!==undefined,'extraction missing projection');
 const claimed=new Set(source.claims.map(r=>r.receiptId));
 const expiredOrdinaryIds=sorted([...source.expiredOrdinaryIds,...projection.coverage.expiredKillIds]);
 check(new Set(expiredOrdinaryIds).size===expiredOrdinaryIds.length&&expiredOrdinaryIds.every(id=>!claimed.has(id)),'extraction expiry parity');
 const allowed=(id:string)=>!claimed.has(id)&&!expiredOrdinaryIds.includes(id);
 const remainingActiveReceiptIds=projection.coverage.remainingActiveReceiptIds.filter(allowed),remainingArchivedReceiptIds=projection.coverage.remainingArchivedReceiptIds.filter(allowed);
 check(new Set([...remainingActiveReceiptIds,...remainingArchivedReceiptIds]).size===remainingActiveReceiptIds.length+remainingArchivedReceiptIds.length,'extraction remaining rights');
 if(phase==='retreated'||phase==='dead')check(remainingActiveReceiptIds.length===0,'extraction terminal active rights');
 const envelope:Envelope={schemaVersion:COMBAT_EXTRACTION_SCHEMA,source:raw.source,actions,claimRevision:source.claimRevision};check(encode(envelope)===bytes,'extraction canonical');
 return {envelope,source,projection,phase,claimRevision:source.claimRevision,inventory:source.inventory,resources:source.resources,claims:source.claims,remainingActiveReceiptIds,remainingArchivedReceiptIds,expiredOrdinaryIds};
}
export function commitCombatExtraction(store:ProfileAtomicStore,cmd:Command,c:ProfileContent,cap:number):Result{
 check(object(cmd)&&Object.keys(cmd).sort().join(',')==='action,claimRevision,kind,profileId,sourceRevision'&&cmd.kind==='gameplay'&&typeof cmd.profileId==='string'&&safeInt(cmd.sourceRevision,0,Number.MAX_SAFE_INTEGER-1)&&safeInt(cmd.claimRevision,0,3*MAX_CLAIM_RECEIPTS),'extraction command');
 const a=action(cmd.action),before=store.read(),raw=parseCheckpoint(before,MAX_COMBAT_EXTRACTION_CHARS);let envelope:Envelope;
 if(raw.schemaVersion===COMBAT_EXTRACTION_SCHEMA){
  const old=readCombatExtraction(before,c,cap),l=old.projection.lifecycle;
  check(l.save.profileId===cmd.profileId&&old.claimRevision===cmd.claimRevision,'extraction identity/revision');
  if(l.save.revision===cmd.sourceRevision+1&&same(old.envelope.actions.at(-1),a)){check(store.read()===before,'extraction retry changed');return {status:'already-committed',state:old,receipts:old.projection.receipts};}
  check(l.save.revision===cmd.sourceRevision&&old.phase==='channeling'&&a.kind!=='begin-extraction','extraction stale or ended');
  envelope={...old.envelope,actions:[...old.envelope.actions,a]};
 }else{
  const old=readThirdScopeJournal(before,c,cap),l=old.current.journal.base.lifecycle;
  check(a.kind==='begin-extraction'&&l.save.profileId===cmd.profileId&&l.save.revision===cmd.sourceRevision&&old.claimRevision===cmd.claimRevision,'extraction begin identity/revision');
  envelope={schemaVersion:COMBAT_EXTRACTION_SCHEMA,source:before,actions:[a],claimRevision:cmd.claimRevision};
 }
 const next=encode(envelope),state=readCombatExtraction(next,c,cap);
 check(store.compareAndSwap(before,next),'extraction compare-and-swap conflict');return {status:'committed',state,receipts:state.projection.receipts};
}
