import { SeededRng, TICKS_PER_SECOND, resolveStat } from './index.ts';
import { resolveHit, type Defense, type HitInput, type HitEvent } from './damage.ts';
import { requireBuildCapabilities, type CompiledBuild } from './build.ts';
import { StableIds, contextualizeEvents, type CombatEvent, TriggerScheduler, type TriggerRule, type TriggerIntent, type TriggerResult } from './events.ts';
import { canonical, parseCheckpoint, version, object, MAX_CHECKPOINT_TICK } from './checkpoint.ts';
import { canPayKeystoneCost } from './keystones.ts';
import { addAilment, dotDamage, isDot, validateAilment, type Ailment, type AilmentSpec, type AilmentKind } from './ailments.ts';

type Vec=Readonly<{x:number;y:number}>;
export type EnemyAttackPattern=Readonly<{kind:'ranged'|'dash';radius:number}>;
export type BossKit='guardian'|'abyss';
export type EliteKit='ward'|'raider';
type CombatKit=BossKit|EliteKit;
type BossMove=Readonly<{id:string;kind:'ranged'|'dash'|'pulse';radius:number;range:number;windup:number;cooldown:number;damageScale:number;all:boolean}>;
type AttackPlan=Vec&{moveId?:string};
export type EnemyTelegraph=Readonly<{kind:EnemyAttackPattern['kind']|'pulse';moveId?:string;allTargets?:boolean;from:Vec;to:Vec;radius:number;resolvesTick:number;targetId:string}>;
export type EnemyAI=Readonly<{attackPattern?:EnemyAttackPattern;bossKit?:BossKit;eliteKit?:EliteKit;moveSpeed:number;attackRange:number;damage:number;windupTicks:number;cooldownTicks:number}>;
export type ArenaEnemy=Readonly<Defense&Vec&{id:string;radius:number;ai?:EnemyAI;boss?:boolean}>;
export type ArenaWave=Readonly<{delayTicks:number;enemies:readonly ArenaEnemy[]}>;
export type SpawnSafety=Readonly<{minDistance:number;warningTicks:number}>;
export type SpawnWarning=Readonly<{waveIndex:number;resolvesTick:number;positions:readonly Readonly<Vec&{id:string}>[]}>;
export type ArenaWavePlan=Readonly<{maxAlive:number;waves:readonly ArenaWave[];spawnSafety?:SpawnSafety}>;
export type WaveProgress=Readonly<{phase:'fighting'|'cleared'|'defeated';total:number;spawned:number;defeated:number;alive:number;pending:number;nextWave:number;totalWaves:number;nextDueTick:number|null}>;
type WaveCursor={nextWave:number;dueTick:number};
type Enemy=Omit<ArenaEnemy,'life'|'shield'|'x'|'y'>&{life:number;shield:number;x:number;y:number};
type Skill=CompiledBuild['skills'][number];
type Shot={castId:number;skillId:string;x:number;y:number;dx:number;dy:number;remaining:number;pierces:number;chained:boolean};
type Cast={id:number;rootId:number;hitIds:string[];finaleUsed?:boolean};
type ArenaDot=Ailment&{castId:number};
type Minion={id:string;castId:number;x:number;y:number;life:number;endTick:number;ready:number};
export type SummonSpec=Readonly<{id:string;manaCost:number;cooldownTicks:number;count:number;durationTicks:number;life:number;moveSpeed:number;range:number;attackTicks:number;damage:number;deathBurst?:Readonly<{radius:number;damage:number}>}>;
type State={spawnWarning?:SpawnWarning|null;bossTurns?:Record<string,number>;attackPlans:Record<string,AttackPlan>;wave:WaveCursor|null;minions:Minion[];windupTargets:Record<string,string>;freezeReady:Record<string,number>;dots:Record<string,ArenaDot[]>;tick:number;mana:number;life:number;shield:number;player:Vec;enemyReady:Record<string,number>;windups:Record<string,number>;rng:number;nextCastId:number;nextEventId:number;ready:Record<string,number>;enemies:Enemy[];shots:Shot[];casts:Cast[]};
export type ArenaCommand=Readonly<{skillId:string;aim:Vec}>;
export type ArenaImpact=Readonly<{castId:number;skillId:string;targetId:string;via:'projectile'|'chain'|'area'|'dot'|'minion'|'minion-burst'|'minion-expiry'|'chain-finale';damage:number;critical:boolean;defeated:boolean}>;
export type EnemyAction=Readonly<{targetId?:string;telegraph?:EnemyTelegraph;enemyId:string;kind:'windup'|'hit'|'miss';damage:number;shieldLost:number;lifeLost:number}>;
export type AreaSkill=Readonly<{id:string;radius:number;maxTargets:number;hit:HitInput}>;
export type ArenaTriggers=Readonly<{summonExpiryBurst?:true;poisonSpread?:true;summon?:SummonSpec;rules:readonly TriggerRule[];skills:readonly AreaSkill[];ailments?:readonly Readonly<{skillId:string;specs:readonly AilmentSpec[]}>[]}>;
export type ArenaBurst=Readonly<{ruleId:string;rootCastId:string;skillId:string;center:Vec;targets:number}>;
export type ArenaSearchMode='grid'|'scan';
export const MAX_ARENA_CHECKPOINT_CHARS=16_000_000;
const CELL_SIZE=64;
const SPEED=12,RANGE=240,CHAIN_RANGE=70,MAX_SHOTS=256,MAX_ENEMIES=1024;
const cmp=(a:string,b:string)=>a<b?-1:a>b?1:0;
const copy=<T>(v:T):T=>JSON.parse(JSON.stringify(v)) as T;
function check(ok:unknown,msg:string):asserts ok{if(!ok)throw new RangeError('Arena: '+msg);}
function valid(n:number,min:number,max:number):boolean{return Number.isFinite(n)&&n>=min&&n<=max;}
function integer(n:number,min:number,max:number):boolean{return Number.isSafeInteger(n)&&valid(n,min,max);}
function point(p:Vec):boolean{return valid(p.x,-10000,10000)&&valid(p.y,-10000,10000);}
/** Earliest intersection along a unit-direction swept segment, including initial overlap. */
function entry(s:Shot,e:Enemy,distance:number):number|null{
  const x=e.x-s.x,y=e.y-s.y,p=x*s.dx+y*s.dy,c=x*x+y*y-e.radius*e.radius;
  if(c<=0)return 0;
  const delta=p*p-c;if(delta<0)return null;
  const t=p-Math.sqrt(delta);return t>=0&&t<=distance?t:null;
}
/** Broad phase over enemy circle bounds. Exact collision and chain tests still decide hits. */
class EnemyGrid {
  private readonly cells=new Map<string,Enemy[]>();
  constructor(enemies:readonly Enemy[]){
    for(const e of enemies){if(e.life===0)continue;
      for(let x=Math.floor((e.x-e.radius)/CELL_SIZE);x<=Math.floor((e.x+e.radius)/CELL_SIZE);x++)for(let y=Math.floor((e.y-e.radius)/CELL_SIZE);y<=Math.floor((e.y+e.radius)/CELL_SIZE);y++){
        const key=x+','+y;const cell=this.cells.get(key);if(cell)cell.push(e);else this.cells.set(key,[e]);
      }
    }
  }
  query(x1:number,y1:number,x2:number,y2:number):Enemy[]{
    const found=new Set<Enemy>();
    for(let x=Math.floor(x1/CELL_SIZE);x<=Math.floor(x2/CELL_SIZE);x++)for(let y=Math.floor(y1/CELL_SIZE);y<=Math.floor(y2/CELL_SIZE);y++)for(const e of this.cells.get(x+','+y)??[])found.add(e);
    return [...found];
  }
}
function segmentDistance(p:Vec,from:Vec,to:Vec):number{
  const dx=to.x-from.x,dy=to.y-from.y,length=dx*dx+dy*dy;
  const t=length===0?0:Math.max(0,Math.min(1,((p.x-from.x)*dx+(p.y-from.y)*dy)/length));
  return Math.hypot(p.x-from.x-dx*t,p.y-from.y-dy*t);
}
// Explicit rotation; half-life selects the next attack, never changes a pending warning.
const BOSS_MOVES={
  'guardian-mark':{id:'guardian-mark',kind:'ranged',radius:20,range:135,windup:30,cooldown:24,damageScale:1,all:true},
  'guardian-pulse':{id:'guardian-pulse',kind:'pulse',radius:48,range:48,windup:24,cooldown:30,damageScale:1.2,all:true},
  'guardian-wide':{id:'guardian-wide',kind:'ranged',radius:30,range:135,windup:30,cooldown:18,damageScale:1.25,all:true},
  'abyss-dash':{id:'abyss-dash',kind:'dash',radius:16,range:100,windup:24,cooldown:12,damageScale:1,all:true},
  'abyss-pulse':{id:'abyss-pulse',kind:'pulse',radius:40,range:40,windup:24,cooldown:24,damageScale:1.2,all:true},
  'abyss-frenzy':{id:'abyss-frenzy',kind:'dash',radius:20,range:115,windup:15,cooldown:6,damageScale:1.3,all:true},
  'abyss-eruption':{id:'abyss-eruption',kind:'pulse',radius:52,range:52,windup:24,cooldown:18,damageScale:1.4,all:true},
  'ward-mark':{id:'ward-mark',kind:'ranged',radius:14,range:110,windup:24,cooldown:24,damageScale:1,all:true},
  'ward-pulse':{id:'ward-pulse',kind:'pulse',radius:30,range:30,windup:24,cooldown:30,damageScale:1,all:true},
  'raider-dash':{id:'raider-dash',kind:'dash',radius:10,range:70,windup:24,cooldown:12,damageScale:1,all:true},
  'raider-pulse':{id:'raider-pulse',kind:'pulse',radius:34,range:34,windup:21,cooldown:24,damageScale:1.1,all:true}
} as const satisfies Record<string,BossMove>;
type BossMoveId=keyof typeof BOSS_MOVES;
function rotation(kit:CombatKit,low:boolean):readonly BossMoveId[]{if(kit==='ward')return ['ward-mark','ward-pulse'];if(kit==='raider')return ['raider-dash','raider-pulse'];return kit==='guardian'?(low?['guardian-wide','guardian-pulse']:['guardian-mark','guardian-pulse']):low?['abyss-frenzy','abyss-frenzy','abyss-eruption']:['abyss-dash','abyss-dash','abyss-pulse'];}
function moveFor(kit:CombatKit,low:boolean,turn:number):BossMove{const moves=rotation(kit,low);return BOSS_MOVES[moves[turn%moves.length]!];}
const kitFor=(a:EnemyAI|undefined)=>a?.bossKit??a?.eliteKit;
const clamp=(n:number)=>Math.max(-10000,Math.min(10000,n));
/** Spatial prototype with optional enemy pursuit and windup attacks. */
export class PackArena {
  private readonly skills:Map<string,Skill>;private readonly stats:CompiledBuild['stats'];private state:State;private readonly searchMode:ArenaSearchMode;private scheduler:TriggerScheduler|null=null;private readonly areas=new Map<string,AreaSkill>();private readonly dots=new Map<string,readonly AilmentSpec[]>();private readonly spreadIds=new Map<string,string>();private readonly spreadSkills=new Set<string>();private summon:SummonSpec|null=null;private summonLifeCost=0;private summonBurst=false;private summonExpiryBurst=false;private readonly wavePlan:ArenaWavePlan|null=null;private readonly waveTotal:number=0;private readonly contentKey:string;private readonly ruleIds=new Set<string>();private readonly bossLife=new Map<string,number>();
  constructor(build:CompiledBuild,origin:Vec,enemies:readonly ArenaEnemy[],seed:number,searchMode:ArenaSearchMode='grid',triggers?:ArenaTriggers,wavePlan?:ArenaWavePlan){
    if(build.arenaEffects){check(triggers===undefined,'compiled effects cannot be overridden');triggers=build.arenaEffects;}
    check(triggers?.poisonSpread===undefined||(triggers.poisonSpread===true&&build.arenaEffects?.poisonSpread===true&&build.required.includes('poison-spread')),'compiled poison spread contract');
    check(triggers?.summonExpiryBurst===undefined||(triggers.summonExpiryBurst===true&&build.arenaEffects?.summonExpiryBurst===true&&build.arenaEffects.summon?.deathBurst!==undefined&&build.required.includes('summon-expiry-burst')),'compiled summon expiry contract');
    check(searchMode==='grid'||searchMode==='scan','search mode');this.searchMode=searchMode;
    requireBuildCapabilities(build,['projectile','multi-projectile','pierce','chain','movement','life-cost',...(build.arenaEffects?(['poison-on-hit','on-kill-burst','on-crit-burst'] as const):[]),...(triggers?.summon?(['minion-stats','summon'] as const):[]),...(triggers?.summon?.deathBurst&&build.keystones.summonBurst?['summon-death' as const]:[]),...(triggers?.ailments?.some(a=>a.specs.some(s=>isDot(s.kind)))?['dot-damage' as const]:[]),...(triggers?.poisonSpread?['poison-spread' as const]:[]),...(triggers?.summonExpiryBurst?['summon-expiry-burst' as const]:[]),...(build.skills.some(s=>s.chainFinale===true)?['chain-finale' as const]:[])]);
    check(point(origin)&&enemies.length<=MAX_ENEMIES,'arena bounds');
    this.stats=copy(build.stats);this.skills=new Map();
    for(const k of ['maxLife','maxMana','maxShield','armor','lifeRegen','manaRegen','moveSpeed'] as const)check(valid(this.stats[k],k==='maxLife'?1:0,1e9),'resource stat');
    check(build.required.includes('chain-finale')===build.skills.some(s=>s.chainFinale===true),'compiled chain finale capability');
    for(const s of build.skills){check(s.chainFinale===undefined||(s.chainFinale===true&&s.chains>0&&!s.required.includes('summon')&&s.hit.tags?.includes('projectile')&&s.hit.tags.includes('lightning')&&valid(s.hit.base.lightning??-1,0,1e9)),'compiled chain finale contract');if(s.required.includes('summon')){check(build.arenaEffects?.summon?.id===s.id&&s.projectiles===0&&s.pierces===0&&s.chains===0,'compiled summon contract');continue;}check(/^[A-Za-z0-9_-]{1,80}$/.test(s.id)&&!this.skills.has(s.id)&&[1,3].includes(s.projectiles)&&integer(s.pierces,0,2)&&integer(s.chains,0,2)&&valid(s.manaCost,0,1e9)&&valid(s.lifeCost,0,1e9)&&integer(s.cooldownTicks,1,1000000),'skill contract');resolveHit(s.hit,{life:1,shield:0,armor:0},new SeededRng(0));this.skills.set(s.id,copy(s));}
    if(triggers){
      check(triggers.rules.length<=32&&triggers.skills.length<=32,'trigger catalog size');
      for(const a of triggers.skills){check(/^[A-Za-z0-9_-]{1,80}$/.test(a.id)&&!this.areas.has(a.id)&&!this.skills.has(a.id)&&valid(a.radius,1,240)&&integer(a.maxTargets,1,16),'area skill');const skill=copy(a);if(build.keystones.noCrit)Object.assign(skill.hit,{critChance:0});resolveHit(skill.hit,{life:1,shield:0,armor:0},new SeededRng(0));contextualizeEvents([],{tick:0,rootCastId:'1',sourceId:'player',targetId:'enemy:test',skillId:a.id,cause:'direct',rulePath:[],tags:skill.hit.tags??[]},new StableIds());this.areas.set(a.id,skill);}
      for(const rule of triggers.rules)check(rule.sourceId==='player'&&['kill','critical'].includes(rule.on)&&this.areas.has(rule.skillId),'area trigger rule');
      if(triggers.rules.length)this.scheduler=new TriggerScheduler(triggers.rules,{tickTriggers:64,tickEvents:16384});
      for(const rule of triggers.rules)this.ruleIds.add(rule.id);
      check((triggers.ailments?.length??0)<=64,'ailment catalog size');
      for(const entry of triggers.ailments??[]){
        const skill=this.skills.get(entry.skillId)??this.areas.get(entry.skillId);
        check(skill&&!this.dots.has(entry.skillId)&&entry.specs.length>=1&&entry.specs.length<=6&&new Set(entry.specs.map(a=>a.kind)).size===entry.specs.length,'ailment skill');
        const specs=entry.specs.map(a=>{validateAilment(a);const tags=[...new Set([...(skill.hit.tags??[]),'dot',a.kind])];const magnitude=isDot(a.kind)?resolveStat(a.magnitude,'dotDamage',build.modifiers,tags)*(build.keystones.dotFocus?1.5:1):a.magnitude;const spec={...a,magnitude,...(build.keystones.noCrit&&a.chance!==0?{chance:1}:{})};validateAilment(spec);return spec;});
        this.dots.set(entry.skillId,specs);
      }
    }
    if(triggers?.poisonSpread){
      // A derived skill ID is persistent provenance, not an arbitrary effect script.
      // Only direct player skill poison can seed one hop; area/derived poison never seeds it.
      let n=0;
      for(const skillId of [...this.skills.keys()].sort(cmp)){
        const poison=this.dots.get(skillId)?.find(spec=>spec.kind==='poison');if(!poison)continue;
        let id:string;do{id='rotbreath-spread-'+n++;}while(this.skills.has(id)||this.areas.has(id)||this.dots.has(id)||triggers.summon?.id===id);
        this.spreadIds.set(skillId,id);this.spreadSkills.add(id);this.dots.set(id,[{...poison}]);
      }
    }
    if(triggers?.summon){const a=triggers.summon;
      check(/^[A-Za-z0-9_-]{1,80}$/.test(a.id)&&!this.skills.has(a.id)&&!this.areas.has(a.id)&&valid(a.manaCost,0,1e9)&&integer(a.cooldownTicks,1,1000000)&&integer(a.count,1,16)&&integer(a.durationTicks,1,18000)&&valid(a.life,1,1e9)&&valid(a.moveSpeed,0,3000)&&valid(a.range,1,240)&&integer(a.attackTicks,1,1000000)&&valid(a.damage,0,1e9),'summon spec');
      if(a.deathBurst)check(valid(a.deathBurst.radius,1,240)&&valid(a.deathBurst.damage,0,1e9),'summon burst');
      const compiled=build.arenaEffects?.summon!==undefined;
      const tags=['minion'],speed=compiled?1:resolveStat(1,'minionAttackSpeed',build.modifiers,tags);
      const life=compiled?a.life:resolveStat(a.life,'minionLife',build.modifiers,tags),damage=compiled?a.damage:resolveStat(a.damage,'damage',build.modifiers,[...tags,'physical']);
      const attackTicks=Math.max(1,Math.ceil(a.attackTicks/speed));check(valid(life,1,1e9)&&valid(damage,0,1e9)&&integer(attackTicks,1,1000000),'summon stats');
      this.summon={...copy(a),life,damage,attackTicks,manaCost:build.keystones.lifeCost?0:a.manaCost};this.summonLifeCost=build.keystones.lifeCost?a.manaCost:0;this.summonBurst=build.keystones.summonBurst;this.summonExpiryBurst=triggers.summonExpiryBurst===true;
    }
    const ids=new Set<string>();
    const validateEnemy=(e:ArenaEnemy)=>{check(/^[A-Za-z0-9_-]{1,80}$/.test(e.id)&&!ids.has(e.id)&&point(e)&&valid(e.radius,.1,100)&&valid(e.life,1,1e9)&&valid(e.shield,0,1e9)&&valid(e.armor,0,1e9),'enemy definition');resolveHit({base:{}},e,new SeededRng(0));if(e.ai){const a=e.ai;check(valid(a.moveSpeed,0,3000)&&valid(a.attackRange,.1,1000)&&valid(a.damage,0,1e9)&&integer(a.windupTicks,1,10000)&&integer(a.cooldownTicks,1,1000000),'enemy AI');if(a.attackPattern){const p=a.attackPattern;check((p.kind==='ranged'||p.kind==='dash')&&valid(p.radius,1,64)&&a.attackRange<=240&&a.windupTicks>=3,'enemy attack pattern');}}check(e.boss===undefined||typeof e.boss==='boolean','boss flag');if(e.ai?.bossKit!==undefined){check(e.boss===true&&['guardian','abyss'].includes(e.ai.bossKit)&&e.ai.attackPattern===undefined&&e.ai.damage<=1e9/1.4,'boss kit');this.bossLife.set('enemy:'+e.id,e.life);}if(e.ai?.eliteKit!==undefined){check(!e.boss&&['ward','raider'].includes(e.ai.eliteKit)&&e.ai.bossKit===undefined&&e.ai.attackPattern===undefined&&e.ai.damage<=1e9/1.4,'elite kit');this.bossLife.set('enemy:'+e.id,e.life);}ids.add(e.id);};
    for(const e of enemies)validateEnemy(e);
    if(wavePlan){
      check(integer(wavePlan.maxAlive,1,MAX_ENEMIES)&&enemies.length<=wavePlan.maxAlive&&wavePlan.waves.length>=1&&wavePlan.waves.length<=MAX_ENEMIES,'wave plan');
      for(const wave of wavePlan.waves){check(integer(wave.delayTicks,0,1000000)&&wave.enemies.length>=1&&wave.enemies.length<=wavePlan.maxAlive&&ids.size+wave.enemies.length<=MAX_ENEMIES,'wave capacity or delay');for(const e of wave.enemies)validateEnemy(e);}
      if(wavePlan.spawnSafety)check(valid(wavePlan.spawnSafety.minDistance,8,120)&&integer(wavePlan.spawnSafety.warningTicks,3,60),'spawn safety');
      this.wavePlan=copy(wavePlan);this.waveTotal=ids.size;
    }
    this.contentKey=canonical({build,origin,enemies:[...enemies].sort((a,b)=>cmp(a.id,b.id)),seed,triggers:triggers??null,wavePlan:this.wavePlan});
    this.state={...(this.wavePlan?.spawnSafety?{spawnWarning:null}:{}),...(this.bossLife.size?{bossTurns:{}}:{}),attackPlans:{},wave:this.wavePlan?{nextWave:0,dueTick:this.wavePlan.waves[0]!.delayTicks}:null,minions:[],windupTargets:{},freezeReady:{},dots:{},tick:0,mana:this.stats.maxMana,life:this.stats.maxLife,shield:this.stats.maxShield,player:{...origin},enemyReady:{},windups:{},rng:new SeededRng(seed).snapshot(),nextCastId:1,nextEventId:1,ready:{},enemies:copy([...enemies]).sort((a,b)=>cmp(a.id,b.id)),shots:[],casts:[]};
  }
  private progress(s:State):WaveProgress|null{
    if(!s.wave||!this.wavePlan)return null;
    const alive=s.enemies.reduce((n,e)=>n+Number(e.life>0),0),pending=this.waveTotal-s.enemies.length;
    return {phase:s.life===0?'defeated':pending===0&&alive===0?'cleared':'fighting',total:this.waveTotal,spawned:s.enemies.length,defeated:s.enemies.length-alive,alive,pending,nextWave:s.wave.nextWave,totalWaves:this.wavePlan.waves.length,nextDueTick:pending?s.wave.dueTick:null};
  }
  snapshot(){return {...copy(this.state),scheduler:this.scheduler?.snapshot()??null,waveProgress:this.progress(this.state)};}
  /** Save a completed tick; matching trusted definitions are required on restore. */
  exportCheckpoint(contentVersion:string):string{
    version(contentVersion);
    const text=canonical({schemaVersion:this.wavePlan?.spawnSafety?4:this.bossLife.size?3:2,kind:'pack-arena',contentVersion,contentKey:this.contentKey,state:this.state,scheduler:this.scheduler?.snapshot()??null});
    check(text.length<=MAX_ARENA_CHECKPOINT_CHARS,'checkpoint size');return text;
  }
  static restoreCheckpoint(text:string,contentVersion:string,build:CompiledBuild,origin:Vec,enemies:readonly ArenaEnemy[],seed:number,searchMode:ArenaSearchMode='grid',triggers?:ArenaTriggers,wavePlan?:ArenaWavePlan):PackArena{
    version(contentVersion);const raw=parseCheckpoint(text,MAX_ARENA_CHECKPOINT_CHARS);
    check((raw.schemaVersion===1||raw.schemaVersion===2||raw.schemaVersion===3||raw.schemaVersion===4)&&raw.kind==='pack-arena'&&raw.contentVersion===contentVersion,'checkpoint version');
    const w=new PackArena(build,origin,enemies,seed,searchMode,triggers,wavePlan);
    check(raw.contentKey===w.contentKey,'checkpoint content mismatch');check((raw.schemaVersion===4)===!!w.wavePlan?.spawnSafety&&(raw.schemaVersion===4||(raw.schemaVersion===3)===(w.bossLife.size>0)),'checkpoint boss/spawn schema');
    if(raw.schemaVersion===1){check(object(raw.state)&&!('attackPlans' in raw.state)&&![...enemies,...(wavePlan?.waves.flatMap(v=>v.enemies)??[])].some(e=>e.ai?.attackPattern),'checkpoint legacy attack pattern');raw.state={...raw.state,attackPlans:{}};}
    check(object(raw.state)&&canonical(Object.keys(raw.state).sort())===canonical(Object.keys(w.state).sort()),'checkpoint state shape');
    const s=raw.state as unknown as State;
    const eq=(a:unknown,b:unknown)=>canonical(a)===canonical(b);
    const id=(n:number)=>integer(n,1,s.nextEventId-1);
    const allocated=new Set<number>();const claim=(n:number)=>{check(id(n)&&!allocated.has(n),'checkpoint allocated ID');allocated.add(n);};
    const castId=(n:number)=>integer(n,1,s.nextCastId-1);
    check(integer(s.tick,0,MAX_CHECKPOINT_TICK)&&integer(s.rng,0,0xffffffff)&&integer(s.nextCastId,1,s.tick+1)&&integer(s.nextEventId,1,Number.MAX_SAFE_INTEGER-10000),'checkpoint counters');
    check(valid(s.life,0,w.stats.maxLife)&&valid(s.mana,0,w.stats.maxMana)&&valid(s.shield,0,w.stats.maxShield)&&object(s.player)&&point(s.player),'checkpoint resources');
    let definitions=[...w.state.enemies];
    if(w.wavePlan){const c=s.wave;check(object(c)&&integer(c.nextWave,0,Math.min(s.tick,w.wavePlan.waves.length))&&integer(c.dueTick,0,s.tick+1000000),'checkpoint wave cursor');
      const delay=w.wavePlan.waves[c.nextWave]?.delayTicks??0;
      check(c.nextWave===0?c.dueTick===delay:c.dueTick<=s.tick+delay,'checkpoint wave timing');
      if(w.wavePlan.spawnSafety&&s.spawnWarning!==null){const warning=s.spawnWarning,policy=w.wavePlan.spawnSafety,batch=w.wavePlan.waves[c.nextWave];
        check(object(warning)&&batch&&s.life>0&&warning.waveIndex===c.nextWave&&integer(warning.resolvesTick,s.tick+1,s.tick+policy.warningTicks)&&Array.isArray(warning.positions)&&warning.positions.length===batch.enemies.length,'checkpoint spawn warning');
        const sorted=[...batch.enemies].sort((a,b)=>cmp(a.id,b.id));for(let i=0;i<sorted.length;i++){const p=warning.positions[i]!;check(object(p)&&eq(Object.keys(p).sort(),['id','x','y'])&&p.id===sorted[i]!.id&&typeof p.x==='number'&&typeof p.y==='number'&&point({x:p.x,y:p.y}),'checkpoint spawn position');}
      }
      definitions.push(...w.wavePlan.waves.slice(0,c.nextWave).flatMap(v=>v.enemies));
    }else check(s.wave===null,'checkpoint unexpected wave');
    definitions.sort((a,b)=>cmp(a.id,b.id));
    check(Array.isArray(s.enemies)&&s.enemies.length===definitions.length,'checkpoint enemy count');
    for(let i=0;i<definitions.length;i++){const e=s.enemies[i]!,d=definitions[i]!;
      check(object(e)&&e.id===d.id&&valid(e.life,0,d.life)&&valid(e.shield,0,d.shield)&&point(e),'checkpoint enemy state');
      check(eq({...e,x:d.x,y:d.y,life:d.life,shield:d.shield},d),'checkpoint enemy definition');
    }
    const enemyMap=new Map(s.enemies.map(e=>['enemy:'+e.id,e]));
    if(w.wavePlan)check(s.enemies.filter(e=>e.life>0).length<=w.wavePlan.maxAlive,'checkpoint enemy capacity');
    const skillCooldown=new Map([...w.skills].map(([k,v])=>['skill:'+k,v.cooldownTicks]));if(w.summon)skillCooldown.set('skill:'+w.summon.id,w.summon.cooldownTicks);
    check(object(s.ready),'checkpoint skill cooldowns');for(const [key,until] of Object.entries(s.ready)){const cd=skillCooldown.get(key);check(cd!==undefined&&integer(until,s.tick+1,s.tick+cd),'checkpoint skill cooldown');}
    for(const [field,max] of [[s.enemyReady,2000000],[s.windups,10000],[s.freezeReady,31]] as const){check(object(field),'checkpoint enemy timers');for(const [key,until] of Object.entries(field)){const e=enemyMap.get(key);check(e&&integer(until,1,s.tick+max)&&(field===s.freezeReady?e.life>0&&until>s.tick:!!e.ai),'checkpoint enemy timer');}}
    check(object(s.windupTargets)&&eq(Object.keys(s.windupTargets).sort(),Object.keys(s.windups).sort()),'checkpoint target locks');
    if(w.bossLife.size){check(object(s.bossTurns),'checkpoint boss turns');for(const [key,n] of Object.entries(s.bossTurns)){check(enemyMap.get(key)?.life&&w.bossLife.has(key)&&integer(n,1,s.tick),'checkpoint boss turn');}}
    check(object(s.attackPlans)&&eq(Object.keys(s.attackPlans).sort(),Object.keys(s.windups).filter(k=>{const a=enemyMap.get(k)?.ai;return a?.attackPattern||kitFor(a);}).sort()),'checkpoint attack plans');
    for(const [key,p] of Object.entries(s.attackPlans)){const e=enemyMap.get(key)!,a=e.ai!;let range=a.attackRange;
      check(e.life>0&&object(p)&&point(p)&&s.windups[key]!>s.tick,'checkpoint attack aim');
      if(kitFor(a)){const turn=s.bossTurns?.[key];check(turn&&eq(Object.keys(p).sort(),['moveId','x','y']),'checkpoint boss plan');const full=moveFor(kitFor(a)!,false,turn-1),low=moveFor(kitFor(a)!,true,turn-1);const move=p.moveId===full.id?full:p.moveId===low.id&&e.life<=w.bossLife.get(key)!/2?low:undefined;check(move&&s.windups[key]!<=s.tick+move.windup,'checkpoint boss move');range=move.range;if(move.kind==='pulse')check(p.x===e.x&&p.y===e.y,'checkpoint pulse center');}
      else check(eq(Object.keys(p).sort(),['x','y']),'checkpoint attack aim');check(Math.hypot(p.x-e.x,p.y-e.y)<=range+1e-9,'checkpoint attack aim');}
    const minionId=(v:unknown):number=>typeof v==='string'&&/^minion:[1-9][0-9]*$/.test(v)?Number(v.slice(7)):0;
    for(const v of Object.values(s.windupTargets))check(v==='player'||(w.summon&&id(minionId(v))),'checkpoint lock target');
    check(Array.isArray(s.minions)&&s.minions.length<=16&&(!s.minions.length||w.summon),'checkpoint minions');
    let previousMinion=0;for(const m of s.minions){const a=w.summon!;check(object(m)&&castId(m.castId)&&point(m)&&valid(m.life,Number.MIN_VALUE,a.life)&&integer(m.endTick,s.tick,s.tick+a.durationTicks)&&integer(m.ready,1,s.tick+Math.max(1,a.attackTicks)),'checkpoint minion');const n=minionId(m.id);check(n>previousMinion,'checkpoint minion order');claim(n);previousMinion=n;}
    check(Array.isArray(s.casts)&&Array.isArray(s.shots)&&s.casts.length<=MAX_SHOTS&&s.shots.length<=MAX_SHOTS,'checkpoint projectiles');
    const castMap=new Map<number,Cast>();let previousCast=0,previousRoot=0;
    for(const c of s.casts){check(object(c)&&castId(c.id)&&c.id>previousCast&&c.rootId>previousRoot&&Array.isArray(c.hitIds)&&c.hitIds.length<=MAX_ENEMIES&&new Set(c.hitIds).size===c.hitIds.length&&c.hitIds.every(v=>enemyMap.has('enemy:'+v)),'checkpoint cast');claim(c.rootId);castMap.set(c.id,c);previousCast=c.id;previousRoot=c.rootId;}
    const shotCounts=new Map<number,{skill:string;count:number}>();
    for(const p of s.shots){check(object(p)&&castMap.has(p.castId),'checkpoint shot cast');const skill=w.skills.get(p.skillId);check(skill&&valid(p.x,-10240.000001,10240.000001)&&valid(p.y,-10240.000001,10240.000001)&&valid(p.dx,-1,1)&&valid(p.dy,-1,1)&&Math.abs(Math.hypot(p.dx,p.dy)-1)<1e-9&&integer(p.remaining,SPEED,RANGE-SPEED)&&p.remaining%SPEED===0&&integer(p.pierces,0,skill.pierces)&&typeof p.chained==='boolean','checkpoint shot');const group=shotCounts.get(p.castId)??{skill:p.skillId,count:0};check(group.skill===p.skillId&&++group.count<=skill.projectiles,'checkpoint shot count');shotCounts.set(p.castId,group);}
    check(shotCounts.size===castMap.size,'checkpoint orphan cast');
    for(const c of s.casts){
      const enabled=w.skills.get(shotCounts.get(c.id)!.skill)!.chainFinale===true;
      check(enabled?(typeof c.finaleUsed==='boolean'&&(!c.finaleUsed||c.hitIds.length>=2)):!Object.hasOwn(c,'finaleUsed'),'checkpoint chain finale');
    }
    check(object(s.dots),'checkpoint ailments');for(const [key,active] of Object.entries(s.dots)){const e=enemyMap.get(key);check(e&&e.life>0&&Array.isArray(active)&&active.length>=1&&active.length<=25,'checkpoint ailment target');const counts=new Map<AilmentKind,number>();
      for(const a of active){check(object(a)&&a.sourceId==='player'&&a.targetId===key&&castId(a.castId)&&integer(a.startTick,1,s.tick)&&integer(a.endTick,s.tick+1,s.tick+18000)&&Array.isArray(a.rulePath)&&a.rulePath.length<=4&&new Set(a.rulePath).size===a.rulePath.length&&a.rulePath.every(v=>w.ruleIds.has(v)),'checkpoint ailment');claim(a.id);
        check(!w.spreadSkills.has(a.skillId)||(a.kind==='poison'&&a.rulePath.length===0),'checkpoint poison spread ancestry');
        const specs=w.dots.get(a.skillId);check(specs?.some(spec=>{const kind=spec.kind==='freeze'&&e.boss?'chill':spec.kind;return kind===a.kind&&spec.magnitude===a.magnitude&&a.endTick-a.startTick===(kind==='freeze'?Math.min(15,spec.durationTicks):spec.durationTicks); }),'checkpoint ailment spec');
        const count=(counts.get(a.kind)??0)+1;check(count<=(a.kind==='poison'?20:1),'checkpoint ailment stack');counts.set(a.kind,count);if(a.kind==='freeze')check(s.freezeReady[key]===a.endTick+16,'checkpoint freeze recovery');
      }
    }
    const phase=w.progress(s)?.phase;if(s.life===0||phase==='cleared')check(!s.shots.length&&!s.casts.length&&!s.minions.length&&!Object.keys(s.dots).length&&!Object.keys(s.freezeReady).length&&!Object.keys(s.windups).length&&!Object.keys(s.attackPlans).length&&!Object.keys(s.bossTurns??{}).length&&!s.spawnWarning&&!Object.keys(s.enemyReady).length,'checkpoint terminal state');
    if(s.tick===0)check(eq(s,w.state),'checkpoint initial state');
    if(w.scheduler){w.scheduler.restoreBoundary(raw.scheduler,s.tick,s.nextEventId,s.casts.map(c=>c.rootId));for(const n of w.scheduler.snapshot().seen)check(!allocated.has(n),'checkpoint event ID collision');}else check(raw.scheduler===null,'checkpoint unexpected scheduler');
    w.state=copy(s);return w;
  }
  step(command?:ArenaCommand,movement?:Vec):{tick:number;castId:number|null;rejected:string|null;impacts:ArenaImpact[];enemyActions:EnemyAction[];events:CombatEvent[];bursts:ArenaBurst[];suppressed:TriggerResult['suppressed'];playerDefeated:boolean;remainingEnemies:number;spawnedEnemyIds:string[];spawnWarning:SpawnWarning|null;waveProgress:WaveProgress|null}{
    const bursts:ArenaBurst[]=[],suppressed={'chain-policy':0,cycle:0,depth:0,cooldown:0,'root-budget':0,'tick-budget':0};
    if(movement)check(valid(movement.x,-1,1)&&valid(movement.y,-1,1),'movement input');
    const previous=this.progress(this.state),spawnedEnemyIds:string[]=[];
    if(this.state.life===0||previous?.phase==='cleared')return {tick:this.state.tick,castId:null,rejected:command?(this.state.life===0?'player defeated':'encounter cleared'):null,impacts:[],enemyActions:[],events:[],bursts,suppressed,playerDefeated:this.state.life===0,remainingEnemies:this.state.enemies.filter(e=>e.life>0).length,spawnedEnemyIds,spawnWarning:null,waveProgress:previous};
    const s=copy(this.state);check(s.tick<1e9,'tick limit');s.tick++;
    const scheduler=this.scheduler?.fork();scheduler?.beginTick(s.tick);
    const rng=new SeededRng(s.rng),ids=new StableIds(s.nextEventId),impacts:ArenaImpact[]=[],enemyActions:EnemyAction[]=[],events:CombatEvent[]=[];let castId:number|null=null,rejected:string|null=null;
    s.mana=Math.min(this.stats.maxMana,s.mana+this.stats.manaRegen/TICKS_PER_SECOND);
    s.life=Math.min(this.stats.maxLife,s.life+this.stats.lifeRegen/TICKS_PER_SECOND);
    for(const key of Object.keys(s.ready))if(s.ready[key]!<=s.tick)delete s.ready[key];
    if(movement){const scale=this.stats.moveSpeed/TICKS_PER_SECOND/Math.max(1,Math.hypot(movement.x,movement.y));s.player={x:clamp(s.player.x+movement.x*scale),y:clamp(s.player.y+movement.y*scale)};}
    // A safe wave is warned at fixed coordinates. If approached before admission, rewarn at safe coordinates.
    const protectedSpawn=new Set<string>();
    if(s.wave&&this.wavePlan){const wave=this.wavePlan.waves[s.wave.nextWave],policy=this.wavePlan.spawnSafety;
      if(wave){const alive=s.enemies.reduce((n,e)=>n+Number(e.life>0),0);
        if((alive===0||s.tick>=s.wave.dueTick)&&alive+wave.enemies.length<=this.wavePlan.maxAlive){
          const sorted=copy([...wave.enemies]).sort((a,b)=>cmp(a.id,b.id));let admit=true;
          if(policy){const safe=(p:Vec,e:ArenaEnemy)=>Math.hypot(p.x-s.player.x,p.y-s.player.y)>=policy.minDistance+e.radius;
            const warning=s.spawnWarning;
            if(!warning||(s.tick>=warning.resolvesTick&&!warning.positions.every((p,i)=>safe(p,sorted[i]!)))){
              const positions=sorted.map((e,i)=>{if(safe(e,e))return {id:e.id,x:e.x,y:e.y};const d=policy.minDistance+e.radius+16;return {id:e.id,x:s.player.x+(s.player.x>0?-d:d),y:clamp(s.player.y+(i%7-3)*8)};});
              s.spawnWarning={waveIndex:s.wave.nextWave,resolvesTick:s.tick+policy.warningTicks,positions};admit=false;
            }else if(s.tick<warning.resolvesTick)admit=false;
            else{for(let i=0;i<sorted.length;i++){const e=sorted[i]!,p=warning.positions[i]!;const spawned={...e,x:p.x,y:p.y};sorted[i]=spawned;protectedSpawn.add(e.id);}s.spawnWarning=null;}
          }
          if(admit){spawnedEnemyIds.push(...sorted.map(e=>e.id));s.enemies.push(...sorted);s.enemies.sort((a,b)=>cmp(a.id,b.id));s.wave.nextWave++;s.wave.dueTick=s.tick+(this.wavePlan.waves[s.wave.nextWave]?.delayTicks??0);}
        }
      }
    }
    const status=(key:string,kind:AilmentKind)=>s.dots[key]?.find(a=>a.kind===kind&&a.endTick>=s.tick)?.magnitude??0;
    const defense=(e:Enemy):Defense=>{const shock=status('enemy:'+e.id,'shock');return shock?{...e,damageTakenMultiplier:(e.damageTakenMultiplier??1)*(1+shock)}:e;};
    // Capture only living natural expirations, at the existing removal boundary.
    // They cannot act or be targeted during this tick; death/terminal cleanup is not expiry.
    const expired=this.summonExpiryBurst?s.minions.filter(m=>m.endTick<s.tick&&m.life>0):[];
    s.minions=s.minions.filter(m=>m.endTick>=s.tick&&m.life>0);
    const targetFor=(e:Enemy)=>{let best:Vec=s.player,id='player',distance=(e.x-best.x)**2+(e.y-best.y)**2;for(const m of s.minions){if(m.life<=0)continue;const d=(e.x-m.x)**2+(e.y-m.y)**2;if(d<distance){best=m;id=m.id;distance=d;}}return {position:best,id};};
    const nextBossMove=(e:Enemy)=>kitFor(e.ai)?moveFor(kitFor(e.ai)!,e.life<=this.bossLife.get('enemy:'+e.id)!/2,s.bossTurns?.['enemy:'+e.id]??0):undefined;
    // Enemy positions are advanced before the projectile sweep; windup locks movement.
    for(const e of s.enemies){const a=e.ai,key='enemy:'+e.id;if(!a||e.life===0||protectedSpawn.has(e.id)||s.windups[key]!==undefined||status(key,'freeze'))continue;
      const target=targetFor(e).position,dx=target.x-e.x,dy=target.y-e.y,d=Math.hypot(dx,dy);
      const range=nextBossMove(e)?.range??a.attackRange;if(d>range){const step=Math.min(d-range,a.moveSpeed/TICKS_PER_SECOND*(1-status(key,'chill')));e.x+=dx/d*step;e.y+=dy/d*step;}
    }
    if(command&&this.summon?.id===command.skillId){const a=this.summon,key='skill:'+a.id;
      if(!point(command.aim))rejected='invalid aim';else if(s.ready[key]!==undefined)rejected='cooldown';else if(s.minions.length+a.count>16)rejected='summon capacity';else if(s.mana<a.manaCost)rejected='mana';else if(!canPayKeystoneCost(s.life,s.mana,{manaCost:a.manaCost,lifeCost:this.summonLifeCost}))rejected='life';else {
        castId=s.nextCastId++;s.mana-=a.manaCost;s.life-=this.summonLifeCost;s.ready[key]=s.tick+a.cooldownTicks;
        for(let i=0;i<a.count;i++)s.minions.push({id:'minion:'+ids.allocate(),castId,x:s.player.x,y:s.player.y,life:a.life,endTick:s.tick+a.durationTicks,ready:s.tick+1});
      }
    }else if(command){
      const skill=this.skills.get(command.skillId);
      const x=command.aim.x-s.player.x,y=command.aim.y-s.player.y,length=Math.hypot(x,y);
      const key='skill:'+command.skillId;
      if(!skill)rejected='unknown skill';else if(!point(command.aim)||!Number.isFinite(length)||length===0)rejected='invalid aim';else if(s.ready[key]!==undefined)rejected='cooldown';else if(s.mana<skill.manaCost)rejected='mana';else if(!canPayKeystoneCost(s.life,s.mana,skill))rejected='life';else if(s.shots.length+skill.projectiles>MAX_SHOTS)rejected='projectile capacity';else {
        castId=s.nextCastId++;const rootId=ids.allocate();scheduler?.openRoot(rootId);s.casts.push({id:castId,rootId,hitIds:[],...(skill.chainFinale?{finaleUsed:false}:{})});s.mana-=skill.manaCost;s.life-=skill.lifeCost;s.ready[key]=s.tick+skill.cooldownTicks;
        const angle=Math.atan2(y,x);for(const offset of skill.projectiles===3?[0,-Math.PI/9,Math.PI/9]:[0])s.shots.push({castId,skillId:skill.id,x:s.player.x,y:s.player.y,dx:Math.cos(angle+offset),dy:Math.sin(angle+offset),remaining:RANGE,pierces:skill.pierces,chained:false});
      }
    }
    const applyAilments=(skillId:string,castId:number,e:Enemy,rulePath:readonly string[])=>{
      if(e.life===0)return;
      const specs=this.dots.get(skillId);if(!specs)return;
      const key='enemy:'+e.id;
      for(const spec of specs){if(!rng.chance(spec.chance??1))continue;
        const kind=spec.kind==='freeze'&&e.boss?'chill':spec.kind;
        if(kind==='freeze'&&(s.freezeReady[key]??0)>s.tick)continue;
        const active=s.dots[key]??(s.dots[key]=[]);
        const duration=kind==='freeze'?Math.min(15,spec.durationTicks):spec.durationTicks;
        const dot:ArenaDot={id:ids.allocate(),castId,sourceId:'player',targetId:key,skillId,kind,magnitude:spec.magnitude,startTick:s.tick,endTick:s.tick+duration,rulePath:[...rulePath]};
        if(addAilment(active,dot)&&kind==='freeze'){s.freezeReady[key]=dot.endTick+16;delete s.windups[key];delete s.windupTargets[key];delete s.attackPlans[key];}}
    };
    const apply=(shot:Shot,cast:Cast,e:Enemy,via:ArenaImpact['via'])=>{
      cast.hitIds.push(e.id);const skill=this.skills.get(shot.skillId)!;const hit=resolveHit(skill.hit,defense(e),rng);e.life=hit.nextLife;e.shield=hit.nextShield;
      events.push(...contextualizeEvents(hit.events,{tick:s.tick,rootCastId:String(cast.rootId),sourceId:'player',targetId:'enemy:'+e.id,skillId:shot.skillId,cause:'direct',rulePath:[],tags:skill.hit.tags??[]},ids));
      impacts.push({castId:cast.id,skillId:shot.skillId,targetId:e.id,via,damage:hit.lifeLost+hit.shieldLost,critical:hit.crit,defeated:e.life===0});applyAilments(shot.skillId,cast.id,e,[]);
    };
    const survivors:Shot[]=[];
    let grid=this.searchMode==='grid'&&(s.shots.length||Object.keys(s.dots).length||s.minions.length||expired.length)?new EnemyGrid(s.enemies):null;
    const candidates=(x1:number,y1:number,x2:number,y2:number)=>grid?grid.query(x1,y1,x2,y2):s.enemies;
    const casts=new Map(s.casts.map(c=>[c.id,c]));
    const hitSets=new Map(s.casts.map(c=>[c.id,new Set(c.hitIds)]));
    const enemies=new Map(s.enemies.map(e=>['enemy:'+e.id,e]));
    const runTriggers=(batch:readonly CombatEvent[],roots:ReadonlyMap<string,number>)=>{
      if(!scheduler||!batch.length)return;
      const queue:TriggerIntent[]=[];
      const schedule=(batch:readonly CombatEvent[])=>{const result=scheduler.process(batch);queue.push(...result.intents);for(const key of Object.keys(suppressed) as (keyof typeof suppressed)[])suppressed[key]+=result.suppressed[key];};
      schedule(batch);
      for(let i=0;i<queue.length;i++){
        const intent=queue[i]!,context=intent.context,area=this.areas.get(context.skillId)!,center=enemies.get(context.targetId)!,originCastId=roots.get(context.rootCastId)!;
        const start=events.length;
        const targets=candidates(center.x-area.radius,center.y-area.radius,center.x+area.radius,center.y+area.radius).filter(e=>e.life>0).map(e=>({e,d:(e.x-center.x)**2+(e.y-center.y)**2})).filter(v=>v.d<=area.radius**2).sort((a,b)=>a.d-b.d||cmp(a.e.id,b.e.id)).slice(0,area.maxTargets);
        for(const {e} of targets){const hit=resolveHit(area.hit,defense(e),rng);e.life=hit.nextLife;e.shield=hit.nextShield;events.push(...contextualizeEvents(hit.events,{...context,targetId:'enemy:'+e.id,tags:area.hit.tags??[]},ids));impacts.push({castId:originCastId,skillId:area.id,targetId:e.id,via:'area',damage:hit.lifeLost+hit.shieldLost,critical:hit.crit,defeated:e.life===0});applyAilments(area.id,originCastId,e,context.rulePath);}
        bursts.push({ruleId:intent.ruleId,rootCastId:context.rootCastId,skillId:area.id,center:{x:center.x,y:center.y},targets:targets.length});schedule(events.slice(start));
      }
    };
    // Pulse existing damage ailments before direct hits; newly applied effects wait until next tick.
    const due=Object.keys(s.dots).sort(cmp).flatMap(key=>s.dots[key]!.filter(a=>isDot(a.kind)&&a.startTick<s.tick&&a.endTick>=s.tick).sort((a,b)=>a.id-b.id));
    for(const a of due){const e=enemies.get(a.targetId)!;if(e.life===0)continue;
      const damage=dotDamage(a,e,status(a.targetId,'shock')),shieldLost=Math.min(e.shield,damage),lifeLost=Math.min(e.life,damage-shieldLost);e.shield-=shieldLost;e.life-=lifeLost;
      const root=ids.allocate(),payload:HitEvent[]=[{kind:'damage',amount:shieldLost+lifeLost}];if(e.life===0)payload.push({kind:'kill'});
      const batch=contextualizeEvents(payload,{tick:s.tick,rootCastId:String(root),sourceId:a.sourceId,targetId:a.targetId,skillId:a.skillId,cause:'dot',rulePath:a.rulePath,tags:['dot',a.kind,...(this.spreadSkills.has(a.skillId)?['poison-spread']:[])]},ids);
      events.push(...batch);impacts.push({castId:a.castId,skillId:a.skillId,targetId:e.id,via:'dot',damage:shieldLost+lifeLost,critical:false,defeated:e.life===0});
      // Only kill/critical rules are allowed in this arena; nonlethal DOT damage is still returned, not scheduled.
      if(scheduler&&e.life===0){scheduler.openRoot(root);runTriggers(batch,new Map([[String(root),a.castId]]));scheduler.closeRoot(String(root));}
      // Spread after ordinary linked triggers. Only an owned, original direct poison kill qualifies.
      const spreadId=e.life===0&&a.kind==='poison'&&a.sourceId==='player'&&a.rulePath.length===0?this.spreadIds.get(a.skillId):undefined;
      if(spreadId){
        const radius=35;
        const targets=candidates(e.x-radius,e.y-radius,e.x+radius,e.y+radius).filter(q=>q.life>0).map(q=>({q,d:(q.x-e.x)**2+(q.y-e.y)**2})).filter(v=>v.d<=radius**2).sort((x,y)=>x.d-y.d||cmp(x.q.id,y.q.id)).slice(0,6);
        const spec=this.dots.get(spreadId)![0]!;
        for(const {q} of targets){const key='enemy:'+q.id,active=s.dots[key]??(s.dots[key]=[]);
          const spread:ArenaDot={id:ids.allocate(),castId:a.castId,sourceId:'player',targetId:key,skillId:spreadId,kind:'poison',magnitude:spec.magnitude,startTick:s.tick,endTick:s.tick+spec.durationTicks,rulePath:[]};
          addAilment(active,spread);
        }
      }
    }
    const directStart=events.length,finaleEventIds=new Set<number>();
    for(const shot of s.shots){
      const cast=casts.get(shot.castId)!,hitSet=hitSets.get(shot.castId)!;const distance=Math.min(SPEED,shot.remaining);
      const endX=shot.x+shot.dx*distance,endY=shot.y+shot.dy*distance;
      const collisions=candidates(Math.min(shot.x,endX),Math.min(shot.y,endY),Math.max(shot.x,endX),Math.max(shot.y,endY)).filter(e=>e.life>0&&!hitSet.has(e.id)).map(e=>({e,t:entry(shot,e,distance)})).filter((v):v is {e:Enemy;t:number}=>v.t!==null).sort((a,b)=>a.t-b.t||cmp(a.e.id,b.e.id));
      let stopped=false;
      for(const {e} of collisions){
        if(e.life<=0||hitSet.has(e.id))continue;
        apply(shot,cast,e,'projectile');hitSet.add(e.id);
        if(!shot.chained){shot.chained=true;let from=e,jumps=0;
          for(let jump=0;jump<this.skills.get(shot.skillId)!.chains;jump++){
            const target=candidates(from.x-CHAIN_RANGE,from.y-CHAIN_RANGE,from.x+CHAIN_RANGE,from.y+CHAIN_RANGE).filter(n=>n.life>0&&!hitSet.has(n.id)).map(n=>({n,d:(n.x-from.x)**2+(n.y-from.y)**2})).filter(v=>v.d<=CHAIN_RANGE**2).sort((a,b)=>a.d-b.d||cmp(a.n.id,b.n.id))[0]?.n;
            if(!target)break;apply(shot,cast,target,'chain');hitSet.add(target.id);from=target;jumps++;
          }
          const skill=this.skills.get(shot.skillId)!;
          // First successful chain path per cast, not per projectile; no additional jump or repeat hit.
          if(jumps>0&&skill.chainFinale&&cast.finaleUsed===false){
            cast.finaleUsed=true;const radius=35,tags=['lightning','area','chain-finale'];
            const targets=candidates(from.x-radius,from.y-radius,from.x+radius,from.y+radius)
              .filter(n=>n.life>0&&!hitSet.has(n.id)).map(n=>({n,d:(n.x-from.x)**2+(n.y-from.y)**2}))
              .filter(v=>v.d<=radius**2).sort((a,b)=>a.d-b.d||cmp(a.n.id,b.n.id)).slice(0,6);
            for(const {n} of targets){
              cast.hitIds.push(n.id);hitSet.add(n.id);
              const hit=resolveHit({base:{lightning:(skill.hit.base.lightning??0)*.5},tags,critChance:0},defense(n),rng);n.life=hit.nextLife;n.shield=hit.nextShield;
              const batch=contextualizeEvents(hit.events,{tick:s.tick,rootCastId:String(cast.rootId),sourceId:'player',targetId:'enemy:'+n.id,skillId:shot.skillId,cause:'direct',rulePath:[],tags},ids);
              for(const event of batch)finaleEventIds.add(event.id);
              events.push(...batch);impacts.push({castId:cast.id,skillId:shot.skillId,targetId:n.id,via:'chain-finale',damage:hit.lifeLost+hit.shieldLost,critical:false,defeated:n.life===0});
            }
            bursts.push({ruleId:'legendary-chain-finale',rootCastId:String(cast.rootId),skillId:shot.skillId,center:{x:from.x,y:from.y},targets:targets.length});
          }
        }
        if(shot.pierces===0){stopped=true;break;}shot.pierces--;
      }
      if(!stopped){shot.x+=shot.dx*distance;shot.y+=shot.dy*distance;shot.remaining-=distance;if(shot.remaining>0)survivors.push(shot);}
    }
    const directEvents=events.slice(directStart);
    runTriggers(finaleEventIds.size?directEvents.filter(e=>!finaleEventIds.has(e.id)):directEvents,new Map(s.casts.map(c=>[String(c.rootId),c.id])));
    // Owned minion hits have their own source IDs; player-only proc rules do not consume them.
    const minionHit=(m:Minion,e:Enemy,damage:number,via:'minion'|'minion-burst'|'minion-expiry',root:number)=>{
      const tags=via==='minion'?['minion','physical']:['minion','fire','area',...(via==='minion-expiry'?['summon-expiry']:[])];
      const hit=resolveHit({base:via==='minion'?{physical:damage}:{fire:damage},tags},defense(e),rng);e.life=hit.nextLife;e.shield=hit.nextShield;
      events.push(...contextualizeEvents(hit.events,{tick:s.tick,rootCastId:String(root),sourceId:m.id,targetId:'enemy:'+e.id,skillId:this.summon!.id,cause:'direct',rulePath:[],tags},ids));
      impacts.push({castId:m.castId,skillId:this.summon!.id,targetId:e.id,via,damage:hit.lifeLost+hit.shieldLost,critical:hit.crit,defeated:e.life===0});
    };
    const nearest=(m:Minion,radius:number)=>candidates(m.x-radius,m.y-radius,m.x+radius,m.y+radius).filter(e=>e.life>0).map(e=>({e,d:(e.x-m.x)**2+(e.y-m.y)**2})).filter(v=>v.d<=radius**2).sort((a,b)=>a.d-b.d||cmp(a.e.id,b.e.id));
    if(this.summon)for(const m of s.minions){const a=this.summon;if(m.ready>s.tick)continue;const target=nearest(m,240)[0];if(!target)continue;const d=Math.sqrt(target.d);if(d>a.range){const step=Math.min(d-a.range,a.moveSpeed/TICKS_PER_SECOND);m.x+=(target.e.x-m.x)/d*step;m.y+=(target.e.y-m.y)/d*step;}
      if(Math.hypot(target.e.x-m.x,target.e.y-m.y)<=a.range+1e-9){minionHit(m,target.e,a.damage,'minion',ids.allocate());m.ready=s.tick+a.attackTicks;}
    }
    // Only surviving enemies act; a completed windup rechecks distance and consumes its cooldown even on a miss.
    for(const e of s.enemies){const a=e.ai,key='enemy:'+e.id;if(!a||e.life===0){delete s.windups[key];delete s.windupTargets[key];delete s.attackPlans[key];delete s.enemyReady[key];continue;}
      if(s.life===0)break;
      if(protectedSpawn.has(e.id)||status(key,'freeze'))continue;
      const until=s.windups[key],locked=s.windupTargets[key]??'player';
      const chosen=until===undefined?targetFor(e):{id:locked,position:locked==='player'?s.player:s.minions.find(m=>m.id===locked&&m.life>0)};
      if(kitFor(a)){
        if(until!==undefined){if(s.tick<until)continue;
          const aim=s.attackPlans[key]!,move=BOSS_MOVES[aim.moveId as BossMoveId],from={x:e.x,y:e.y};delete s.windups[key];delete s.windupTargets[key];delete s.attackPlans[key];s.enemyReady[key]=s.tick+Math.ceil(move.cooldown/(1-status(key,'chill')));
          const inside=(p:Vec)=> (move.kind==='dash'?segmentDistance(p,from,aim):Math.hypot(p.x-aim.x,p.y-aim.y))<=move.radius+1e-9;
          if(move.kind==='dash'){e.x=aim.x;e.y=aim.y;grid=null;}
          const targets=[...(s.life>0&&inside(s.player)?['player']:[]),...s.minions.filter(m=>m.life>0&&inside(m)).map(m=>m.id)];
          const killed:Minion[]=[];const root=targets.length?String(ids.allocate()):'';
          for(const targetId of targets){const m=targetId==='player'?undefined:s.minions.find(m=>m.id===targetId)!;
            const hit=resolveHit({base:{physical:a.damage*move.damageScale}},m?{life:m.life,shield:0,armor:0}:{life:s.life,shield:s.shield,armor:this.stats.armor},rng);if(m){m.life=hit.nextLife;if(m.life===0)killed.push(m);}else{s.life=hit.nextLife;s.shield=hit.nextShield;}
            events.push(...contextualizeEvents(hit.events,{tick:s.tick,rootCastId:root,sourceId:key,targetId,skillId:move.id,cause:'direct',rulePath:[],tags:['attack','physical','area']},ids));enemyActions.push({enemyId:e.id,targetId,kind:'hit',damage:hit.lifeLost+hit.shieldLost,shieldLost:hit.shieldLost,lifeLost:hit.lifeLost});}
          if(!targets.length)enemyActions.push({enemyId:e.id,kind:'miss',damage:0,shieldLost:0,lifeLost:0});
          // Resolve the area simultaneously before any death bursts; owner defeat cancels them.
          if(s.life>0&&this.summonBurst&&this.summon?.deathBurst){const burst=this.summon.deathBurst;for(const m of killed){const root=ids.allocate();for(const {e:target} of nearest(m,burst.radius).slice(0,16))minionHit(m,target,burst.damage,'minion-burst',root);}}
        }else{const move=nextBossMove(e)!;if(chosen.position&&Math.hypot(chosen.position.x-e.x,chosen.position.y-e.y)<=move.range+1e-9&&(s.enemyReady[key]??0)<=s.tick){
          const to=move.kind==='pulse'?{x:e.x,y:e.y}:{x:chosen.position.x,y:chosen.position.y},resolvesTick=s.tick+move.windup;s.windups[key]=resolvesTick;s.windupTargets[key]=chosen.id;s.attackPlans[key]={...to,moveId:move.id};s.bossTurns![key]=(s.bossTurns![key]??0)+1;
          enemyActions.push({enemyId:e.id,kind:'windup',damage:0,shieldLost:0,lifeLost:0,telegraph:{kind:move.kind,moveId:move.id,allTargets:move.all,from:{x:e.x,y:e.y},to,radius:move.radius,resolvesTick,targetId:chosen.id}});
        }}continue;
      }
      const inRange=chosen.position!==undefined&&Math.hypot(chosen.position.x-e.x,chosen.position.y-e.y)<=a.attackRange+1e-9;
      if(until!==undefined){if(s.tick<until)continue;const pattern=a.attackPattern,aim=s.attackPlans[key];delete s.windups[key];delete s.windupTargets[key];delete s.attackPlans[key];s.enemyReady[key]=s.tick+Math.ceil(a.cooldownTicks/(1-status(key,'chill')));
        let hitTarget=inRange;
        if(pattern&&aim){hitTarget=chosen.position!==undefined&&(pattern.kind==='dash'?segmentDistance(chosen.position,e,aim):Math.hypot(chosen.position.x-aim.x,chosen.position.y-aim.y))<=pattern.radius+1e-9;
          // Resolve the locked dash even when the intended target dodges. Subsequent burst queries must not use stale grid cells.
          if(pattern.kind==='dash'){e.x=aim.x;e.y=aim.y;grid=null;}
        }
        if(!hitTarget){enemyActions.push({enemyId:e.id,kind:'miss',damage:0,shieldLost:0,lifeLost:0});continue;}
        const minion=chosen.id==='player'?undefined:s.minions.find(m=>m.id===chosen.id)!;
        const hit=resolveHit({base:{physical:a.damage}},minion?{life:minion.life,shield:0,armor:0}:{life:s.life,shield:s.shield,armor:this.stats.armor},rng);if(minion)minion.life=hit.nextLife;else {s.life=hit.nextLife;s.shield=hit.nextShield;}
        events.push(...contextualizeEvents(hit.events,{tick:s.tick,rootCastId:String(ids.allocate()),sourceId:'enemy:'+e.id,targetId:chosen.id,skillId:a.attackPattern?.kind??'melee',cause:'direct',rulePath:[],tags:['attack','physical']},ids));
        enemyActions.push({enemyId:e.id,kind:'hit',damage:hit.lifeLost+hit.shieldLost,shieldLost:hit.shieldLost,lifeLost:hit.lifeLost});
        if(minion&&minion.life===0&&this.summonBurst&&this.summon?.deathBurst){const burst=this.summon.deathBurst,root=ids.allocate();for(const {e:target} of nearest(minion,burst.radius).slice(0,16))minionHit(minion,target,burst.damage,'minion-burst',root);}
      }else if(inRange&&(s.enemyReady[key]??0)<=s.tick){const resolvesTick=s.tick+a.windupTicks;s.windups[key]=resolvesTick;s.windupTargets[key]=chosen.id;
        const pattern=a.attackPattern;let telegraph:EnemyTelegraph|undefined;
        if(pattern){const to={x:chosen.position!.x,y:chosen.position!.y};s.attackPlans[key]=to;telegraph={kind:pattern.kind,from:{x:e.x,y:e.y},to:{...to},radius:pattern.radius,resolvesTick,targetId:chosen.id};}
        enemyActions.push({enemyId:e.id,kind:'windup',damage:0,shieldLost:0,lifeLost:0,...(telegraph?{telegraph}:{})});}
    }
    // Expiry is resolved once, after enemy actions, only while the owner and encounter remain active.
    // Reuse the already compiled fire-area burst spec, without applying modifiers again.
    if(expired.length&&s.life>0&&this.progress(s)?.phase!=='cleared'&&this.summon?.deathBurst){
      const burst=this.summon.deathBurst;
      for(const m of expired){
        const targets=nearest(m,burst.radius).slice(0,16);
        if(!targets.length)continue;
        const root=ids.allocate();
        for(const {e:target} of targets){
          minionHit(m,target,burst.damage,'minion-expiry',root);
          if(target.life===0){const key='enemy:'+target.id;delete s.windups[key];delete s.windupTargets[key];delete s.attackPlans[key];delete s.enemyReady[key];}
        }
      }
    }
    // A later death burst can kill an enemy whose turn already passed. Remove its pending warning too.
    for(const key of Object.keys(s.attackPlans))if(enemies.get(key)!.life===0){delete s.attackPlans[key];delete s.windups[key];delete s.windupTargets[key];delete s.enemyReady[key];}
    for(const key of Object.keys(s.bossTurns??{}))if(enemies.get(key)!.life===0)delete s.bossTurns![key];
    for(const key of Object.keys(s.dots)){const active=s.dots[key]!.filter(a=>a.endTick>s.tick);if(enemies.get(key)!.life===0||!active.length)delete s.dots[key];else s.dots[key]=active;}
    for(const key of Object.keys(s.freezeReady))if(s.freezeReady[key]!<=s.tick||enemies.get(key)!.life===0)delete s.freezeReady[key];
    s.minions=s.minions.filter(m=>m.life>0);
    if(s.life===0){if(s.spawnWarning!==undefined)s.spawnWarning=null;if(s.bossTurns)s.bossTurns={};s.minions=[];s.attackPlans={};s.windupTargets={};s.freezeReady={};s.dots={};survivors.length=0;s.windups={};s.enemyReady={};}
    const waveProgress=this.progress(s);
    if(waveProgress?.phase==='cleared'){if(s.bossTurns)s.bossTurns={};s.minions=[];s.attackPlans={};survivors.length=0;s.windups={};s.windupTargets={};s.enemyReady={};}
    s.shots=survivors;const pending=new Set(survivors.map(p=>p.castId));s.casts=s.casts.filter(c=>{if(pending.has(c.id))return true;scheduler?.closeRoot(String(c.rootId));return false;});s.rng=rng.snapshot();s.nextEventId=ids.snapshot();this.state=s;this.scheduler=scheduler??null;
    return {tick:s.tick,castId,rejected,impacts,enemyActions,events,bursts,suppressed,playerDefeated:s.life===0,remainingEnemies:s.enemies.filter(e=>e.life>0).length,spawnedEnemyIds,spawnWarning:copy(s.spawnWarning??null),waveProgress};
  }
}
