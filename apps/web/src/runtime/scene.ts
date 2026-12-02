import * as Phaser from 'phaser';
import { CoreAdapter, type TowerView } from '../core/adapter.ts';
import { FixedClock } from './clock.ts';
import { starterBuild } from './starter.ts';
import { BattleProjection } from './battle-view.ts';
import { drawBattle } from './battle-render.ts';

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
    private readonly projection = new BattleProjection();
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
      if (document.hidden || delta>1000) { if(!session.paused){session.pause();session.publish(session.adapter.snapshot());} return; }
      if (session.paused || session.failed) return;
      try {
        const ticks=session.clock.advance(delta,()=>{
          const result=session.adapter.step();
          this.projection.record(result);
          return result.phase==='fighting';
        });
        if(ticks===0)return;
        const s=session.adapter.snapshot();
        this.draw(s);
        if (s.phase!=='fighting') session.pause();
        if (now-this.lastPublished>=100 || s.phase!=='fighting') { this.lastPublished=now;session.publish(s); }
      } catch (e) { session.fail(e); }
    }
    private draw(s: TowerView) {
      const f=this.projection.frame(s);
      drawBattle(this.graphics,f,s);
      parent.dataset.renderTick=String(s.arena?.tick??0);
      parent.dataset.renderEnemies=String(f.enemies.length);
      parent.dataset.renderWindups=String(f.enemies.filter(e=>e.windup).length);
      parent.dataset.renderTelegraphs=String(f.warnings.length);
      parent.dataset.renderSpawn=String(f.spawn?.positions.length??0);
    }
  }
  return new Phaser.Game({type:Phaser.AUTO,parent,width:800,height:480,backgroundColor:'#101923',scene:PreviewScene,scale:{mode:Phaser.Scale.FIT,autoCenter:Phaser.Scale.CENTER_BOTH},audio:{noAudio:true}});
}
