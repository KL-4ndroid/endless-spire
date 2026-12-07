import {canonical,check,object,parseCheckpoint} from './checkpoint.ts';
import {FOURTH_COMBAT_PUBLICATION_SCHEMA,readFourthCombatPublication} from './fourth-combat-publication.ts';
import {FOURTH_COMBAT_SAVE_SCHEMA,MAX_FOURTH_COMBAT_SAVE_CHARS,readFourthCombatSave} from './fourth-combat-save.ts';
import {projectMultiRunAssets,type MultiRunProjection} from './multi-run-assets.ts';
import type {ProfileContent} from './profile.ts';
import type {ProfileAtomicStore} from './profile-transaction.ts';

// V18.2: bounded, flat migration anchor. No cached caller balances, new
// payout path, arbitrary successor, retirement or removal of replay limits.
// The original canonical legacy bytes can be reconstructed exactly, not
// recursively embedded. Every public read rebuilds authority from legacy proof.
export const MULTI_RUN_MIGRATION_SCHEMA=19;
export const MAX_MULTI_RUN_MIGRATION_CHARS=MAX_FOURTH_COMBAT_SAVE_CHARS+128;
type LegacySchema=typeof FOURTH_COMBAT_PUBLICATION_SCHEMA|typeof FOURTH_COMBAT_SAVE_SCHEMA;
export type LegacyHistoryEvidence=Readonly<{
 legacySchema:LegacySchema;originalBytes:string;state:MultiRunProjection;
}>;
export type MultiRunMigration=Readonly<LegacyHistoryEvidence&{bytes:string}>;
type Request=Readonly<{expectedBytes:string}>;
type Result=Readonly<{status:'migrated'|'already-migrated';migration:MultiRunMigration}>;
const same=(a:unknown,b:unknown)=>canonical(a)===canonical(b);

export function validateLegacyHistory(bytes:string,c:ProfileContent,cap:number):LegacyHistoryEvidence{
 const raw=parseCheckpoint(bytes,MAX_FOURTH_COMBAT_SAVE_CHARS),schema=raw.schemaVersion;
 check(schema===FOURTH_COMBAT_PUBLICATION_SCHEMA||schema===FOURTH_COMBAT_SAVE_SCHEMA,'legacy history schema');
 check(canonical(raw)===bytes,'legacy history canonical');
 // The existing reader validates the canonical envelope and every command's
 // reachability. A native snapshot alone is never a historical trust anchor.
 const replay=readFourthCombatSave(bytes,c,cap);
 const anchor=readFourthCombatPublication(replay.anchor,c,cap).start;
 const state=projectMultiRunAssets(anchor,canonical(replay.state.native.envelope),c,cap);
 check(same(state,replay.state),'legacy history asset and entitlement parity');
 return {legacySchema:schema,originalBytes:bytes,state};
}
function encodeLegacy(originalBytes:string,legacySchema:LegacySchema):string{
 const raw=parseCheckpoint(originalBytes,MAX_FOURTH_COMBAT_SAVE_CHARS);
 const bytes=canonical({...raw,schemaVersion:MULTI_RUN_MIGRATION_SCHEMA,legacySchema,
  commands:legacySchema===FOURTH_COMBAT_PUBLICATION_SCHEMA?[]:raw.commands});
 check(bytes.length<=MAX_MULTI_RUN_MIGRATION_CHARS,'multi-run migration size');
 return bytes;
}
export function planMultiRunMigration(originalBytes:string,c:ProfileContent,cap:number):MultiRunMigration{
 const evidence=validateLegacyHistory(originalBytes,c,cap);
 return {...evidence,bytes:encodeLegacy(evidence.originalBytes,evidence.legacySchema)};
}
export function readMultiRunMigration(bytes:string,c:ProfileContent,cap:number):MultiRunMigration{
 const raw=parseCheckpoint(bytes,MAX_MULTI_RUN_MIGRATION_CHARS);
 check(Object.keys(raw).sort().join(',')==='commands,legacySchema,request,schemaVersion,source'&&
  raw.schemaVersion===MULTI_RUN_MIGRATION_SCHEMA&&typeof raw.source==='string'&&Array.isArray(raw.commands),'multi-run migration envelope');
 const schema=raw.legacySchema;
 check(schema===FOURTH_COMBAT_PUBLICATION_SCHEMA||schema===FOURTH_COMBAT_SAVE_SCHEMA,'multi-run migration legacy schema');
 check(schema===FOURTH_COMBAT_PUBLICATION_SCHEMA?raw.commands.length===0:raw.commands.length>0,'multi-run migration command shape');
 const originalBytes=canonical({schemaVersion:schema,source:raw.source,request:raw.request,
  ...(schema===FOURTH_COMBAT_SAVE_SCHEMA?{commands:raw.commands}:{})});
 check(encodeLegacy(originalBytes,schema)===bytes,'multi-run migration canonical');
 const evidence=validateLegacyHistory(originalBytes,c,cap);
 return {...evidence,bytes};
}
/** Explicit one-CAS migration. The validated source is reconstructed byte-exact
 * from the new flat record; callers must export a separate backup before a
 * real storage replacement. This synchronous adapter is not IndexedDB. */
export function commitMultiRunMigration(store:ProfileAtomicStore,request:Request,c:ProfileContent,cap:number):Result{
 check(object(request)&&Object.keys(request).join(',')==='expectedBytes'&&typeof request.expectedBytes==='string','multi-run migration request');
 const before=store.read(),migration=planMultiRunMigration(request.expectedBytes,c,cap);
 check(before===request.expectedBytes||before===migration.bytes,'multi-run migration stale source bytes');
 if(before===migration.bytes){
  check(store.read()===before,'multi-run migration retry changed');
  return {status:'already-migrated',migration};
 }
 check(store.compareAndSwap(before,migration.bytes),'multi-run migration compare-and-swap conflict');
 return {status:'migrated',migration};
}
