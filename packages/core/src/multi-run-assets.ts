import {canonical,check,safeInt} from './checkpoint.ts';
import {readNativeClaimJournal,type NativeClaimJournal} from './native-claim.ts';
import {planInventoryPlacement,exportInventory,validateInventory,type InventoryState} from './inventory.ts';
import type {ClaimRecord} from './reward-claim.ts';
import {profileTowerSnapshot,type ProfileContent} from './profile.ts';
import type {Item} from './equipment.ts';
import type {Gem} from './gems.ts';

// V18.1 internal detached projection only. Historical balances must come from a
// previously validated committed proof, not from user JSON. Current native bytes
// are recomputed. The caller must prove reachability from the anchor; the checks
// here establish same-encounter invariants and ownership, not a migration or writer.
export type MultiRunProjection=Readonly<{
 native:NativeClaimJournal;inventory:InventoryState;resources:Readonly<Record<string,number>>;
 claims:readonly ClaimRecord[];claimRevision:number;remainingActiveReceiptIds:readonly string[];
 remainingArchivedReceiptIds:readonly string[];expiredOrdinaryIds:readonly string[];
}>;
const same=(a:unknown,b:unknown)=>canonical(a)===canonical(b);
const sorted=(xs:readonly string[])=>[...xs].sort();
export function projectMultiRunAssets(prior:MultiRunProjection,currentBytes:string,c:ProfileContent,cap:number):MultiRunProjection{
 return project(prior,currentBytes,c,cap,false);
}
/** Internal detached channel cursor, only after replay of real V5 commands.
 * Never a published successor or a separately trusted history. */
export function projectMultiRunChannelAssets(prior:MultiRunProjection,currentBytes:string,c:ProfileContent,cap:number):MultiRunProjection{
 return project(prior,currentBytes,c,cap,true);
}
function project(prior:MultiRunProjection,currentBytes:string,c:ProfileContent,cap:number,channel:boolean):MultiRunProjection{
 const current=readNativeClaimJournal(currentBytes,c,cap),j=current.journal,a=prior.native.journal.base.lifecycle,l=j.base.lifecycle;
 const p=a.save.profile,q=l.save.profile,t=profileTowerSnapshot(a.save,c),u=profileTowerSnapshot(l.save,c);
 // Preparation is reachable only from an explicitly retired, validated anchor.
 // A pickup may change claim evidence but never the underlying lifecycle.
 const preparation=!channel&&t.phase==='preparation'&&u.phase==='preparation'&&same(a,l);
 check(a.save.profileId===l.save.profileId&&a.save.contentVersion===l.save.contentVersion&&l.save.revision>=a.save.revision&&safeInt(t.runNumber,1,Number.MAX_SAFE_INTEGER)&&u.runNumber===t.runNumber&&t.runSeed===u.runSeed&&u.floor===t.floor&&t.replaySerial===u.replaySerial&&t.replay===u.replay&&(preparation||['fighting','floor-cleared','completed'].includes(u.phase))&&(channel?u.phase==='fighting'&&u.extractionStartedTick!==null&&current.envelope.last===null:u.extractionStartedTick===null)&&l.death===null&&(preparation||l.retreat===undefined),'multi-run projection scope');
 check(same(a.retention,l.retention)&&a.save.ledger.retiredKills===l.save.ledger.retiredKills&&a.save.survival.cycle===l.save.survival.cycle&&same(p.equipment,q.equipment)&&same(p.gems,q.gems)&&same(p.resources,q.resources)&&same(p.talents,q.talents)&&same(p.masteryIds,q.masteryIds)&&q.earnedTalentPoints>=p.earnedTalentPoints&&(q.level>p.level||q.xp>=p.xp)&&q.level>=p.level&&q.highestCleared>=p.highestCleared&&q.deathCount===p.deathCount,'multi-run projection progression');
 const historical=new Set(prior.claims.map(r=>r.receiptId)),expired=new Set(prior.expiredOrdinaryIds);
 check(historical.size===prior.claims.length&&expired.size===prior.expiredOrdinaryIds.length&&[...historical].every(id=>!expired.has(id))&&safeInt(prior.claimRevision,0,Number.MAX_SAFE_INTEGER),'multi-run historical partition');
 check(prior.native.journal.claimRevision===0&&prior.native.journal.batches.length===0&&prior.native.journal.coverage.claims.length===0,'multi-run anchor must be unclaimed native encounter');
 const local=new Set(j.coverage.claims.map(r=>r.receiptId));
 check(local.size===j.coverage.claims.length&&[...local].every(id=>!historical.has(id)&&!expired.has(id)),'multi-run projection duplicate or expired claim');
 const list=[...(l.rewards?.pending.entries??[]),...l.retention.entries],entries=new Map(list.map(e=>[e.fact.receiptId,e]));
 check(entries.size===list.length,'multi-run projection duplicate entitlement');
 const itemsSeen=new Set([...prior.inventory.equipment.items,...prior.inventory.stash].map(i=>i.id));
 const gemsSeen=new Set(prior.inventory.gems.map(g=>g.id)),rewardsSeen=new Set(prior.claims.flatMap(r=>[...r.dropIds,...r.rewardIds]));
 for(const [id,e] of entries){
  check(!expired.has(id),'multi-run projection expired entitlement');
  if(historical.has(id)){check(e.fact.kind==='first-clear'&&a.retention.entries.some(x=>same(x,e)),'multi-run projection historical evidence');continue;}
  for(const d of e.equipment){check(!itemsSeen.has(d.item.id)&&!rewardsSeen.has(d.dropId),'multi-run projection item collision');itemsSeen.add(d.item.id);rewardsSeen.add(d.dropId);}
  for(const r of e.additional){check(!rewardsSeen.has(r.id),'multi-run projection reward collision');rewardsSeen.add(r.id);if(r.kind==='gem'){check(!gemsSeen.has(r.gem.id),'multi-run projection gem collision');gemsSeen.add(r.gem.id);}}
 }
 const items:Item[]=[],gems:Gem[]=[],resources:Record<string,number>={...prior.resources};
 const ids=j.batches.flatMap(b=>b.receiptIds);
 check(ids.length===local.size&&ids.every(id=>local.has(id)),'multi-run projection claim coverage');
 for(const id of ids){
  const e=entries.get(id);check(e!==undefined&&!historical.has(id)&&!expired.has(id),'multi-run projection entitlement');
  for(const d of e.equipment)items.push(d.item);
  for(const r of e.additional){
   if(r.kind==='gem')gems.push(r.gem);
   else{check(r.resource==='gold'||r.resource==='craft-shard','multi-run projection resource');const n=resources[r.resource]??0;check(safeInt(n,0,Number.MAX_SAFE_INTEGER)&&safeInt(r.amount,1,Number.MAX_SAFE_INTEGER-n),'multi-run projection resource overflow');resources[r.resource]=n+r.amount;}
  }
 }
 check(Object.keys(resources).length<=128,'multi-run projection resource capacity');
 const ctx={catalog:c.catalog,definitions:c.definitions,level:q.level,bagCapacity:c.bagCapacity,stashCapacity:cap};
 const inventory=planInventoryPlacement(prior.inventory,items,gems,ctx).state;exportInventory(inventory,ctx);
 check(same(validateInventory(prior.inventory,ctx),prior.inventory),'multi-run historical inventory');
 const claims=[...prior.claims,...j.coverage.claims].sort((x,y)=>x.receiptId<y.receiptId?-1:x.receiptId>y.receiptId?1:0);
 const claimRevision=prior.claimRevision+j.claimRevision;
 check(safeInt(claimRevision,0,Number.MAX_SAFE_INTEGER),'multi-run claim revision overflow');
 const remainingActiveReceiptIds=sorted(j.coverage.remainingActiveReceiptIds.filter(id=>!historical.has(id)&&!expired.has(id)));
 const remainingArchivedReceiptIds=sorted(j.coverage.remainingArchivedReceiptIds.filter(id=>!historical.has(id)&&!expired.has(id)));
 check(same(remainingArchivedReceiptIds,sorted(prior.remainingArchivedReceiptIds.filter(id=>!local.has(id)))),'multi-run projection archived rights');
 const partition=[...remainingActiveReceiptIds,...remainingArchivedReceiptIds,...local];
 check(new Set(partition).size===partition.length&&same(sorted(partition),sorted([...entries.keys()].filter(id=>!historical.has(id)))),'multi-run projection rights coverage');
 return {native:current,inventory,resources,claims,claimRevision,remainingActiveReceiptIds,remainingArchivedReceiptIds,expiredOrdinaryIds:sorted(prior.expiredOrdinaryIds)};
}
