import { CoreAdapter, type TowerView } from '../core/adapter.ts';
import { FixedClock } from './clock.ts';
import { starterBuild } from './starter.ts';
import { DesktopInput } from './desktop-input.ts';
import { TouchInput } from './touch-input.ts';
import { CombatFx } from './combat-fx.ts';
import { PerfDiagnostics } from './perf-diagnostics.ts';
import { transition,type TowerAction } from './tower-flow.ts';
import { defaultChoice,validatedChoice,type BuildChoice } from './practice-build.ts';

export class Session {
  readonly adapter = new CoreAdapter(42);
  readonly clock = new FixedClock();
  readonly input = new DesktopInput();
  readonly touch = new TouchInput();
  inputSource:'desktop'|'touch'='desktop';
  selectInput(source:'desktop'|'touch'){if(this.inputSource!==source){this.input.reset();this.touch.reset();this.inputSource=source;}}
  resetInput(){this.input.reset();this.touch.reset();}
  readonly fx = new CombatFx();
  readonly perf = new PerfDiagnostics();
  reducedEffects=false;
  snapshot = this.adapter.snapshot();
  build: ReturnType<typeof starterBuild>|null=null;
  choice:BuildChoice=defaultChoice();
  applyChoice(choice:BuildChoice):string|null{
    if(this.failed||this.snapshot.phase!=='preparation')return '只可在樓層準備階段套用';
    try{const candidate=validatedChoice(choice);this.build=candidate.build;this.choice=candidate.choice;this.snapshot=this.adapter.snapshot();this.publish(this.snapshot);return null;}catch(e){return e instanceof Error?e.message:String(e);}
  }
  paused = true;
  failed = false;
  casts=0; impacts=0;
  readonly publish: (s: TowerView) => void;
  readonly error: (message: string) => void;
  constructor(publish: (s: TowerView) => void,error: (message: string) => void) {this.publish=publish;this.error=error;}
  start(): void {
    if (this.failed || this.snapshot.phase !== 'preparation') return;
    try { const build=this.build??starterBuild(); this.snapshot=this.adapter.startFloor(build);this.build=build;this.casts=0;this.impacts=0;this.resetInput();this.clock.reset();this.paused=false;this.publish(this.snapshot); }
    catch (e) { this.fail(e); }
  }
  changeFloor(action:TowerAction):boolean{
    if(this.failed)return false;
    try{const next=transition(this.adapter,action);if(!next)return false;this.pause();this.snapshot=next;this.casts=0;this.impacts=0;this.publish(next);return true;}catch(e){this.fail(e);return false;}
  }
  step(now?:()=>number){
    const before=this.snapshot;
    const player=before.arena?.player;
    const skill=this.build?.skills[0];
    const intent=before.arena&&this.inputSource==='touch'?this.touch.sample(before.arena,skill?.id,skill?.definitionId==='summon-wisp'):player?this.input.sample(player,skill?.id):{};
    const started=now?.();
    const result=this.adapter.step(intent);
    if(now&&started!==undefined)this.perf.core(now()-started);
    if(result.combat.castId!==null)this.casts++;
    this.impacts+=result.combat.impacts.length;
    this.snapshot=this.adapter.snapshot();
    this.fx.record(before,result,this.snapshot);
    return result;
  }
  pause(): void { this.paused=true;this.clock.reset();this.resetInput(); }
  suspend():void{this.pause();this.publish(this.snapshot);}
  resume(visible:boolean): void { if (!this.failed && visible && this.snapshot.phase==='fighting') { this.clock.reset();this.resetInput();this.paused=false; } }
  fail(e: unknown): void { this.failed=true;this.pause();this.error(e instanceof Error ? e.message : String(e)); }
}

