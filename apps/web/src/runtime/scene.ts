import * as Phaser from 'phaser';
import { CoreAdapter, type TowerView } from '../core/adapter.ts';
import { FixedClock } from './clock.ts';
import { starterBuild } from './starter.ts';

export class Session {
  readonly adapter = new CoreAdapter(42);
  readonly clock = new FixedClock();
  paused = true;
  failed = false;
  constructor(readonly publish: (s: TowerView) => void, readonly error: (message: string) => void) {}
  start(): void {
    if (this.failed || this.adapter.snapshot().phase !== 'preparation') return;
    try { const s = this.adapter.startFloor(starterBuild()); this.clock.reset(); this.paused = false; this.publish(s); }
    catch (e) { this.fail(e); }
  }
  pause(): void { this.paused = true; this.clock.reset(); }
  resume(): void { if (!this.failed && !document.hidden && this.adapter.snapshot().phase==='fighting') { this.clock.reset(); this.paused=false; } }
  fail(e: unknown): void { this.failed=true;this.pause();this.error(e instanceof Error ? e.message : String(e)); }
}

export function mountGame(parent: HTMLElement, session: Session, ready: () => void): Phaser.Game {
  class PreviewScene extends Phaser.Scene {
    private graphics!: Phaser.GameObjects.Graphics;
    private last = 0;
    private lastPublished = 0;
    constructor() { super('preview'); }
    create() {
      this.graphics = this.add.graphics();
      this.last = performance.now();
      this.draw(session.adapter.snapshot());
      ready();
    }
    update() {
      const now=performance.now(), delta=now-this.last;
      this.last=now;
      if (document.hidden || delta>1000) { session.pause(); return; }
      if (session.paused || session.failed) return;
      try {
        session.clock.advance(delta,()=>{
          const result=session.adapter.step();
          return result.phase==='fighting';
        });
        const s=session.adapter.snapshot();
        this.draw(s);
        if (now-this.lastPublished>=100 || s.phase!=='fighting') { this.lastPublished=now;session.publish(s); }
        if (s.phase!=='fighting') session.pause();
      } catch (e) { session.fail(e); }
    }
    private draw(s: TowerView) {
      const g=this.graphics;g.clear();
      g.fillStyle(0x101923,1);g.fillRect(0,0,800,480);
      g.lineStyle(1,0x243746,0.6);
      for(let x=0;x<800;x+=40){g.beginPath();g.moveTo(x,0);g.lineTo(x,480);g.strokePath();}
      for(let y=0;y<480;y+=40){g.beginPath();g.moveTo(0,y);g.lineTo(800,y);g.strokePath();}
      const a=s.arena;if(!a)return;
      const x=(v:number)=>400+v-a.player.x, y=(v:number)=>240+v-a.player.y;
      for(const e of a.enemies){if(e.life<=0)continue;g.fillStyle(e.boss?0xeab977:0xd06c73,1);g.fillCircle(x(e.x),y(e.y),e.radius);}
      for(const shot of a.shots){g.fillStyle(0xb8edff,1);g.fillCircle(x(shot.x),y(shot.y),3);}
      for(const m of a.minions){g.fillStyle(0xc6b0ff,1);g.fillCircle(x(m.x),y(m.y),6);}
      g.fillStyle(0x78dfd4,1);g.fillCircle(400,240,8);
    }
  }
  return new Phaser.Game({type:Phaser.AUTO,parent,width:800,height:480,backgroundColor:'#101923',scene:PreviewScene,scale:{mode:Phaser.Scale.FIT,autoCenter:Phaser.Scale.CENTER_BOTH},audio:{noAudio:true}});
}
