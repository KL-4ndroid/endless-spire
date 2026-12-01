import { SeededRng } from './index.ts';
import { PackArena, type ArenaCommand, type ArenaEnemy, type ArenaSearchMode, type ArenaWavePlan } from './arena.ts';
import type { CompiledBuild } from './build.ts';

export const TOWER_FLOORS=20;
export const TOWER_CONTENT_VERSION='tower-prototype-v4';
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
/** In-memory run lifecycle; only the arena decides encounter outcomes. No rewards are granted here. */
export class TowerRun{
  private seed:number;private runNumber=1;private floor=1;private highest=0;private phase:TowerPhase='preparation';
  private arena:PackArena|null=null;private ownedKills=0;private readonly searchMode:ArenaSearchMode;
  constructor(runSeed:number,searchMode:ArenaSearchMode='grid'){
    seedCheck(runSeed);check(searchMode==='grid'||searchMode==='scan','search mode');this.seed=runSeed;this.searchMode=searchMode;
  }
  private status(){return {runNumber:this.runNumber,runSeed:this.seed,floor:this.floor,highestCleared:this.highest,phase:this.phase,ownedKills:this.ownedKills};}
  snapshot(){return {...this.status(),arena:this.arena?.snapshot()??null};}
  startFloor(build:CompiledBuild){
    check(this.phase==='preparation','not in preparation');
    const f=generateTowerFloor(this.seed,this.floor);
    const candidate=new PackArena(build,f.origin,[],f.combatSeed,this.searchMode,undefined,f.plan);
    this.arena=candidate;this.ownedKills=0;this.phase='fighting';return this.snapshot();
  }
  step(command?:ArenaCommand,movement?:Point){
    check(this.phase==='fighting'&&this.arena,'not fighting');
    const combat=this.arena.step(command,movement);
    this.ownedKills+=combat.events.filter(e=>e.kind==='kill'&&e.targetId.startsWith('enemy:')&&(e.sourceId==='player'||e.sourceId.startsWith('minion:'))).length;
    if(combat.waveProgress?.phase==='defeated')this.phase='defeated';
    else if(combat.waveProgress?.phase==='cleared'){
      this.highest=Math.max(this.highest,this.floor);this.phase=this.floor===TOWER_FLOORS?'completed':'floor-cleared';
    }
    return {...this.status(),combat};
  }
  advance(){
    check(this.phase==='floor-cleared'&&this.floor<TOWER_FLOORS,'floor not cleared');
    this.floor++;this.arena=null;this.ownedKills=0;this.phase='preparation';return this.snapshot();
  }
  restart(runSeed:number){
    seedCheck(runSeed);check(this.phase==='defeated'||this.phase==='completed','run not terminal');
    check(this.runNumber<Number.MAX_SAFE_INTEGER,'run counter');
    this.seed=runSeed;this.runNumber++;this.floor=1;this.arena=null;this.ownedKills=0;this.phase='preparation';return this.snapshot();
  }
}
