import {canonical,check,object,parseCheckpoint,safeInt} from './checkpoint.ts';
import {readCrossScopeJournal,MAX_CROSS_SCOPE_CHARS} from './cross-scope-claim.ts';
import {readDeathClaimJournal,commitNativeDeath,MAX_DEATH_CLAIM_CHARS,type DeathClaimState} from './death-claim.ts';
import {readRestartClaimJournal,commitNativeRestart,MAX_RESTART_CLAIM_CHARS,type RestartClaimState} from './restart-claim.ts';
import {planInventoryPlacement,exportInventory,type InventoryState} from './inventory.ts';
import {MAX_CLAIM_RECEIPTS,type ClaimRecord} from './reward-claim.ts';
import {profileTowerSnapshot,type ProfileContent,type ProfileAction,type Receipt} from './profile.ts';
import type {ProfileAtomicStore} from './profile-transaction.ts';

export const SECOND_RETIREMENT_SCHEMA=11;
export const MAX_SECOND_RETIREMENT_CHARS=2*(MAX_DEATH_CLAIM_CHARS+MAX_RESTART_CLAIM_CHARS)+16384;
type Envelope=Readonly<{schemaVersion:typeof SECOND_RETIREMENT_SCHEMA;anchor:string;terminal:string;phase:'dead'|'restarted';claimRevision:number}>;
type Command=Readonly<{kind:'gameplay';profileId:string;sourceRevision:number;claimRevision:number;action:ProfileAction}>;
export type SecondRetirementState=Readonly<{envelope:Envelope;prior:RestartClaimState;terminal:DeathClaimState|RestartClaimState;claimRevision:number;inventory:InventoryState;resources:Readonly<Record<string,number>>;claims:readonly ClaimRecord[];pendingMilestoneIds:readonly string[];expiredOrdinaryIds:readonly string[]}>;
type Result=Readonly<{status:'committed'|'already-committed';state:SecondRetirementState;receipts:readonly Receipt[]}>;
const same=(a:unknown,b:unknown)=>canonical(a)===canonical(b);
function encode(e:Envelope){const s=canonical(e);check(s.length<=MAX_SECOND_RETIREMENT_CHARS,'second retirement size');return s;}
function scratch(initial:string):ProfileAtomicStore{let s=initial;return {read:()=>s,compareAndSwap:(a,b)=>{if(s!==a)return false;s=b;return true;}};}
// Bounded two-scope reconstruction. No per-tick history, no third-run writer,
// no standalone proof of lifetime ownership. Existing readers remain isolated.
export function readSecondRetirement(bytes:string,c:ProfileContent,cap:number):SecondRetirementState{
  const raw=parseCheckpoint(bytes,MAX_SECOND_RETIREMENT_CHARS);
  check(object(raw)&&Object.keys(raw).sort().join(',')==='anchor,claimRevision,phase,schemaVersion,terminal'&&raw.schemaVersion===SECOND_RETIREMENT_SCHEMA&&typeof raw.anchor==='string'&&typeof raw.terminal==='string'&&(raw.phase==='dead'||raw.phase==='restarted'),'second retirement envelope');
  const prior=readRestartClaimJournal(raw.anchor,c,cap);
  const terminal=raw.phase==='dead'?readDeathClaimJournal(raw.terminal,c,cap):readRestartClaimJournal(raw.terminal,c,cap);
  const a=prior.lifecycle,b=terminal.lifecycle,p=a.save.profile,q=b.save.profile,t=profileTowerSnapshot(a.save,c),u=profileTowerSnapshot(b.save,c);
  check(a.save.profileId===b.save.profileId&&a.save.contentVersion===b.save.contentVersion&&b.save.revision>a.save.revision&&q.deathCount===p.deathCount+1&&b.save.survival.cycle===a.save.survival.cycle+1,'second retirement identity');
  if(raw.phase==='dead'){
    check(u.phase==='defeated'&&u.runNumber===t.runNumber&&u.runSeed===t.runSeed&&u.floor===t.floor&&u.replaySerial===t.replaySerial&&a.save.ledger.retiredKills===b.save.ledger.retiredKills,'second death scope');
  }else{
    const r=(terminal as RestartClaimState).envelope.retired;
    check(u.phase==='preparation'&&u.floor===1&&u.runNumber===t.runNumber+1&&r.scope.runNumber===t.runNumber&&r.scope.runSeed===t.runSeed&&r.scope.floor===t.floor&&r.scope.encounterSerial===t.replaySerial&&r.retiredBefore===a.save.ledger.retiredKills,'second restart scope');
  }
  check(same(p.equipment,q.equipment)&&same(p.gems,q.gems)&&same(p.resources,q.resources)&&same(p.talents,q.talents)&&same(p.masteryIds,q.masteryIds)&&q.level>=p.level&&(q.level>p.level||q.xp>=p.xp)&&q.earnedTalentPoints>=p.earnedTalentPoints&&q.highestCleared>=p.highestCleared,'second retirement progression');
  check(a.retention.entries.every(e=>b.retention.entries.some(x=>same(x,e)))&&a.save.ledger.firstClearIds.every(id=>b.save.ledger.firstClearIds.includes(id)),'second retirement archive continuity');
  const ids=new Set(prior.claims.map(x=>x.receiptId)),rewards=new Set(prior.claims.flatMap(x=>[...x.dropIds,...x.rewardIds]));
  const claimsById=new Map(terminal.claims.map(x=>[x.receiptId,x]));
  for(const r of terminal.claims){
    check(!ids.has(r.receiptId),'second retirement duplicate receipt');ids.add(r.receiptId);
    for(const id of [...r.dropIds,...r.rewardIds]){check(!rewards.has(id),'second retirement duplicate reward');rewards.add(id);}
  }
  const im=new Map([...terminal.inventory.equipment.items,...terminal.inventory.stash].map(i=>[i.id,i])),gm=new Map(terminal.inventory.gems.map(g=>[g.id,g]));
  const ordered=terminal.envelope.batches.flatMap(batch=>batch.receiptIds.map(id=>{const r=claimsById.get(id);check(r!==undefined,'second retirement batch');return r;}));
  const items=ordered.flatMap(r=>r.itemIds.map(id=>{const i=im.get(id);check(i!==undefined,'second retirement item');return i;}));
  const gems=ordered.flatMap(r=>r.gemIds.map(id=>{const g=gm.get(id);check(g!==undefined,'second retirement gem');return g;}));
  const ctx={catalog:c.catalog,definitions:c.definitions,level:q.level,bagCapacity:c.bagCapacity,stashCapacity:cap};
  const inventory=planInventoryPlacement(prior.inventory,items,gems,ctx).state;exportInventory(inventory,ctx);
  const resources:Record<string,number>={...prior.resources};
  for(const [key,value] of Object.entries(terminal.resources)){
    const delta=value-(q.resources[key]??0),n=resources[key]??0;
    check(safeInt(delta,0,Number.MAX_SAFE_INTEGER)&&safeInt(n,0,Number.MAX_SAFE_INTEGER-delta),'second retirement resource');
    if(delta>0)resources[key]=n+delta;
  }
  check(Object.keys(resources).length<=128,'second retirement resource capacity');
  const claims=[...prior.claims,...terminal.claims].sort((x,y)=>x.receiptId<y.receiptId?-1:x.receiptId>y.receiptId?1:0);
  const claimRevision=prior.claimRevision+terminal.claimRevision;
  check(claims.length<=2*MAX_CLAIM_RECEIPTS&&raw.claimRevision===claimRevision,'second retirement claim revision');
  const pendingMilestoneIds=terminal.pendingMilestoneIds.filter(id=>!ids.has(id));
  const expiredOrdinaryIds=[...prior.expiredOrdinaryIds,...terminal.expiredOrdinaryIds].sort();
  check(new Set(expiredOrdinaryIds).size===expiredOrdinaryIds.length&&expiredOrdinaryIds.every(id=>!ids.has(id)),'second retirement expired rights');
  const envelope:Envelope={schemaVersion:SECOND_RETIREMENT_SCHEMA,anchor:raw.anchor,terminal:raw.terminal,phase:raw.phase,claimRevision};
  check(encode(envelope)===bytes,'second retirement canonical');
  return {envelope,prior,terminal,claimRevision,inventory,resources,claims,pendingMilestoneIds,expiredOrdinaryIds};
}
function validate(cmd:Command,kind:'step'|'restart'){
  check(object(cmd)&&Object.keys(cmd).sort().join(',')==='action,claimRevision,kind,profileId,sourceRevision'&&cmd.kind==='gameplay'&&typeof cmd.profileId==='string'&&object(cmd.action)&&cmd.action.kind===kind&&safeInt(cmd.sourceRevision,0,Number.MAX_SAFE_INTEGER-1)&&safeInt(cmd.claimRevision,0,2*MAX_CLAIM_RECEIPTS),'second retirement command');
}
function retry(store:ProfileAtomicStore,bytes:string,s:SecondRetirementState,cmd:Command,phase:Envelope['phase']):Result{
  const l=s.terminal.lifecycle;check(s.envelope.phase===phase&&l.save.profileId===cmd.profileId&&l.save.revision===cmd.sourceRevision+1&&s.claimRevision===cmd.claimRevision&&l.last?.action===canonical(cmd.action)&&store.read()===bytes,'second retirement stale retry');
  return {status:'already-committed',state:s,receipts:l.last.receipts};
}
export function commitSecondDeath(store:ProfileAtomicStore,cmd:Command,c:ProfileContent,cap:number):Result{
  validate(cmd,'step');const before=store.read(),raw=parseCheckpoint(before,Math.max(MAX_SECOND_RETIREMENT_CHARS,MAX_CROSS_SCOPE_CHARS));
  if(raw.schemaVersion===SECOND_RETIREMENT_SCHEMA)return retry(store,before,readSecondRetirement(before,c,cap),cmd,'dead');
  const old=readCrossScopeJournal(before,c,cap),l=old.current.journal.base.lifecycle;
  check(l.save.profileId===cmd.profileId&&l.save.revision===cmd.sourceRevision&&old.claimRevision===cmd.claimRevision,'second death stale revision');
  const m=scratch(old.envelope.current),out=commitNativeDeath(m,{...cmd,claimRevision:old.current.journal.claimRevision},c,cap);
  check(out.status==='committed','second death not new');
  const next=encode({schemaVersion:SECOND_RETIREMENT_SCHEMA,anchor:old.envelope.anchor,terminal:m.read(),phase:'dead',claimRevision:old.claimRevision}),s=readSecondRetirement(next,c,cap);
  check(same(s.inventory,old.inventory)&&same(s.resources,old.resources)&&same(s.claims,old.claims)&&old.remainingArchivedReceiptIds.every(id=>s.pendingMilestoneIds.includes(id)),'second death asset parity');
  check(store.compareAndSwap(before,next),'second death conflict');return {status:'committed',state:s,receipts:out.receipts};
}
export function commitSecondRestart(store:ProfileAtomicStore,cmd:Command,c:ProfileContent,cap:number):Result{
  validate(cmd,'restart');const before=store.read(),old=readSecondRetirement(before,c,cap),l=old.terminal.lifecycle;
  if(old.envelope.phase==='restarted')return retry(store,before,old,cmd,'restarted');
  check(l.save.profileId===cmd.profileId&&l.save.revision===cmd.sourceRevision&&old.claimRevision===cmd.claimRevision,'second restart stale revision');
  const m=scratch(old.envelope.terminal),out=commitNativeRestart(m,{...cmd,claimRevision:old.terminal.claimRevision},c,cap);
  check(out.status==='committed','second restart not new');
  const next=encode({...old.envelope,terminal:m.read(),phase:'restarted'}),s=readSecondRetirement(next,c,cap);
  check(same(s.inventory,old.inventory)&&same(s.resources,old.resources)&&same(s.claims,old.claims)&&same(s.pendingMilestoneIds,old.pendingMilestoneIds)&&same(s.expiredOrdinaryIds,old.expiredOrdinaryIds),'second restart asset parity');
  check(store.compareAndSwap(before,next),'second restart conflict');return {status:'committed',state:s,receipts:out.receipts};
}
