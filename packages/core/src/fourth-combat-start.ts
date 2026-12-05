import {canonical,check,object,safeInt} from './checkpoint.ts';
import {readPublishedContinuation,type PublishedContinuation} from './continuation-publication.ts';
import {activateNativeClaimJournal,commitNativeClaimAction,type NativeClaimJournal} from './native-claim.ts';
import {migrateClaimJournal} from './claim-journal.ts';
import {validateInventory,exportInventory} from './inventory.ts';
import {MAX_CLAIM_RECEIPTS} from './reward-claim.ts';
import {profileTowerSnapshot,type ProfileContent} from './profile.ts';
import type {ProfileAtomicStore} from './profile-transaction.ts';

// V17.1: detached start proof only. No new save schema, durable writer,
// pickup, fourth retirement or recursive proof format is enabled here.
type Request=Readonly<{profileId:string;sourceRevision:number;claimRevision:number}>;
export type FourthCombatStart=Readonly<{
  native:NativeClaimJournal;
  inventory:PublishedContinuation['continuation']['inventory'];
  resources:PublishedContinuation['continuation']['resources'];
  claims:PublishedContinuation['continuation']['claims'];
  claimRevision:number;
  remainingActiveReceiptIds:readonly string[];
  remainingArchivedReceiptIds:readonly string[];
  expiredOrdinaryIds:readonly string[];
}>;
const same=(a:unknown,b:unknown)=>canonical(a)===canonical(b);
const sorted=(xs:readonly string[])=>[...xs].sort();
function scratch(initial:string):ProfileAtomicStore{
  let value=initial;return {read:()=>value,compareAndSwap:(a,b)=>{if(value!==a)return false;value=b;return true;}};
}
export function planFourthCombatStart(bytes:string,q:Request,c:ProfileContent,cap:number):FourthCombatStart{
  check(object(q)&&Object.keys(q).sort().join(',')==='claimRevision,profileId,sourceRevision'&&typeof q.profileId==='string'&&q.profileId.length>0&&safeInt(q.sourceRevision,0,Number.MAX_SAFE_INTEGER-1)&&safeInt(q.claimRevision,0,3*MAX_CLAIM_RECEIPTS),'fourth start request');
  const prior=readPublishedContinuation(bytes,c,cap).continuation,a=prior.lifecycle;
  const before=profileTowerSnapshot(a.save,c);
  check(a.save.profileId===q.profileId&&a.save.revision===q.sourceRevision&&prior.claimRevision===q.claimRevision&&prior.sourceRunNumber===3&&before.runNumber===4&&before.floor===1&&before.phase==='preparation'&&before.arena===null&&before.extractionStartedTick===null,'fourth start identity');
  const m=scratch(canonical(a));
  const migrated=migrateClaimJournal(m,q.sourceRevision,c,cap);
  check(migrated.status==='migrated'&&same(migrated.journal.lifecycle,a),'fourth start migration parity');
  const native=activateNativeClaimJournal(m,q.profileId,q.sourceRevision,0,c,cap);
  check(native.status==='migrated'&&native.state.envelope.last===null&&native.state.journal.claimRevision===0&&native.state.journal.batches.length===0,'fourth start native activation');
  const r=commitNativeClaimAction(m,{kind:'gameplay',profileId:q.profileId,sourceRevision:q.sourceRevision,claimRevision:0,action:{kind:'start'}},c,cap);
  const j=r.state.journal,l=j.base.lifecycle,after=profileTowerSnapshot(l.save,c);
  check(r.status==='committed'&&r.receipts.length===0&&r.pickupAck===null&&j.claimRevision===0&&j.batches.length===0&&j.coverage.claims.length===0,'fourth start acknowledgement');
  check(l.save.profileId===q.profileId&&l.save.contentVersion===a.save.contentVersion&&l.save.revision===q.sourceRevision+1&&after.phase==='fighting'&&after.floor===1&&after.runNumber===4&&after.runSeed===before.runSeed&&after.replaySerial===before.replaySerial&&after.replay===before.replay&&after.arena!==null&&after.extractionStartedTick===null&&l.death===null&&l.retreat===undefined,'fourth start successor');
  check(same(l.save.profile,a.save.profile)&&same(l.save.survival,a.save.survival)&&same(l.save.ledger,a.save.ledger)&&same(l.retention,a.retention),'fourth start progression parity');
  const consumed=new Set(prior.claims.map(x=>x.receiptId)),expired=new Set(prior.expiredOrdinaryIds);
  check(consumed.size===prior.claims.length&&expired.size===prior.expiredOrdinaryIds.length&&[...consumed].every(id=>!expired.has(id)),'fourth start historical partition');
  const entries=[...(l.rewards?.pending.entries??[]),...l.retention.entries];
  check(new Set(entries.map(e=>e.fact.receiptId)).size===entries.length,'fourth start duplicate evidence');
  const items=new Set([...prior.inventory.equipment.items,...prior.inventory.stash].map(i=>i.id));
  const gems=new Set(prior.inventory.gems.map(g=>g.id));
  const rewards=new Set(prior.claims.flatMap(x=>[...x.dropIds,...x.rewardIds]));
  for(const e of entries){
    const id=e.fact.receiptId;
    check(!expired.has(id),'fourth start expired entitlement');
    if(consumed.has(id)){
      check(e.fact.kind==='first-clear'&&a.retention.entries.some(x=>same(x,e)),'fourth start claimed evidence');
      continue;
    }
    for(const d of e.equipment){check(!items.has(d.item.id)&&!rewards.has(d.dropId),'fourth start item collision');items.add(d.item.id);rewards.add(d.dropId);}
    for(const v of e.additional){check(!rewards.has(v.id),'fourth start reward collision');rewards.add(v.id);if(v.kind==='gem'){check(!gems.has(v.gem.id),'fourth start gem collision');gems.add(v.gem.id);}}
  }
  const remainingActiveReceiptIds=j.coverage.remainingActiveReceiptIds.filter(id=>!consumed.has(id)&&!expired.has(id));
  const remainingArchivedReceiptIds=sorted(j.coverage.remainingArchivedReceiptIds.filter(id=>!consumed.has(id)&&!expired.has(id)));
  check(remainingActiveReceiptIds.length===0&&same(remainingArchivedReceiptIds,sorted(prior.pendingMilestoneIds)),'fourth start rights parity');
  const ctx={catalog:c.catalog,definitions:c.definitions,level:l.save.profile.level,bagCapacity:c.bagCapacity,stashCapacity:cap};
  check(same(validateInventory(prior.inventory,ctx),prior.inventory),'fourth start inventory parity');exportInventory(prior.inventory,ctx);
  return {native:r.state,inventory:prior.inventory,resources:prior.resources,claims:prior.claims,claimRevision:prior.claimRevision,remainingActiveReceiptIds,remainingArchivedReceiptIds,expiredOrdinaryIds:sorted(prior.expiredOrdinaryIds)};
}
