import * as Phaser from 'phaser';
import type { TowerView } from '../core/adapter.ts';
import { BattleProjection,screenPoint } from './battle-view.ts';
import { drawBattle } from './battle-render.ts';
import { FxRenderer } from './fx-render.ts';

import { Session } from './session.ts';
export { Session } from './session.ts';

export function mountGame(parent: HTMLElement, session: Session, ready: () => void,stick:HTMLElement|null=null,cast:HTMLElement|null=null): Phaser.Game {
  class PreviewScene extends Phaser.Scene {
    private graphics!: Phaser.GameObjects.Graphics;
    private fxRenderer!:FxRenderer;
    private lastReduced=false;
    private drawn:TowerView|null=null;
    private last = 0;
    private lastPublished = 0;
    private lastTouch='';
    private feedback(){
      if(!stick||!cast)return;
      const active=!session.paused&&!session.failed&&session.snapshot.phase==='fighting'&&session.inputSource==='touch';
      const p=active?session.touch.movement:{x:0,y:0},held=active&&session.touch.casting;
      const x=Math.round(p.x*30),y=Math.round(p.y*30),key=[x,y,held].join(':');
      if(key===this.lastTouch)return;this.lastTouch=key;
      stick.style.setProperty('--stick-x',x+'px');stick.style.setProperty('--stick-y',y+'px');stick.dataset.offsetX=String(x);stick.dataset.offsetY=String(y);
      cast.dataset.held=String(held);
    }
    private readonly projection = new BattleProjection();
    constructor() { super('preview'); }
    create() {this.graphics=this.add.graphics();this.fxRenderer=new FxRenderer(this);this.lastReduced=session.reducedEffects;this.last=performance.now();this.draw(session.snapshot);this.feedback();ready();}
    update() {
      const now=performance.now(), delta=now-this.last;this.last=now;
      if(document.hidden||delta>1000){if(!session.paused)session.suspend();this.feedback();return;}
      this.feedback();
      if(session.paused||session.failed){if(this.lastReduced!==session.reducedEffects||this.drawn!==session.snapshot)this.draw(session.snapshot);return;}
      try {
        const measure=session.perf.enabled;
        if(measure)session.perf.frame(delta);
        const ticks=session.clock.advance(delta,()=>{
          const started=measure?performance.now():0;
          const result=session.step(measure?()=>performance.now():undefined);
          if(measure){session.perf.session(performance.now()-started);const a=session.snapshot.arena;if(a)session.perf.population(a.enemies.filter(e=>e.life>0).length,a.shots.length,session.snapshot.floor);}
          this.projection.record(result);return result.phase==='fighting';
        });
        if(ticks===0&&this.lastReduced===session.reducedEffects)return;
        const s=session.snapshot;this.draw(s);
        if(s.phase!=='fighting'){session.pause();this.feedback();}
        if(now-this.lastPublished>=100||s.phase!=='fighting'){this.lastPublished=now;session.publish(s);}
      }catch(e){session.fail(e);}
    }
    private draw(s:TowerView){
      this.drawn=s;
      const f=this.projection.frame(s);
      drawBattle(this.graphics,f,s);
      const fx=session.fx.frame(s,session.reducedEffects);
      this.lastReduced=session.reducedEffects;
      const labels=this.fxRenderer.draw(this.graphics,fx,f.camera,session.reducedEffects);
      parent.dataset.fxLabels=String(labels);parent.dataset.fxReceived=String(fx.received);parent.dataset.fxDropped=String(fx.dropped);parent.dataset.fxSparks=String(fx.sparks.length);parent.dataset.fxReduced=String(session.reducedEffects);parent.dataset.playerDamage=String(fx.playerDamage);
      const aim=session.inputSource==='touch'?session.touch.cursor():session.input.cursor();
      if(aim&&s.phase==='fighting'){const g=this.graphics;g.lineStyle(1,0xa7e9e4,.85);g.strokeCircle(aim.x,aim.y,8);}
      parent.dataset.renderTick=String(s.arena?.tick??0);
      parent.dataset.renderFloor=String(s.floor);parent.dataset.renderRun=String(s.runNumber);parent.dataset.renderPhase=s.phase;
      parent.dataset.renderEnemies=String(f.enemies.length);
      parent.dataset.renderMinions=String(f.minions.length);
      parent.dataset.renderWindups=String(f.enemies.filter(e=>e.windup).length);
      parent.dataset.renderTelegraphs=String(f.warnings.length);
      parent.dataset.renderSpawn=String(f.spawn?.positions.length??0);
      parent.dataset.playerX=String(f.player?.x??0);parent.dataset.playerY=String(f.player?.y??0);
      parent.dataset.inputSource=session.inputSource;
      parent.dataset.acceptedCasts=String(session.casts);parent.dataset.impacts=String(session.impacts);
      // Read-only projection for automated browser diagnostics, not input or state authority.
      const target=f.enemies.find(e=>{const q=screenPoint(e.enemy,f.camera);return q.x>20&&q.x<780&&q.y>20&&q.y<460;});
      if(target){const q=screenPoint(target.enemy,f.camera);parent.dataset.targetX=String(q.x);parent.dataset.targetY=String(q.y);}
      else{delete parent.dataset.targetX;delete parent.dataset.targetY;}
    }
  }
  return new Phaser.Game({type:Phaser.AUTO,parent,width:800,height:480,backgroundColor:'#101923',scene:PreviewScene,scale:{mode:Phaser.Scale.FIT,autoCenter:Phaser.Scale.CENTER_BOTH},audio:{noAudio:true}});
}
