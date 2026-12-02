import { canonical, object, safeInt } from './checkpoint.ts';
import { exportProfile, restoreProfile, profileTowerSnapshot, type ProfileSave, type ProfileContent } from './profile.ts';
import { validateEncounterRewards, type EncounterRewards } from './encounter-rewards.ts';
import { MAX_PENDING_CHARS, emptyPendingRewards, validatePendingRewards, type PendingEntry, type PendingScope } from './pending-rewards.ts';
import { TOWER_FLOORS } from './tower.ts';
import { MAX_CHARACTER_LEVEL, EXPERIENCE_RULE_VERSION } from './experience.ts';
import { ADDITIONAL_REWARD_VERSION } from './additional-rewards.ts';

/** Staged exclusive first-clear retention. No ownership or payout.
 * Before retirement the current encounter owns its pending bundle; afterwards
 * the archive owns it. Caller must commit both changes atomically.
 * No consumption until P05-01c defines explicit claim coverage. */
export const FIRST_CLEAR_RETENTION_VERSION=1;
export type FirstClearRetention=Readonly<{schemaVersion:typeof FIRST_CLEAR_RETENTION_VERSION;rulesVersion:typeof ADDITIONAL_REWARD_VERSION;profileId:string;legacyThroughFloor:number;entries:readonly PendingEntry[]}>;
function check(ok:unknown,msg:string):asserts ok{if(!ok)throw new RangeError('First clear retention: '+msg);}
function fields(v:unknown,keys:string):asserts v is Record<string,unknown>{check(object(v)&&Object.keys(v).sort().join(',')===keys,'fields');}
const same=(a:unknown,b:unknown)=>canonical(a)===canonical(b);
const order=(a:PendingEntry,b:PendingEntry)=>a.fact.floor-b.fact.floor;
function profile(save:ProfileSave,c:ProfileContent){
  const p=restoreProfile(exportProfile(save,c),c);
  check(p.schemaVersion===3&&c.experienceRules===EXPERIENCE_RULE_VERSION,'enabled profile required');
  return p;
}
function validateEntry(raw:unknown,p:ProfileSave,c:ProfileContent,active:boolean):PendingEntry{
  fields(raw,'additional,equipment,fact');check(object(raw.fact)&&raw.fact.kind==='first-clear','first-clear only');
  const f=raw.fact;
  check(safeInt(f.floor,1,p.profile.highestCleared)&&f.receiptId===p.profileId+'/first-clear/'+f.floor&&p.ledger.firstClearIds.includes(f.receiptId),'milestone ledger identity');
  const t=profileTowerSnapshot(p,c);
  check(safeInt(f.runNumber,1,t.runNumber)&&safeInt(f.runSeed,0,0xffffffff)&&f.encounterSerial===0&&f.replay===false,'milestone scope');
  check(f.runNumber!==t.runNumber||f.runSeed===t.runSeed,'current run seed');
  check(safeInt(f.preLevel,1,Math.min(p.profile.level,MAX_CHARACTER_LEVEL))&&safeInt(f.preCycle,1,p.survival.cycle)&&safeInt(f.preFrontier,0,f.floor-1),'milestone pre-context');
  if(active)check(t.phase==='floor-cleared'||t.phase==='completed','active milestone phase');
  if(active)check(!t.replay&&f.floor===t.floor&&f.runNumber===t.runNumber&&f.preCycle===p.survival.cycle,'active milestone scope');
  const scope:PendingScope={profileId:p.profileId,runNumber:f.runNumber,runSeed:f.runSeed,floor:f.floor,encounterSerial:0};
  // Historical cycle/frontier are not current survival state after death.
  const validated=validatePendingRewards({...emptyPendingRewards(scope),entries:[raw]},{
    scope,allowedReceiptIds:[f.receiptId],maxPreLevel:p.profile.level,cycle:f.preCycle,maxPreFrontier:f.floor-1,
    ownedItemIds:p.profile.equipment.items.map(i=>i.id),ownedGemIds:p.profile.gems.map(g=>g.id)
  },c.catalog);
  const entry=validated.entries[0]!;
  check(entry.equipment.length===0,'first-clear equipment');
  return entry;
}
function checked(raw:unknown,p:ProfileSave,active:readonly PendingEntry[],c:ProfileContent):FirstClearRetention{
  fields(raw,'entries,legacyThroughFloor,profileId,rulesVersion,schemaVersion');
  check(raw.schemaVersion===FIRST_CLEAR_RETENTION_VERSION&&raw.rulesVersion===ADDITIONAL_REWARD_VERSION&&raw.profileId===p.profileId,'version/profile');
  check(safeInt(raw.legacyThroughFloor,0,p.profile.highestCleared),'activation frontier');
  check(Array.isArray(raw.entries)&&raw.entries.length<=TOWER_FLOORS&&Array.isArray(active)&&active.length<=1,'capacity');
  const entries=raw.entries.map(e=>validateEntry(e,p,c,false));
  check(same(entries,entries.slice().sort(order)),'archive order');
  const current=active.map(e=>validateEntry(e,p,c,true));
  const all=[...entries,...current].sort(order),required=p.ledger.firstClearIds.slice(raw.legacyThroughFloor);
  check(same(all.map(e=>e.fact.receiptId),required),'missing or duplicate milestone coverage');
  const ids=new Set<string>();
  for(const e of all)for(const a of e.additional){check(!ids.has(a.id),'duplicate reward');ids.add(a.id);}
  const result:FirstClearRetention={schemaVersion:FIRST_CLEAR_RETENTION_VERSION,rulesVersion:ADDITIONAL_REWARD_VERSION,profileId:p.profileId,legacyThroughFloor:raw.legacyThroughFloor,entries};
  check(canonical(result).length<=MAX_PENDING_CHARS,'size');
  return result;
}
const current=(rewards:EncounterRewards)=>rewards.pending.entries.filter(e=>e.fact.kind==='first-clear');
/** One-time activation from verified staged V4: at most the current newly
 * earned milestone exists, earlier first-clears were pre-reward history.
 * Never initialize again after retention is enabled. */
export function initializeFirstClearRetention(save:ProfileSave,rewards:EncounterRewards,c:ProfileContent):FirstClearRetention{
  const p=profile(save,c),active=current(validateEncounterRewards(rewards,p,c));
  return checked({schemaVersion:FIRST_CLEAR_RETENTION_VERSION,rulesVersion:ADDITIONAL_REWARD_VERSION,profileId:p.profileId,legacyThroughFloor:p.profile.highestCleared-active.length,entries:[]},p,active,c);
}
/** Active subset must come from independently validated encounter.
 * Not proof against coordinated edits to the activation frontier. */
export function validateFirstClearRetention(raw:unknown,save:ProfileSave,active:readonly PendingEntry[],c:ProfileContent):FirstClearRetention{
  return checked(raw,profile(save,c),active,c);
}
/** Pure transfer plan only: retire the source in the same atomic transaction,
 * explicitly handle ordinary drops separately. Reject repeated transfer. */
export function planFirstClearRetirement(raw:FirstClearRetention,save:ProfileSave,rewards:EncounterRewards,c:ProfileContent):FirstClearRetention{
  const p=profile(save,c),active=current(validateEncounterRewards(rewards,p,c));
  const prior=checked(raw,p,active,c);
  return checked({...prior,entries:[...prior.entries,...active].sort(order)},p,[],c);
}
