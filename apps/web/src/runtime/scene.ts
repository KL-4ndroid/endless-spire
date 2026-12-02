import * as Phaser from 'phaser';
import { CoreAdapter, type TowerView } from '../core/adapter.ts';
import { FixedClock } from './clock.ts';
import { starterBuild } from './starter.ts';
import { BattleProjection,screenPoint } from './battle-view.ts';
import { drawBattle } from './battle-render.ts';
import { DesktopInput } from './desktop-input.ts';
import { CombatFx } from './combat-fx.ts';
import { FxRenderer } from './fx-render.ts';

export class Session {
  readonly adapter = new CoreAdapter(42);
  readonly clock = new FixedClock();
  readonly input = new DesktopInput();
  readonly fx = new CombatFx();
  reducedEffects=false;
  snapshot = this.adapter.snapshot();
  build: ReturnType<typeof starterBuild>|null=null;
  paused = true;
  failed = false;
  casts=0; impacts=0;
  constructor(readonly publish: (s: TowerView) => void, readonly error: (message: string) => void) {}
  start(): void {
    if (this.failed || this.snapshot.phase !== 'preparation') return;
    try { const build=starterBuild(); this.snapshot=this.adapter.startFloor(build);this.build=build;this.casts=0;this.impacts=0;this.input.reset();this.clock.reset();this.paused=false;this.publish(this.snapshot); }
    catch (e) { this.fail(e); }
  }
  step(){
    const before=this.snapshot;
    const player=before.arena?.player;
    const result=this.adapter.step(player?this.input.sample(player,this.build?.skills[0]?.id):{});
    if(result.combat.castId!==null)this.casts++;
    this.impacts+=result.combat.impacts.length;
    this.snapshot=this.adapter.snapshot();
    this.fx.record(before,result,this.snapshot);
    return result;
  }
  pause(): void { this.paused=true;this.clock.reset();this.input.reset(); }
  suspend():void{this.pause();this.publish(this.snapshot);}
  resume(): void { if (!this.failed && !document.hidden && this.snapshot.phase==='fighting') { this.clock.reset();this.input.reset();this.paused=false; } }
  fail(e: unknown): void { this.failed=true;this.pause();this.error(e instanceof Error ? e.message : String(e)); }
}

export function mountGame(parent: HTMLElement, session: Session, ready: () => void): Phaser.Game {
  class PreviewScene extends Phaser.Scene {
    private graphics!: Phaser.GameObjects.Graphics;
    private fxRenderer!:FxRenderer;
    private lastReduced=false;
    private last = 0;
    private lastPublished = 0;
    private readonly projection = new BattleProjection();
    constructor() { super('preview'); }
    create() {this.graphics=this.add.graphics();this.fxRenderer=new FxRenderer(this);this.lastReduced=session.reducedEffects;this.last=performance.now();this.draw(session.snapshot);ready();}
    update() {
      const now=performance.now(), delta=now-this.last;this.last=now;
      if(document.hidden||delta>1000){if(!session.paused)session.suspend();return;}
      if(session.paused||session.failed){if(this.lastReduced!==session.reducedEffects)this.draw(session.snapshot);return;}
      try {
        const ticks=session.clock.advance(delta,()=>{const result=session.step();this.projection.record(result);return result.phase==='fighting';});
        if(ticks===0&&this.lastReduced===session.reducedEffects)return;
        const s=session.snapshot;this.draw(s);
        if(s.phase!=='fighting')session.pause();
        if(now-this.lastPublished>=100||s.phase!=='fighting'){this.lastPublished=now;session.publish(s);}
      }catch(e){session.fail(e);}
    }
    private draw(s:TowerView){
      const f=this.projection.frame(s);
      drawBattle(this.graphics,f,s);
      const fx=session.fx.frame(s,session.reducedEffects);
      this.lastReduced=session.reducedEffects;
      const labels=this.fxRenderer.draw(this.graphics,fx,f.camera,session.reducedEffects);
      parent.dataset.fxLabels=String(labels);parent.dataset.fxReceived=String(fx.received);parent.dataset.fxDropped=String(fx.dropped);parent.dataset.fxSparks=String(fx.sparks.length);parent.dataset.fxReduced=String(session.reducedEffects);parent.dataset.playerDamage=String(fx.playerDamage);
      const aim=session.input.cursor();
      if(aim&&s.phase==='fighting'){const g=this.graphics;g.lineStyle(1,0xa7e9e4,.85);g.strokeCircle(aim.x,aim.y,8);}
      parent.dataset.renderTick=String(s.arena?.tick??0);
      parent.dataset.renderEnemies=String(f.enemies.length);
      parent.dataset.renderWindups=String(f.enemies.filter(e=>e.windup).length);
      parent.dataset.renderTelegraphs=String(f.warnings.length);
      parent.dataset.renderSpawn=String(f.spawn?.positions.length??0);
      parent.dataset.playerX=String(f.player?.x??0);parent.dataset.playerY=String(f.player?.y??0);
      parent.dataset.acceptedCasts=String(session.casts);parent.dataset.impacts=String(session.impacts);
      // Read-only projection for automated browser diagnostics, not input or state authority.
      const target=f.enemies.find(e=>{const q=screenPoint(e.enemy,f.camera);return q.x>20&&q.x<780&&q.y>20&&q.y<460;});
      if(target){const q=screenPoint(target.enemy,f.camera);parent.dataset.targetX=String(q.x);parent.dataset.targetY=String(q.y);}
      else{delete parent.dataset.targetX;delete parent.dataset.targetY;}
    }
  }
  return new Phaser.Game({type:Phaser.AUTO,parent,width:800,height:480,backgroundColor:'#101923',scene:PreviewScene,scale:{mode:Phaser.Scale.FIT,autoCenter:Phaser.Scale.CENTER_BOTH},audio:{noAudio:true}});
}
