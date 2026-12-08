import * as Phaser from 'phaser';
import { CombatFx, FX_TTL,LABEL_CAP,formatDamage } from './combat-fx.ts';
import { screenPoint, VIEW_WIDTH as W,VIEW_HEIGHT as H } from './battle-view.ts';
import type { Point } from '../core/adapter.ts';
type Frame=ReturnType<CombatFx['frame']>;
/** Fixed-size reusable text pool. No timers, physics, hit-stop or camera shake. */
export class FxRenderer {
  readonly #labels:Phaser.GameObjects.Text[];
  constructor(scene:Phaser.Scene){
    this.#labels=Array.from({length:LABEL_CAP},()=>scene.add.text(0,0,'',{fontFamily:'system-ui, sans-serif',fontSize:'14px',fontStyle:'bold',color:'#fff1cf',stroke:'#111820',strokeThickness:3}).setOrigin(.5).setVisible(false));
  }
  draw(g:Phaser.GameObjects.Graphics,f:Frame,camera:Point,reduced:boolean){
    const p=(v:Point)=>screenPoint(v,camera);
    for(const e of f.sparks){
      if(e.age>=12)continue;
      const q=p(e.at),alpha=1-e.age/12,c=e.critical?0xffd16e:e.via==='chain'?0x9edcff:e.via==='dot'?0x9fda92:0xf4e5cf;
      g.lineStyle(2,c,alpha*.85);g.strokeCircle(q.x,q.y,5+e.age*(e.defeated?2:1));
      if(e.age<4){g.fillStyle(c,alpha*.55);g.fillCircle(q.x,q.y,4);}
      if(e.from&&e.age<7){
        const a=p(e.from),dx=q.x-a.x,dy=q.y-a.y,len=Math.hypot(dx,dy)||1;
        g.lineStyle(2,0x9edcff,alpha);g.beginPath();g.moveTo(a.x,a.y);g.lineTo(a.x+dx*.33-dy/len*5,a.y+dy*.33+dx/len*5);g.lineTo(a.x+dx*.67+dy/len*5,a.y+dy*.67-dx/len*5);g.lineTo(q.x,q.y);g.strokePath();
      }
    }
    // Burst ring is a decorative signal, explicitly not the damage radius.
    for(const b of f.bursts){const q=p(b.at);g.lineStyle(2,0xf1bc7e,(1-b.age/12)*.7);g.strokeCircle(q.x,q.y,9+b.age*2);}
    if(f.hurt>0){g.lineStyle(6,0xc85e64,f.hurt*.65);g.strokeRect(3,3,W-6,H-6);}
    let visible=0;
    for(const e of f.labels){
      const q=p(e.at);if(q.x<12||q.x>W-12||q.y<12||q.y>H-12)continue;
      const label=this.#labels[visible++];if(!label)break;
      const text=(e.critical?'! ':'')+formatDamage(e.damage);
      label.setText(text).setColor(e.critical?'#ffd16e':e.via==='dot'?'#b6e3a7':'#fff1cf').setPosition(q.x+(e.id%3-1)*8,q.y-17-(reduced?0:e.age*.9)).setAlpha(reduced?1:Math.min(1,(FX_TTL-e.age)/8)).setVisible(true);
    }
    for(let i=visible;i<this.#labels.length;i++)this.#labels[i]?.setVisible(false);
    return visible;
  }
}
