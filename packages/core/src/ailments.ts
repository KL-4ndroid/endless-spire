import type { Defense } from './damage.ts';
export type AilmentKind = 'ignite'|'bleed'|'poison'|'chill'|'freeze'|'shock';
export type AilmentSpec = Readonly<{kind:AilmentKind; durationTicks:number; magnitude:number; chance?:number}>;
export type Ailment = Readonly<{id:number; sourceId:string; targetId:string; skillId:string; kind:AilmentKind; magnitude:number; startTick:number; endTick:number; rulePath:readonly string[]}>;
export const MAX_AILMENTS = 64;
const DOT = ['ignite','bleed','poison'];
export const isDot = (kind:AilmentKind) => DOT.includes(kind);
export function validateAilment(a:AilmentSpec):void {
  if(!['ignite','bleed','poison','chill','freeze','shock'].includes(a.kind)||!Number.isSafeInteger(a.durationTicks)||a.durationTicks<1||a.durationTicks>18000||!Number.isFinite(a.magnitude)||a.magnitude<=0||a.magnitude>1e9) throw new RangeError('Invalid ailment');
  if(!isDot(a.kind)&&a.magnitude>0.5) throw new RangeError('Control magnitude exceeds cap');
  if(a.chance!==undefined&&(!Number.isFinite(a.chance)||a.chance<0||a.chance>1)) throw new RangeError('Invalid ailment chance');
}
/** Strongest single instance except poison (20 per target). Equal strength refreshes with the newer application. */
export function addAilment(active:Ailment[],a:Ailment):boolean {
  const group=active.filter(x=>x.targetId===a.targetId&&x.kind===a.kind);
  const cap=a.kind==='poison'?20:1;
  if(group.length>=cap){
    const weakest=group.sort((x,y)=>x.magnitude-y.magnitude||x.endTick-y.endTick||x.id-y.id)[0]!;
    if(weakest.magnitude>a.magnitude) return false;
    active.splice(active.indexOf(weakest),1,a); return true;
  }
  if(active.length>=MAX_AILMENTS) return false;
  active.push(a);return true;
}
export function statusMagnitude(active:readonly Ailment[],targetId:string,kind:AilmentKind):number {
  return active.reduce((n,a)=>a.targetId===targetId&&a.kind===kind?Math.max(n,a.magnitude):n,0);
}
/** DOT magnitude is pre-mitigation damage per tick. Bleed ignores hit-based armor. */
export function dotDamage(a:Ailment,defense:Defense,shock:number):number {
  const type=a.kind==='ignite'?'fire':a.kind==='poison'?'chaos':'physical';
  const resistance=type==='physical'?0:Math.max(-.5,Math.min(.75,defense.resistance?.[type]??0));
  return a.magnitude*(1-resistance)*(1+shock);
}
