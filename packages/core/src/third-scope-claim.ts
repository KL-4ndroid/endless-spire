import {canonical,check,object,parseCheckpoint,safeInt} from './checkpoint.ts';
import {readSecondRetirement,MAX_SECOND_RETIREMENT_CHARS,type SecondRetirementState} from './second-retirement.ts';
import {activateNativeClaimJournal,commitNativeClaimAction,readNativeClaimJournal,MAX_NATIVE_CLAIM_CHARS,type NativeCommand,type NativeClaimJournal} from './native-claim.ts';
import {migrateClaimJournal} from './claim-journal.ts';
import {planInventoryPlacement,exportInventory,type InventoryState} from './inventory.ts';
import {MAX_CLAIM_RECEIPTS,type ClaimRecord} from './reward-claim.ts';
import type {ClaimAck} from './claim-transaction.ts';
import {profileTowerSnapshot,type ProfileContent,type Receipt} from './profile.ts';
import type {ProfileAtomicStore} from './profile-transaction.ts';
import type {Item} from './equipment.ts';
import type {Gem} from './gems.ts';

// Isolated candidate: bounded three-scope ownership, not arbitrary history.
// Existing V7 gameplay gates remain in force; third retirement is not enabled.
export const THIRD_SCOPE_SCHEMA=12;
export const MAX_THIRD_SCOPE_CHARS=2*(MAX_SECOND_RETIREMENT_CHARS+MAX_NATIVE_CLAIM_CHARS)+16384;
type Envelope=Readonly<{schemaVersion:typeof THIRD_SCOPE_SCHEMA;anchor:string;current:string;claimRevision:number}>;
export type ThirdScopeState=Readonly<{envelope:Envelope;prior:SecondRetirementState;current:NativeClaimJournal;claimRevision:number;inventory:InventoryState;resources:Readonly<Record<string,number>>;claims:readonly ClaimRecord[];remainingActiveReceiptIds:readonly string[];remainingArchivedReceiptIds:readonly string[];expiredOrdinaryIds:readonly string[]}>;
const same=(a:unknown,b:unknown)=>canonical(a)===canonical(b);
function scratch(initial:string):ProfileAtomicStore{let value=initial;return {read:()=>value,compareAndSwap:(a,b)=>{if(a!==value)return false;value=b;return true;}};}
function encode(e:Envelope){const text=canonical(e);check(text.length<=MAX_THIRD_SCOPE_CHARS,'third-scope size');return text;}
export function readThirdScopeJournal(bytes:string,c:ProfileContent,cap:number):ThirdScopeState{
  const raw=parseCheckpoint(bytes,MAX_THIRD_SCOPE_CHARS);
  check(object(raw)&&Object.keys(raw).sort().join(',')==='anchor,claimRevision,current,schemaVersion'&&raw.schemaVersion===THIRD_SCOPE_SCHEMA&&typeof raw.anchor==='string'&&typeof raw.current==='string','third-scope envelope');
  const prior=readSecondRetirement(raw.anchor,c,cap);
  check(prior.envelope.phase==='restarted','third-scope restart required');
  const current=readNativeClaimJournal(raw.current,c,cap),j=current.journal;
  const a=prior.terminal.lifecycle,l=j.base.lifecycle,p=a.save.profile,q=l.save.profile;
  const t=profileTowerSnapshot(a.save,c),u=profileTowerSnapshot(l.save,c);
  check(a.save.profileId===l.save.profileId&&a.save.contentVersion===l.save.contentVersion&&l.save.revision>=a.save.revision&&t.runNumber===u.runNumber&&t.runSeed===u.runSeed&&t.floor===u.floor&&t.replaySerial===u.replaySerial&&t.replay===u.replay&&['preparation','fighting','floor-cleared','completed'].includes(u.phase)&&u.extractionStartedTick===null,'third-scope identity');
  check(l.death===null&&l.retreat===undefined&&same(a.retention,l.retention)&&a.save.ledger.retiredKills===l.save.ledger.retiredKills&&a.save.survival.cycle===l.save.survival.cycle&&same(p.equipment,q.equipment)&&same(p.gems,q.gems)&&same(p.resources,q.resources)&&same(p.talents,q.talents)&&same(p.masteryIds,q.masteryIds)&&q.earnedTalentPoints>=p.earnedTalentPoints&&(q.level>p.level||q.xp>=p.xp)&&p.deathCount===q.deathCount&&q.level>=p.level&&q.highestCleared>=p.highestCleared,'third-scope immutable baseline');
  if(l.save.revision===a.save.revision)check(same(a,l),'third-scope initial lifecycle');
  check((u.phase==='preparation')===(l.save.revision===a.save.revision),'third-scope phase');
  const priorIds=new Set(prior.claims.map(r=>r.receiptId)),expired=new Set(prior.expiredOrdinaryIds);
  const currentIds=new Set(j.coverage.claims.map(r=>r.receiptId));
  check([...currentIds].every(id=>!priorIds.has(id)&&!expired.has(id)),'third-scope duplicate or expired claim');
  const occupiedItems=new Set([...prior.inventory.equipment.items,...prior.inventory.stash].map(i=>i.id)),occupiedGems=new Set(prior.inventory.gems.map(g=>g.id)),occupiedRewards=new Set(prior.claims.flatMap(r=>[...r.dropIds,...r.rewardIds]));
  const entries=new Map([...(l.rewards?.pending.entries??[]),...l.retention.entries].map(e=>[e.fact.receiptId,e]));
  for(const [id,e] of entries){
    check(!expired.has(id),'third-scope expired entitlement');
    if(priorIds.has(id)){check(e.fact.kind==='first-clear'&&a.retention.entries.some(x=>same(x,e)),'third-scope prior evidence');continue;}
    for(const d of e.equipment){check(!occupiedItems.has(d.item.id)&&!occupiedRewards.has(d.dropId),'third-scope item collision');occupiedItems.add(d.item.id);occupiedRewards.add(d.dropId);}
    for(const r of e.additional){check(!occupiedRewards.has(r.id),'third-scope reward collision');occupiedRewards.add(r.id);if(r.kind==='gem'){check(!occupiedGems.has(r.gem.id),'third-scope gem collision');occupiedGems.add(r.gem.id);}}
  }
  const items:Item[]=[],gems:Gem[]=[],resources:Record<string,number>={...prior.resources};
  for(const id of j.batches.flatMap(b=>b.receiptIds)){
    const e=entries.get(id);check(e!==undefined&&!priorIds.has(id)&&!expired.has(id),'third-scope entitlement');
    for(const d of e.equipment)items.push(d.item);
    for(const r of e.additional){if(r.kind==='gem')gems.push(r.gem);else{check(r.resource==='gold'||r.resource==='craft-shard','third-scope resource');const n=resources[r.resource]??0;check(safeInt(n,0,Number.MAX_SAFE_INTEGER)&&safeInt(r.amount,1,Number.MAX_SAFE_INTEGER-n),'third-scope resource overflow');resources[r.resource]=n+r.amount;}}
  }
  check(Object.keys(resources).length<=128,'third-scope resource capacity');
  const ctx={catalog:c.catalog,definitions:c.definitions,level:q.level,bagCapacity:c.bagCapacity,stashCapacity:cap};
  const inventory=planInventoryPlacement(prior.inventory,items,gems,ctx).state;exportInventory(inventory,ctx);
  const claims=[...prior.claims,...j.coverage.claims].sort((x,y)=>x.receiptId<y.receiptId?-1:x.receiptId>y.receiptId?1:0);
  check(claims.length<=3*MAX_CLAIM_RECEIPTS,'third-scope claim capacity');
  const claimRevision=prior.claimRevision+j.claimRevision;check(raw.claimRevision===claimRevision,'third-scope claim revision parity');
  const envelope:Envelope={schemaVersion:THIRD_SCOPE_SCHEMA,anchor:raw.anchor,current:raw.current,claimRevision};check(encode(envelope)===bytes,'third-scope canonical envelope');
  return {envelope,prior,current,claimRevision,inventory,resources,claims,remainingActiveReceiptIds:j.coverage.remainingActiveReceiptIds.filter(id=>!priorIds.has(id)&&!expired.has(id)),remainingArchivedReceiptIds:j.coverage.remainingArchivedReceiptIds.filter(id=>!priorIds.has(id)&&!expired.has(id)),expiredOrdinaryIds:prior.expiredOrdinaryIds};
}
export function activateThirdScopeJournal(store:ProfileAtomicStore,profileId:string,sourceRevision:number,claimRevision:number,c:ProfileContent,cap:number):Readonly<{status:'migrated'|'already-migrated';state:ThirdScopeState}>{
  const previous=store.read(),raw=parseCheckpoint(previous,MAX_THIRD_SCOPE_CHARS);
  if(raw.schemaVersion===THIRD_SCOPE_SCHEMA){const state=readThirdScopeJournal(previous,c,cap);check(state.current.journal.base.revision===sourceRevision&&state.current.journal.coverage.profileId===profileId&&state.claimRevision===claimRevision&&state.current.envelope.last===null&&store.read()===previous,'third-scope stale migration');return {status:'already-migrated',state};}
  const prior=readSecondRetirement(previous,c,cap),l=prior.terminal.lifecycle;
  check(prior.envelope.phase==='restarted'&&l.save.profileId===profileId&&l.save.revision===sourceRevision&&prior.claimRevision===claimRevision,'third-scope migration identity');
  const m=scratch(prior.terminal.envelope.lifecycle);migrateClaimJournal(m,sourceRevision,c,cap);activateNativeClaimJournal(m,profileId,sourceRevision,0,c,cap);
  const next=encode({schemaVersion:THIRD_SCOPE_SCHEMA,anchor:previous,current:m.read(),claimRevision}),state=readThirdScopeJournal(next,c,cap);
  check(same(state.inventory,prior.inventory)&&same(state.resources,prior.resources)&&same(state.claims,prior.claims)&&same([...state.remainingArchivedReceiptIds].sort(),[...prior.pendingMilestoneIds].sort())&&same(state.expiredOrdinaryIds,prior.expiredOrdinaryIds)&&state.remainingActiveReceiptIds.length===0,'third-scope migration parity');
  check(store.compareAndSwap(previous,next),'third-scope migration conflict');return {status:'migrated',state};
}
export function commitThirdScopeAction(store:ProfileAtomicStore,cmd:NativeCommand,c:ProfileContent,cap:number):Readonly<{status:'committed'|'already-committed';state:ThirdScopeState;receipts:readonly Receipt[];pickupAck:ClaimAck|null}>{
  check(object(cmd)&&safeInt(cmd.claimRevision,0,3*MAX_CLAIM_RECEIPTS),'third-scope command');
  const previous=store.read(),state=readThirdScopeJournal(previous,c,cap),offset=state.prior.claimRevision;
  check(cmd.claimRevision>=offset,'third-scope stale claim revision');
  if(cmd.kind==='pickup'){const blocked=new Set([...state.prior.claims.map(r=>r.receiptId),...state.expiredOrdinaryIds]);check(Array.isArray(cmd.receiptIds)&&cmd.receiptIds.every(id=>!blocked.has(id)),'third-scope historical receipt blocked');}
  const m=scratch(state.envelope.current),r=commitNativeClaimAction(m,{...cmd,claimRevision:cmd.claimRevision-offset},c,cap);
  const ack=r.pickupAck?{...r.pickupAck,claimRevision:r.pickupAck.claimRevision+offset}:null;
  if(r.status==='already-committed'){check(store.read()===previous,'third-scope retry changed');return {status:r.status,state,receipts:r.receipts,pickupAck:ack};}
  const next=encode({...state.envelope,current:m.read(),claimRevision:offset+r.state.journal.claimRevision}),successor=readThirdScopeJournal(next,c,cap);
  if(cmd.kind==='gameplay')check(same(successor.inventory,state.inventory)&&same(successor.resources,state.resources)&&same(successor.claims,state.claims),'third-scope gameplay asset parity');
  check(store.compareAndSwap(previous,next),'third-scope compare-and-swap conflict');return {status:r.status,state:successor,receipts:r.receipts,pickupAck:ack};
}
