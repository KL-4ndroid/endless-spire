import { MAX_AILMENTS, addAilment, dotDamage, isDot, statusMagnitude, validateAilment, type Ailment, type AilmentSpec } from './ailments.ts';
import { SeededRng } from './index.ts';
import { CHECKPOINT_VERSION, MAX_CHECKPOINT_CHARS, MAX_CHECKPOINT_TICK, canonical, check, object, parseCheckpoint, safeInt, version } from './checkpoint.ts';
import { resolveHit, type Defense, type HitInput } from './damage.ts';
import { StableIds, TriggerScheduler, contextualizeEvents, type CombatEvent, type EventContext, type TriggerRule, type Suppression } from './events.ts';

export type Skill = Readonly<{ id:string; manaCost:number; cooldownTicks:number; hit:HitInput; triggerOnly?:boolean; ailments?:readonly AilmentSpec[] }>;
export type Entity = Readonly<Defense & { id:string; team:string; mana:number; skillIds:readonly string[]; maxLife?:number; maxMana?:number; lifeRegen?:number; manaRegen?:number; boss?:boolean }>;
export type Cast = Readonly<{ sourceId:string; targetId:string; skillId:string }>;
export type RejectReason = 'unknown-entity'|'dead'|'friendly'|'unknown-skill'|'not-owned'|'trigger-only'|'mana'|'cooldown'|'frozen';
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
type WorldState = { tick:number; entities:Map<string,MutableEntity>; ready:Map<string,number>; rng:SeededRng; ids:StableIds; scheduler:TriggerScheduler; ailments:Ailment[]; freezeReady:Map<string,number> };
const key = (source:string,skill:string) => JSON.stringify([source,skill]);

/** Minimal synchronous, single-target combat. Each step is a transactional 30Hz tick. */
export class CombatWorld {
  private readonly skills = new Map<string,Skill>();
  private state:WorldState;
  private readonly contentKey:string;
  constructor(seed:number, entities:readonly Entity[], skills:readonly Skill[], rules:readonly TriggerRule[] = []) {
    if (entities.length>1024 || skills.length>512) throw new RangeError('Content limit');
    const map=new Map<string,MutableEntity>();
    for (const raw of skills) {
      const s=clone(raw); id(s.id); nonnegative(s.manaCost);
      if (this.skills.has(s.id)||!Number.isSafeInteger(s.cooldownTicks)||s.cooldownTicks<0||s.cooldownTicks>1000000) throw new RangeError('Invalid skill');
      const tags=s.hit.tags??[]; if (tags.length>64||new Set(tags).size!==tags.length) throw new RangeError('Invalid skill tags'); for(const tag of tags) id(tag);
      resolveHit(s.hit,{life:1,shield:0,armor:0},new SeededRng(0));
      if((s.ailments?.length??0)>6) throw new RangeError('Too many ailments');
      for(const a of s.ailments??[]) validateAilment(a);
      this.skills.set(s.id,s);
    }
    for (const raw of entities) {
      const e:MutableEntity=clone(raw); id(e.id); id(e.team); nonnegative(e.life); nonnegative(e.shield); nonnegative(e.armor); nonnegative(e.mana);
      if(map.has(e.id)||new Set(e.skillIds).size!==e.skillIds.length||e.skillIds.some(s=>!this.skills.has(s))) throw new RangeError('Invalid entity');
      resolveHit({base:{}},{...e,life:Math.max(1,e.life)},new SeededRng(0));
      for(const v of [e.maxLife??e.life,e.maxMana??e.mana,e.lifeRegen??0,e.manaRegen??0]) nonnegative(v);
      if(e.life>(e.maxLife??e.life)||e.mana>(e.maxMana??e.mana)) throw new RangeError('Resource exceeds maximum');
      e.maxLife??=e.life; e.maxMana??=e.mana;
      map.set(e.id,e);
    }
    for(const r of rules) if(!map.get(r.sourceId)?.skillIds.includes(r.skillId)) throw new RangeError('Rule skill not owned');
    this.contentKey=canonical({entities:[...map.values()].sort((a,b)=>compare(a.id,b.id)),skills:[...this.skills.values()].sort((a,b)=>compare(a.id,b.id)),rules:[...rules].sort((a,b)=>compare(a.id,b.id))});
    this.state={tick:0,entities:map,ready:new Map(),rng:new SeededRng(seed),ids:new StableIds(),scheduler:new TriggerScheduler(rules,{tickTriggers:208}),ailments:[],freezeReady:new Map()};
  }
  snapshot() {
    const s=this.state;
    return {tick:s.tick,entities:[...s.entities.values()].sort((a,b)=>compare(a.id,b.id)).map(clone),ready:[...s.ready].sort((a,b)=>compare(a[0],b[0])),rng:s.rng.snapshot(),nextId:s.ids.snapshot(),scheduler:s.scheduler.snapshot(),ailments:clone(s.ailments).sort((a,b)=>a.id-b.id),freezeReady:[...s.freezeReady].sort((a,b)=>compare(a[0],b[0]))};
  }
  /** Serialize a committed tick. This is encounter state, not the permanent player profile. */
  exportCheckpoint(contentVersion:string):string {
    version(contentVersion);
    check(this.state.tick<=MAX_CHECKPOINT_TICK,'tick limit');
    const text=canonical({schemaVersion:CHECKPOINT_VERSION,contentVersion,contentKey:this.contentKey,state:this.snapshot()});
    check(text.length<=MAX_CHECKPOINT_CHARS,'size');
    return text;
  }
  /** Restore into a fresh world using trusted, identical encounter definitions. Never mutate a live world. */
  static restoreCheckpoint(text:string,contentVersion:string,entities:readonly Entity[],skills:readonly Skill[],rules:readonly TriggerRule[]=[]):CombatWorld {
    version(contentVersion);
    const envelope=parseCheckpoint(text);
    check(envelope.schemaVersion===CHECKPOINT_VERSION && envelope.contentVersion===contentVersion,'version mismatch');
    const w=new CombatWorld(0,entities,skills,rules);
    check(envelope.contentKey===w.contentKey,'encounter content mismatch');
    const raw=envelope.state;
    check(object(raw),'world state');
    const {tick,rng,nextId}=raw;
    check(safeInt(tick,0,MAX_CHECKPOINT_TICK) && safeInt(rng,0,0xffffffff) && safeInt(nextId,1,Number.MAX_SAFE_INTEGER-10000),'world counters');
    const s=w.state;
    check(Array.isArray(raw.entities)&&raw.entities.length===s.entities.size,'entity count');
    const seenEntities=new Set<string>();
    for(const e of raw.entities){
      check(object(e)&&typeof e.id==='string'&&!seenEntities.has(e.id),'entity ID');
      const initial=s.entities.get(e.id); check(initial,'unknown entity'); seenEntities.add(e.id);
      const {life,shield,mana,...fixed}=e;
      const {life:initialLife,shield:initialShield,mana:initialMana,...expected}=initial;
      check(canonical(fixed)===canonical(expected),'entity definition');
      for(const [v,max] of [[life,initial.maxLife!],[shield,initialShield],[mana,initial.maxMana!]] as const) check(typeof v==='number'&&Number.isFinite(v)&&v>=0&&v<=max,'resource bounds');
      check(typeof life==='number'&&typeof shield==='number'&&typeof mana==='number','resources');
      check(initialLife>0||life===0,'resurrected entity');
      check(tick!==0||(life===initialLife&&shield===initialShield&&mana===initialMana),'initial resources');
      initial.life=life;initial.shield=shield;initial.mana=mana;
    }
    check(Array.isArray(raw.ready)&&raw.ready.length<=s.entities.size*w.skills.size,'skill cooldowns');
    for(const pair of raw.ready){
      check(Array.isArray(pair)&&pair.length===2&&typeof pair[0]==='string'&&!s.ready.has(pair[0]),'cooldown entry');
      const decoded:unknown=JSON.parse(pair[0]);
      check(Array.isArray(decoded)&&decoded.length===2&&typeof decoded[0]==='string'&&typeof decoded[1]==='string'&&key(decoded[0],decoded[1])===pair[0],'cooldown key');
      const owner=s.entities.get(decoded[0]),skill=w.skills.get(decoded[1]);
      check(owner?.skillIds.includes(decoded[1])&&skill&&safeInt(pair[1],tick,tick+2*skill.cooldownTicks),'cooldown bounds');
      s.ready.set(pair[0],pair[1]);
    }
    check(Array.isArray(raw.freezeReady)&&raw.freezeReady.length<=s.entities.size,'freeze cooldowns');
    for(const pair of raw.freezeReady){
      check(Array.isArray(pair)&&pair.length===2&&typeof pair[0]==='string'&&s.entities.has(pair[0])&&!s.freezeReady.has(pair[0])&&safeInt(pair[1],tick+1,tick+31),'freeze cooldown entry');
      s.freezeReady.set(pair[0],pair[1]);
    }
    check(Array.isArray(raw.ailments)&&raw.ailments.length<=MAX_AILMENTS,'ailment count');
    const ailmentIds=new Set<number>(), groups=new Map<string,number>();
    for(const rawA of raw.ailments){
      check(object(rawA),'ailment'); const a=rawA as unknown as Ailment;
      check(safeInt(a.id,1,nextId-1)&&!ailmentIds.has(a.id),'ailment ID');ailmentIds.add(a.id);
      check(safeInt(a.startTick,1,tick)&&safeInt(a.endTick,tick+1,a.startTick+18000),'ailment timing');
      validateAilment({kind:a.kind,magnitude:a.magnitude,durationTicks:a.endTick-a.startTick});
      const source=s.entities.get(a.sourceId),target=s.entities.get(a.targetId),skill=w.skills.get(a.skillId);
      check(source&&target&&target.life>0&&source.team!==target.team&&source.skillIds.includes(a.skillId)&&skill,'ailment references');
      check(skill.ailments?.some(spec=>{const kind=spec.kind==='freeze'&&target.boss?'chill':spec.kind;return kind===a.kind&&spec.magnitude===a.magnitude&&(kind==='freeze'?Math.min(15,spec.durationTicks):spec.durationTicks)===a.endTick-a.startTick;}),'ailment definition');
      check(Array.isArray(a.rulePath)&&a.rulePath.length<=4&&new Set(a.rulePath).size===a.rulePath.length,'ailment ancestry');
      for(const [i,ruleId] of a.rulePath.entries()){
        const r=rules.find(x=>x.id===ruleId&&x.sourceId===a.sourceId);
        check(r&&(i===0||r.allowFromRuleIds?.includes(a.rulePath[i-1]!))&&(i!==a.rulePath.length-1||r.skillId===a.skillId),'ailment rule reference');
      }
      const group=key(a.targetId,a.kind),count=(groups.get(group)??0)+1;
      check(count<=(a.kind==='poison'?20:1),'ailment stack cap');groups.set(group,count);
      if(a.kind==='freeze')check(s.freezeReady.get(a.targetId)===a.endTick+16,'freeze recovery');
      const clean:Ailment={id:a.id,sourceId:a.sourceId,targetId:a.targetId,skillId:a.skillId,kind:a.kind,magnitude:a.magnitude,startTick:a.startTick,endTick:a.endTick,rulePath:[...a.rulePath]};
      check(canonical(a)===canonical(clean),'ailment fields');
      s.ailments.push(clean);
    }
    s.scheduler.restoreBoundary(raw.scheduler,tick,nextId);
    const scheduler=s.scheduler.snapshot();
    check(!scheduler.seen.some(n=>ailmentIds.has(n))&&!ailmentIds.has(scheduler.lastRootId)&&!ailmentIds.has(scheduler.lastEventId),'ID collision');
    check(tick!==0||(nextId===1&&s.ready.size===0&&s.ailments.length===0&&s.freezeReady.size===0),'initial world');
    s.tick=tick;s.rng=new SeededRng(rng);s.ids=new StableIds(nextId);
    return w;
  }
  step(commands:readonly Cast[] = []) {
    if(commands.length>MAX_DIRECT) throw new RangeError('Direct cast limit per tick');
    const old=this.state;
    const s:WorldState={tick:old.tick+1,entities:new Map([...old.entities].map(([k,v])=>[k,clone(v)])),ready:new Map(old.ready),rng:new SeededRng(old.rng.snapshot()),ids:new StableIds(old.ids.snapshot()),scheduler:old.scheduler.fork(),ailments:clone(old.ailments),freezeReady:new Map(old.freezeReady)};
    s.scheduler.beginTick(s.tick);
    for(const [k,until] of s.ready) if(until<=s.tick) s.ready.delete(k);
    for(const [k,until] of s.freezeReady) if(until<=s.tick) s.freezeReady.delete(k);
    s.ailments=s.ailments.filter(a=>a.endTick>=s.tick&&!!s.entities.get(a.targetId)?.life);
    for(const e of s.entities.values()) if(e.life>0){
      e.life=Math.min(e.maxLife!,e.life+(e.lifeRegen??0)/30); e.mana=Math.min(e.maxMana!,e.mana+(e.manaRegen??0)/30);
    }
    const events:CombatEvent[]=[], casts:CastRecord[]=[];
    const suppressed:Record<Suppression,number>={'chain-policy':0,cycle:0,depth:0,cooldown:0,'root-budget':0,'tick-budget':0};
    const reject=(c:Cast,trigger:boolean):RejectReason|undefined=>{
      const a=s.entities.get(c.sourceId),b=s.entities.get(c.targetId),skill=this.skills.get(c.skillId);
      if(!a||!b) return 'unknown-entity'; if(!a.life||!b.life) return 'dead'; if(a.team===b.team) return 'friendly';
      if(statusMagnitude(s.ailments,a.id,'freeze')>0) return 'frozen';
      if(!skill) return 'unknown-skill'; if(!a.skillIds.includes(skill.id)) return 'not-owned'; if(skill.triggerOnly&&!trigger) return 'trigger-only';
      if(a.mana<skill.manaCost) return 'mana'; if((s.ready.get(key(a.id,skill.id))??0)>s.tick) return 'cooldown';
    };
    const execute=(c:EventContext):EventContext[]=>{
      const a=s.entities.get(c.sourceId)!,b=s.entities.get(c.targetId)!,skill=this.skills.get(c.skillId)!;
      const result=resolveHit(skill.hit,{...b,damageTakenMultiplier:1+statusMagnitude(s.ailments,b.id,'shock')},s.rng);
      a.mana-=skill.manaCost; s.ready.set(key(a.id,skill.id),s.tick+Math.ceil(skill.cooldownTicks/(1-statusMagnitude(s.ailments,a.id,'chill'))));
      b.life=result.nextLife; b.shield=result.nextShield;
      if(b.life>0&&result.lifeLost+result.shieldLost>0) for(const spec of skill.ailments??[]){
        if(!s.rng.chance(spec.chance??1)) continue;
        const kind=spec.kind==='freeze'&&b.boss?'chill':spec.kind;
        if(kind==='freeze'&&(s.freezeReady.get(b.id)??0)>s.tick) continue;
        const duration=kind==='freeze'?Math.min(15,spec.durationTicks):spec.durationTicks;
        const applied=addAilment(s.ailments,{id:s.ids.allocate(),sourceId:a.id,targetId:b.id,skillId:skill.id,kind,magnitude:spec.magnitude,startTick:s.tick,endTick:s.tick+duration,rulePath:[...c.rulePath]});
        if(applied&&kind==='freeze') s.freezeReady.set(b.id,s.tick+duration+16);
      }
      const batch=contextualizeEvents(result.events,{...c,tags:skill.hit.tags??[]},s.ids);
      events.push(...batch);
      casts.push({sourceId:a.id,targetId:b.id,skillId:skill.id,cause:c.cause==='trigger'?'trigger':'direct',status:'cast',rootCastId:c.rootCastId});
      const scheduled=s.scheduler.process(batch);
      for(const k of Object.keys(suppressed) as Suppression[]) suppressed[k]+=scheduled.suppressed[k];
      return scheduled.intents.map(i=>i.context);
    };
    const drain=(queue:EventContext[],rootCastId:string)=>{
      for(let i=0;i<queue.length;i++) {
        const intent=queue[i]!; const invalid=reject(intent,true);
        if(invalid){casts.push({sourceId:intent.sourceId,targetId:intent.targetId,skillId:intent.skillId,cause:'trigger',status:invalid,rootCastId});continue;}
        queue.push(...execute(intent));
      }
      s.scheduler.closeRoot(rootCastId);
    };
    // Snapshot due effects: new applications never pulse in the same tick.
    for(const a of [...s.ailments].sort((x,y)=>x.id-y.id)){
      if(!isDot(a.kind)||a.startTick>=s.tick||!s.ailments.includes(a)) continue;
      const b=s.entities.get(a.targetId)!; if(!b.life) continue;
      const amount=dotDamage(a,b,statusMagnitude(s.ailments,b.id,'shock'));
      const shieldLost=Math.min(b.shield,amount),lifeLost=Math.min(b.life,amount-shieldLost);
      b.shield-=shieldLost; b.life-=lifeLost;
      const rootCastId=s.scheduler.openRoot(s.ids.allocate());
      const batch=contextualizeEvents([{kind:'damage',amount:shieldLost+lifeLost},...(b.life===0?[{kind:'kill' as const}]:[])],{tick:s.tick,rootCastId,sourceId:a.sourceId,targetId:b.id,skillId:a.skillId,cause:'dot',rulePath:a.rulePath,tags:['dot',a.kind]},s.ids);
      events.push(...batch);
      const scheduled=s.scheduler.process(batch);
      for(const k of Object.keys(suppressed) as Suppression[]) suppressed[k]+=scheduled.suppressed[k];
      drain(scheduled.intents.map(i=>i.context),rootCastId);
    }
    for(const input of commands) {
      const c:Cast={sourceId:input.sourceId,targetId:input.targetId,skillId:input.skillId};
      const reason=reject(c,false); if(reason){casts.push({...c,cause:'direct',status:reason});continue;}
      const rootCastId=s.scheduler.openRoot(s.ids.allocate());
      const queue=execute({...c,tick:s.tick,rootCastId,cause:'direct',rulePath:[],tags:[]});
      drain(queue,rootCastId);
    }
    s.ailments=s.ailments.filter(a=>a.endTick>s.tick&&!!s.entities.get(a.targetId)?.life);
    this.state=s;
    return {tick:s.tick,events,casts,suppressed};
  }
}
