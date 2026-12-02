import { DesktopInput, canvasPoint, isControl } from './desktop-input.ts';
/** Events are scoped to focused game canvas/host, not the whole page. */
export function bindDesktop(host:HTMLElement,input:DesktopInput,active:()=>boolean,suspend:()=>void,activate:()=>void=()=>{}):()=>void {
  const point=(e:PointerEvent)=>{
    const canvas=host.querySelector('canvas');
    return canvas?canvasPoint(e.clientX,e.clientY,canvas.getBoundingClientRect()):null;
  };
  const down=(e:KeyboardEvent)=>{
    if(e.code==='Escape'&&active()){e.preventDefault();suspend();return;}
    if(!isControl(e.code)||!active()||e.ctrlKey||e.metaKey||e.altKey)return;
    e.preventDefault();if(!e.repeat)activate();input.keyDown(e.code,e.repeat);
  };
  const up=(e:KeyboardEvent)=>input.keyUp(e.code);
  const move=(e:PointerEvent)=>{if(e.pointerType==='mouse'&&active())input.aim(point(e));};
  const press=(e:PointerEvent)=>{if(e.pointerType!=='mouse'||e.button!==0||!active())return;const p=point(e);if(!p)return;e.preventDefault();activate();host.focus({preventScroll:true});input.press(p);};
  const release=(e:PointerEvent)=>{if(e.button===0&&e.pointerType==='mouse')input.release();};
  const leave=()=>input.aim(null);
  const clear=()=>input.reset();
  const blur=()=>{input.reset();if(active())suspend();};
  host.addEventListener('keydown',down);window.addEventListener('keyup',up);
  host.addEventListener('pointermove',move);host.addEventListener('pointerdown',press);window.addEventListener('pointerup',release);
  host.addEventListener('pointerleave',leave);host.addEventListener('blur',clear);window.addEventListener('pointercancel',clear);window.addEventListener('blur',blur);
  return ()=>{host.removeEventListener('keydown',down);window.removeEventListener('keyup',up);host.removeEventListener('pointermove',move);host.removeEventListener('pointerdown',press);window.removeEventListener('pointerup',release);host.removeEventListener('pointerleave',leave);host.removeEventListener('blur',clear);window.removeEventListener('pointercancel',clear);window.removeEventListener('blur',blur);input.reset();};
}
