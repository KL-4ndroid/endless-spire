import { canonical, check, object, parseCheckpoint, safeInt } from './checkpoint.ts';
import { readRestartClaimJournal, MAX_RESTART_CLAIM_CHARS, type RestartClaimState } from './restart-claim.ts';
import { activateNativeClaimJournal, commitNativeClaimAction, readNativeClaimJournal, MAX_NATIVE_CLAIM_CHARS, type NativeCommand, type NativeClaimJournal } from './native-claim.ts';
import { migrateClaimJournal } from './claim-journal.ts';
import { planInventoryPlacement, exportInventory, type InventoryState } from './inventory.ts';
import { MAX_CLAIM_RECEIPTS, type ClaimRecord } from './reward-claim.ts';
import type { ClaimAck } from './claim-transaction.ts';
import { profileTowerSnapshot, type ProfileContent, type Receipt } from './profile.ts';
import type { ProfileAtomicStore } from './profile-transaction.ts';
import type { Item } from './equipment.ts';
import type { Gem } from './gems.ts';

// Staged two-scope prototype. One immutable preparation anchor, one current
// encounter, no per-tick history. Does not enable second death/retirement.
export const CROSS_SCOPE_SCHEMA=10;
export const MAX_CROSS_SCOPE_CHARS=2*(MAX_RESTART_CLAIM_CHARS+MAX_NATIVE_CLAIM_CHARS)+16384;
type Envelope=Readonly<{schemaVersion:typeof CROSS_SCOPE_SCHEMA;anchor:string;current:string;claimRevision:number}>;
export type CrossScopeState=Readonly<{envelope:Envelope;prior:RestartClaimState;current:NativeClaimJournal;claimRevision:number;inventory:InventoryState;resources:Readonly<Record<string,number>>;claims:readonly ClaimRecord[];remainingActiveReceiptIds:readonly string[];remainingArchivedReceiptIds:readonly string[]}>;
const same=(a:unknown,b:unknown)=>canonical(a)===canonical(b);
function scratch(initial:string):ProfileAtomicStore{let value=initial;return {read:()=>value,compareAndSwap:(a,b)=>{if(a!==value)return false;value=b;return true;}};}
function encode(e:Envelope){const text=canonical(e);check(text.length<=MAX_CROSS_SCOPE_CHARS,'cross-scope size');return text;}
export function readCrossScopeJournal(bytes:string,c:ProfileContent,stashCapacity:number):CrossScopeState{
  const raw=parseCheckpoint(bytes,MAX_CROSS_SCOPE_CHARS);
  check(object(raw)&&Object.keys(raw).sort().join(',')==='anchor,claimRevision,current,schemaVersion'&&raw.schemaVersion===CROSS_SCOPE_SCHEMA&&typeof raw.anchor==='string'&&typeof raw.current==='string','cross-scope envelope');
  const prior=readRestartClaimJournal(raw.anchor,c,stashCapacity),current=readNativeClaimJournal(raw.current,c,stashCapacity),j=current.journal;
  const a=prior.lifecycle,l=j.base.lifecycle,p=a.save.profile,q=l.save.profile;
  const t=profileTowerSnapshot(a.save,c),u=profileTowerSnapshot(l.save,c);
  check(a.save.profileId===l.save.profileId&&a.save.contentVersion===l.save.contentVersion&&l.save.revision>=a.save.revision&&t.runNumber===u.runNumber&&t.runSeed===u.runSeed&&t.floor===u.floor&&t.replaySerial===u.replaySerial&&t.replay===u.replay&&['preparation','fighting','floor-cleared','completed'].includes(u.phase)&&u.extractionStartedTick===null,'cross-scope identity');
  check(l.death===null&&l.retreat===undefined&&same(a.retention,l.retention)&&a.save.ledger.retiredKills===l.save.ledger.retiredKills&&a.save.survival.cycle===l.save.survival.cycle&&same(p.equipment,q.equipment)&&same(p.gems,q.gems)&&same(p.resources,q.resources)&&same(p.talents,q.talents)&&same(p.masteryIds,q.masteryIds)&&q.earnedTalentPoints>=p.earnedTalentPoints&&(q.level>p.level||q.xp>=p.xp)&&p.deathCount===q.deathCount&&q.level>=p.level&&q.highestCleared>=p.highestCleared,'cross-scope immutable baseline');
  if(l.save.revision===a.save.revision)check(same(a,l),'cross-scope initial lifecycle');
  check((u.phase==='preparation')===(l.save.revision===a.save.revision),'cross-scope phase');
  const priorIds=new Set(prior.claims.map(r=>r.receiptId));
  const currentIds=new Set(j.coverage.claims.map(r=>r.receiptId));
  check([...currentIds].every(id=>!priorIds.has(id)),'cross-scope duplicate claim');
  const occupiedItems=new Set([...prior.inventory.equipment.items,...prior.inventory.stash].map(i=>i.id)),occupiedGems=new Set(prior.inventory.gems.map(g=>g.id)),occupiedRewards=new Set(prior.claims.flatMap(r=>[...r.dropIds,...r.rewardIds]));
  const entries=new Map([...(l.rewards?.pending.entries??[]),...l.retention.entries].map(e=>[e.fact.receiptId,e]));
  for(const [id,e] of entries){
    // The exact retained archive is historical evidence for prior claims, not
    // a second entitlement. Every other entry must be globally disjoint.
    if(priorIds.has(id)){check(prior.claims.some(r=>r.receiptId===id&&e.fact.kind==='first-clear')&&a.retention.entries.some(x=>same(x,e)),'cross-scope prior evidence');continue;}
    for(const d of e.equipment){check(!occupiedItems.has(d.item.id)&&!occupiedRewards.has(d.dropId),'cross-scope item collision');occupiedItems.add(d.item.id);occupiedRewards.add(d.dropId);}
    for(const r of e.additional){check(!occupiedRewards.has(r.id),'cross-scope reward collision');occupiedRewards.add(r.id);if(r.kind==='gem'){check(!occupiedGems.has(r.gem.id),'cross-scope gem collision');occupiedGems.add(r.gem.id);}}
  }
  const items:Item[]=[],gems:Gem[]=[],resources:Record<string,number>={...prior.resources};
  for(const id of j.batches.flatMap(b=>b.receiptIds)){
    const e=entries.get(id);check(e!==undefined&&!priorIds.has(id),'cross-scope entitlement');
    for(const d of e.equipment)items.push(d.item);
    for(const r of e.additional){if(r.kind==='gem')gems.push(r.gem);else{check(r.resource==='gold'||r.resource==='craft-shard','cross-scope resource');const n=resources[r.resource]??0;check(safeInt(n,0,Number.MAX_SAFE_INTEGER)&&safeInt(r.amount,1,Number.MAX_SAFE_INTEGER-n),'cross-scope resource overflow');resources[r.resource]=n+r.amount;}}
  }
  check(Object.keys(resources).length<=128,'cross-scope resource capacity');
  const ctx={catalog:c.catalog,definitions:c.definitions,level:q.level,bagCapacity:c.bagCapacity,stashCapacity};
  const inventory=planInventoryPlacement(prior.inventory,items,gems,ctx).state;exportInventory(inventory,ctx);
  const claims=[...prior.claims,...j.coverage.claims].sort((x,y)=>x.receiptId<y.receiptId?-1:x.receiptId>y.receiptId?1:0);
  check(claims.length<=2*MAX_CLAIM_RECEIPTS,'cross-scope claim capacity');
  const claimRevision=prior.claimRevision+j.claimRevision;check(raw.claimRevision===claimRevision,'cross-scope claim revision parity');
  const envelope:Envelope={schemaVersion:CROSS_SCOPE_SCHEMA,anchor:raw.anchor,current:raw.current,claimRevision};check(encode(envelope)===bytes,'cross-scope canonical envelope');
  return {envelope,prior,current,claimRevision,inventory,resources,claims,remainingActiveReceiptIds:j.coverage.remainingActiveReceiptIds.filter(id=>!priorIds.has(id)),remainingArchivedReceiptIds:j.coverage.remainingArchivedReceiptIds.filter(id=>!priorIds.has(id))};
}
export function activateCrossScopeJournal(store:ProfileAtomicStore,profileId:string,sourceRevision:number,claimRevision:number,c:ProfileContent,stashCapacity:number):Readonly<{status:'migrated'|'already-migrated';state:CrossScopeState}>{
  const previous=store.read(),raw=parseCheckpoint(previous,MAX_CROSS_SCOPE_CHARS);
  if(raw.schemaVersion===CROSS_SCOPE_SCHEMA){const state=readCrossScopeJournal(previous,c,stashCapacity);check(state.current.journal.base.revision===sourceRevision&&state.current.journal.coverage.profileId===profileId&&state.claimRevision===claimRevision&&state.current.envelope.last===null&&store.read()===previous,'cross-scope stale migration');return {status:'already-migrated',state};}
  const prior=readRestartClaimJournal(previous,c,stashCapacity);check(prior.lifecycle.save.profileId===profileId&&prior.lifecycle.save.revision===sourceRevision&&prior.claimRevision===claimRevision,'cross-scope migration identity');
  const m=scratch(prior.envelope.lifecycle);migrateClaimJournal(m,sourceRevision,c,stashCapacity);activateNativeClaimJournal(m,profileId,sourceRevision,0,c,stashCapacity);
  const next=encode({schemaVersion:CROSS_SCOPE_SCHEMA,anchor:previous,current:m.read(),claimRevision}),state=readCrossScopeJournal(next,c,stashCapacity);
  check(same(state.inventory,prior.inventory)&&same(state.resources,prior.resources)&&same(state.claims,prior.claims)&&same(state.remainingArchivedReceiptIds,prior.pendingMilestoneIds),'cross-scope migration parity');
  check(store.compareAndSwap(previous,next),'cross-scope migration conflict');return {status:'migrated',state};
}
export function commitCrossScopeAction(store:ProfileAtomicStore,cmd:NativeCommand,c:ProfileContent,stashCapacity:number):Readonly<{status:'committed'|'already-committed';state:CrossScopeState;receipts:readonly Receipt[];pickupAck:ClaimAck|null}>{
  check(object(cmd)&&safeInt(cmd.claimRevision,0,2*MAX_CLAIM_RECEIPTS),'cross-scope command');
  const previous=store.read(),state=readCrossScopeJournal(previous,c,stashCapacity),offset=state.prior.claimRevision;
  check(cmd.claimRevision>=offset,'cross-scope stale claim revision');
  if(cmd.kind==='pickup'){const priorIds=new Set(state.prior.claims.map(r=>r.receiptId));check(Array.isArray(cmd.receiptIds)&&cmd.receiptIds.every(id=>!priorIds.has(id)),'cross-scope prior claim already consumed');}
  const m=scratch(state.envelope.current),r=commitNativeClaimAction(m,{...cmd,claimRevision:cmd.claimRevision-offset},c,stashCapacity);
  const ack=r.pickupAck?{...r.pickupAck,claimRevision:r.pickupAck.claimRevision+offset}:null;
  if(r.status==='already-committed'){check(store.read()===previous,'cross-scope retry changed');return {status:r.status,state,receipts:r.receipts,pickupAck:ack};}
  const next=encode({...state.envelope,current:m.read(),claimRevision:offset+r.state.journal.claimRevision}),successor=readCrossScopeJournal(next,c,stashCapacity);
  if(cmd.kind==='gameplay')check(same(successor.inventory,state.inventory)&&same(successor.resources,state.resources)&&same(successor.claims,state.claims),'cross-scope gameplay asset parity');
  check(store.compareAndSwap(previous,next),'cross-scope compare-and-swap conflict');return {status:r.status,state:successor,receipts:r.receipts,pickupAck:ack};
}
