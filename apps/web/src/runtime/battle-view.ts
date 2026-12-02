import { generateTowerFloor, encounterSeed } from '../../../../packages/core/src/tower.ts';
import type { Point, TowerView, TickResult } from '../core/adapter.ts';
type ArenaView = NonNullable<TowerView['arena']>;
type EnemyView = ArenaView['enemies'][number];
type EnemyAction = TickResult['combat']['enemyActions'][number];
type Telegraph = NonNullable<EnemyAction['telegraph']>;
export const VIEW_WIDTH = 800, VIEW_HEIGHT = 480, WORLD_SCALE = 1.6;
export const screenPoint = (p: Point, camera: Point): Point => ({x:VIEW_WIDTH/2+(p.x-camera.x)*WORLD_SCALE,y:VIEW_HEIGHT/2+(p.y-camera.y)*WORLD_SCALE});
export const fraction = (value: number, max: number): number => max > 0 ? Math.max(0,Math.min(1,value/max)) : 0;
export const enemyRank = (e: EnemyView): 'boss'|'elite'|'normal' => e.boss || e.ai?.bossKit ? 'boss' : e.ai?.eliteKit ? 'elite' : 'normal';
export function floorRoster(s: Pick<TowerView,'runSeed'|'floor'|'replay'|'replaySerial'>) {
  const floor=generateTowerFloor(encounterSeed(s.runSeed,s.replay?s.replaySerial:0),s.floor);
  return new Map(floor.plan.waves.flatMap(w=>w.enemies).map(e=>[e.id,{life:e.life,shield:e.shield}]));
}
/** Cache only real warning events. Reconcile against authoritative tick and live windup locks. */
export class BattleProjection {
  #key = '';
  #roster = new Map<string,{life:number;shield:number}>();
  #warnings = new Map<string,Telegraph>();
  #prepare(s: Pick<TowerView,'runSeed'|'floor'|'runNumber'|'replay'|'replaySerial'>) {
    const key=[s.runSeed,s.runNumber,s.floor,s.replay,s.replaySerial].join(':');
    if(key!==this.#key){this.#key=key;this.#roster=floorRoster(s);this.#warnings.clear();}
  }
  record(result: TickResult) {
    this.#prepare(result);
    for(const action of result.combat.enemyActions){
      if(action.kind==='windup'&&action.telegraph)this.#warnings.set(action.enemyId,action.telegraph);
      else if(action.kind!=='windup')this.#warnings.delete(action.enemyId);
    }
  }
  frame(s: TowerView) {
    this.#prepare(s);
    const a=s.arena;
    if(!a||s.phase!=='fighting')this.#warnings.clear();
    else {
      const live=new Set(a.enemies.filter(e=>e.life>0).map(e=>e.id));
      for(const [id,t] of this.#warnings)if(!live.has(id)||a.windups['enemy:'+id]!==t.resolvesTick||t.resolvesTick<=a.tick)this.#warnings.delete(id);
    }
    return {
      camera:a?.player??{x:0,y:0},
      enemies:(a?.enemies??[]).filter(e=>e.life>0).map(e=>{
        const initial=this.#roster.get(e.id);
        return {enemy:e,rank:enemyRank(e),lifeFraction:initial?fraction(e.life,initial.life):null,shieldFraction:initial?fraction(e.shield,initial.shield):null,windup:a?.windups['enemy:'+e.id]!==undefined};
      }),
      shots:a?.shots??[],minions:(a?.minions??[]).filter(m=>m.life>0),
      spawn:s.phase==='fighting'?a?.spawnWarning??null:null,
      warnings:[...this.#warnings.values()],
      player:a?.player??null,
      playerAlive:(a?.life??0)>0
    };
  }
}
