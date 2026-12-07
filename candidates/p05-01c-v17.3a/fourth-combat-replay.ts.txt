import {canonical,check,object,safeInt} from './checkpoint.ts';
import {readFourthCombatPublication,type PublishedFourthCombat} from './fourth-combat-publication.ts';
import {commitNativeClaimAction,type NativeClaimJournal,type NativeCommand} from './native-claim.ts';
import {planInventoryPlacement,exportInventory,type InventoryState} from './inventory.ts';
import {MAX_CLAIM_RECEIPTS,type ClaimRecord} from './reward-claim.ts';
import {profileTowerSnapshot,type ProfileContent,type Receipt} from './profile.ts';
import type {ProfileAtomicStore} from './profile-transaction.ts';
import type {Item} from './equipment.ts';
import type {Gem} from './gems.ts';
import type {ClaimAck} from './claim-transaction.ts';

// V17.3a: bounded detached replay, not a persisted action log or a writer.
// The only trusted historical anchor is a validated schema-17 publication.
// Every command is executed by native V7 in private memory; global ownership
// is recomputed from actual ordered claim batches before accepting a successor.
export const MAX_FOURTH_REPLAY_COMMANDS=300;
export type FourthCombatProjection=Readonly<{
 native:NativeClaimJournal;inventory:InventoryState;resources:Readonly<Record<string,number>>;
 claims:readonly ClaimRecord[];claimRevision:number;remainingActiveReceiptIds:readonly string[];
 remainingArchivedReceiptIds:readonly string[];expiredOrdinaryIds:readonly string[];
}>;
type ReplayResult=Readonly<{state:FourthCombatProjection;receipts:readonly Receipt[];pickupAck:ClaimAck|null}>;
const same=(a:unknown,b:unknown)=>canonical(a)===canonical(b);
const sorted=(xs:readonly string[])=>[...xs].sort();
function scratch(initial:string):ProfileAtomicStore{
 let value=initial;return {read:()=>value,compareAndSwap:(a,b)=>{if(a!==value)return false;value=b;return true;}};
}
function project(anchor:PublishedFourthCombat,current:NativeClaimJournal,c:ProfileContent,cap:number):FourthCombatProjection{
 const prior=anchor.start,j=current.journal,a=prior.native.journal.base.lifecycle,l=j.base.lifecycle;
 const p=a.save.profile,q=l.save.profile,t=profileTowerSnapshot(a.save,c),u=profileTowerSnapshot(l.save,c);
 check(a.save.profileId===l.save.profileId&&a.save.contentVersion===l.save.contentVersion&&l.save.revision>=a.save.revision&&t.runNumber===4&&u.runNumber===4&&t.runSeed===u.runSeed&&t.floor===1&&u.floor===1&&t.replaySerial===u.replaySerial&&t.replay===u.replay&&['fighting','floor-cleared','completed'].includes(u.phase)&&u.extractionStartedTick===null&&l.death===null&&l.retreat===undefined,'fourth replay scope');
 check(same(a.retention,l.retention)&&a.save.ledger.retiredKills===l.save.ledger.retiredKills&&a.save.survival.cycle===l.save.survival.cycle&&same(p.equipment,q.equipment)&&same(p.gems,q.gems)&&same(p.resources,q.resources)&&same(p.talents,q.talents)&&same(p.masteryIds,q.masteryIds)&&q.earnedTalentPoints>=p.earnedTalentPoints&&(q.level>p.level||q.xp>=p.xp)&&q.level>=p.level&&q.highestCleared>=p.highestCleared&&q.deathCount===p.deathCount,'fourth replay progression');
 const historical=new Set(prior.claims.map(r=>r.receiptId)),expired=new Set(prior.expiredOrdinaryIds);
 const local=new Set(j.coverage.claims.map(r=>r.receiptId));
 check(local.size===j.coverage.claims.length&&[...local].every(id=>!historical.has(id)&&!expired.has(id)),'fourth replay duplicate or expired claim');
 const list=[...(l.rewards?.pending.entries??[]),...l.retention.entries],entries=new Map(list.map(e=>[e.fact.receiptId,e]));
 check(entries.size===list.length,'fourth replay duplicate entitlement');
 const itemsSeen=new Set([...prior.inventory.equipment.items,...prior.inventory.stash].map(i=>i.id));
 const gemsSeen=new Set(prior.inventory.gems.map(g=>g.id)),rewardsSeen=new Set(prior.claims.flatMap(r=>[...r.dropIds,...r.rewardIds]));
 for(const [id,e] of entries){
  check(!expired.has(id),'fourth replay expired entitlement');
  if(historical.has(id)){check(e.fact.kind==='first-clear'&&a.retention.entries.some(x=>same(x,e)),'fourth replay historical evidence');continue;}
  for(const d of e.equipment){check(!itemsSeen.has(d.item.id)&&!rewardsSeen.has(d.dropId),'fourth replay item collision');itemsSeen.add(d.item.id);rewardsSeen.add(d.dropId);}
  for(const r of e.additional){check(!rewardsSeen.has(r.id),'fourth replay reward collision');rewardsSeen.add(r.id);if(r.kind==='gem'){check(!gemsSeen.has(r.gem.id),'fourth replay gem collision');gemsSeen.add(r.gem.id);}}
 }
 const items:Item[]=[],gems:Gem[]=[],resources:Record<string,number>={...prior.resources};
 const ids=j.batches.flatMap(b=>b.receiptIds);
 check(ids.length===local.size&&ids.every(id=>local.has(id)),'fourth replay claim coverage');
 for(const id of ids){
  const e=entries.get(id);check(e!==undefined&&!historical.has(id)&&!expired.has(id),'fourth replay entitlement');
  for(const d of e.equipment)items.push(d.item);
  for(const r of e.additional){
   if(r.kind==='gem')gems.push(r.gem);
   else{check(r.resource==='gold'||r.resource==='craft-shard','fourth replay resource');const n=resources[r.resource]??0;check(safeInt(n,0,Number.MAX_SAFE_INTEGER)&&safeInt(r.amount,1,Number.MAX_SAFE_INTEGER-n),'fourth replay resource overflow');resources[r.resource]=n+r.amount;}
  }
 }
 check(Object.keys(resources).length<=128,'fourth replay resource capacity');
 const ctx={catalog:c.catalog,definitions:c.definitions,level:q.level,bagCapacity:c.bagCapacity,stashCapacity:cap};
 const inventory=planInventoryPlacement(prior.inventory,items,gems,ctx).state;exportInventory(inventory,ctx);
 const claims=[...prior.claims,...j.coverage.claims].sort((x,y)=>x.receiptId<y.receiptId?-1:x.receiptId>y.receiptId?1:0);
 const claimRevision=prior.claimRevision+j.claimRevision;
 check(claims.length<=4*MAX_CLAIM_RECEIPTS&&safeInt(claimRevision,0,4*MAX_CLAIM_RECEIPTS),'fourth replay claim capacity');
 const remainingActiveReceiptIds=sorted(j.coverage.remainingActiveReceiptIds.filter(id=>!historical.has(id)&&!expired.has(id)));
 const remainingArchivedReceiptIds=sorted(j.coverage.remainingArchivedReceiptIds.filter(id=>!historical.has(id)&&!expired.has(id)));
 check(same(remainingArchivedReceiptIds,sorted(prior.remainingArchivedReceiptIds.filter(id=>!local.has(id)))),'fourth replay archived rights');
 const partition=[...remainingActiveReceiptIds,...remainingArchivedReceiptIds,...local];
 check(new Set(partition).size===partition.length&&same(sorted(partition),sorted([...entries.keys()].filter(id=>!historical.has(id)))),'fourth replay rights coverage');
 return {native:current,inventory,resources,claims,claimRevision,remainingActiveReceiptIds,remainingArchivedReceiptIds,expiredOrdinaryIds:sorted(prior.expiredOrdinaryIds)};
}
export function replayFourthCombat(bytes:string,commands:readonly NativeCommand[],c:ProfileContent,cap:number):ReplayResult{
 check(Array.isArray(commands as unknown)&&commands.length<=MAX_FOURTH_REPLAY_COMMANDS,'fourth replay command capacity');
 const anchor=readFourthCombatPublication(bytes,c,cap),prior=anchor.start,offset=prior.claimRevision;
 const m=scratch(canonical(prior.native.envelope));
 let state=project(anchor,prior.native,c,cap),receipts:readonly Receipt[]=[],pickupAck:ClaimAck|null=null;
 for(const cmd of commands){
  check(object(cmd)&&safeInt(cmd.claimRevision,offset,4*MAX_CLAIM_RECEIPTS)&&cmd.claimRevision===state.claimRevision&&cmd.sourceRevision===state.native.journal.base.revision,'fourth replay stale revision');
  if(cmd.kind==='gameplay')check(object(cmd.action)&&cmd.action.kind==='step','fourth replay action not enabled');
  else{
   check(cmd.kind==='pickup'&&Array.isArray(cmd.receiptIds),'fourth replay command');
   const allowed=new Set([...state.remainingActiveReceiptIds,...state.remainingArchivedReceiptIds]);
   check(cmd.receiptIds.every(id=>allowed.has(id)),'fourth replay historical or unavailable receipt');
  }
  const r=commitNativeClaimAction(m,{...cmd,claimRevision:cmd.claimRevision-offset},c,cap);
  check(r.status==='committed','fourth replay non-new command');
  const next=project(anchor,r.state,c,cap);
  if(cmd.kind==='gameplay')check(same(next.inventory,state.inventory)&&same(next.resources,state.resources)&&same(next.claims,state.claims)&&next.claimRevision===state.claimRevision,'fourth replay gameplay asset parity');
  else check(next.claimRevision===state.claimRevision+1&&next.claims.length===state.claims.length+cmd.receiptIds.length,'fourth replay pickup parity');
  state=next;receipts=r.receipts;pickupAck=r.pickupAck?{...r.pickupAck,claimRevision:r.pickupAck.claimRevision+offset}:null;
 }
 return {state,receipts,pickupAck};
}
