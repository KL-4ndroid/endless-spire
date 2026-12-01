import { canonical, object, parseCheckpoint, safeInt, version } from './checkpoint.ts';
import { compileBuild, type BuildInput } from './build.ts';
import { TowerRun, TOWER_FLOORS, encounterSeed } from './tower.ts';
import type { ArenaCommand, ArenaSearchMode } from './arena.ts';
import type { TalentState } from './talents.ts';
import type { EquipmentState } from './equipment.ts';
import type { Gem } from './gems.ts';
import { configureProfile, type ConfigurationAction } from './profile-config.ts';

import { qualifySurvivalClear, type SurvivalState } from './survival.ts';
export type { SurvivalState } from './survival.ts';

import { EXPERIENCE_RULE_VERSION, evaluateKillExperience, validateGrowth, freezeEncounterGrowth, validateEncounterGrowth, baseStatsAtLevel, type EncounterGrowth } from './experience.ts';

export const PROFILE_SCHEMA_VERSION=3;
export const MAX_PROFILE_CHARS=72_000_000;
type TrustedContent=Pick<BuildInput,'tree'|'catalog'|'definitions'|'base'|'bagCapacity'>;
/** Only trusted host content selects progression. Omission retains the V0.4 compatibility path. */
export type ProfileContent=Readonly<TrustedContent & {version:string;experienceRules?:typeof EXPERIENCE_RULE_VERSION}>;
type FrozenEncounter=Readonly<EncounterGrowth & {baseMode:'legacy'|'scaled'}>;
function experienceEnabled(c:ProfileContent){check(c.experienceRules===undefined||c.experienceRules===EXPERIENCE_RULE_VERSION,'unsupported experience policy');return c.experienceRules===EXPERIENCE_RULE_VERSION;}
export type PermanentProfile=Readonly<{
  level:number;xp:number;earnedTalentPoints:number;talents:TalentState;
  equipment:EquipmentState;gems:readonly Gem[];resources:Readonly<Record<string,number>>;
  highestCleared:number;deathCount:number;masteryIds:readonly string[];
}>;
export type RewardLedger=Readonly<{activeKillIds:readonly string[];retiredKills:number;firstClearIds:readonly string[]}>;
export type ProfileSave=Readonly<{
  schemaVersion:2|3;contentVersion:string;profileId:string;revision:number;
  experienceVersion?:typeof EXPERIENCE_RULE_VERSION;encounterGrowth?:FrozenEncounter|null;
  profile:PermanentProfile;survival:SurvivalState;run:string;ledger:RewardLedger;
}>;
export type ProfileAction= ConfigurationAction
  | Readonly<{kind:'start'}>
  | Readonly<{kind:'step';command?:ArenaCommand;movement?:Readonly<{x:number;y:number}>}>
  | Readonly<{kind:'advance'}>
  | Readonly<{kind:'restart';seed:number}>
  | Readonly<{kind:'retreat'}>
  | Readonly<{kind:'begin-extraction'}>
  | Readonly<{kind:'cancel-extraction'}>
  | Readonly<{kind:'backtrack';floor:number}>;
export type Receipt=Readonly<{kind:'kill'|'first-clear'|'death'|'retreat';id:string}>;
/** Read-only same-step facts for future trusted economic policy; not a payout or claim API. */
export type SettlementFact=Readonly<{receiptId:string;kind:'kill'|'first-clear';runNumber:number;runSeed:number;floor:number;replay:boolean;encounterSerial:number;encounterSeed:number;preLevel:number;preCycle:number;preFrontier:number;enemyId?:string;sourceId?:string}>;
export type ProfileCandidate=Readonly<{save:ProfileSave;receipts:readonly Receipt[];settlementFacts:readonly SettlementFact[]}>;
type StarterAssets=Pick<PermanentProfile,'equipment'|'gems'|'resources'>;
function check(ok:unknown,message:string):asserts ok{if(!ok)throw new RangeError('Profile: '+message);}
function exact(v:unknown,keys:string):asserts v is Record<string,unknown>{
  check(object(v)&&Object.keys(v).sort().join(',')===keys,'invalid fields: '+keys);
}
function id(v:unknown):v is string{return typeof v==='string'&&/^[A-Za-z0-9_-]{1,64}$/.test(v);}
function detach<T>(value:T):T{return JSON.parse(canonical(value)) as T;}
function killId(profileId:string,runNumber:number,floor:number,target:string,serial=0){return profileId+'/'+runNumber+'/'+floor+(serial?'/replay-'+serial:'')+'/kill/'+target;}
function firstClearId(profileId:string,floor:number){return profileId+'/first-clear/'+floor;}
function firstClears(profileId:string,highest:number){return Array.from({length:highest},(_,i)=>firstClearId(profileId,i+1));}
function buildFor(p:PermanentProfile,c:ProfileContent,frozen?:FrozenEncounter){
  const growth=frozen??p;
  const scaled=frozen?frozen.baseMode==='scaled':experienceEnabled(c);
  return compileBuild({tree:c.tree,catalog:c.catalog,definitions:c.definitions,base:scaled?baseStatsAtLevel(c.base,growth.level):c.base,bagCapacity:c.bagCapacity,
    talents:p.talents,budget:{level:growth.level,earned:growth.earnedTalentPoints},equipment:p.equipment,gems:p.gems});
}
function freeze(p:PermanentProfile,baseMode:FrozenEncounter['baseMode']):FrozenEncounter{
  return {...freezeEncounterGrowth(p),baseMode};
}
function validateFrozen(raw:unknown,p:PermanentProfile):FrozenEncounter{
  exact(raw,'baseMode,earnedTalentPoints,level');
  check(raw.baseMode==='legacy'||raw.baseMode==='scaled','encounter base mode');
  return {...validateEncounterGrowth({level:raw.level as number,earnedTalentPoints:raw.earnedTalentPoints as number},p),baseMode:raw.baseMode};
}
function validateProfile(raw:unknown,c:ProfileContent):PermanentProfile{
  exact(raw,'deathCount,earnedTalentPoints,equipment,gems,highestCleared,level,masteryIds,resources,talents,xp');
  check(safeInt(raw.level,1,1000)&&safeInt(raw.xp,0,Number.MAX_SAFE_INTEGER)&&safeInt(raw.earnedTalentPoints,0,10000),'progress counters');
  check(safeInt(raw.highestCleared,0,TOWER_FLOORS)&&safeInt(raw.deathCount,0,Number.MAX_SAFE_INTEGER-1),'record counters');
  // Mastery and streak extension deliberately deferred; do not accept unimplemented rewards.
  check(Array.isArray(raw.masteryIds)&&raw.masteryIds.length===0,'unsupported mastery');
  check(object(raw.resources)&&Object.keys(raw.resources).length<=128,'resources');
  for(const [k,v] of Object.entries(raw.resources))check(id(k)&&safeInt(v,0,Number.MAX_SAFE_INTEGER),'resource amount');
  check(Array.isArray(raw.gems)&&object(raw.equipment)&&object(raw.talents),'assets');
  const p=raw as unknown as PermanentProfile;
  if(experienceEnabled(c))validateGrowth(p);
  buildFor(p,c); // existing authoritative asset, socket, talent and Build validators
  return p;
}
function validated(raw:unknown,c:ProfileContent,mode:ArenaSearchMode){
  version(c.version);
  const enabled=experienceEnabled(c);
  check(object(raw),'profile envelope');
  const modern=raw.schemaVersion===3;
  exact(raw,modern?'contentVersion,encounterGrowth,experienceVersion,ledger,profile,profileId,revision,run,schemaVersion,survival':'contentVersion,ledger,profile,profileId,revision,run,schemaVersion,survival');
  check((raw.schemaVersion===1||raw.schemaVersion===2||modern)&&raw.contentVersion===c.version&&id(raw.profileId)&&safeInt(raw.revision,0,Number.MAX_SAFE_INTEGER),'version/identity/revision');
  check(!modern||(enabled&&raw.experienceVersion===EXPERIENCE_RULE_VERSION),'experience content mismatch');
  const p=validateProfile(raw.profile,c);
  exact(raw.survival,'cycle,frontier');check(raw.survival.cycle===p.deathCount+1&&safeInt(raw.survival.frontier,0,TOWER_FLOORS),'survival state');
  const legacy=raw.schemaVersion===1;check(!legacy||raw.survival.frontier===0,'legacy survival reserved state');
  check(typeof raw.run==='string','run checkpoint');
  const towerRaw=parseCheckpoint(raw.run,32_001_024);check(object(towerRaw.state),'run state');
  const preparing=towerRaw.state.phase==='preparation';
  let frozen:FrozenEncounter|null=null;
  if(enabled){
    if(modern){
      if(preparing)check(raw.encounterGrowth===null,'preparation frozen growth');
      else frozen=validateFrozen(raw.encounterGrowth,p);
    }else if(!preparing)frozen=freeze(p,'legacy');
  }
  const run=TowerRun.restoreCheckpoint(raw.run,preparing?undefined:buildFor(p,c,frozen??undefined),mode);
  const s=run.snapshot();
  check(s.highestCleared===p.highestCleared&&p.deathCount<=s.runNumber-(s.phase==='defeated'?0:1)&&(s.phase!=='defeated'||p.deathCount>=1),'profile/run record mismatch');
  const reached=s.phase==='defeated'?0:s.ascentCleared;
  check(!legacy||s.replaySerial===0,'legacy replay unsupported');
  const frontier=legacy?reached:raw.survival.frontier;
  check(s.phase==='defeated'?frontier===0:frontier>=reached&&frontier<=p.highestCleared&&(s.runNumber!==1||frontier===reached),'survival frontier mismatch');
  exact(raw.ledger,'activeKillIds,firstClearIds,retiredKills');
  const led=raw.ledger;
  check(Array.isArray(led.activeKillIds)&&led.activeKillIds.length===s.ownedKills&&new Set(led.activeKillIds).size===led.activeKillIds.length,'active kill count');
  const allowed=new Set((s.arena?.enemies??[]).filter(e=>e.life===0).map(e=>killId(raw.profileId as string,s.runNumber,s.floor,'enemy:'+e.id,s.replay?s.replaySerial:0)));
  check(led.activeKillIds.every(k=>typeof k==='string'&&allowed.has(k)),'kill receipt identity');
  check(safeInt(led.retiredKills,0,Number.MAX_SAFE_INTEGER-s.ownedKills),'retired kills');
  check(Array.isArray(led.firstClearIds)&&canonical(led.firstClearIds)===canonical(firstClears(raw.profileId,p.highestCleared)),'first clear receipts');
  const saved={...raw,schemaVersion:enabled?3:2,survival:{cycle:p.deathCount+1,frontier},...(enabled?{experienceVersion:EXPERIENCE_RULE_VERSION,encounterGrowth:frozen}:{})} as unknown as ProfileSave;
  return {save:saved,run};
}
export function createProfile(profileId:string,seed:number,assets:StarterAssets,c:ProfileContent):ProfileSave{
  check(id(profileId),'profile identity');
  const profile:PermanentProfile={level:1,xp:0,earnedTalentPoints:0,talents:c.tree.empty(),
    equipment:assets.equipment,gems:assets.gems,resources:assets.resources,highestCleared:0,deathCount:0,masteryIds:[]};
  const save:ProfileSave={schemaVersion:2,contentVersion:c.version,profileId,revision:0,profile,survival:{cycle:1,frontier:0},
    run:new TowerRun(seed).exportCheckpoint(),ledger:{activeKillIds:[],retiredKills:0,firstClearIds:[]}};
  return restoreProfile(canonical(save),c);
}
export function restoreProfile(text:string,c:ProfileContent,mode:ArenaSearchMode='grid'):ProfileSave{
  return detach(validated(parseCheckpoint(text,MAX_PROFILE_CHARS),c,mode).save);
}
export function exportProfile(save:ProfileSave,c:ProfileContent):string{
  const validatedSave=validated(save,c,'grid').save;const text=canonical(validatedSave);check(text.length<=MAX_PROFILE_CHARS,'save size');return text;
}
export function profileTowerSnapshot(save:ProfileSave,c:ProfileContent,mode:ArenaSearchMode='grid'){
  return validated(save,c,mode).run.snapshot();
}
/** Reference pure transaction: caller must atomically compare/store revision and publish only after commit.
 * No storage I/O or external reward events; XP is settled only under trusted enabled content.
 * Full validation per command is a correctness-first path, not a realtime performance claim. */
export function prepareProfileTransaction(current:ProfileSave,expectedRevision:number,action:ProfileAction,c:ProfileContent,mode:ArenaSearchMode='grid'):ProfileCandidate{
  const {save,run}=validated(current,c,mode);
  check(expectedRevision===save.revision&&save.revision<Number.MAX_SAFE_INTEGER,'stale or exhausted revision');
  let profile=save.profile,survival=save.survival,ledger=save.ledger;
  const enabled=experienceEnabled(c);let frozen=save.encounterGrowth??null;
  let extracted=false;
  const receipts:Receipt[]=[];const settlementFacts:SettlementFact[]=[];
  const before=run.snapshot();
  const context={runNumber:before.runNumber,runSeed:before.runSeed,floor:before.floor,replay:before.replay,encounterSerial:before.replay?before.replaySerial:0,encounterSeed:encounterSeed(before.runSeed,before.replay?before.replaySerial:0),preLevel:profile.level,preCycle:survival.cycle,preFrontier:survival.frontier};
  switch(action.kind){
    case 'talent-change':case 'talent-reset':case 'equip':case 'unequip':case 'socket':{
      check(before.phase==='preparation','configuration requires preparation');
      profile=configureProfile(profile,action,c);break;
    }
    case 'start': if(enabled)frozen=freeze(profile,'scaled');run.startFloor(buildFor(profile,c,frozen??undefined));break;
    case 'begin-extraction':exact(action,'kind');run.beginExtraction();break;
    case 'cancel-extraction':exact(action,'kind');run.cancelExtraction();break;
    case 'step':{
      const s=run.step(action.command,action.movement);
      const active=new Set(ledger.activeKillIds);
      for(const event of s.combat.events){
        if(event.kind!=='kill'||!event.targetId.startsWith('enemy:')||!(event.sourceId==='player'||event.sourceId.startsWith('minion:')))continue;
        const k=killId(save.profileId,before.runNumber,before.floor,event.targetId,context.encounterSerial);
        check(!active.has(k),'duplicate kill event');active.add(k);receipts.push({kind:'kill',id:k});
        settlementFacts.push({...context,kind:'kill',receiptId:k,enemyId:event.targetId.slice('enemy:'.length),sourceId:event.sourceId});
      }
      ledger={...ledger,activeKillIds:[...active].sort()};
      if(s.highestCleared>profile.highestCleared){
        check(s.highestCleared===profile.highestCleared+1,'nonsequential first clear');
        const receiptId=firstClearId(save.profileId,s.highestCleared);
        receipts.push({kind:'first-clear',id:receiptId});settlementFacts.push({...context,kind:'first-clear',receiptId});
        profile={...profile,highestCleared:s.highestCleared};
        ledger={...ledger,firstClearIds:firstClears(save.profileId,profile.highestCleared)};
      }
      // Every kill on this tick uses the committed pre-tick level and momentum, even if it levels or clears.
      if(enabled&&settlementFacts.length){const award=evaluateKillExperience(save.profile,save.survival,settlementFacts);profile={...profile,...award.growth};}
      if(!before.replay&&(s.phase==='floor-cleared'||s.phase==='completed'))survival=qualifySurvivalClear(survival,s.floor);
      if(s.extractionOutcome==='completed'){extracted=true;receipts.push({kind:'retreat',id:save.profileId+'/'+before.runNumber+'/retreat'});}
      if(s.phase==='defeated'){
        check(profile.deathCount<Number.MAX_SAFE_INTEGER-1,'death counter exhausted');
        profile={...profile,deathCount:profile.deathCount+1};survival={cycle:profile.deathCount+1,frontier:0};
        receipts.push({kind:'death',id:save.profileId+'/'+s.runNumber+'/death'});
      }
      break;
    }
    case 'advance':run.advance();break;
    case 'backtrack':exact(action,'floor,kind');run.backtrack(action.floor);break;
    case 'restart':run.restart(action.seed);break;
    case 'retreat':run.retreat();receipts.push({kind:'retreat',id:save.profileId+'/'+before.runNumber+'/retreat'});break;
    default:throw new RangeError('Profile: unknown action');
  }
  if(action.kind==='advance'||action.kind==='restart'||action.kind==='retreat'||action.kind==='backtrack'||extracted){
    check(extracted?before.ownedKills<=ledger.activeKillIds.length:before.ownedKills===ledger.activeKillIds.length,'retirement count');
    const retiredKills=ledger.retiredKills+ledger.activeKillIds.length;check(safeInt(retiredKills,0,Number.MAX_SAFE_INTEGER),'kill count overflow');
    ledger={...ledger,retiredKills,activeKillIds:[]};
  }
  if(run.snapshot().phase==='preparation')frozen=null;
  const next:ProfileSave={...save,revision:save.revision+1,profile,survival,run:run.exportCheckpoint(),ledger,...(enabled?{encounterGrowth:frozen}:{})};
  return {save:restoreProfile(exportProfile(next,c),c,mode),receipts:detach(receipts),settlementFacts:detach(settlementFacts)};
}
