import {canonical,check,object,safeInt} from './checkpoint.ts';
import {planRetirementEvidence} from './retirement-evidence.ts';
import {readNativeClaimJournal,activateNativeClaimJournal,commitNativeClaimAction} from './native-claim.ts';
import {MemoryLifecycleJournalStore,commitLifecycleProfileAction,type LifecycleJournal,type ProfileAtomicStore} from './profile-transaction.ts';
import {migrateClaimJournal} from './claim-journal.ts';
import {projectMultiRunAssets,type MultiRunProjection} from './multi-run-assets.ts';
import {profileTowerSnapshot,type ProfileAction,type ProfileContent} from './profile.ts';
import {validateInventory,exportInventory} from './inventory.ts';

// V18.3a internal detached kernel. The caller must derive prior from a
// validated, reachable history. Native bytes alone cannot prove global assets.
// No external store writes, new save schema or untrusted projection reader.
type Request=Readonly<{profileId:string;sourceRevision:number;claimRevision:number;action:Extract<ProfileAction,{kind:'step'|'retreat'}>;restartSeed:number|null;prepareOnly?:true}>;
export type MultiRunRetirement=Readonly<{kind:'death'|'retreat';sourceRunNumber:number;terminal:LifecycleJournal;preparation:LifecycleJournal;state:MultiRunProjection}>;
const same=(a:unknown,b:unknown)=>canonical(a)===canonical(b);
const sorted=(xs:readonly string[])=>[...xs].sort();
function scratch(initial:string):ProfileAtomicStore{
 let value=initial;return {read:()=>value,compareAndSwap:(a,b)=>{if(value!==a)return false;value=b;return true;}};
}
export function planMultiRunRetirement(prior:MultiRunProjection,q:Request,c:ProfileContent,cap:number):MultiRunRetirement{
 check(object(q)&&Object.keys(q).sort().join(',')===(Object.hasOwn(q,'prepareOnly')?'action,claimRevision,prepareOnly,profileId,restartSeed,sourceRevision':'action,claimRevision,profileId,restartSeed,sourceRevision')&&(!Object.hasOwn(q,'prepareOnly')||q.prepareOnly===true)&&typeof q.profileId==='string'&&q.profileId.length>0&&safeInt(q.sourceRevision,0,Number.MAX_SAFE_INTEGER-3)&&safeInt(q.claimRevision,0,Number.MAX_SAFE_INTEGER)&&object(q.action)&&(q.action.kind==='step'||q.action.kind==='retreat')&&(q.restartSeed===null||safeInt(q.restartSeed,0,0xffffffff)),'multi-run retirement request');
 const bytes=canonical(prior.native.envelope),native=readNativeClaimJournal(bytes,c,cap),j=native.journal,l=j.base.lifecycle,t=profileTowerSnapshot(l.save,c);
 check(same(native,prior.native)&&l.save.profileId===q.profileId&&l.save.revision===q.sourceRevision&&prior.claimRevision===q.claimRevision&&prior.claimRevision>=j.claimRevision&&safeInt(t.runNumber,1,Number.MAX_SAFE_INTEGER-1),'multi-run retirement identity/revision');
 const consumed=new Set(prior.claims.map(r=>r.receiptId)),expired=new Set(prior.expiredOrdinaryIds);
 check(consumed.size===prior.claims.length&&expired.size===prior.expiredOrdinaryIds.length&&[...consumed].every(id=>!expired.has(id))&&j.coverage.claims.every(r=>prior.claims.some(x=>same(x,r))),'multi-run retirement historical partition');
 const available=(id:string)=>!consumed.has(id)&&!expired.has(id);
 check(same(sorted(j.coverage.remainingActiveReceiptIds.filter(available)),sorted(prior.remainingActiveReceiptIds))&&same(sorted(j.coverage.remainingArchivedReceiptIds.filter(available)),sorted(prior.remainingArchivedReceiptIds)),'multi-run retirement rights parity');
 const proof=planRetirementEvidence(bytes,q.profileId,q.sourceRevision,j.claimRevision,q.action,c,cap),terminal=proof.successor.lifecycle,dead=proof.kind==='death';
 const u=profileTowerSnapshot(terminal.save,c);
 check(dead?q.restartSeed!==null:q.restartSeed===null,'multi-run retirement restart seed');
 check(terminal.save.profileId===q.profileId&&terminal.save.contentVersion===l.save.contentVersion&&terminal.save.revision===q.sourceRevision+1&&u.extractionStartedTick===null,'multi-run retirement terminal identity');
 if(dead)check(u.phase==='defeated'&&u.runNumber===t.runNumber&&terminal.save.profile.deathCount===l.save.profile.deathCount+1&&terminal.save.survival.frontier===0&&terminal.save.survival.cycle===l.save.survival.cycle+1,'multi-run retirement death parity');
 else check(u.phase==='preparation'&&u.floor===1&&u.runNumber===t.runNumber+1&&terminal.save.profile.deathCount===l.save.profile.deathCount&&same(terminal.save.survival,l.save.survival),'multi-run retirement retreat parity');
 const newlyExpired=proof.expiredOrdinaryIds;
 check(newlyExpired.every(id=>available(id))&&new Set(newlyExpired).size===newlyExpired.length,'multi-run retirement expiry collision');
 const expiredOrdinaryIds=sorted([...prior.expiredOrdinaryIds,...newlyExpired]);
 const pending=sorted(proof.pendingMilestoneIds.filter(available));
 check(prior.remainingArchivedReceiptIds.every(id=>pending.includes(id))&&new Set(pending).size===pending.length&&pending.every(id=>!expiredOrdinaryIds.includes(id)),'multi-run retirement milestone parity');
 const active=new Map((l.rewards?.pending.entries??[]).map(e=>[e.fact.receiptId,e.fact.kind]));
 check(prior.remainingActiveReceiptIds.every(id=>active.get(id)==='kill'?newlyExpired.includes(id):active.get(id)==='first-clear'&&pending.includes(id)),'multi-run retirement active disposition');
 let preparation=terminal;
 if(dead){
  check(q.restartSeed!==null,'multi-run retirement seed required');
  const m=new MemoryLifecycleJournalStore(canonical(terminal),c),r=commitLifecycleProfileAction(m,terminal.save.revision,{kind:'restart',seed:q.restartSeed},c);
  check(r.status==='committed'&&r.receipts.length===0&&r.journal.save.revision===terminal.save.revision+1,'multi-run retirement restart ack');
  preparation=r.journal;
 }
 const v=profileTowerSnapshot(preparation.save,c);
 check(v.phase==='preparation'&&v.floor===1&&v.runNumber===t.runNumber+1&&v.arena===null&&v.extractionStartedTick===null&&(!dead||v.runSeed===q.restartSeed)&&preparation.death===null&&preparation.save.ledger.activeKillIds.length===0&&preparation.rewards!==null&&preparation.rewards.pending.entries.length===0,'multi-run retirement preparation');
 check(same(preparation.save.profile,terminal.save.profile)&&same(preparation.save.survival,terminal.save.survival)&&same(preparation.save.ledger.firstClearIds,terminal.save.ledger.firstClearIds)&&same(preparation.retention,terminal.retention),'multi-run retirement restart progression');
 check(preparation.save.ledger.retiredKills===l.save.ledger.retiredKills+(dead?terminal.save.ledger.activeKillIds.length:proof.claimedOrdinary.length+proof.expiredOrdinaryIds.length+proof.historicalOrdinaryIds.length),'multi-run retirement retired count');
 const ctx={catalog:c.catalog,definitions:c.definitions,level:preparation.save.profile.level,bagCapacity:c.bagCapacity,stashCapacity:cap};
 check(same(validateInventory(prior.inventory,ctx),prior.inventory),'multi-run retirement inventory parity');exportInventory(prior.inventory,ctx);
 const m=scratch(canonical(preparation)),rev=preparation.save.revision;
 const migrated=migrateClaimJournal(m,rev,c,cap);
 check(migrated.status==='migrated'&&same(migrated.journal.lifecycle,preparation),'multi-run retirement native migration');
 const activated=activateNativeClaimJournal(m,q.profileId,rev,0,c,cap);
 check(activated.status==='migrated','multi-run retirement native activation');
 // The original command still starts immediately. Explicit prepareOnly keeps
 // the validated next-run preparation state available for archived pickup.
 const started=q.prepareOnly?null:commitNativeClaimAction(m,{kind:'gameplay',profileId:q.profileId,sourceRevision:rev,claimRevision:0,action:{kind:'start'}},c,cap),nativeState=started?.state??activated.state,z=nativeState.journal.base.lifecycle,w=profileTowerSnapshot(z.save,c);
 if(started)check(started.status==='committed'&&started.receipts.length===0&&started.pickupAck===null&&z.save.revision===rev+1&&w.phase==='fighting'&&w.floor===1&&w.runNumber===t.runNumber+1&&w.runSeed===v.runSeed&&w.extractionStartedTick===null&&z.death===null&&z.retreat===undefined,'multi-run retirement start parity');
 check(same(z.save.profile,preparation.save.profile)&&same(z.save.survival,preparation.save.survival)&&same(z.save.ledger,preparation.save.ledger)&&same(z.retention,preparation.retention),'multi-run retirement start progression');
 const anchor:MultiRunProjection={native:nativeState,inventory:prior.inventory,resources:prior.resources,claims:prior.claims,claimRevision:prior.claimRevision,remainingActiveReceiptIds:[],remainingArchivedReceiptIds:pending,expiredOrdinaryIds};
 const state=projectMultiRunAssets(anchor,m.read(),c,cap);
 check(same(state,anchor),'multi-run retirement next anchor parity');
 return {kind:proof.kind,sourceRunNumber:t.runNumber,terminal,preparation,state};
}
