import {TouchInput} from './touch-input.ts';
import {canvasPoint,worldAim} from './desktop-input.ts';
import type {TowerView} from '../core/adapter.ts';
/** Native pointer capture, only scoped controls suppress browser gestures. */
export function bindTouch(host:HTMLElement,stick:HTMLElement,cast:HTMLElement,input:TouchInput,active:()=>boolean,activate:()=>void,snapshot:()=>TowerView,suspend:()=>void):()=>void{
  const disposers:(()=>void)[]=[];
  const wire=(element:HTMLElement,kind:'move'|'cast')=>{
    let id:number|null=null,origin={x:0,y:0},radius=1;
    const down=(e:PointerEvent)=>{
      if(e.pointerType!=='touch'&&e.pointerType!=='pen'||!active()||id!==null&&input.owns(id))return;
      activate();
      if(!(kind==='move'?input.beginMove(e.pointerId):input.beginCast(e.pointerId)))return;
      e.preventDefault();id=e.pointerId;
      const r=element.getBoundingClientRect();radius=Math.max(1,Math.min(r.width,r.height)/2);
      origin=kind==='move'?{x:r.left+r.width/2,y:r.top+r.height/2}:{x:e.clientX,y:e.clientY};
      try{element.setPointerCapture(id);}catch{input.end(id,true);id=null;return;}
      if(kind==='move')input.move(id,e.clientX-origin.x,e.clientY-origin.y,radius);
    };
    const move=(e:PointerEvent)=>{if(e.pointerId!==id||!input.owns(e.pointerId)||!active())return;e.preventDefault();if(kind==='move')input.move(e.pointerId,e.clientX-origin.x,e.clientY-origin.y,radius);else input.aim(e.pointerId,e.clientX-origin.x,e.clientY-origin.y,radius);};
    const finish=(e:PointerEvent,cancel:boolean)=>{if(e.pointerId!==id)return;input.end(e.pointerId,cancel);id=null;};
    const up=(e:PointerEvent)=>finish(e,false),cancel=(e:PointerEvent)=>finish(e,true);
    element.addEventListener('pointerdown',down);element.addEventListener('pointermove',move);element.addEventListener('pointerup',up);element.addEventListener('pointercancel',cancel);element.addEventListener('lostpointercapture',cancel);
    disposers.push(()=>{element.removeEventListener('pointerdown',down);element.removeEventListener('pointermove',move);element.removeEventListener('pointerup',up);element.removeEventListener('pointercancel',cancel);element.removeEventListener('lostpointercapture',cancel);if(id!==null&&element.hasPointerCapture(id))element.releasePointerCapture(id);id=null;});
  };
  wire(stick,'move');wire(cast,'cast');
  const target=(e:PointerEvent)=>{if((e.pointerType!=='touch'&&e.pointerType!=='pen')||!active())return;const a=snapshot().arena,canvas=host.querySelector('canvas');if(!a||!canvas)return;const p=canvasPoint(e.clientX,e.clientY,canvas.getBoundingClientRect());if(p){activate();if(input.selectAt(a,worldAim(p,a.player)))e.preventDefault();}};
  const resize=()=>{if(active())suspend();};
  host.addEventListener('pointerdown',target);window.addEventListener('resize',resize);window.addEventListener('orientationchange',resize);
  return ()=>{for(const dispose of disposers)dispose();host.removeEventListener('pointerdown',target);window.removeEventListener('resize',resize);window.removeEventListener('orientationchange',resize);input.reset();};
}
