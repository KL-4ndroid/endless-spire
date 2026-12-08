import type {Point,PlayerInput,TowerView} from '../core/adapter.ts';
import {screenPoint,VIEW_WIDTH,VIEW_HEIGHT} from './battle-view.ts';
type Arena=NonNullable<TowerView['arena']>;
export const DEAD_ZONE=.15;
const zero=():Point=>({x:0,y:0});
const clamp=(n:number)=>Math.max(-10000,Math.min(10000,n));
const finite=(p:Point)=>Number.isFinite(p.x)&&Number.isFinite(p.y);
export function stickVector(dx:number,dy:number,radius:number):Point{
  if(!Number.isFinite(dx)||!Number.isFinite(dy)||!Number.isFinite(radius)||radius<=0)return zero();
  const length=Math.hypot(dx,dy),ratio=length/radius;
  if(ratio<=DEAD_ZONE)return zero();
  const power=Math.min(1,(ratio-DEAD_ZONE)/(1-DEAD_ZONE));
  return {x:dx/length*power,y:dy/length*power};
}
export function visibleEnemy(e:Arena['enemies'][number],player:Point):boolean{
  const q=screenPoint(e,player);
  return e.life>0&&q.x>=0&&q.x<=VIEW_WIDTH&&q.y>=0&&q.y<=VIEW_HEIGHT;
}
export function chooseTarget(a:Arena,preferred:string|null){
  const eligible=a.enemies.filter(e=>visibleEnemy(e,a.player));
  const prior=eligible.find(e=>e.id===preferred);if(prior)return prior;
  let best:typeof eligible[number]|undefined,dist=Infinity;
  for(const e of eligible){const d=(e.x-a.player.x)**2+(e.y-a.player.y)**2;if(d<dist||(d===dist&&best&&e.id<best.id)){best=e;dist=d;}}
  return best;
}
/** Touch intent, no damage, movement speed, cooldown or range authority. */
export class TouchInput{
  #moveId:number|null=null;#castId:number|null=null;#movement:Point=zero();
  #queued=false;#manual:Point|null=null;#lastDirection:Point|null=null;#target:string|null=null;#cursor:Point|null=null;
  owns(id:number){return this.#moveId===id||this.#castId===id;}
  get movement():Point{return {...this.#movement};}
  get casting():boolean{return this.#castId!==null;}
  cursor():Point|null{return this.#cursor;}
  beginMove(id:number):boolean{if(this.#moveId!==null||this.owns(id))return false;this.#moveId=id;this.#movement=zero();return true;}
  move(id:number,dx:number,dy:number,radius:number){if(this.#moveId===id)this.#movement=stickVector(dx,dy,radius);}
  beginCast(id:number):boolean{if(this.#castId!==null||this.owns(id))return false;this.#castId=id;this.#queued=true;this.#manual=null;return true;}
  aim(id:number,dx:number,dy:number,radius:number){if(this.#castId!==id)return;const v=stickVector(dx,dy,radius);this.#manual=v.x||v.y?v:null;if(this.#manual)this.#lastDirection=this.#manual;}
  end(id:number,cancel=false){
    if(this.#moveId===id){this.#moveId=null;this.#movement=zero();}
    if(this.#castId===id){this.#castId=null;if(cancel){this.#queued=false;this.#manual=null;this.#lastDirection=null;this.#target=null;}if(!this.#queued)this.#manual=null;this.#cursor=null;}
  }
  selectAt(a:Arena,p:Point):boolean{
    if(this.#moveId!==null&&this.#castId!==null||!finite(p))return false;
    const hit=a.enemies.filter(e=>visibleEnemy(e,a.player)&&Math.hypot(e.x-p.x,e.y-p.y)<=Math.max(e.radius,12))
      .sort((a,b)=>Math.hypot(a.x-p.x,a.y-p.y)-Math.hypot(b.x-p.x,b.y-p.y)||(a.id<b.id?-1:a.id>b.id?1:0))[0];
    if(!hit)return false;this.#target=hit.id;return true;
  }
  reset(){this.#moveId=null;this.#castId=null;this.#movement=zero();this.#queued=false;this.#manual=null;this.#lastDirection=null;this.#target=null;this.#cursor=null;}
  sample(a:Arena,skillId:string|undefined,summon=false):PlayerInput{
    const m=this.#movement;
    const moving=m.x||m.y?{movement:{...m}}:{};
    const requested=this.#queued||this.#castId!==null;this.#queued=false;
    if(!requested||!skillId){this.#cursor=null;return moving;}
    let aim:Point|null=null;
    const directed=(d:Point):Point=>({x:clamp(a.player.x+d.x*150),y:clamp(a.player.y+d.y*150)});
    if(this.#manual)aim=directed(this.#manual);
    else {const e=chooseTarget(a,this.#target);this.#target=e?.id??null;
      if(e){aim={x:e.x,y:e.y};if(aim.x===a.player.x&&aim.y===a.player.y&&!summon)aim=this.#lastDirection?directed(this.#lastDirection):null;}
      else if(this.#lastDirection)aim=directed(this.#lastDirection);
      else if(summon)aim={x:a.player.x,y:a.player.y};
    }
    if(this.#castId===null)this.#manual=null;
    this.#cursor=aim?screenPoint(aim,a.player):null;
    return {...moving,...(aim?{cast:{skillId,aim}}:{})};
  }
}
