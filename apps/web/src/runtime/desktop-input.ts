import type { Point, PlayerInput } from '../core/adapter.ts';
import { VIEW_WIDTH, VIEW_HEIGHT, WORLD_SCALE } from './battle-view.ts';
const keys = new Set(['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowLeft','ArrowDown','ArrowRight','Space']);
export const isControl = (code:string) => keys.has(code);
export function canvasPoint(x:number,y:number,rect:Readonly<{left:number;top:number;width:number;height:number}>):Point|null {
  if(![x,y,rect.left,rect.top,rect.width,rect.height].every(Number.isFinite)||rect.width<=0||rect.height<=0)return null;
  const px=(x-rect.left)/rect.width,py=(y-rect.top)/rect.height;
  if(px<0||px>1||py<0||py>1)return null;
  return {x:px*VIEW_WIDTH,y:py*VIEW_HEIGHT};
}
export function worldAim(p:Point,player:Point):Point {
  const bound=(n:number)=>Math.max(-10000,Math.min(10000,n));
  return {x:bound(player.x+(p.x-VIEW_WIDTH/2)/WORLD_SCALE),y:bound(player.y+(p.y-VIEW_HEIGHT/2)/WORLD_SCALE)};
}
/** Desktop intent only. Core owns normalization, movement, cooldown and hit validation. */
export class DesktopInput {
  #keys=new Set<string>();
  #aim:Point|null=null;
  #held=false;
  #click:Point|null=null;
  keyDown(code:string,repeat=false){if(isControl(code)&&!repeat)this.#keys.add(code);}
  keyUp(code:string){this.#keys.delete(code);}
  aim(p:Point|null){this.#aim=p;if(!p){this.#held=false;this.#click=null;}}
  press(p:Point){this.#aim=p;this.#held=true;this.#click=p;}
  release(){this.#held=false;}
  reset(){this.#keys.clear();this.#aim=null;this.#held=false;this.#click=null;}
  cursor():Point|null{return this.#aim;}
  sample(player:Point,skillId:string|undefined):PlayerInput {
    const has=(a:string,b:string)=>this.#keys.has(a)||this.#keys.has(b);
    const x=Number(has('KeyD','ArrowRight'))-Number(has('KeyA','ArrowLeft'));
    const y=Number(has('KeyS','ArrowDown'))-Number(has('KeyW','ArrowUp'));
    const aim=this.#click??((this.#held||this.#keys.has('Space'))?this.#aim:null);
    this.#click=null;
    return {...(x||y?{movement:{x,y}}:{}),...(aim&&skillId?{cast:{skillId,aim:worldAim(aim,player)}}:{})};
  }
}
