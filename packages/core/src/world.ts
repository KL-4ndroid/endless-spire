import { SeededRng } from './index.ts';
import { resolveHit, type Defense, type HitInput } from './damage.ts';
import { StableIds, TriggerScheduler, contextualizeEvents, type CombatEvent, type EventContext, type TriggerRule, type Suppression } from './events.ts';

export type Skill = Readonly<{ id:string; manaCost:number; cooldownTicks:number; hit:HitInput; triggerOnly?:boolean }>;
export type Entity = Readonly<Defense & { id:string; team:string; mana:number; skillIds:readonly string[] }>;
export type Cast = Readonly<{ sourceId:string; targetId:string; skillId:string }>;
export type RejectReason = 'unknown-entity'|'dead'|'friendly'|'unknown-skill'|'not-owned'|'trigger-only'|'mana'|'cooldown';
export type CastRecord = Readonly<Cast & { cause:'direct'|'trigger'; status:'cast'|RejectReason; rootCastId?:string }>;
const MAX_DIRECT = 16;
const compare = (a:string,b:string) => a<b?-1:a>b?1:0;
function id(value:string):void { if (typeof value!=='string'||!value.length||value.length>128) throw new RangeError('Invalid ID'); }
function nonnegative(value:number):void { if (!Number.isFinite(value)||value<0) throw new RangeError('Invalid resource'); }
function clone<T>(value:T):T {
  if (Array.isArray(value)) return value.map(clone) as T;
  if (value!==null && typeof value==='object') return Object.fromEntries(Object.entries(value).map(([k,v])=>[k,clone(v)])) as T;
  return value;
}
type MutableEntity = { -readonly [K in keyof Entity]: Entity[K] };
type WorldState = { tick:number; entities:Map<string,MutableEntity>; ready:Map<string,number>; rng:SeededRng; ids:StableIds; scheduler:TriggerScheduler };
const key = (source:string,skill:string) => JSON.stringify([source,skill]);

/** Minimal synchronous, single-target combat. Each step is a transactional 30Hz tick. */
export class CombatWorld {
  private readonly skills = new Map<string,Skill>();
  private state:WorldState;
  constructor(seed:number, entities:readonly Entity[], skills:readonly Skill[], rules:readonly TriggerRule[] = []) {
    if (entities.length>1024 || skills.length>512) throw new RangeError('Content limit');
    const map=new Map<string,MutableEntity>();
    for (const raw of skills) {
      const s=clone(raw); id(s.id); nonnegative(s.manaCost);
      if (this.skills.has(s.id)||!Number.isSafeInteger(s.cooldownTicks)||s.cooldownTicks<0||s.cooldownTicks>1000000) throw new RangeError('Invalid skill');
      const tags=s.hit.tags??[]; if (tags.length>64||new Set(tags).size!==tags.length) throw new RangeError('Invalid skill tags'); for(const tag of tags) id(tag);
      resolveHit(s.hit,{life:1,shield:0,armor:0},new SeededRng(0));
      this.skills.set(s.id,s);
    }
    for (const raw of entities) {
      const e=clone(raw); id(e.id); id(e.team); nonnegative(e.life); nonnegative(e.shield); nonnegative(e.armor); nonnegative(e.mana);
      if(map.has(e.id)||new Set(e.skillIds).size!==e.skillIds.length||e.skillIds.some(s=>!this.skills.has(s))) throw new RangeError('Invalid entity');
      resolveHit({base:{}},{...e,life:Math.max(1,e.life)},new SeededRng(0));
      map.set(e.id,e);
    }
    for(const r of rules) if(!map.get(r.sourceId)?.skillIds.includes(r.skillId)) throw new RangeError('Rule skill not owned');
    this.state={tick:0,entities:map,ready:new Map(),rng:new SeededRng(seed),ids:new StableIds(),scheduler:new TriggerScheduler(rules,{tickTriggers:240})};
  }
  snapshot() {
    const s=this.state;
    return {tick:s.tick,entities:[...s.entities.values()].sort((a,b)=>compare(a.id,b.id)).map(clone),ready:[...s.ready].sort((a,b)=>compare(a[0],b[0])),rng:s.rng.snapshot(),nextId:s.ids.snapshot(),scheduler:s.scheduler.snapshot()};
  }
  step(commands:readonly Cast[] = []) {
    if(commands.length>MAX_DIRECT) throw new RangeError('Direct cast limit per tick');
    const old=this.state;
    const s:WorldState={tick:old.tick+1,entities:new Map([...old.entities].map(([k,v])=>[k,clone(v)])),ready:new Map(old.ready),rng:new SeededRng(old.rng.snapshot()),ids:new StableIds(old.ids.snapshot()),scheduler:old.scheduler.fork()};
    s.scheduler.beginTick(s.tick);
    for(const [k,until] of s.ready) if(until<=s.tick) s.ready.delete(k);
    const events:CombatEvent[]=[], casts:CastRecord[]=[];
    const suppressed:Record<Suppression,number>={'chain-policy':0,cycle:0,depth:0,cooldown:0,'root-budget':0,'tick-budget':0};
    const reject=(c:Cast,trigger:boolean):RejectReason|undefined=>{
      const a=s.entities.get(c.sourceId),b=s.entities.get(c.targetId),skill=this.skills.get(c.skillId);
      if(!a||!b) return 'unknown-entity'; if(!a.life||!b.life) return 'dead'; if(a.team===b.team) return 'friendly';
      if(!skill) return 'unknown-skill'; if(!a.skillIds.includes(skill.id)) return 'not-owned'; if(skill.triggerOnly&&!trigger) return 'trigger-only';
      if(a.mana<skill.manaCost) return 'mana'; if((s.ready.get(key(a.id,skill.id))??0)>s.tick) return 'cooldown';
    };
    const execute=(c:EventContext):EventContext[]=>{
      const a=s.entities.get(c.sourceId)!,b=s.entities.get(c.targetId)!,skill=this.skills.get(c.skillId)!;
      const result=resolveHit(skill.hit,b,s.rng);
      a.mana-=skill.manaCost; s.ready.set(key(a.id,skill.id),s.tick+skill.cooldownTicks);
      b.life=result.nextLife; b.shield=result.nextShield;
      const batch=contextualizeEvents(result.events,{...c,tags:skill.hit.tags??[]},s.ids);
      events.push(...batch);
      casts.push({sourceId:a.id,targetId:b.id,skillId:skill.id,cause:c.cause==='trigger'?'trigger':'direct',status:'cast',rootCastId:c.rootCastId});
      const scheduled=s.scheduler.process(batch);
      for(const k of Object.keys(suppressed) as Suppression[]) suppressed[k]+=scheduled.suppressed[k];
      return scheduled.intents.map(i=>i.context);
    };
    for(const input of commands) {
      const c:Cast={sourceId:input.sourceId,targetId:input.targetId,skillId:input.skillId};
      const reason=reject(c,false); if(reason){casts.push({...c,cause:'direct',status:reason});continue;}
      const rootCastId=s.scheduler.openRoot(s.ids.allocate());
      const queue=execute({...c,tick:s.tick,rootCastId,cause:'direct',rulePath:[],tags:[]});
      for(let i=0;i<queue.length;i++) {
        const intent=queue[i]!; const invalid=reject(intent,true);
        if(invalid){casts.push({sourceId:intent.sourceId,targetId:intent.targetId,skillId:intent.skillId,cause:'trigger',status:invalid,rootCastId});continue;}
        queue.push(...execute(intent));
      }
      s.scheduler.closeRoot(rootCastId);
    }
    this.state=s;
    return {tick:s.tick,events,casts,suppressed};
  }
}
