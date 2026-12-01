import type { HitEvent } from './damage.ts';
import { check, object, safeInt } from './checkpoint.ts';

export type EventKind = HitEvent['kind'];
export type Cause = 'direct' | 'trigger' | 'dot';
export type EventContext = Readonly<{
  tick: number; rootCastId: string; sourceId: string; targetId: string;
  skillId: string; cause: Cause; rulePath: readonly string[]; tags: readonly string[];
}>;
export type CombatEvent = Readonly<EventContext & HitEvent & { id: number; depth: number }>;
export type TriggerRule = Readonly<{
  id: string; sourceId: string; on: EventKind; skillId: string; priority?: number;
  cooldownTicks?: number; requiresTags?: readonly string[]; allowFromRuleIds?: readonly string[];
  allowDot?: boolean;
  requiresSkillId?: string;
}>;
export type TriggerIntent = Readonly<{
  ruleId: string; parentEventId: number; context: EventContext;
}>;
export type Suppression = 'chain-policy' | 'cycle' | 'depth' | 'cooldown' | 'root-budget' | 'tick-budget';
export type TriggerResult = Readonly<{ intents: readonly TriggerIntent[]; suppressed: Readonly<Record<Suppression, number>> }>;
const KINDS: readonly EventKind[] = ['hit','critical','damage','kill'];
const compare = (a: string,b: string) => a < b ? -1 : a > b ? 1 : 0;
function integer(n: number, min: number, max = Number.MAX_SAFE_INTEGER): number {
  if (!Number.isSafeInteger(n) || n < min || n > max) throw new RangeError('Invalid integer');
  return n;
}
function identifier(id: string): void {
  if (typeof id !== 'string' || id.length === 0 || id.length > 128) throw new RangeError('Invalid ID');
}
function ids(values: readonly string[], max: number): void {
  if (values.length > max) throw new RangeError('Too many IDs');
  for (const value of values) identifier(value);
  if (new Set(values).size !== values.length) throw new RangeError('Duplicate ID');
}

/** One allocator per run. Persist its next value with simulation checkpoints. */
export class StableIds {
  private next: number;
  constructor(next = 1) { this.next = integer(next, 1); }
  snapshot(): number { return this.next; }
  allocate(): number {
    if (this.next >= Number.MAX_SAFE_INTEGER) throw new RangeError('ID space exhausted');
    return this.next++;
  }
}

function validateContext(c: EventContext): void {
  integer(c.tick,0);
  for (const id of [c.rootCastId,c.sourceId,c.targetId,c.skillId]) identifier(id);
  ids(c.tags,64); ids(c.rulePath,4);
  if (!['direct','trigger','dot'].includes(c.cause)) throw new RangeError('Invalid cause');
  if ((c.cause === 'direct' && c.rulePath.length !== 0) || (c.cause === 'trigger' && c.rulePath.length === 0)) throw new RangeError('Invalid ancestry');
}
function validatePayload(e: HitEvent, cause: Cause): void {
  if (!KINDS.includes(e.kind)) throw new RangeError('Invalid event kind');
  if (cause === 'dot' && (e.kind === 'hit' || e.kind === 'critical')) throw new RangeError('DOT cannot emit hit/critical');
  if (e.kind === 'damage') {
    if (e.amount === undefined || !Number.isFinite(e.amount) || e.amount < 0) throw new RangeError('Invalid damage event');
  } else if (e.amount !== undefined) throw new RangeError('Unexpected event amount');
}

/** Enrich a hit's ordered outputs only after the caller commits world state. */
export function contextualizeEvents(events: readonly HitEvent[], context: EventContext, allocator: StableIds): CombatEvent[] {
  validateContext(context);
  if (events.length > 1024 || allocator.snapshot() > Number.MAX_SAFE_INTEGER - events.length) throw new RangeError('Event allocation overflow');
  for (const e of events) validatePayload(e,context.cause);
  return events.map(e=>({...context,...e,rulePath:[...context.rulePath],tags:[...context.tags],depth:context.rulePath.length,id:allocator.allocate()}));
}

type CompiledRule = TriggerRule & { priority: number; cooldownTicks: number; requiresTags: readonly string[]; allowFromRuleIds: readonly string[] };
const DEFAULTS = { rootTriggers:64, tickTriggers:256, tickEvents:1024, activeRoots:1024 } as const;
export type TriggerLimits = Readonly<{ [K in keyof typeof DEFAULTS]: number }>;

/** Schedules intents only; never calls a skill handler recursively. Trusted simulation owns root lifecycle. */
export class TriggerScheduler {
  private readonly rules: readonly CompiledRule[];
  private readonly limits: TriggerLimits;
  private readonly roots = new Map<string,number>();
  private readonly ready = new Map<string,number>();
  private tick = -1;
  private accepted = 0;
  private seen = new Set<number>();
  private lastEventId = 0;
  private lastRootId = 0;
  constructor(rules: readonly TriggerRule[], limits: Partial<TriggerLimits> = {}) {
    if (rules.length > 512) throw new RangeError('Too many trigger rules');
    this.limits = {...DEFAULTS,...limits};
    for (const key of Object.keys(DEFAULTS) as (keyof TriggerLimits)[]) integer(this.limits[key],1,key==='tickEvents'?16384:DEFAULTS[key]);
    const unique = new Set<string>();
    this.rules = rules.map(r=>{
      for (const id of [r.id,r.sourceId,r.skillId]) identifier(id);
      if (r.requiresSkillId !== undefined) identifier(r.requiresSkillId);
      if (unique.has(r.id) || !KINDS.includes(r.on)) throw new RangeError('Invalid or duplicate rule');
      unique.add(r.id);
      const requiresTags = [...(r.requiresTags ?? [])], allowFromRuleIds = [...(r.allowFromRuleIds ?? [])];
      ids(requiresTags,64); ids(allowFromRuleIds,512);
      return {...r,priority:integer(r.priority ?? 0,-10000,10000),cooldownTicks:integer(r.cooldownTicks ?? 6,6,1000000),requiresTags,allowFromRuleIds};
    }).sort((a,b)=>a.priority-b.priority || compare(a.id,b.id));
    for (const r of this.rules) for (const id of r.allowFromRuleIds) if (!unique.has(id)) throw new RangeError('Unknown ancestor rule');
  }
  /** Isolated in-memory transaction copy; not a serialized save format. */
  fork(): TriggerScheduler {
    const copy = new TriggerScheduler(this.rules, this.limits);
    copy.tick = this.tick; copy.accepted = this.accepted;
    copy.lastEventId = this.lastEventId; copy.lastRootId = this.lastRootId;
    for (const [id,count] of this.roots) copy.roots.set(id,count);
    for (const [id,until] of this.ready) copy.ready.set(id,until);
    copy.seen = new Set(this.seen);
    return copy;
  }
  snapshot() {
    return { tick:this.tick, accepted:this.accepted, lastEventId:this.lastEventId,
      lastRootId:this.lastRootId, roots:[...this.roots].sort((a,b)=>compare(a[0],b[0])),
      ready:[...this.ready].sort((a,b)=>compare(a[0],b[0])), seen:[...this.seen].sort((a,b)=>a-b) };
  }
  /** Restore a completed tick; arena callers provide the exact in-flight root IDs. */
  restoreBoundary(raw: unknown, worldTick: number, nextId: number, arenaRoots?: readonly number[]): void {
    check(object(raw), 'scheduler');
    const {tick, accepted, lastEventId, lastRootId, roots, ready, seen} = raw;
    check(tick === (worldTick === 0 ? -1 : worldTick), 'scheduler tick');
    check(safeInt(accepted,0,this.limits.tickTriggers), 'trigger count');
    check(safeInt(lastEventId,0,nextId-1) && safeInt(lastRootId,0,nextId-1), 'event/root IDs');
    check(arenaRoots!==undefined ? (lastEventId===0||lastRootId>0) : ((lastEventId === 0 && lastRootId === 0) || (lastRootId > 0 && lastRootId < lastEventId)), 'root order');
    check(Array.isArray(roots) && roots.length === (arenaRoots?.length??0) && roots.length<=this.limits.activeRoots, 'pending roots');
    const nextRoots=new Map<string,number>();const allowed=new Set(arenaRoots??[]);
    for(const entry of roots){check(Array.isArray(entry)&&entry.length===2&&typeof entry[0]==='string'&&allowed.has(Number(entry[0]))&&String(Number(entry[0]))===entry[0]&&safeInt(Number(entry[0]),1,lastRootId)&&!nextRoots.has(entry[0])&&safeInt(entry[1],0,this.limits.rootTriggers),'pending root reference');nextRoots.set(entry[0],entry[1]);}
    check(Array.isArray(ready) && ready.length <= this.rules.length, 'trigger cooldowns');
    const nextReady = new Map<string,number>();
    for (const entry of ready) {
      check(Array.isArray(entry) && entry.length === 2 && typeof entry[0] === 'string', 'trigger cooldown entry');
      const rule = this.rules.find(r => r.id === entry[0]);
      check(rule && !nextReady.has(rule.id) && safeInt(entry[1],worldTick+1,worldTick+rule.cooldownTicks), 'trigger cooldown reference');
      nextReady.set(rule.id,entry[1]);
    }
    check(Array.isArray(seen) && seen.length <= this.limits.tickEvents, 'seen events');
    const nextSeen = new Set<number>();
    for (const eventId of seen) { check(safeInt(eventId,1,lastEventId) && !nextSeen.has(eventId), 'seen event ID'); nextSeen.add(eventId); }
    check(!nextSeen.size || nextSeen.has(lastEventId), 'last seen event');
    check(worldTick !== 0 || (accepted === 0 && lastEventId === 0 && lastRootId === 0 && nextSeen.size === 0 && nextReady.size === 0), 'initial scheduler');
    this.tick = worldTick === 0 ? -1 : worldTick; this.accepted = accepted;
    this.lastEventId = lastEventId; this.lastRootId = lastRootId;
    this.roots.clear(); for(const [k,v] of nextRoots)this.roots.set(k,v); this.ready.clear(); for (const [k,v] of nextReady) this.ready.set(k,v);
    this.seen = nextSeen;
  }
  beginTick(tick: number): void {
    integer(tick,0,Number.MAX_SAFE_INTEGER-1000000);
    if (tick <= this.tick) throw new RangeError('Tick must increase');
    this.tick=tick; this.accepted=0; this.seen.clear();
    for (const [key,until] of this.ready) if (until <= tick) this.ready.delete(key);
  }
  /** Numeric root IDs are strictly increasing within this scheduler, preventing reuse after closure. */
  openRoot(id: number): string {
    integer(id,1);
    if (id <= this.lastRootId || this.roots.size >= this.limits.activeRoots) throw new RangeError('Invalid or excess root');
    this.lastRootId=id; const key=String(id); this.roots.set(key,0); return key;
  }
  closeRoot(id: string): void { if (!this.roots.delete(id)) throw new RangeError('Unknown root'); }
  /** Multiple batches per tick are allowed; caller must deliver monotonically allocated event IDs. */
  process(events: readonly CombatEvent[]): TriggerResult {
    if (this.tick < 0 || events.length + this.seen.size > this.limits.tickEvents) throw new RangeError('Event input budget exceeded or tick not started');
    const ordered = [...events].sort((a,b)=>a.id-b.id);
    let previous=this.lastEventId;
    for (const e of ordered) {
      validateContext(e); validatePayload(e,e.cause); integer(e.id,1);
      if (e.tick!==this.tick || e.depth!==e.rulePath.length || !this.roots.has(e.rootCastId) || e.id<=previous) throw new RangeError('Invalid, stale or duplicate event');
      previous=e.id;
    }
    const intents: TriggerIntent[]=[];
    const suppressed: Record<Suppression,number> = {'chain-policy':0,cycle:0,depth:0,cooldown:0,'root-budget':0,'tick-budget':0};
    for (const e of ordered) {
      this.lastEventId=e.id; this.seen.add(e.id);
      for (const r of this.rules) {
        if (r.sourceId!==e.sourceId || r.on!==e.kind || (r.requiresSkillId!==undefined && r.requiresSkillId!==e.skillId) || !r.requiresTags.every(t=>e.tags.includes(t))) continue;
        if (e.rulePath.includes(r.id)) { suppressed.cycle++; continue; }
        if (e.depth>=4) { suppressed.depth++; continue; }
        const ancestor=e.rulePath.at(-1);
        if ((e.cause==='dot' && !r.allowDot) || (ancestor!==undefined && !r.allowFromRuleIds.includes(ancestor))) { suppressed['chain-policy']++; continue; }
        if ((this.ready.get(r.id) ?? 0)>this.tick) { suppressed.cooldown++; continue; }
        const count=this.roots.get(e.rootCastId)!;
        if (count>=this.limits.rootTriggers) { suppressed['root-budget']++; continue; }
        if (this.accepted>=this.limits.tickTriggers) { suppressed['tick-budget']++; continue; }
        this.roots.set(e.rootCastId,count+1); this.accepted++;
        this.ready.set(r.id,this.tick+r.cooldownTicks);
        // Skill-specific tags must be compiled from the triggered skill by the combat adapter.
        intents.push({ruleId:r.id,parentEventId:e.id,context:{tick:e.tick,rootCastId:e.rootCastId,sourceId:e.sourceId,targetId:e.targetId,skillId:r.skillId,cause:'trigger',rulePath:[...e.rulePath,r.id],tags:[]}});
      }
    }
    return {intents,suppressed};
  }
}
