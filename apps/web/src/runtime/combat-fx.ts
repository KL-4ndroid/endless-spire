import type { Point,TowerView,TickResult } from '../core/adapter.ts';
type Impact=TickResult['combat']['impacts'][number];
export const FX_CAP=64, LABEL_CAP=18, REDUCED_LABEL_CAP=6, FX_TTL=24;
export type Spark=Readonly<{id:number;tick:number;at:Point;damage:number;critical:boolean;defeated:boolean;via:Impact['via'];from?:Point}>;
export type Burst=Readonly<{id:number;tick:number;at:Point;targets:number}>;
const key=(s:TowerView)=>[s.runSeed,s.runNumber,s.floor,s.replay,s.replaySerial].join(':');
const point=(p:Point):Point=>({x:p.x,y:p.y});
const rank=(s:Spark)=>Number(s.defeated)*4+Number(s.critical)*2+Number(s.via==='chain');
export function formatDamage(n:number):string{return n>0&&n<0.1?'<0.1':String(Math.round(n*10)/10);}
/** All values are from core results. Bounds apply only to presentation, not events or simulation. */
export class CombatFx {
  #key='';
  #tick=-1;
  #id=0;
  #sparks:Spark[]=[];
  #bursts:Burst[]=[];
  #hurtTick=-100;
  #received=0;
  #dropped=0;
  #playerDamage=0;
  record(before:TowerView,result:TickResult,after:TowerView):void{
    const k=key(after),tick=result.combat.tick;
    if(k!==this.#key){this.#key=k;this.#tick=-1;this.#id=0;this.#sparks=[];this.#bursts=[];this.#hurtTick=-100;this.#received=0;this.#dropped=0;this.#playerDamage=0;}
    if(tick<=this.#tick)return;
    this.#tick=tick;
    this.#sparks=this.#sparks.filter(s=>tick-s.tick<FX_TTL);
    this.#bursts=this.#bursts.filter(s=>tick-s.tick<12);
    const positions=new Map<string,Point>();
    for(const e of before.arena?.enemies??[])positions.set(e.id,point(e));
    for(const e of after.arena?.enemies??[])positions.set(e.id,point(e));
    let previous:{castId:number;via:Impact['via'];at:Point}|undefined;
    for(const hit of result.combat.impacts){
      this.#received++;
      const at=positions.get(hit.targetId);
      if(!at){previous=undefined;this.#dropped++;continue;}
      const from=hit.via==='chain'&&previous?.castId===hit.castId&&(previous.via==='projectile'||previous.via==='chain')?previous.at:undefined;
      this.#sparks.push({id:++this.#id,tick,at,damage:hit.damage,critical:hit.critical,defeated:hit.defeated,via:hit.via,...(from?{from}:{})});
      previous={castId:hit.castId,via:hit.via,at};
    }
    this.#sparks.sort((a,b)=>rank(b)-rank(a)||b.tick-a.tick||a.id-b.id);
    if(this.#sparks.length>FX_CAP){this.#dropped+=this.#sparks.length-FX_CAP;this.#sparks.length=FX_CAP;}
    for(const b of result.combat.bursts)this.#bursts.push({id:++this.#id,tick,at:point(b.center),targets:b.targets});
    if(this.#bursts.length>16)this.#bursts=this.#bursts.slice(-16);
    const damage=result.combat.enemyActions.filter(a=>a.kind==='hit'&&a.targetId==='player').reduce((sum,a)=>sum+a.damage,0);
    if(damage>0){this.#hurtTick=tick;this.#playerDamage+=damage;}
  }
  frame(s:TowerView,reduced=false){
    const tick=s.arena?.tick??0;
    if(key(s)!==this.#key)return {sparks:[],labels:[],bursts:[],hurt:0,received:0,dropped:0,playerDamage:0};
    const sparks=this.#sparks.filter(x=>tick>=x.tick&&tick-x.tick<FX_TTL).map(x=>({...x,age:tick-x.tick}));
    const labels=sparks.filter(x=>x.damage>0).slice(0,reduced?REDUCED_LABEL_CAP:LABEL_CAP);
    return {sparks:reduced?[]:sparks,labels,bursts:reduced?[]:this.#bursts.filter(x=>tick>=x.tick&&tick-x.tick<12).map(x=>({...x,age:tick-x.tick})),hurt:reduced?0:Math.max(0,1-(tick-this.#hurtTick)/8),received:this.#received,dropped:this.#dropped,playerDamage:this.#playerDamage};
  }
}
