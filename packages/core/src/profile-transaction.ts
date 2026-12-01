import { canonical, object, parseCheckpoint, safeInt } from './checkpoint.ts';
import { exportProfile, restoreProfile, prepareProfileTransaction, profileTowerSnapshot, MAX_PROFILE_CHARS, type ProfileSave, type ProfileAction, type ProfileContent, type Receipt } from './profile.ts';

import { parseConfigurationAction } from './profile-config.ts';

export const JOURNAL_SCHEMA_VERSION=2;
export const MAX_JOURNAL_CHARS=2*MAX_PROFILE_CHARS+32_768;
type LastCommit=Readonly<{revision:number;action:string;receipts:readonly Receipt[]}>;
type Journal=Readonly<{schemaVersion:2;save:ProfileSave;last:LastCommit|null}>;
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
    case 'start':case 'advance':case 'retreat':fields(action,'kind');break;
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
  const j=parseCheckpoint(text,MAX_JOURNAL_CHARS);fields(j,'last,save,schemaVersion');check(j.schemaVersion===1||j.schemaVersion===2,'journal version');
  check(object(j.save)&&j.save.schemaVersion===j.schemaVersion,'journal/profile schema mismatch');
  const save=restoreProfile(canonical(j.save),c);
  if(j.last===null)return {schemaVersion:2,save,last:null};
  fields(j.last,'action,receipts,revision');
  const last=j.last;check(safeInt(last.revision,1,Number.MAX_SAFE_INTEGER)&&last.revision===save.revision,'ack revision');
  check(typeof last.action==='string'&&last.action.length<=4096&&actionText(JSON.parse(last.action))===last.action,'ack action');
  check(Array.isArray(last.receipts)&&last.receipts.length<=152,'ack receipts');
  const action=JSON.parse(last.action) as ProfileAction;
  check(j.schemaVersion!==1||action.kind!=='retreat','legacy retreat');
  check(action.kind==='step'||(action.kind==='retreat'?last.receipts.length===1:last.receipts.length===0),'non-step receipts');
  const seen=new Set<string>();const active=new Set(save.ledger.activeKillIds);
  const tower=profileTowerSnapshot(save,c);
  for(const r of last.receipts){
    fields(r,'id,kind');check(typeof r.id==='string'&&!seen.has(r.id),'duplicate/invalid receipt');seen.add(r.id);
    if(r.kind==='kill')check(active.has(r.id),'kill receipt scope');
    else if(r.kind==='first-clear')check((tower.phase==='floor-cleared'||tower.phase==='completed')&&r.id===save.profileId+'/first-clear/'+tower.floor&&save.ledger.firstClearIds.includes(r.id),'clear receipt scope');
    else if(r.kind==='death')check(tower.phase==='defeated'&&r.id===save.profileId+'/'+tower.runNumber+'/death','death receipt scope');
    else if(r.kind==='retreat')check(action.kind==='retreat'&&tower.phase==='preparation'&&tower.floor===1&&tower.runNumber>1&&r.id===save.profileId+'/'+(tower.runNumber-1)+'/retreat','retreat receipt scope');
    else throw new RangeError('Profile transaction: unknown receipt');
  }
  if(action.kind==='retreat')check(seen.has(save.profileId+'/'+(tower.runNumber-1)+'/retreat'),'missing retreat receipt');
  if(action.kind==='step'&&tower.phase==='defeated')check(seen.has(save.profileId+'/'+tower.runNumber+'/death'),'missing death receipt');
  return {schemaVersion:2,save,last:last as unknown as LastCommit};
}
/** Wrap a validated profile without inventing acknowledgement history. */
export function createProfileJournal(save:ProfileSave,c:ProfileContent):string{
  return encode({schemaVersion:2,save:restoreProfile(exportProfile(save,c),c),last:null});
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
  const next=encode({schemaVersion:2,save:candidate.save,last:{revision:candidate.save.revision,action:fingerprint,receipts:candidate.receipts}});
  check(store.compareAndSwap(previous,next),'compare-and-swap conflict');
  // Return detached values; the store's immutable string is unaffected by UI mutations.
  return {status:'committed',save:candidate.save,receipts:candidate.receipts};
}
