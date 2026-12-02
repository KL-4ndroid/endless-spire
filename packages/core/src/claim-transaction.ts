import { canonical, check, object, parseCheckpoint, safeInt } from './checkpoint.ts';
import { CLAIM_JOURNAL_SCHEMA_VERSION, MAX_CLAIM_JOURNAL_CHARS, readClaimJournal, type ClaimJournal } from './claim-journal.ts';
import { planClaimCoverage, MAX_CLAIM_COVERAGE_CHARS, type ClaimCoverage } from './claim-coverage.ts';
import { inventoryFromLegacy, planInventoryPlacement, exportInventory } from './inventory.ts';
import { MAX_CLAIM_RECEIPTS, type ClaimRecord } from './reward-claim.ts';
import type { ProfileContent } from './profile.ts';
import type { ProfileAtomicStore } from './profile-transaction.ts';
import type { Item } from './equipment.ts';
import type { Gem } from './gems.ts';

export const CLAIM_TRANSACTION_FORMAT=1;
export const MAX_CLAIM_TRANSACTION_CHARS=MAX_CLAIM_JOURNAL_CHARS+MAX_CLAIM_COVERAGE_CHARS+131_072;
type Batch=Readonly<{receiptIds:readonly string[]}>;
export type ClaimTransactionJournal=Readonly<{schemaVersion:typeof CLAIM_JOURNAL_SCHEMA_VERSION;formatVersion:typeof CLAIM_TRANSACTION_FORMAT;base:ClaimJournal;claimRevision:number;batches:readonly Batch[];coverage:ClaimCoverage}>;
export type ClaimAck=Readonly<{profileId:string;sourceRevision:number;claimRevision:number;receiptIds:readonly string[];claims:readonly ClaimRecord[]}>;
export type ClaimTransactionResult=Readonly<{status:'committed'|'already-committed';journal:ClaimTransactionJournal;ack:ClaimAck}>;
const equal=(a:unknown,b:unknown)=>canonical(a)===canonical(b);
function exact(v:unknown,keys:string):asserts v is Record<string,unknown>{check(object(v)&&Object.keys(v).sort().join(',')===keys,'claim transaction fields');}
function selection(raw:unknown):string[]{
  check(Array.isArray(raw)&&raw.length>0&&raw.length<=MAX_CLAIM_RECEIPTS&&raw.every(id=>typeof id==='string'&&id.length>0&&id.length<=256)&&new Set(raw).size===raw.length,'transaction selection');
  return [...raw].sort() as string[];
}
/** V6 transactional variant, only for one immutable lifecycle snapshot.
 * Base assets and pending entries are historical evidence, NOT live balances
 * or claimable entries. Coverage is the sole current asset/entitlement view.
 * Batch order is retained to preserve placements across commits.
 * No V5 or migration-only writer may write this variant. */
function derive(base:ClaimJournal,batches:readonly Batch[],c:ProfileContent,stashCapacity:number):ClaimTransactionJournal{
  check(batches.length<=MAX_CLAIM_RECEIPTS,'transaction batch capacity');
  const ids=batches.flatMap(b=>b.receiptIds);
  check(ids.length<=MAX_CLAIM_RECEIPTS&&new Set(ids).size===ids.length,'duplicate committed receipt');
  const aggregate=planClaimCoverage(canonical(base),base.revision,ids,c,stashCapacity);
  const p=base.lifecycle.save.profile,ctx={catalog:c.catalog,definitions:c.definitions,level:p.level,bagCapacity:c.bagCapacity,stashCapacity};
  const entries=new Map([...(base.lifecycle.rewards?.pending.entries??[]),...base.lifecycle.retention.entries].map(e=>[e.fact.receiptId,e]));
  const items:Item[]=[],gems:Gem[]=[];
  for(const id of ids){
    const entry=entries.get(id);check(entry!==undefined,'transaction entitlement');
    for(const e of entry.equipment)items.push(e.item);
    for(const a of entry.additional)if(a.kind==='gem')gems.push(a.gem);
  }
  // One chronological placement is equivalent to appending each successful
  // batch; sorting all IDs globally would silently move older bag/stash items.
  const initial=inventoryFromLegacy(p.equipment,p.gems,ctx);
  const inventory=planInventoryPlacement(initial,items,gems,ctx).state;
  exportInventory(inventory,ctx);
  const byId=<T extends {id:string}>(xs:readonly T[])=>[...xs].sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0);
  check(equal(byId([...inventory.equipment.items,...inventory.stash]),byId([...aggregate.inventory.equipment.items,...aggregate.inventory.stash]))&&equal(byId(inventory.gems),byId(aggregate.inventory.gems))&&equal(inventory.equipment.equipped,aggregate.inventory.equipment.equipped),'transaction asset conservation');
  return {schemaVersion:CLAIM_JOURNAL_SCHEMA_VERSION,formatVersion:CLAIM_TRANSACTION_FORMAT,base,claimRevision:batches.length,batches,coverage:{...aggregate,inventory}};
}
function orderedBatches(raw:unknown):Batch[]{
  check(Array.isArray(raw)&&raw.length<=MAX_CLAIM_RECEIPTS,'transaction batch capacity');
  return raw.map(b=>{exact(b,'receiptIds');const receiptIds=selection(b.receiptIds);check(equal(receiptIds,b.receiptIds),'transaction batch order');return {receiptIds};});
}
/** Detached reconstruction of validated immutable V6 evidence and ordered
 * batches. Not authorization, migration, acknowledgement or a store writer.
 * Native successor independently checks scope and coverage before CAS. */
export function rebuildClaimTransactions(baseBytes:string,batches:unknown,c:ProfileContent,stashCapacity:number):ClaimTransactionJournal{
  const base=readClaimJournal(baseBytes,c,stashCapacity);
  const expected=derive(base,orderedBatches(batches),c,stashCapacity);
  const bytes=canonical(expected.batches.length?expected:expected.base);
  check(bytes.length<=MAX_CLAIM_TRANSACTION_CHARS,'transaction size');
  return expected;
}
/** Reads both explicit migration-only V6 (logical zero transactions) and the
 * distinct committed V6 variant. Every committed field is recomputed. */
export function readClaimTransactions(text:string,c:ProfileContent,stashCapacity:number):ClaimTransactionJournal{
  const raw=parseCheckpoint(text,MAX_CLAIM_TRANSACTION_CHARS);
  if(!Object.hasOwn(raw,'formatVersion'))return derive(readClaimJournal(text,c,stashCapacity),[],c,stashCapacity);
  exact(raw,'base,batches,claimRevision,coverage,formatVersion,schemaVersion');
  check(raw.schemaVersion===CLAIM_JOURNAL_SCHEMA_VERSION&&raw.formatVersion===CLAIM_TRANSACTION_FORMAT&&Array.isArray(raw.batches)&&raw.batches.length>0&&raw.batches.length<=MAX_CLAIM_RECEIPTS&&raw.claimRevision===raw.batches.length,'transaction version/revision');
  const base=readClaimJournal(canonical(raw.base),c,stashCapacity);
  const batches=orderedBatches(raw.batches);
  const expected=derive(base,batches,c,stashCapacity);
  check(equal(raw,expected),'transaction recomputation mismatch');
  return expected;
}
function ack(j:ClaimTransactionJournal):ClaimAck{
  const batch=j.batches[j.batches.length-1];check(batch!==undefined,'missing transaction ack');
  const ids=new Set(batch.receiptIds);
  return {profileId:j.coverage.profileId,sourceRevision:j.base.revision,claimRevision:j.claimRevision,receiptIds:[...batch.receiptIds],claims:j.coverage.claims.filter(x=>ids.has(x.receiptId))};
}
/** One atomic whole-record CAS. A successful write is the only publication
 * boundary; a lost acknowledgement can be recovered by exact last-batch retry.
 * No implicit migration or phase permission; only a staged claim writer. */
export function commitClaimTransaction(store:ProfileAtomicStore,profileId:string,expectedSourceRevision:number,expectedClaimRevision:number,receiptIds:readonly string[],c:ProfileContent,stashCapacity:number):ClaimTransactionResult{
  check(safeInt(expectedSourceRevision,0,Number.MAX_SAFE_INTEGER)&&safeInt(expectedClaimRevision,0,MAX_CLAIM_RECEIPTS),'transaction expected revision');
  const ids=selection(receiptIds),previous=store.read(),j=readClaimTransactions(previous,c,stashCapacity);
  check(j.coverage.profileId===profileId&&j.base.revision===expectedSourceRevision,'transaction source identity/revision');
  if(j.claimRevision===expectedClaimRevision+1&&equal(j.batches[j.batches.length-1]?.receiptIds,ids))return {status:'already-committed',journal:j,ack:ack(j)};
  check(j.claimRevision===expectedClaimRevision,'stale claim revision');
  const remaining=new Set([...j.coverage.remainingActiveReceiptIds,...j.coverage.remainingArchivedReceiptIds]);
  check(ids.every(id=>remaining.has(id)),'receipt not claimable or already committed');
  const candidate=derive(j.base,[...j.batches,{receiptIds:ids}],c,stashCapacity);
  const next=canonical(candidate),journal=readClaimTransactions(next,c,stashCapacity);
  check(store.compareAndSwap(previous,next),'claim compare-and-swap conflict');
  return {status:'committed',journal,ack:ack(journal)};
}
