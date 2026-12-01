import { safeInt } from './checkpoint.ts';
import { generateTowerFloor, encounterSeed, TOWER_FLOORS, MAX_REPLAY_SERIAL } from './tower.ts';
import { survivalMomentum, type SurvivalState } from './survival.ts';
import type { BaseStats } from './build.ts';
import type { SettlementFact } from './profile.ts';

/** Provisional versioned tuning, not a final economy or external grant API. */
export const EXPERIENCE_RULE_VERSION='xp-prototype-v1';
export const MAX_CHARACTER_LEVEL=1000;
export const MAX_EARNED_POINTS=10000;
export type Growth=Readonly<{level:number;xp:number;earnedTalentPoints:number}>;
export type EncounterGrowth=Readonly<{level:number;earnedTalentPoints:number}>;
export type EnemyRank='normal'|'elite'|'boss';
function check(ok:unknown,msg:string):asserts ok{if(!ok)throw new RangeError('Experience: '+msg);}
function level(n:number){check(safeInt(n,1,MAX_CHARACTER_LEVEL),'level');}
export function xpToNextLevel(n:number):number{
  level(n);if(n===MAX_CHARACTER_LEVEL)return 0;
  const d=n-1;return 100+35*d+5*d*d;
}
export function validateGrowth(g:Growth){
  level(g.level);
  const target=xpToNextLevel(g.level);
  check(safeInt(g.xp,0,target===0?0:target-1)&&safeInt(g.earnedTalentPoints,0,MAX_EARNED_POINTS),'growth counters');
}
/** XP is current-level progress, not lifetime XP; excess carries across levels. At cap no further XP is credited. */
export function applyExperience(g:Growth,amount:number){
  validateGrowth(g);check(safeInt(amount,0,Number.MAX_SAFE_INTEGER-g.xp),'amount');
  let n=g.level,xp=g.xp+amount,earned=g.earnedTalentPoints,credited=amount;
  while(n<MAX_CHARACTER_LEVEL&&xp>=xpToNextLevel(n)){
    xp-=xpToNextLevel(n);n++;earned++;check(earned<=MAX_EARNED_POINTS,'talent point capacity');
  }
  if(n===MAX_CHARACTER_LEVEL){credited-=xp;xp=0;}
  return {growth:{level:n,xp,earnedTalentPoints:earned},credited,levelsGained:n-g.level};
}
/** Monster level is an explicit mapping separate from floor/item/character level. */
export function monsterLevel(floor:number){check(safeInt(floor,1,TOWER_FLOORS),'floor');return 2*floor-1;}
export function levelEfficiencyPercent(characterLevel:number,enemyLevel:number){
  level(characterLevel);check(safeInt(enemyLevel,1,MAX_CHARACTER_LEVEL),'enemy level');
  const delta=characterLevel-enemyLevel;
  return delta<=2?100:delta<=5?85:delta<=9?50:15;
}
export function baseKillXP(floor:number,rank:EnemyRank){
  monsterLevel(floor);check(rank==='normal'||rank==='elite'||rank==='boss','rank');
  return (10+2*(floor-1))*(rank==='boss'?6:rank==='elite'?3:1);
}
export function survivalXPPercent(s:SurvivalState){return 5*survivalMomentum(s).tier;}
export function killExperience(floor:number,rank:EnemyRank,characterLevel:number,s:SurvivalState){
  const base=baseKillXP(floor,rank),efficiency=levelEfficiencyPercent(characterLevel,monsterLevel(floor)),bonus=survivalXPPercent(s);
  // Integer arithmetic; floor once per kill. Highest tier only; mastery deferred.
  return Math.floor(base*efficiency*(100+bonus)/10000);
}
/** Freeze only the growth-dependent inputs. Other build inputs remain unchanged by the existing safe-phase rule.
 * Future gem/equipment progression must explicitly extend this snapshot if changed during combat. */
export function freezeEncounterGrowth(g:Growth):EncounterGrowth{validateGrowth(g);return {level:g.level,earnedTalentPoints:g.earnedTalentPoints};}
export function validateEncounterGrowth(f:EncounterGrowth,g:Growth):EncounterGrowth{
  validateGrowth(g);check(f!==null&&typeof f==='object'&&Object.keys(f).sort().join(',')==='earnedTalentPoints,level','frozen fields');
  check(safeInt(f.level,1,g.level)&&safeInt(f.earnedTalentPoints,0,g.earnedTalentPoints)&&g.earnedTalentPoints-f.earnedTalentPoints===g.level-f.level,'frozen growth mismatch');
  return {level:f.level,earnedTalentPoints:f.earnedTalentPoints};
}
export function baseStatsAtLevel(base:BaseStats,n:number):BaseStats{
  level(n);const maxLife=base.maxLife+4*(n-1),maxMana=base.maxMana+2*(n-1);
  check(Number.isFinite(base.maxLife)&&base.maxLife>=1&&Number.isFinite(base.maxMana)&&base.maxMana>=0&&maxLife<=1e9&&maxMana<=1e9,'base resource bounds');
  return {...base,maxLife,maxMana};
}
/** Internal pure policy over authoritative same-tick facts. It does not mutate a profile or commit rewards.
 * IDs/owner/encounter scope checked here as defense in depth; facts alone are NOT proof of a kill.
 * The caller MUST obtain facts from the actual authoritative tick and apply once inside the same CAS candidate.
 * First-clear, loot and mastery payouts are deliberately excluded. */
export function evaluateKillExperience(g:Growth,s:SurvivalState,facts:readonly SettlementFact[]){
  validateGrowth(g);survivalMomentum(s);check(Array.isArray(facts)&&facts.length<=151,'fact count');
  if(!facts.length)return { ...applyExperience(g,0),kills:[] as {receiptId:string;xp:number}[],requestedXP:0 };
  const first=facts[0]!;
  check(safeInt(first.runNumber,1,Number.MAX_SAFE_INTEGER)&&safeInt(first.encounterSerial,0,MAX_REPLAY_SERIAL)&&typeof first.replay==='boolean'&&first.replay===(first.encounterSerial>0),'encounter identity');
  check(encounterSeed(first.runSeed,first.encounterSerial)===first.encounterSeed,'encounter seed');
  const floor=generateTowerFloor(first.encounterSeed,first.floor);
  const enemies=new Map(floor.plan.waves.flatMap(w=>w.enemies).map(e=>[e.id,e]));
  const seen=new Set<string>(),enemySeen=new Set<string>(),kills:{receiptId:string;xp:number}[]=[];
  let requestedXP=0;
  for(const f of facts){
    check(f.runNumber===first.runNumber&&f.runSeed===first.runSeed&&f.floor===first.floor&&f.replay===first.replay&&f.encounterSerial===first.encounterSerial&&f.encounterSeed===first.encounterSeed,'mixed encounters');
    check(f.preLevel===g.level&&f.preCycle===s.cycle&&f.preFrontier===s.frontier,'pre-reward context');
    check(typeof f.receiptId==='string'&&!seen.has(f.receiptId),'duplicate receipt');seen.add(f.receiptId);
    if(f.kind==='first-clear'){check(!f.replay,'replay first clear');continue;}
    check(f.kind==='kill'&&typeof f.enemyId==='string'&&(f.sourceId==='player'||(typeof f.sourceId==='string'&&f.sourceId.startsWith('minion:'))),'owned kill fact');
    const enemy=enemies.get(f.enemyId);check(enemy&&!enemySeen.has(enemy.id),'enemy identity');enemySeen.add(enemy.id);
    const suffix='/'+f.runNumber+'/'+f.floor+(f.replay?'/replay-'+f.encounterSerial:'')+'/kill/enemy:'+enemy.id;
    check(f.receiptId.endsWith(suffix)&&/^[A-Za-z0-9_-]{1,64}$/.test(f.receiptId.slice(0,-suffix.length)),'kill receipt scope');
    const rank=enemy.boss?'boss':enemy.id.includes('-elite-')?'elite':'normal';
    const xp=killExperience(f.floor,rank,g.level,s);kills.push({receiptId:f.receiptId,xp});requestedXP+=xp;
  }
  return {...applyExperience(g,requestedXP),kills,requestedXP};
}
