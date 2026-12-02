import { canonical, object, safeInt } from './checkpoint.ts';
import { EXPERIENCE_RULE_VERSION } from './experience.ts';
import { exportProfile, restoreProfile, profileTowerSnapshot, prepareProfileTransaction, type ProfileSave, type ProfileContent, type ProfileAction, type ProfileCandidate } from './profile.ts';
import { MAX_PENDING_RECEIPTS, emptyPendingRewards, validatePendingRewards, appendPendingRewards, type PendingContext, type PendingRewards } from './pending-rewards.ts';
import type { ArenaSearchMode } from './arena.ts';

/** Pure staged encounter transaction. Not yet the persisted profile/journal format.
 * b.4c must commit this coverage together with the profile, never reinitialize on reload.
 * b.4d must handle scope retirement and terminal death before enabling this in gameplay. */
export const ENCOUNTER_REWARD_VERSION=1;
export type EncounterRewards=Readonly<{schemaVersion:typeof ENCOUNTER_REWARD_VERSION;revision:number;activatedAtRevision:number;excludedReceiptIds:readonly string[];pending:PendingRewards}>;
export type EncounterRewardCandidate=Readonly<ProfileCandidate & {rewards:EncounterRewards}>;
function check(ok:unknown,msg:string):asserts ok{if(!ok)throw new RangeError('Encounter rewards: '+msg);}
const sorted=(ids:readonly string[])=>[...ids].sort();
function equal(a:unknown,b:unknown){return canonical(a)===canonical(b);}
function context(save:ProfileSave,c:ProfileContent,mode:ArenaSearchMode):PendingContext{
  check(c.experienceRules===EXPERIENCE_RULE_VERSION&&save.schemaVersion===3,'enabled experience profile required');
  const s=profileTowerSnapshot(save,c,mode);
  check(s.phase!=='defeated','terminal lifecycle not integrated');
  const scope={profileId:save.profileId,runNumber:s.runNumber,runSeed:s.runSeed,floor:s.floor,encounterSerial:s.replay?s.replaySerial:0};
  const clearId=save.profileId+'/first-clear/'+s.floor;
  // Prior first-clear may already exist while reclimbing the same floor. Include it
  // from the outset as excluded, never mistake an old milestone for a fresh fact.
  const allowedReceiptIds=sorted([...save.ledger.activeKillIds,...(!s.replay&&save.ledger.firstClearIds.includes(clearId)?[clearId]:[])]);
  return {scope,allowedReceiptIds,maxPreLevel:save.profile.level,cycle:save.survival.cycle,maxPreFrontier:save.survival.frontier,ownedItemIds:save.profile.equipment.items.map(i=>i.id),ownedGemIds:save.profile.gems.map(g=>g.id)};
}
function normalize(save:ProfileSave,c:ProfileContent,mode:ArenaSearchMode){return restoreProfile(exportProfile(save,c),c,mode);}
/** Explicit activation on a pre-reward profile only. Existing receipts are excluded.
 * A host must not call this again for a reward-enabled save. No history payout. */
export function initializeEncounterRewards(save:ProfileSave,c:ProfileContent,mode:ArenaSearchMode='grid'):EncounterRewards{
  const p=normalize(save,c,mode),ctx=context(p,c,mode);
  return {schemaVersion:ENCOUNTER_REWARD_VERSION,revision:p.revision,activatedAtRevision:p.revision,excludedReceiptIds:ctx.allowedReceiptIds,pending:emptyPendingRewards(ctx.scope)};
}
function checked(raw:unknown,save:ProfileSave,c:ProfileContent,ctx:PendingContext):EncounterRewards{
  check(object(raw)&&Object.keys(raw).sort().join(',')==='activatedAtRevision,excludedReceiptIds,pending,revision,schemaVersion','fields');
  check(raw.schemaVersion===ENCOUNTER_REWARD_VERSION&&raw.revision===save.revision&&safeInt(raw.activatedAtRevision,0,save.revision),'version/revision');
  const allowed=new Set(ctx.allowedReceiptIds);
  const excluded=raw.excludedReceiptIds;
  check(Array.isArray(excluded)&&excluded.length<=MAX_PENDING_RECEIPTS&&excluded.every(id=>typeof id==='string'&&allowed.has(id))&&new Set(excluded).size===excluded.length&&equal(excluded,sorted(excluded)),'excluded receipt coverage');
  const historical=new Set<string>(excluded);
  const pending=validatePendingRewards(raw.pending,ctx,c.catalog);
  const required=ctx.allowedReceiptIds.filter(id=>!historical.has(id));
  check(equal(pending.entries.map(e=>e.fact.receiptId),required),'incomplete or overlapping receipt coverage');
  // At activation, all allowed receipts were historical and pending was empty.
  if(raw.activatedAtRevision===save.revision)check(pending.entries.length===0,'activation cannot grant history');
  return {schemaVersion:ENCOUNTER_REWARD_VERSION,revision:save.revision,activatedAtRevision:raw.activatedAtRevision,excludedReceiptIds:sorted(excluded),pending};
}
export function validateEncounterRewards(raw:unknown,save:ProfileSave,c:ProfileContent,mode:ArenaSearchMode='grid'):EncounterRewards{
  const p=normalize(save,c,mode);return checked(raw,p,c,context(p,c,mode));
}
/** Derive new facts exclusively from the existing authoritative profile transaction.
 * No caller-supplied receipt/fact list; no mutation, actual CAS or asset grant.
 * Only start/step in the same encounter for this staged slice. Fail closed on a
 * terminal/scope-changing result; original gameplay path remains unaffected. */
export function prepareEncounterRewardTransaction(save:ProfileSave,rewards:EncounterRewards,expectedRevision:number,action:ProfileAction,c:ProfileContent,mode:ArenaSearchMode='grid'):EncounterRewardCandidate{
  const before=normalize(save,c,mode),beforeCtx=context(before,c,mode),prior=checked(rewards,before,c,beforeCtx);
  check(expectedRevision===before.revision,'stale revision');
  check(action.kind==='start'||action.kind==='step','lifecycle/configuration not integrated');
  const candidate=prepareProfileTransaction(before,expectedRevision,action,c,mode);
  const after=candidate.save,afterCtx=context(after,c,mode);
  check(equal(beforeCtx.scope,afterCtx.scope)&&before.survival.cycle===after.survival.cycle,'scope retirement not integrated');
  const prev=new Set(beforeCtx.allowedReceiptIds),next=new Set(afterCtx.allowedReceiptIds);
  check(beforeCtx.allowedReceiptIds.every(id=>next.has(id)),'receipt retirement not integrated');
  const fresh=afterCtx.allowedReceiptIds.filter(id=>!prev.has(id));
  const relevant=candidate.receipts.filter(x=>x.kind==='kill'||x.kind==='first-clear');
  check(candidate.receipts.length===relevant.length&&equal(sorted(relevant.map(x=>x.id)),fresh)&&equal(sorted(candidate.settlementFacts.map(f=>f.receiptId)),fresh),'fresh receipt coverage mismatch');
  check(equal(relevant.map(x=>({id:x.id,kind:x.kind})),candidate.settlementFacts.map(f=>({id:f.receiptId,kind:f.kind}))),'fact receipt mismatch');
  const pending=appendPendingRewards(prior.pending,afterCtx,c.catalog,before.profile.level,before.survival,candidate.settlementFacts);
  const combined=checked({...prior,revision:after.revision,pending},after,c,afterCtx);
  return {...candidate,rewards:combined};
}
