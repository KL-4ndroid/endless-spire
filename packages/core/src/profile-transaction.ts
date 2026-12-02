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
