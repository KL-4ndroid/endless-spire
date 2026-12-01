import { SeededRng } from './index.ts';
import { PackArena, type ArenaCommand, type ArenaEnemy, type ArenaSearchMode, type ArenaWavePlan } from './arena.ts';
import type { CompiledBuild } from './build.ts';
import { canonical, object, parseCheckpoint, safeInt } from './checkpoint.ts';

export const TOWER_FLOORS=20;
export const TOWER_CONTENT_VERSION='tower-prototype-v4';
export const TOWER_CHECKPOINT_VERSION=3;
export const MAX_REPLAY_SERIAL=0xffffffff;
/** Serial zero retains the original ascent stream and old receipt identities. */
export function encounterSeed(runSeed:number,serial:number){seedCheck(runSeed);check(safeInt(serial,0,MAX_REPLAY_SERIAL),'replay serial');return (runSeed^Math.imul(serial,0x85ebca6b))>>>0;}
export const EXTRACTION_TICKS=90; // prototype: 3 seconds at 30 fixed ticks/s; balance pending
export type ExtractionOutcome='none'|'channeling'|'cancelled-input'|'cancelled-damage'|'cancelled-clear'|'cancelled-death'|'completed';
// Nested arena JSON is at most 16M characters. JSON-string escaping can double it.
export const MAX_TOWER_CHECKPOINT_CHARS=32_001_024;
type Point=Readonly<{x:number;y:number}>;
export type FloorKind='normal'|'elite'|'boss';
export type TowerFloor=Readonly<{floor:number;kind:FloorKind;combatSeed:number;origin:Point;plan:ArenaWavePlan;total:number}>;
function check(ok:unknown,message:string):asserts ok{if(!ok)throw new RangeError('Tower: '+message);}
function seedCheck(seed:number){check(Number.isInteger(seed)&&seed>=0&&seed<=0xffffffff,'run seed');}

/** Independent floor streams. The composition cannot depend on prior combat RNG draws. */
export function generateTowerFloor(runSeed:number,floor:number):TowerFloor{
  seedCheck(runSeed);check(Number.isInteger(floor)&&floor>=1&&floor<=TOWER_FLOORS,'floor');
  const rng=new SeededRng((runSeed^Math.imul(floor,0x9e3779b9))>>>0);
  const combatSeed=rng.nextUint32();
  const kind:FloorKind=floor%10===0?'boss':floor%5===0?'elite':'normal';
  const total=floor<=5?20+5*(floor-1):floor<=10?40+10*(floor-6):80+Math.floor((floor-11)*70/9);
  const maxAlive=floor<=5?32:floor<=10?48:64,batch=floor<=5?10:floor<=10?16:20;
  const waves:{delayTicks:number;enemies:ArenaEnemy[]}[]=[];
  for(let offset=0;offset<total;offset+=batch){
    const enemies:ArenaEnemy[]=[];
    const angle=rng.next()*2*Math.PI,distance=115+rng.next()*50;
    for(let i=offset;i<Math.min(total,offset+batch);i++){
      const angleJitter=(rng.next()-.5)*.6,dist=distance+(rng.next()-.5)*22;
      const rank=i===total-1&&kind!=='normal'?kind:'normal';
      const profile=floor>=11?Math.floor(rng.next()*3):floor>=4?Math.floor(rng.next()*2):0;
      const tough=rank==='boss'?5:rank==='elite'?2:1;
      const life=Math.round((14+floor*2)*tough*(profile===1?1.2:profile===2?.8:1));
      const speed=profile===1?38:profile===2?105:65;
      const ranged=rank==='boss'?floor===10:rank==='elite'?floor===5:floor>=6&&i%5===0;
      const dash=!ranged&&(rank==='boss'||rank==='elite'||(floor>=11&&(profile===2||i%5===1)));
      const pattern=ranged?{kind:'ranged' as const,radius:rank==='boss'?20:rank==='elite'?14:9}:dash?{kind:'dash' as const,radius:rank==='boss'?16:rank==='elite'?10:6}:undefined;
      enemies.push({id:'f'+floor+'-'+rank+'-'+String(i).padStart(3,'0'),x:Math.round(Math.cos(angle+angleJitter)*dist),y:Math.round(Math.sin(angle+angleJitter)*dist),radius:rank==='boss'?9:rank==='elite'?6:3,life,shield:rank==='boss'&&floor===10?Math.round(life*.3):rank==='elite'&&floor===5?Math.round(life*.25):0,armor:profile===1?floor:0,
        ...(rank==='boss'?{boss:true}:{}),ai:{moveSpeed:speed,attackRange:ranged?(rank==='boss'?135:rank==='elite'?110:90):dash?(rank==='boss'?100:rank==='elite'?70:52):6,damage:Math.round((2+floor*.55)*(rank==='boss'?2:rank==='elite'?1.5:1)),windupTicks:rank==='boss'?30:rank==='elite'?24:ranged?18:dash?15:15,cooldownTicks:rank==='boss'?36:profile===1?32:24,...(rank==='boss'?{bossKit:floor===10?'guardian' as const:'abyss' as const}:rank==='elite'?{eliteKit:floor===5?'ward' as const:'raider' as const}:pattern?{attackPattern:pattern}:{})}});
    }
    waves.push({delayTicks:offset===0?0:45,enemies});
  }
  return {floor,kind,combatSeed,origin:{x:0,y:0},total,plan:{maxAlive,waves,spawnSafety:{minDistance:48,warningTicks:9}}};
}
export type TowerPhase='preparation'|'fighting'|'floor-cleared'|'defeated'|'completed';
/** In-memory run lifecycle and explicit checkpoint boundary; no storage or reward payout. */
export class TowerRun{
  private seed:number;private runNumber=1;private floor=1;private highest=0;private phase:TowerPhase='preparation';
  private arena:PackArena|null=null;private ownedKills=0;private extractionStartedTick:number|null=null;private ascentCleared=0;private replay=false;private replaySerial=0;private readonly searchMode:ArenaSearchMode;
  constructor(runSeed:number,searchMode:ArenaSearchMode='grid'){
    seedCheck(runSeed);check(searchMode==='grid'||searchMode==='scan','search mode');this.seed=runSeed;this.searchMode=searchMode;
  }
  private status(){return {runNumber:this.runNumber,runSeed:this.seed,floor:this.floor,highestCleared:this.highest,phase:this.phase,ownedKills:this.ownedKills,extractionStartedTick:this.extractionStartedTick,ascentCleared:this.ascentCleared,replay:this.replay,replaySerial:this.replaySerial};}
  snapshot(){return {...this.status(),arena:this.arena?.snapshot()??null};}
  /** Explicit, completed-tick snapshot; storage and transaction ownership are external. */
  exportCheckpoint():string{
    const text=canonical({schemaVersion:TOWER_CHECKPOINT_VERSION,kind:'tower-run',contentVersion:TOWER_CONTENT_VERSION,state:this.status(),arenaCheckpoint:this.arena?.exportCheckpoint(TOWER_CONTENT_VERSION)??null});
    check(text.length<=MAX_TOWER_CHECKPOINT_CHARS,'checkpoint size');
    return text;
  }
  /** Restore into a new run using the trusted build for the saved floor, not imported stats. */
  static restoreCheckpoint(text:string,build?:CompiledBuild,searchMode:ArenaSearchMode='grid'):TowerRun{
    const raw=parseCheckpoint(text,MAX_TOWER_CHECKPOINT_CHARS);
    check(canonical(Object.keys(raw).sort())===canonical(['arenaCheckpoint','contentVersion','kind','schemaVersion','state']),'checkpoint envelope shape');
    check((raw.schemaVersion===1||raw.schemaVersion===2||raw.schemaVersion===TOWER_CHECKPOINT_VERSION)&&raw.kind==='tower-run'&&raw.contentVersion===TOWER_CONTENT_VERSION,'checkpoint version');
    check(object(raw.state),'checkpoint state');
    const state=raw.state;
    const v1=raw.schemaVersion===1,legacy=raw.schemaVersion!==3;
    const keys=['floor','highestCleared','ownedKills','phase','runNumber','runSeed'];
    if(!v1)keys.push('extractionStartedTick');
    if(!legacy)keys.push('ascentCleared','replay','replaySerial');
    check(canonical(Object.keys(state).sort())===canonical(keys.sort()),'checkpoint state shape');
    const extraction=v1?null:state.extractionStartedTick;
    const {runSeed,runNumber,floor,highestCleared,phase,ownedKills}=state;
    check(safeInt(runSeed,0,0xffffffff)&&safeInt(runNumber,1,Number.MAX_SAFE_INTEGER)&&safeInt(floor,1,TOWER_FLOORS)&&safeInt(highestCleared,0,TOWER_FLOORS)&&safeInt(ownedKills,0,Number.MAX_SAFE_INTEGER),'checkpoint counters');
    check(phase==='preparation'||phase==='fighting'||phase==='floor-cleared'||phase==='defeated'||phase==='completed','checkpoint phase');
    check(phase!=='completed'||floor===TOWER_FLOORS,'checkpoint completed floor');
    check(phase!=='floor-cleared'||floor<TOWER_FLOORS,'checkpoint cleared floor');
    const cleared=phase==='floor-cleared'||phase==='completed';
    const reached=cleared?floor:floor-1;
    const ascent=legacy?reached:state.ascentCleared;
    const replay=legacy?false:state.replay,serial=legacy?0:state.replaySerial;
    check(safeInt(ascent,0,TOWER_FLOORS)&&typeof replay==='boolean'&&safeInt(serial,0,MAX_REPLAY_SERIAL),'checkpoint replay state');
    check(replay?(serial>0&&floor<=ascent):ascent===reached,'checkpoint ascent cursor');
    check(serial===0||ascent>0,'checkpoint replay history');
    check(highestCleared>=ascent&&(runNumber!==1||highestCleared===ascent),'checkpoint highest cleared');
    const candidate=new TowerRun(runSeed,searchMode);
    if(phase==='preparation'){
      check(raw.arenaCheckpoint===null&&ownedKills===0&&build===undefined,'checkpoint preparation');
    }else{
      check(typeof raw.arenaCheckpoint==='string'&&build!==undefined,'checkpoint arena/build required');
      const f=generateTowerFloor(encounterSeed(runSeed,replay?serial:0),floor);
      const arena=PackArena.restoreCheckpoint(raw.arenaCheckpoint,TOWER_CONTENT_VERSION,build,f.origin,[],f.combatSeed,searchMode,undefined,f.plan);
      const progress=arena.snapshot().waveProgress;
      check(progress!==null&&progress.phase===(cleared?'cleared':phase),'checkpoint arena phase');
      check(ownedKills<=progress.defeated,'checkpoint owned kills');
      candidate.arena=arena;
    }
    if(extraction!==null){const tick=candidate.arena?.snapshot().tick;
      check(phase==='fighting'&&tick!==undefined&&safeInt(extraction,Math.max(0,tick-EXTRACTION_TICKS+1),tick)&&runNumber<Number.MAX_SAFE_INTEGER,'checkpoint extraction');
      candidate.extractionStartedTick=extraction;
    }
    candidate.runNumber=runNumber;candidate.floor=floor;candidate.highest=highestCleared;
    candidate.phase=phase;candidate.ownedKills=ownedKills;candidate.ascentCleared=ascent;candidate.replay=replay;candidate.replaySerial=serial;
    return candidate;
  }
  startFloor(build:CompiledBuild){
    check(this.phase==='preparation','not in preparation');
    const f=generateTowerFloor(encounterSeed(this.seed,this.replay?this.replaySerial:0),this.floor);
    const candidate=new PackArena(build,f.origin,[],f.combatSeed,this.searchMode,undefined,f.plan);
    this.arena=candidate;this.ownedKills=0;this.phase='fighting';return this.snapshot();
  }
  beginExtraction(){
    check(this.phase==='fighting'&&this.arena&&this.extractionStartedTick===null,'cannot begin extraction');
    check(this.runNumber<Number.MAX_SAFE_INTEGER,'run counter');
    this.extractionStartedTick=this.arena.snapshot().tick;return this.snapshot();
  }
  cancelExtraction(){
    check(this.phase==='fighting'&&this.extractionStartedTick!==null,'no active extraction');
    this.extractionStartedTick=null;return this.snapshot();
  }
  step(command?:ArenaCommand,movement?:Point){
    check(this.phase==='fighting'&&this.arena,'not fighting');
    const channel=this.extractionStartedTick;
    const input=command!==undefined||(movement!==undefined&&(movement.x!==0||movement.y!==0));
    const combat=this.arena.step(command,movement);
    this.ownedKills+=combat.events.filter(e=>e.kind==='kill'&&e.targetId.startsWith('enemy:')&&(e.sourceId==='player'||e.sourceId.startsWith('minion:'))).length;
    if(combat.waveProgress?.phase==='defeated')this.phase='defeated';
    else if(combat.waveProgress?.phase==='cleared'){
      if(!this.replay){this.ascentCleared=this.floor;this.highest=Math.max(this.highest,this.floor);}this.phase=this.floor===TOWER_FLOORS?'completed':'floor-cleared';
    }
    let extractionOutcome:ExtractionOutcome='none';
    if(channel!==null){
      if(this.phase==='defeated')extractionOutcome='cancelled-death';
      else if(this.phase==='floor-cleared'||this.phase==='completed')extractionOutcome='cancelled-clear';
      else if(combat.events.some(e=>e.kind==='damage'&&e.targetId==='player'&&(e.amount??0)>0))extractionOutcome='cancelled-damage';
      else if(input)extractionOutcome='cancelled-input';
      else if(combat.tick-channel>=EXTRACTION_TICKS)extractionOutcome='completed';
      else extractionOutcome='channeling';
      if(extractionOutcome!=='channeling')this.extractionStartedTick=null;
      if(extractionOutcome==='completed')this.resetAfterRetreat();
    }
    return {...this.status(),combat,extractionOutcome};
  }
  advance(){
    check(this.phase==='floor-cleared'&&this.floor<TOWER_FLOORS,'floor not cleared');
    const next=this.floor+1;
    if(next<=this.ascentCleared){check(this.replaySerial<MAX_REPLAY_SERIAL,'replay serial exhausted');this.replaySerial++;this.replay=true;}else this.replay=false;
    this.floor=next;this.arena=null;this.ownedKills=0;this.phase='preparation';return this.snapshot();
  }
  /** Re-enter only a cleared floor in this ascent; no forward jump even during replay. */
  backtrack(floor:number){
    check(this.phase==='preparation'||this.phase==='floor-cleared'||this.phase==='completed','backtrack requires safe phase');
    check(safeInt(floor,1,this.ascentCleared)&&floor<=this.floor&&(this.phase!=='preparation'||floor<this.floor),'backtrack target');
    check(this.replaySerial<MAX_REPLAY_SERIAL,'replay serial exhausted');
    this.replaySerial++;this.replay=true;this.floor=floor;this.arena=null;this.ownedKills=0;this.phase='preparation';return this.snapshot();
  }
  /** Safe voluntary exit; deterministic next seed, never a combat escape. */
  retreat(){
    check(this.phase==='preparation'||this.phase==='floor-cleared'||this.phase==='completed','retreat requires safe phase');
    check(this.runNumber<Number.MAX_SAFE_INTEGER,'run counter');
    return this.resetAfterRetreat();
  }
  private resetAfterRetreat(){
    check(this.runNumber<Number.MAX_SAFE_INTEGER,'run counter');
    this.extractionStartedTick=null;
    this.seed=(this.seed^Math.imul(this.runNumber+1,0x9e3779b9))>>>0;
    this.runNumber++;this.floor=1;this.ascentCleared=0;this.replay=false;this.replaySerial=0;this.arena=null;this.ownedKills=0;this.phase='preparation';return this.snapshot();
  }
  restart(runSeed:number){
    seedCheck(runSeed);check(this.phase==='defeated'||this.phase==='completed','run not terminal');
    check(this.runNumber<Number.MAX_SAFE_INTEGER,'run counter');
    this.seed=runSeed;this.runNumber++;this.floor=1;this.ascentCleared=0;this.replay=false;this.replaySerial=0;this.arena=null;this.ownedKills=0;this.phase='preparation';return this.snapshot();
  }
}
