import { canonical, object, parseCheckpoint, safeInt } from './checkpoint.ts';
import { exportProfile, restoreProfile, prepareProfileTransaction, profileTowerSnapshot, MAX_PROFILE_CHARS, type ProfileSave, type ProfileAction, type ProfileContent, type Receipt } from './profile.ts';

import { generateTowerFloor, TOWER_FLOORS, MAX_REPLAY_SERIAL, encounterSeed } from './tower.ts';
import { parseConfigurationAction } from './profile-config.ts';

export const JOURNAL_SCHEMA_VERSION=3;
export const MAX_JOURNAL_CHARS=2*MAX_PROFILE_CHARS+32_768;
type LastCommit=Readonly<{revision:number;action:string;receipts:readonly Receipt[]}>;
type Journal=Readonly<{schemaVersion:2|3;save:ProfileSave;last:LastCommit|null}>;
/** Trusted adapter: compare AND replace the whole record as one indivisible operation.
 * false means no write; an exception can mean failure OR an acknowledgement loss.
 * Never substitute separate read/write calls for CAS. This is not IndexedDB. */
export interface ProfileAtomicStore {
  read():string;
  compareAndSwap(expected:string,next:string):boolean;
}
export type CommitResult=Readonly<{status:'committed'|'already-committed';save:ProfileSave;receipts:readonly Receipt[]}>;
function check(ok:unknown,message:string):asserts ok{if(!ok)throw new RangeError('Profile transaction: '+message);}
function fields(v:unknown,keys:string):asserts v is Record<string,unknown>{check(object(v)&&Object.keys(v).sort().join(',')===keys,'invalid fields');}
function point(v:unknown){fields(v,'x,y');check(typeof v.x==='number'&&Number.isFinite(v.x)&&typeof v.y==='number'&&Number.isFinite(v.y),'point');}
function actionText(action:unknown):string{
  check(object(action),'action');
  switch(action.kind){
    case 'start':case 'advance':case 'retreat':case 'begin-extraction':case 'cancel-extraction':fields(action,'kind');break;
    case 'backtrack':fields(action,'floor,kind');check(safeInt(action.floor,1,TOWER_FLOORS),'backtrack floor');break;
    case 'restart':fields(action,'kind,seed');check(safeInt(action.seed,0,0xffffffff),'seed');break;
    case 'step':{
      check(Object.keys(action).every(k=>['kind','command','movement'].includes(k)),'step fields');
      if(action.command!==undefined){fields(action.command,'aim,skillId');check(typeof action.command.skillId==='string'&&/^[A-Za-z0-9_-]{1,80}$/.test(action.command.skillId),'skill');point(action.command.aim);}
      if(action.movement!==undefined)point(action.movement);
      break;
    }
    default:return canonical(parseConfigurationAction(action));
  }
  const text=canonical(action);check(text.length<=4096,'action size');return text;
}
function encode(j:Journal):string{const text=canonical(j);check(text.length<=MAX_JOURNAL_CHARS,'journal size');return text;}
function decode(text:string,c:ProfileContent):Journal{
  const j=parseCheckpoint(text,MAX_JOURNAL_CHARS);fields(j,'last,save,schemaVersion');check(j.schemaVersion===1||j.schemaVersion===2||j.schemaVersion===3,'journal version');
  check(object(j.save)&&j.save.schemaVersion===j.schemaVersion,'journal/profile schema mismatch');
  const save=restoreProfile(canonical(j.save),c);
  if(j.last===null)return {schemaVersion:save.schemaVersion,save,last:null};
  fields(j.last,'action,receipts,revision');
  const last=j.last;check(safeInt(last.revision,1,Number.MAX_SAFE_INTEGER)&&last.revision===save.revision,'ack revision');
  check(typeof last.action==='string'&&last.action.length<=4096&&actionText(JSON.parse(last.action))===last.action,'ack action');
  check(Array.isArray(last.receipts)&&last.receipts.length<=152,'ack receipts');
  const action=JSON.parse(last.action) as ProfileAction;
  check(j.schemaVersion!==1||!['retreat','begin-extraction','cancel-extraction','backtrack'].includes(action.kind),'legacy retreat');
  check(action.kind==='step'||(action.kind==='retreat'?last.receipts.length===1:last.receipts.length===0),'non-step receipts');
  const seen=new Set<string>();const active=new Set(save.ledger.activeKillIds);
  const tower=profileTowerSnapshot(save,c);
  const extracted=action.kind==='step'&&tower.phase==='preparation'&&tower.floor===1&&tower.runNumber>1;
  const oldPrefix=save.profileId+'/'+(tower.runNumber-1)+'/';
  let retiredFloor:number|null=null,retiredSerial:number|null=null,retiredCount=0;
  if(action.kind==='step')check(tower.phase!=='preparation'||extracted,'step acknowledgement phase');
  if(action.kind==='backtrack')check(tower.phase==='preparation'&&tower.replay&&tower.floor===action.floor,'backtrack acknowledgement');
  if(action.kind==='begin-extraction')check(tower.phase==='fighting'&&tower.extractionStartedTick===tower.arena?.tick,'begin acknowledgement');
  if(action.kind==='cancel-extraction')check(tower.phase==='fighting'&&tower.extractionStartedTick===null,'cancel acknowledgement');
  for(const r of last.receipts){
    fields(r,'id,kind');check(typeof r.id==='string'&&!seen.has(r.id),'duplicate/invalid receipt');seen.add(r.id);
    if(r.kind==='kill'){
      if(extracted){
        // Final channel tick may finish existing projectiles/minions. The old arena is
        // retired, so validate the old run/floor/generated enemy scope, not historical reachability.
        check(r.id.startsWith(oldPrefix),'retired kill run');
        const parts=r.id.slice(oldPrefix.length).split('/');
        const floor=Number(parts[0]),isReplay=parts.length===4,serial=isReplay?Number(parts[1]?.slice(7)):0;
        check((parts.length===3||isReplay)&&String(floor)===parts[0]&&safeInt(floor,1,Math.min(TOWER_FLOORS,save.profile.highestCleared+(isReplay?0:1)))&&parts[isReplay?2:1]==='kill','retired kill floor');
        check(!isReplay||(safeInt(serial,1,MAX_REPLAY_SERIAL)&&parts[1]==='replay-'+serial),'retired replay serial');
        check((retiredFloor===null||retiredFloor===floor)&&(retiredSerial===null||retiredSerial===serial),'retired kill mixed encounters');retiredFloor=floor;retiredSerial=serial;retiredCount++;
        const oldSeed=(tower.runSeed^Math.imul(tower.runNumber,0x9e3779b9))>>>0;
        check(generateTowerFloor(encounterSeed(oldSeed,serial),floor).plan.waves.some(w=>w.enemies.some(e=>'enemy:'+e.id===parts[isReplay?3:2])),'retired kill enemy');
      }else check(active.has(r.id),'kill receipt scope');
    }
    else if(r.kind==='first-clear')check(!tower.replay&&(tower.phase==='floor-cleared'||tower.phase==='completed')&&r.id===save.profileId+'/first-clear/'+tower.floor&&save.ledger.firstClearIds.includes(r.id),'clear receipt scope');
    else if(r.kind==='death')check(tower.phase==='defeated'&&r.id===save.profileId+'/'+tower.runNumber+'/death','death receipt scope');
    else if(r.kind==='retreat')check((action.kind==='retreat'||extracted)&&tower.phase==='preparation'&&tower.floor===1&&tower.runNumber>1&&r.id===save.profileId+'/'+(tower.runNumber-1)+'/retreat','retreat receipt scope');
    else throw new RangeError('Profile transaction: unknown receipt');
  }
  check(retiredCount<=save.ledger.retiredKills,'retired receipt count');
  if(action.kind==='retreat'||extracted)check(seen.has(save.profileId+'/'+(tower.runNumber-1)+'/retreat'),'missing retreat receipt');
  if(action.kind==='step'&&tower.phase==='defeated')check(seen.has(save.profileId+'/'+tower.runNumber+'/death'),'missing death receipt');
  return {schemaVersion:save.schemaVersion,save,last:last as unknown as LastCommit};
}
/** Wrap a validated profile without inventing acknowledgement history. */
export function createProfileJournal(save:ProfileSave,c:ProfileContent):string{
  const validated=restoreProfile(exportProfile(save,c),c);
  return encode({schemaVersion:validated.schemaVersion,save:validated,last:null});
}
export function readProfileJournal(text:string,c:ProfileContent):ProfileSave{return decode(text,c).save;}
/** In-memory reference implementation of the atomic adapter contract, not durable storage. */
export class MemoryProfileStore implements ProfileAtomicStore{
  private value:string;
  constructor(initial:string,c:ProfileContent){this.value=encode(decode(initial,c));}
  read(){return this.value;}
  compareAndSwap(expected:string,next:string){if(this.value!==expected)return false;this.value=next;return true;}
}
/** A lost acknowledgement can be recovered only for the most recent committed revision.
 * A replay response contains historical receipt IDs, NEVER a new grant. Older revisions
 * must reload current state; never rebase an old command automatically.
 * Callers must pause on an exception and retry the SAME expected revision and action. */
export function commitProfileAction(store:ProfileAtomicStore,expectedRevision:number,action:ProfileAction,c:ProfileContent):CommitResult{
  check(safeInt(expectedRevision,0,Number.MAX_SAFE_INTEGER-1),'expected revision');
  const fingerprint=actionText(action);
  const previous=store.read(),j=decode(previous,c);
  if(j.save.revision===expectedRevision+1&&j.last?.revision===j.save.revision&&j.last.action===fingerprint){
    return {status:'already-committed',save:j.save,receipts:j.last.receipts};
  }
  check(j.save.revision===expectedRevision,'stale revision');
  const candidate=prepareProfileTransaction(j.save,expectedRevision,JSON.parse(fingerprint) as ProfileAction,c);
  const next=encode({schemaVersion:candidate.save.schemaVersion,save:candidate.save,last:{revision:candidate.save.revision,action:fingerprint,receipts:candidate.receipts}});
  check(store.compareAndSwap(previous,next),'compare-and-swap conflict');
  // Return detached values; the store's immutable string is unaffected by UI mutations.
  return {status:'committed',save:candidate.save,receipts:candidate.receipts};
}


// Explicit staged reward-enabled Journal V4; the nested Profile remains V3.
// Legacy read/commit functions deliberately reject this envelope, rather than
// silently dropping reward coverage. Use one atomic record and the same adapter.
import { initializeEncounterRewards, validateEncounterRewards, prepareEncounterRewardTransaction, type EncounterRewards } from './encounter-rewards.ts';
import { MAX_PENDING_CHARS } from './pending-rewards.ts';
export const REWARD_JOURNAL_SCHEMA_VERSION=4;
export const MAX_REWARD_JOURNAL_CHARS=MAX_JOURNAL_CHARS+2*MAX_PENDING_CHARS+65_536;
export type RewardJournal=Readonly<{schemaVersion:typeof REWARD_JOURNAL_SCHEMA_VERSION;save:ProfileSave;last:LastCommit|null;rewards:EncounterRewards}>;
export type RewardCommitResult=Readonly<CommitResult & {rewards:EncounterRewards}>;
function encodeReward(j:RewardJournal):string{
  const text=canonical(j);check(text.length<=MAX_REWARD_JOURNAL_CHARS,'reward journal size');return text;
}
function decodeReward(text:string,c:ProfileContent):RewardJournal{
  const raw=parseCheckpoint(text,MAX_REWARD_JOURNAL_CHARS);
  fields(raw,'last,rewards,save,schemaVersion');
  check(raw.schemaVersion===REWARD_JOURNAL_SCHEMA_VERSION&&object(raw.save)&&raw.save.schemaVersion===3,'reward journal version');
  // Reuse existing profile and last-ack validation, without creating history.
  const j=decode(canonical({schemaVersion:3,save:raw.save,last:raw.last}),c);
  const rewards=validateEncounterRewards(raw.rewards,j.save,c);
  if(j.save.revision>rewards.activatedAtRevision){
    check(j.last!==null,'missing reward acknowledgement');
    const action=JSON.parse(j.last.action) as ProfileAction;
    check(action.kind==='start'||action.kind==='step','reward lifecycle not integrated');
    const pending=new Set(rewards.pending.entries.map(e=>e.fact.receiptId));
    check(j.last.receipts.every(r=>(r.kind==='kill'||r.kind==='first-clear')&&pending.has(r.id)),'reward acknowledgement scope');
  }
  return {schemaVersion:REWARD_JOURNAL_SCHEMA_VERSION,save:j.save,last:j.last,rewards};
}
/** Read only. No automatic migration or reinitialization on reload. */
export function readRewardJournal(text:string,c:ProfileContent):RewardJournal{
  return decodeReward(text,c);
}
/** Explicit activation/migration via CAS on the original record. Preserve previous
 * validated acknowledgement and profile; historical receipts are excluded.
 * Same revision intentionally retained: migration is not a combat action.
 * A retry after lost migration acknowledgement validates the already-enabled record. */
export function activateRewardJournal(store:ProfileAtomicStore,expectedRevision:number,c:ProfileContent):Readonly<{status:'activated'|'already-enabled';journal:RewardJournal}>{
  check(safeInt(expectedRevision,0,Number.MAX_SAFE_INTEGER),'expected revision');
  const previous=store.read(),raw=parseCheckpoint(previous,MAX_REWARD_JOURNAL_CHARS);
  if(raw.schemaVersion===REWARD_JOURNAL_SCHEMA_VERSION){
    const journal=decodeReward(previous,c);check(journal.save.revision===expectedRevision,'stale revision');
    return {status:'already-enabled',journal};
  }
  const j=decode(previous,c);
  check(j.save.revision===expectedRevision,'stale revision');
  const rewards=initializeEncounterRewards(j.save,c);
  const next=encodeReward({schemaVersion:REWARD_JOURNAL_SCHEMA_VERSION,save:j.save,last:j.last,rewards});
  const journal=decodeReward(next,c);
  check(store.compareAndSwap(previous,next),'compare-and-swap conflict');
  return {status:'activated',journal};
}
/** In-memory adapter for staged v4 testing only. Existing legacy adapter unchanged.
 * Validate both formats on open; do not implicitly migrate or rewrite original bytes. */
export class MemoryRewardJournalStore implements ProfileAtomicStore{
  private value:string;
  constructor(initial:string,c:ProfileContent){
    const raw=parseCheckpoint(initial,MAX_REWARD_JOURNAL_CHARS);
    if(raw.schemaVersion===REWARD_JOURNAL_SCHEMA_VERSION)decodeReward(initial,c);else decode(initial,c);
    this.value=initial;
  }
  read(){return this.value;}
  compareAndSwap(expected:string,next:string){if(this.value!==expected)return false;this.value=next;return true;}
}
/** Commit the profile, survival, run, ledger, coverage and last acknowledgement
 * together. The historical response returns the saved snapshot, never new facts.
 * Death and scope-changing actions are deliberately not enabled until b.4d. */
export function commitRewardProfileAction(store:ProfileAtomicStore,expectedRevision:number,action:ProfileAction,c:ProfileContent):RewardCommitResult{
  check(safeInt(expectedRevision,0,Number.MAX_SAFE_INTEGER-1),'expected revision');
  const fingerprint=actionText(action),previous=store.read(),j=decodeReward(previous,c);
  if(j.save.revision===expectedRevision+1&&j.last?.revision===j.save.revision&&j.last.action===fingerprint){
    return {status:'already-committed',save:j.save,receipts:j.last.receipts,rewards:j.rewards};
  }
  check(j.save.revision===expectedRevision,'stale revision');
  const candidate=prepareEncounterRewardTransaction(j.save,j.rewards,expectedRevision,JSON.parse(fingerprint) as ProfileAction,c);
  const next=encodeReward({schemaVersion:REWARD_JOURNAL_SCHEMA_VERSION,save:candidate.save,last:{revision:candidate.save.revision,action:fingerprint,receipts:candidate.receipts},rewards:candidate.rewards});
  const validated=decodeReward(next,c);
  check(store.compareAndSwap(previous,next),'compare-and-swap conflict');
  return {status:'committed',save:validated.save,receipts:candidate.receipts,rewards:validated.rewards};
}


// Staged Journal V5: retain first-clear entitlement and support terminal death.
// Keep V1–V4 entrypoints unchanged. Later lifecycle batches extend V5 explicitly.
import { initializeFirstClearRetention, validateFirstClearRetention, planFirstClearRetirement, type FirstClearRetention } from './first-clear-retention.ts';
import { appendPendingRewards, type PendingContext, type PendingScope } from './pending-rewards.ts';
export const LIFECYCLE_JOURNAL_SCHEMA_VERSION=5;
export const MAX_LIFECYCLE_JOURNAL_CHARS=MAX_REWARD_JOURNAL_CHARS+2*MAX_PENDING_CHARS+65_536;
export type DeathDisposition=Readonly<{revision:number;excludedKillIds:readonly string[];expiredKillIds:readonly string[]}>;
export type RetreatDisposition=Readonly<{revision:number;scope:PendingScope;retiredBefore:number;excludedKillIds:readonly string[];expiredKillIds:readonly string[]}>;
export type LifecycleJournal=Readonly<{schemaVersion:typeof LIFECYCLE_JOURNAL_SCHEMA_VERSION;save:ProfileSave;last:LastCommit|null;rewards:EncounterRewards|null;retention:FirstClearRetention;death:DeathDisposition|null;retreat?:RetreatDisposition}>;
export type LifecycleCommitResult=Readonly<{status:'committed'|'already-committed';journal:LifecycleJournal;receipts:readonly Receipt[]}>;
const lifecycleSorted=(ids:readonly string[])=>[...ids].sort();
const lifecycleEqual=(a:unknown,b:unknown)=>canonical(a)===canonical(b);
function isLifecycleConfiguration(a:ProfileAction):boolean{
  return a.kind==='talent-change'||a.kind==='talent-reset'||a.kind==='equip'||a.kind==='unequip'||a.kind==='socket';
}
function encodeLifecycle(j:LifecycleJournal):string{
  const text=canonical(j);check(text.length<=MAX_LIFECYCLE_JOURNAL_CHARS,'lifecycle journal size');return text;
}
function decodeLifecycle(text:string,c:ProfileContent):LifecycleJournal{
  const raw=parseCheckpoint(text,MAX_LIFECYCLE_JOURNAL_CHARS);
  fields(raw,Object.hasOwn(raw,'retreat')?'death,last,retention,retreat,rewards,save,schemaVersion':'death,last,retention,rewards,save,schemaVersion');
  check(raw.schemaVersion===LIFECYCLE_JOURNAL_SCHEMA_VERSION&&object(raw.save)&&raw.save.schemaVersion===3,'lifecycle journal version');
  const j=decode(canonical({schemaVersion:3,save:raw.save,last:raw.last}),c),tower=profileTowerSnapshot(j.save,c);
  if(tower.phase==='defeated'){
    check(raw.rewards===null&&raw.retreat===undefined&&j.last!==null&&JSON.parse(j.last.action).kind==='step','terminal reward/ack');
    const d=raw.death;fields(d,'excludedKillIds,expiredKillIds,revision');
    check(d.revision===j.save.revision,'death disposition revision');
    const excluded=d.excludedKillIds,expired=d.expiredKillIds;
    for(const ids of [excluded,expired])check(Array.isArray(ids)&&ids.length<=150&&ids.every(id=>typeof id==='string')&&lifecycleEqual(ids,lifecycleSorted(ids)),'death disposition IDs');
    check(Array.isArray(excluded)&&Array.isArray(expired),'death disposition arrays');
    check(lifecycleEqual(lifecycleSorted([...excluded,...expired]),lifecycleSorted(j.save.ledger.activeKillIds)),'death disposition coverage');
    const gone=new Set(expired);
    check(j.last.receipts.every(r=>r.kind==='death'||(r.kind==='kill'&&gone.has(r.id))),'terminal reward acknowledgement');
    const retention=validateFirstClearRetention(raw.retention,j.save,[],c);
    return {schemaVersion:LIFECYCLE_JOURNAL_SCHEMA_VERSION,save:j.save,last:j.last,rewards:null,retention,death:{revision:j.save.revision,excludedKillIds:[...excluded],expiredKillIds:[...expired]}};
  }
  check(raw.death===null,'unexpected death disposition');
  const rewards=validateEncounterRewards(raw.rewards,j.save,c);
  if(j.save.revision>rewards.activatedAtRevision){
    check(j.last!==null,'missing lifecycle acknowledgement');
    const action=JSON.parse(j.last.action) as ProfileAction;
    check(action.kind==='start'||action.kind==='step'||action.kind==='begin-extraction'||action.kind==='cancel-extraction'||isLifecycleConfiguration(action),'lifecycle action not integrated');
    if(isLifecycleConfiguration(action))check(tower.phase==='preparation'&&j.save.encounterGrowth===null,'configuration acknowledgement phase');
    const pending=new Set(rewards.pending.entries.map(e=>e.fact.receiptId));
    check(j.last.receipts.every(r=>(r.kind==='kill'||r.kind==='first-clear')&&pending.has(r.id)),'lifecycle acknowledgement scope');
  }
  const retention=validateFirstClearRetention(raw.retention,j.save,rewards.pending.entries.filter(e=>e.fact.kind==='first-clear'),c);
  let retreat:RetreatDisposition|undefined;
  if(raw.retreat!==undefined){
    const d=raw.retreat;fields(d,'excludedKillIds,expiredKillIds,retiredBefore,revision,scope');
    check(j.last!==null&&d.revision===j.save.revision&&rewards.activatedAtRevision===j.save.revision&&tower.phase==='preparation'&&tower.floor===1&&tower.runNumber>1,'retreat disposition phase');
    const a=JSON.parse(j.last.action) as ProfileAction;
    check(a.kind==='retreat'||a.kind==='step','retreat disposition action');
    const scope=d.scope;fields(scope,'encounterSerial,floor,profileId,runNumber,runSeed');
    const oldSeed=(tower.runSeed^Math.imul(tower.runNumber,0x9e3779b9))>>>0;
    check(scope.profileId===j.save.profileId&&scope.runNumber===tower.runNumber-1&&scope.runSeed===oldSeed&&safeInt(scope.floor,1,Math.min(TOWER_FLOORS,j.save.profile.highestCleared+1))&&safeInt(scope.encounterSerial,0,MAX_REPLAY_SERIAL),'retreat old scope');
    check(scope.encounterSerial===0||scope.floor<=j.save.profile.highestCleared,'retreat replay floor');
    const prefix=j.save.profileId+'/'+scope.runNumber+'/'+scope.floor+(scope.encounterSerial?'/replay-'+scope.encounterSerial:'')+'/kill/enemy:';
    const possible=new Set(generateTowerFloor(encounterSeed(oldSeed,scope.encounterSerial),scope.floor).plan.waves.flatMap(w=>w.enemies.map(e=>prefix+e.id)));
    const excluded=d.excludedKillIds,expired=d.expiredKillIds;
    check(Array.isArray(excluded)&&Array.isArray(expired),'retreat disposition arrays');
    const ids=[...excluded,...expired];
    check(ids.length<=150&&ids.every(id=>typeof id==='string'&&possible.has(id))&&new Set(ids).size===ids.length&&lifecycleEqual(excluded,lifecycleSorted(excluded))&&lifecycleEqual(expired,lifecycleSorted(expired)),'retreat disposition coverage');
    check(safeInt(d.retiredBefore,0,j.save.ledger.retiredKills)&&d.retiredBefore+ids.length===j.save.ledger.retiredKills&&j.save.ledger.activeKillIds.length===0,'retreat retired count');
    check(j.last.receipts.every(r=>r.kind==='retreat'||(r.kind==='kill'&&expired.includes(r.id))),'retreat disposition acknowledgement');
    retreat={revision:j.save.revision,scope:scope as PendingScope,retiredBefore:d.retiredBefore,excludedKillIds:[...excluded],expiredKillIds:[...expired]};
  }
  return {schemaVersion:LIFECYCLE_JOURNAL_SCHEMA_VERSION,save:j.save,last:j.last,rewards,retention,death:null,...(retreat?{retreat}:{})};
}
export function readLifecycleJournal(text:string,c:ProfileContent):LifecycleJournal{return decodeLifecycle(text,c);}
/** One-time CAS upgrade from legacy or staged V4; never reinitialize a V5.
 * Legacy defeated saves must use their existing restart before activation. */
export function activateLifecycleJournal(store:ProfileAtomicStore,expectedRevision:number,c:ProfileContent):Readonly<{status:'activated'|'already-enabled';journal:LifecycleJournal}>{
  check(safeInt(expectedRevision,0,Number.MAX_SAFE_INTEGER),'expected revision');
  const previous=store.read(),raw=parseCheckpoint(previous,MAX_LIFECYCLE_JOURNAL_CHARS);
  if(raw.schemaVersion===LIFECYCLE_JOURNAL_SCHEMA_VERSION){
    const journal=decodeLifecycle(previous,c);check(journal.save.revision===expectedRevision,'stale revision');return {status:'already-enabled',journal};
  }
  const j=raw.schemaVersion===REWARD_JOURNAL_SCHEMA_VERSION?decodeReward(previous,c):decode(previous,c);
  check(j.save.revision===expectedRevision,'stale revision');
  const rewards='rewards' in j?j.rewards:initializeEncounterRewards(j.save,c);
  const retention=initializeFirstClearRetention(j.save,rewards,c);
  const next=encodeLifecycle({schemaVersion:LIFECYCLE_JOURNAL_SCHEMA_VERSION,save:j.save,last:j.last,rewards,retention,death:null}),journal=decodeLifecycle(next,c);
  check(store.compareAndSwap(previous,next),'compare-and-swap conflict');
  return {status:'activated',journal};
}
export class MemoryLifecycleJournalStore implements ProfileAtomicStore{
  private value:string;
  constructor(initial:string,c:ProfileContent){
    const raw=parseCheckpoint(initial,MAX_LIFECYCLE_JOURNAL_CHARS);
    if(raw.schemaVersion===LIFECYCLE_JOURNAL_SCHEMA_VERSION)decodeLifecycle(initial,c);
    else if(raw.schemaVersion===REWARD_JOURNAL_SCHEMA_VERSION)decodeReward(initial,c);
    else decode(initial,c);
    this.value=initial;
  }
  read(){return this.value;}
  compareAndSwap(expected:string,next:string){if(this.value!==expected)return false;this.value=next;return true;}
}
/** Death expires ordinary uncollected bundles, including fresh owned kills on
 * the lethal tick. XP is already settled by the authoritative profile candidate.
 * Retain ledger IDs until the existing restart retires them; no payout. */
export function commitLifecycleProfileAction(store:ProfileAtomicStore,expectedRevision:number,action:ProfileAction,c:ProfileContent):LifecycleCommitResult{
  check(safeInt(expectedRevision,0,Number.MAX_SAFE_INTEGER-1),'expected revision');
  const fingerprint=actionText(action),previous=store.read(),j=decodeLifecycle(previous,c);
  if(j.save.revision===expectedRevision+1&&j.last?.revision===j.save.revision&&j.last.action===fingerprint)return {status:'already-committed',journal:j,receipts:j.last.receipts};
  check(j.save.revision===expectedRevision,'stale revision');
  const a=JSON.parse(fingerprint) as ProfileAction,before=profileTowerSnapshot(j.save,c);
  let next:LifecycleJournal;
  // A disposition is the last transition acknowledgement, not a lifetime log.
  const {retreat:_priorRetreat,...base}=j;
  if(j.rewards===null){
    check(before.phase==='defeated'&&a.kind==='restart','defeated requires restart');
    const candidate=prepareProfileTransaction(j.save,expectedRevision,a,c),after=profileTowerSnapshot(candidate.save,c);
    check(after.phase==='preparation'&&after.floor===1&&after.runNumber===before.runNumber+1&&candidate.receipts.length===0&&candidate.settlementFacts.length===0,'restart transition');
    check(candidate.save.ledger.activeKillIds.length===0&&candidate.save.ledger.retiredKills===j.save.ledger.retiredKills+j.save.ledger.activeKillIds.length,'restart ledger retirement');
    const rewards=initializeEncounterRewards(candidate.save,c);
    next={...base,save:candidate.save,last:{revision:candidate.save.revision,action:fingerprint,receipts:candidate.receipts},rewards,death:null};
  }else{
    const configuration=isLifecycleConfiguration(a);
    const safeTransition=a.kind==='advance'||a.kind==='backtrack'||a.kind==='restart';
    check(a.kind==='start'||a.kind==='step'||a.kind==='retreat'||a.kind==='begin-extraction'||a.kind==='cancel-extraction'||configuration||safeTransition,'lifecycle/configuration not integrated');
    // Staged guard: an ordinary bundle must never be silently expired by a safe
    // floor transition. P05-01c will settle pickup/overflow atomically instead.
    if(safeTransition)check(j.rewards.pending.entries.every(e=>e.fact.kind==='first-clear'),'ordinary pending rewards require pickup before safe transition');
    // Correctness-first probe; normal same-encounter path is independently
    // recomputed by the accepted b.4b candidate. Optimize only after parity tests.
    const candidate=prepareProfileTransaction(j.save,expectedRevision,a,c),after=profileTowerSnapshot(candidate.save,c);
    if(configuration){
      check(before.phase==='preparation'&&after.phase==='preparation'&&candidate.save.encounterGrowth===null&&candidate.save.run===j.save.run&&candidate.receipts.length===0&&candidate.settlementFacts.length===0&&lifecycleEqual(candidate.save.ledger,j.save.ledger)&&lifecycleEqual(candidate.save.survival,j.save.survival),'configuration mutation');
      // configureProfile already verifies asset identity and intrinsic properties;
      // revalidate unchanged pending against actual new owned IDs.
      const rewards=validateEncounterRewards({...j.rewards,revision:candidate.save.revision},candidate.save,c);
      next={...base,save:candidate.save,last:{revision:candidate.save.revision,action:fingerprint,receipts:[]},rewards,death:null};
    }else if(safeTransition){
      check(after.phase==='preparation'&&candidate.save.encounterGrowth===null&&candidate.receipts.length===0&&candidate.settlementFacts.length===0&&lifecycleEqual(candidate.save.profile,j.save.profile)&&lifecycleEqual(candidate.save.survival,j.save.survival),'safe transition mutation');
      check(candidate.save.ledger.activeKillIds.length===0&&candidate.save.ledger.retiredKills===j.save.ledger.retiredKills+j.save.ledger.activeKillIds.length&&lifecycleEqual(candidate.save.ledger.firstClearIds,j.save.ledger.firstClearIds),'safe transition ledger retirement');
      if(a.kind==='advance')check(before.phase==='floor-cleared'&&after.runNumber===before.runNumber&&after.runSeed===before.runSeed&&after.floor===before.floor+1,'advance scope');
      else if(a.kind==='backtrack')check(after.runNumber===before.runNumber&&after.runSeed===before.runSeed&&after.floor===a.floor&&after.replay&&after.replaySerial===before.replaySerial+1,'backtrack scope');
      else if(a.kind==='restart')check(before.phase==='completed'&&after.floor===1&&after.runNumber===before.runNumber+1&&after.runSeed===a.seed&&!after.replay,'completed restart scope');
      const retention=planFirstClearRetirement(j.retention,j.save,j.rewards,c);
      const rewards=initializeEncounterRewards(candidate.save,c);
      check(!lifecycleEqual(rewards.pending.scope,j.rewards.pending.scope),'safe transition reused scope');
      next={...base,save:candidate.save,last:{revision:candidate.save.revision,action:fingerprint,receipts:[]},rewards,retention,death:null};
    }else if(a.kind==='begin-extraction'||a.kind==='cancel-extraction'){
      check(candidate.receipts.length===0&&candidate.settlementFacts.length===0&&lifecycleEqual(candidate.save.ledger,j.save.ledger)&&lifecycleEqual(candidate.save.profile,j.save.profile)&&lifecycleEqual(candidate.save.survival,j.save.survival),'extraction control mutation');
      const rewards=validateEncounterRewards({...j.rewards,revision:candidate.save.revision},candidate.save,c);
      next={...base,save:candidate.save,last:{revision:candidate.save.revision,action:fingerprint,receipts:[]},rewards,death:null};
    }else if(candidate.receipts.some(r=>r.kind==='retreat')){
      check((a.kind==='retreat'||a.kind==='step')&&after.phase==='preparation'&&after.floor===1&&after.runNumber===before.runNumber+1&&after.runSeed===((before.runSeed^Math.imul(after.runNumber,0x9e3779b9))>>>0),'retreat scope');
      check(lifecycleEqual(candidate.save.survival,j.save.survival)&&candidate.save.profile.deathCount===j.save.profile.deathCount&&candidate.save.profile.highestCleared===j.save.profile.highestCleared,'retreat progression');
      const kills=candidate.receipts.filter(r=>r.kind==='kill'),fresh=lifecycleSorted(kills.map(r=>r.id)),oldIds=new Set(j.save.ledger.activeKillIds);
      check(candidate.receipts.length===kills.length+1&&candidate.receipts.filter(r=>r.kind==='retreat').length===1&&lifecycleEqual(kills.map(r=>r.id),candidate.settlementFacts.map(f=>f.receiptId))&&candidate.settlementFacts.every(f=>f.kind==='kill')&&fresh.every(id=>!oldIds.has(id)),'retreat fresh receipt coverage');
      const all=lifecycleSorted([...oldIds,...fresh]);
      check(candidate.save.ledger.activeKillIds.length===0&&candidate.save.ledger.retiredKills===j.save.ledger.retiredKills+all.length,'retreat ledger retirement');
      const oldClear=j.save.profileId+'/first-clear/'+before.floor;
      const ctx:PendingContext={scope:j.rewards.pending.scope,allowedReceiptIds:lifecycleSorted([...all,...(!before.replay&&j.save.ledger.firstClearIds.includes(oldClear)?[oldClear]:[])]),maxPreLevel:candidate.save.profile.level,cycle:j.save.survival.cycle,maxPreFrontier:j.save.survival.frontier,ownedItemIds:candidate.save.profile.equipment.items.map(i=>i.id),ownedGemIds:candidate.save.profile.gems.map(g=>g.id)};
      const pending=appendPendingRewards(j.rewards.pending,ctx,c.catalog,j.save.profile.level,j.save.survival,candidate.settlementFacts);
      const excludedKillIds=j.rewards.excludedReceiptIds.filter(id=>oldIds.has(id)),expiredKillIds=pending.entries.filter(e=>e.fact.kind==='kill').map(e=>e.fact.receiptId);
      check(lifecycleEqual(lifecycleSorted([...excludedKillIds,...expiredKillIds]),all),'retreat disposition coverage');
      const retention=planFirstClearRetirement(j.retention,j.save,j.rewards,c);
      const rewards=initializeEncounterRewards(candidate.save,c);
      next={...base,save:candidate.save,last:{revision:candidate.save.revision,action:fingerprint,receipts:candidate.receipts},rewards,retention,death:null,retreat:{revision:candidate.save.revision,scope:j.rewards.pending.scope,retiredBefore:j.save.ledger.retiredKills,excludedKillIds:lifecycleSorted(excludedKillIds),expiredKillIds:lifecycleSorted(expiredKillIds)}};
    }else if(after.phase!=='defeated'){
      const t=prepareEncounterRewardTransaction(j.save,j.rewards,expectedRevision,a,c);
      next={...base,save:t.save,last:{revision:t.save.revision,action:fingerprint,receipts:t.receipts},rewards:t.rewards,death:null};
    }else{
      check(a.kind==='step'&&before.phase==='fighting'&&after.runNumber===before.runNumber&&after.runSeed===before.runSeed&&after.floor===before.floor&&after.replay===before.replay&&after.replaySerial===before.replaySerial,'death scope');
      check(candidate.save.survival.cycle===j.save.survival.cycle+1&&candidate.save.survival.frontier===0&&candidate.save.profile.deathCount===j.save.profile.deathCount+1&&candidate.save.profile.highestCleared===j.save.profile.highestCleared,'death progression');
      const oldIds=new Set(j.save.ledger.activeKillIds),newIds=new Set(candidate.save.ledger.activeKillIds);
      check(j.save.ledger.activeKillIds.every(id=>newIds.has(id)),'death retired active receipts');
      const fresh=lifecycleSorted(candidate.save.ledger.activeKillIds.filter(id=>!oldIds.has(id)));
      const kills=candidate.receipts.filter(r=>r.kind==='kill'),deaths=candidate.receipts.filter(r=>r.kind==='death');
      check(deaths.length===1&&candidate.receipts.length===kills.length+1&&lifecycleEqual(lifecycleSorted(kills.map(r=>r.id)),fresh)&&lifecycleEqual(kills.map(r=>r.id),candidate.settlementFacts.map(f=>f.receiptId))&&candidate.settlementFacts.every(f=>f.kind==='kill'),'death fresh receipt coverage');
      const oldClear=j.save.profileId+'/first-clear/'+before.floor;
      const allowed=lifecycleSorted([...candidate.save.ledger.activeKillIds,...(!before.replay&&j.save.ledger.firstClearIds.includes(oldClear)?[oldClear]:[])]);
      const ctx:PendingContext={scope:j.rewards.pending.scope,allowedReceiptIds:allowed,maxPreLevel:candidate.save.profile.level,cycle:j.save.survival.cycle,maxPreFrontier:j.save.survival.frontier,ownedItemIds:candidate.save.profile.equipment.items.map(i=>i.id),ownedGemIds:candidate.save.profile.gems.map(g=>g.id)};
      const pending=appendPendingRewards(j.rewards.pending,ctx,c.catalog,j.save.profile.level,j.save.survival,candidate.settlementFacts);
      check(pending.entries.every(e=>e.fact.kind==='kill'),'death active milestone must not expire');
      const excludedKillIds=j.rewards.excludedReceiptIds.filter(id=>oldIds.has(id)),expiredKillIds=pending.entries.map(e=>e.fact.receiptId);
      check(lifecycleEqual(lifecycleSorted([...excludedKillIds,...expiredKillIds]),lifecycleSorted(candidate.save.ledger.activeKillIds)),'death disposition coverage');
      const retention=planFirstClearRetirement(j.retention,j.save,j.rewards,c);
      next={...base,save:candidate.save,last:{revision:candidate.save.revision,action:fingerprint,receipts:candidate.receipts},rewards:null,retention,death:{revision:candidate.save.revision,excludedKillIds:lifecycleSorted(excludedKillIds),expiredKillIds:lifecycleSorted(expiredKillIds)}};
    }
  }
  const bytes=encodeLifecycle(next),journal=decodeLifecycle(bytes,c);
  check(store.compareAndSwap(previous,bytes),'compare-and-swap conflict');
  return {status:'committed',journal,receipts:journal.last?.receipts??[]};
}
