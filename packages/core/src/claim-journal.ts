import { canonical, check, object, parseCheckpoint, safeInt } from './checkpoint.ts';
import { LIFECYCLE_JOURNAL_SCHEMA_VERSION, MAX_LIFECYCLE_JOURNAL_CHARS, readLifecycleJournal, type LifecycleJournal, type ProfileAtomicStore } from './profile-transaction.ts';
import { INVENTORY_SCHEMA_VERSION, MAX_INVENTORY_CHARS, inventoryFromLegacy, exportInventory, type InventoryState } from './inventory.ts';
import type { ProfileContent } from './profile.ts';
import type { Item } from './equipment.ts';
import type { ClaimRecord } from './reward-claim.ts';

export const CLAIM_JOURNAL_SCHEMA_VERSION=6;
export const MAX_CLAIM_JOURNAL_CHARS=MAX_LIFECYCLE_JOURNAL_CHARS+MAX_INVENTORY_CHARS+65_536;
/** Migration-only staged envelope. V5 is the sole authority for legacy owned
 * equipment/gems/resources and lifecycle evidence; do not duplicate balances.
 * Stash and claim ledger are explicitly empty until native V6 coverage is implemented.
 * No V5 action may write this envelope, no implicit activation, no payout. */
export type ClaimJournal=Readonly<{schemaVersion:typeof CLAIM_JOURNAL_SCHEMA_VERSION;revision:number;lifecycle:LifecycleJournal;inventory:Readonly<{schemaVersion:typeof INVENTORY_SCHEMA_VERSION;stash:readonly Item[]}>;claims:readonly ClaimRecord[]}>;
export type ClaimJournalMigration=Readonly<{status:'migrated'|'already-migrated';journal:ClaimJournal}>;
const equal=(a:unknown,b:unknown)=>canonical(a)===canonical(b);
function exact(raw:unknown,keys:string):asserts raw is Record<string,unknown>{check(object(raw)&&Object.keys(raw).sort().join(',')===keys,'claim journal fields');}
function projection(lifecycle:LifecycleJournal,c:ProfileContent,stashCapacity:number):InventoryState{
  const p=lifecycle.save.profile,ctx={catalog:c.catalog,definitions:c.definitions,level:p.level,bagCapacity:c.bagCapacity,stashCapacity};
  const inventory=inventoryFromLegacy(p.equipment,p.gems,ctx);
  check(equal(inventory.equipment,p.equipment)&&equal(inventory.gems,p.gems),'lossy inventory projection');
  exportInventory(inventory,ctx);
  return inventory;
}
function fromV5(text:string,c:ProfileContent,stashCapacity:number):ClaimJournal{
  const raw=parseCheckpoint(text,MAX_LIFECYCLE_JOURNAL_CHARS);
  check(raw.schemaVersion===LIFECYCLE_JOURNAL_SCHEMA_VERSION,'explicit V5 migration required');
  const lifecycle=readLifecycleJournal(text,c);
  check(equal(raw,lifecycle),'lossy V5 normalization');
  projection(lifecycle,c,stashCapacity);
  return {schemaVersion:CLAIM_JOURNAL_SCHEMA_VERSION,revision:lifecycle.save.revision,lifecycle,inventory:{schemaVersion:INVENTORY_SCHEMA_VERSION,stash:[]},claims:[]};
}
export function readClaimJournal(text:string,c:ProfileContent,stashCapacity:number):ClaimJournal{
  const raw=parseCheckpoint(text,MAX_CLAIM_JOURNAL_CHARS);
  exact(raw,'claims,inventory,lifecycle,revision,schemaVersion');
  check(raw.schemaVersion===CLAIM_JOURNAL_SCHEMA_VERSION,'claim journal version');
  exact(raw.inventory,'schemaVersion,stash');
  check(raw.inventory.schemaVersion===INVENTORY_SCHEMA_VERSION&&Array.isArray(raw.inventory.stash)&&raw.inventory.stash.length===0&&Array.isArray(raw.claims)&&raw.claims.length===0,'migration-only ownership/claims');
  const expected=fromV5(canonical(raw.lifecycle),c,stashCapacity);
  check(safeInt(raw.revision,0,Number.MAX_SAFE_INTEGER)&&raw.revision===expected.revision&&equal(raw,expected),'claim journal revision/coverage');
  return expected;
}
/** Explicit read-only projection; V5 assets remain the single source in c.3a. */
export function claimJournalInventory(text:string,c:ProfileContent,stashCapacity:number):InventoryState{
  return projection(readClaimJournal(text,c,stashCapacity).lifecycle,c,stashCapacity);
}
/** Schema migration only; preserves the gameplay revision and last gameplay ack.
 * Exact whole-record CAS prevents races. Retrying after lost acknowledgement
 * validates existing V6 and returns without another write. No V1–V4 shortcut. */
export function migrateClaimJournal(store:ProfileAtomicStore,expectedRevision:number,c:ProfileContent,stashCapacity:number):ClaimJournalMigration{
  check(safeInt(expectedRevision,0,Number.MAX_SAFE_INTEGER),'migration revision');
  const previous=store.read(),raw=parseCheckpoint(previous,MAX_CLAIM_JOURNAL_CHARS);
  if(raw.schemaVersion===CLAIM_JOURNAL_SCHEMA_VERSION){
    const journal=readClaimJournal(previous,c,stashCapacity);
    check(journal.revision===expectedRevision,'stale migration revision');
    return {status:'already-migrated',journal};
  }
  const candidate=fromV5(previous,c,stashCapacity);
  check(candidate.revision===expectedRevision,'stale migration revision');
  const next=canonical(candidate),journal=readClaimJournal(next,c,stashCapacity);
  check(store.compareAndSwap(previous,next),'migration compare-and-swap conflict');
  return {status:'migrated',journal};
}
