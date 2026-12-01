/** Pure socket/skill compilation. Spatial effects are contracts for the arena, not damage events. */
export type Color='red'|'green'|'blue'|'purple'|'white';
export type Behavior='projectile'|'multi-projectile'|'pierce'|'chain'|'poison-on-hit'|'on-kill-burst'|'on-crit-burst'|'summon';
export type SummonGemSpec=Readonly<{count:number;durationTicks:number;life:number;moveSpeed:number;range:number;attackTicks:number;deathBurst:Readonly<{radius:number;damage:number}>}>;
export type ActiveGem=Readonly<{id:string;kind:'active';color:Color;tags:readonly string[];minLevel:number;damageType:'physical'|'lightning';baseDamage:number;manaCost:number;cooldownTicks:number;summon?:SummonGemSpec}>;
export type SupportGem=Readonly<{id:string;kind:'support';color:Color;minLevel:number;requiresTags:readonly string[];effect:Exclude<Behavior,'projectile'|'summon'>;costMultiplier:number;damageMultiplier:number}>;
export type GemDefinition=ActiveGem|SupportGem;
export type Gem=Readonly<{id:string;definitionId:string;level:number;xp:number;quality:number}>;
export type Socket=Readonly<{id:string;color:Color;gemId?:string}>;
export type SocketGraph=Readonly<{itemId:string;sockets:readonly Socket[];links:readonly (readonly [string,string])[]}>;
const colors:readonly Color[]=['red','green','blue','purple','white'];
const effects=['multi-projectile','pierce','chain','poison-on-hit','on-kill-burst','on-crit-burst'] as const;
const cmp=(a:string,b:string)=>a<b?-1:a>b?1:0;
function check(ok:unknown,message:string):asserts ok{if(!ok)throw new RangeError('Gems: '+message);}
function id(v:unknown):v is string{return typeof v==='string'&&/^[A-Za-z0-9_-]{1,80}$/.test(v);}
function int(n:number,min:number,max:number):boolean{return Number.isSafeInteger(n)&&n>=min&&n<=max;}
function num(n:number,min:number,max:number):boolean{return Number.isFinite(n)&&n>=min&&n<=max;}
function tags(xs:readonly string[]):void{check(Array.isArray(xs)&&xs.length<=32&&xs.every(id)&&new Set(xs).size===xs.length,'invalid tags');}
export function gemXpToNext(level:number):number{check(int(level,1,20),'gem level');return level===20?0:100*level;}
function compatible(socket:Color,gem:Color):boolean{return socket==='white'||gem==='white'||socket===gem;}
export type CompiledGem=Readonly<{itemId:string;socketId:string;gemId:string;definitionId:string;tags:readonly string[];damageType:ActiveGem['damageType'];baseDamage:number;manaCost:number;cooldownTicks:number;projectiles:number;pierces:number;chains:number;summon?:SummonGemSpec;supports:readonly string[];required:readonly Behavior[];inactive:readonly Readonly<{gemId:string;reason:'incompatible'|'duplicate'}>[]}>;
/** Validate all supplied inventory and equipped graphs before returning any result. */
export function compileGemLinks(definitions:readonly GemDefinition[],gems:readonly Gem[],graphs:readonly SocketGraph[],characterLevel:number):CompiledGem[]{
  check(int(characterLevel,1,1000)&&definitions.length<=512&&gems.length<=10000&&graphs.length<=9,'input bounds');
  const defs=new Map<string,GemDefinition>(),instances=new Map<string,Gem>();
  for(const d of definitions){
    check(id(d.id)&&!defs.has(d.id)&&colors.includes(d.color)&&int(d.minLevel,1,1000),'definition');
    if(d.kind==='active'){tags(d.tags);check((d.summon?d.tags.includes('minion')&&d.tags.includes('summon')&&!d.tags.includes('projectile')&&d.damageType==='physical':d.tags.includes('projectile')&&!d.tags.includes('summon'))&&['physical','lightning'].includes(d.damageType)&&num(d.baseDamage,0,1e6)&&num(d.manaCost,0,1e6)&&int(d.cooldownTicks,1,1000000),'active definition');if(d.summon){const s=d.summon;check(int(s.count,1,16)&&int(s.durationTicks,1,18000)&&num(s.life,1,1e6)&&num(s.moveSpeed,0,3000)&&num(s.range,1,240)&&int(s.attackTicks,1,1000000)&&num(s.deathBurst.radius,1,240)&&num(s.deathBurst.damage,0,1e6),'summon definition');}}
    else {check(d.kind==='support'&&effects.includes(d.effect)&&num(d.costMultiplier,1,5)&&num(d.damageMultiplier,.1,1),'support definition');tags(d.requiresTags);}
    defs.set(d.id,d);
  }
  for(const g of gems){check(id(g.id)&&!instances.has(g.id)&&defs.has(g.definitionId)&&int(g.level,1,20)&&int(g.quality,0,20)&&int(g.xp,0,Math.max(0,gemXpToNext(g.level)-1)),'gem instance');instances.set(g.id,g);}
  const used=new Set<string>(),items=new Set<string>();const out:CompiledGem[]=[];
  for(const graph of [...graphs].sort((a,b)=>cmp(a.itemId,b.itemId))){
    check(id(graph.itemId)&&!items.has(graph.itemId)&&graph.sockets.length<=4&&graph.links.length<=6,'item graph');items.add(graph.itemId);
    const sockets=new Map<string,Socket>(),adj=new Map<string,string[]>();
    for(const s of graph.sockets){
      check(id(s.id)&&!sockets.has(s.id)&&colors.includes(s.color),'socket');sockets.set(s.id,s);adj.set(s.id,[]);
      if(s.gemId!==undefined){const g=instances.get(s.gemId);check(g&&!used.has(s.gemId),'missing or multiply socketed gem');const d=defs.get(g.definitionId)!;check(compatible(s.color,d.color)&&characterLevel>=d.minLevel+g.level-1,'color or level requirement');used.add(g.id);}
    }
    for(const link of graph.links){check(Array.isArray(link)&&link.length===2,'invalid link');const [a,b]=link;check(a!==b&&adj.has(a)&&adj.has(b)&&!adj.get(a)!.includes(b),'invalid or duplicate link');adj.get(a)!.push(b);adj.get(b)!.push(a);}
    const seen=new Set<string>();
    for(const start of [...sockets.keys()].sort(cmp)){
      if(seen.has(start))continue;const group=[start];seen.add(start);
      for(let i=0;i<group.length;i++)for(const n of adj.get(group[i]!)!)if(!seen.has(n)){seen.add(n);group.push(n);}
      const occupied=group.sort(cmp).flatMap(sid=>{const gid=sockets.get(sid)!.gemId;if(gid===undefined)return [];const g=instances.get(gid)!;return [{sid,g,d:defs.get(g.definitionId)!}];});
      for(const a of occupied){
        if(a.d.kind!=='active')continue;const d=a.d;
        const supports=occupied.filter(s=>s.d.kind==='support').sort((x,y)=>y.g.level-x.g.level||cmp(x.g.id,y.g.id));
        const applied=new Set<string>(),usedEffects=new Set<string>(),selected:string[]=[],inactive:{gemId:string;reason:'incompatible'|'duplicate'}[]=[];
        let projectiles=d.summon?0:1,pierces=0,chains=0,mana=d.manaCost,damage=d.baseDamage*(1+.08*(a.g.level-1))*(1+.005*a.g.quality);
        for(const s of supports){if(s.d.kind!=='support')continue;
          if(d.summon||!s.d.requiresTags.every(t=>d.tags.includes(t))){inactive.push({gemId:s.g.id,reason:'incompatible'});continue;}
          if(applied.has(s.d.id)||usedEffects.has(s.d.effect)){inactive.push({gemId:s.g.id,reason:'duplicate'});continue;}
          applied.add(s.d.id);usedEffects.add(s.d.effect);selected.push(s.g.id);mana*=s.d.costMultiplier;damage*=s.d.damageMultiplier;
          if(s.d.effect==='multi-projectile')projectiles+=2;if(s.d.effect==='pierce')pierces+=2;if(s.d.effect==='chain')chains+=2;
        }
        const required:Behavior[]=[d.summon?'summon':'projectile'];if(projectiles>1)required.push('multi-projectile');if(pierces)required.push('pierce');if(chains)required.push('chain');for(const effect of ['poison-on-hit','on-kill-burst','on-crit-burst'] as const)if(usedEffects.has(effect))required.push(effect);
        out.push({itemId:graph.itemId,socketId:a.sid,gemId:a.g.id,definitionId:d.id,tags:[...d.tags],damageType:d.damageType,baseDamage:damage,manaCost:Math.ceil(mana),cooldownTicks:d.cooldownTicks,projectiles,pierces,chains,...(d.summon?{summon:{...d.summon,deathBurst:{...d.summon.deathBurst}}}:{}),supports:selected,required,inactive});
      }
    }
  }
  return out.sort((a,b)=>cmp(a.itemId,b.itemId)||cmp(a.socketId,b.socketId));
}
/** Adapter must explicitly declare the spatial rules it actually implements. */
export function requireGemCapabilities(skills:readonly CompiledGem[],available:readonly Behavior[]):void{
  const missing=[...new Set(skills.flatMap(s=>s.required))].filter(x=>!available.includes(x));check(!missing.length,'missing capabilities: '+missing.join(','));
}
/** Returns fresh definitions. Values provisional; support levels govern eligibility/duplicate priority for now. */
export function starterGems():GemDefinition[]{return [
  {id:'piercing-shot',kind:'active',color:'green',tags:['attack','projectile'],minLevel:1,damageType:'physical',baseDamage:24,manaCost:5,cooldownTicks:12},
  {id:'storm-bolt',kind:'active',color:'blue',tags:['spell','projectile','lightning'],minLevel:1,damageType:'lightning',baseDamage:30,manaCost:8,cooldownTicks:15},
  {id:'scatter',kind:'support',color:'green',requiresTags:['projectile'],minLevel:2,effect:'multi-projectile',costMultiplier:1.3,damageMultiplier:.8},
  {id:'pierce',kind:'support',color:'green',requiresTags:['projectile','attack'],minLevel:2,effect:'pierce',costMultiplier:1.15,damageMultiplier:.95},
  {id:'chain',kind:'support',color:'blue',requiresTags:['projectile','spell'],minLevel:2,effect:'chain',costMultiplier:1.25,damageMultiplier:.8}
];}
/** Expanded content catalog; starterGems remains the original fixture. */
export function expandedGems():GemDefinition[]{return [...starterGems(),
  {id:'summon-wisp',kind:'active',color:'purple',tags:['minion','summon'],minLevel:3,damageType:'physical',baseDamage:8,manaCost:7,cooldownTicks:30,summon:{count:2,durationTicks:180,life:20,moveSpeed:120,range:6,attackTicks:10,deathBurst:{radius:35,damage:30}}},
  {id:'venom',kind:'support',color:'green',requiresTags:['projectile'],minLevel:2,effect:'poison-on-hit',costMultiplier:1.2,damageMultiplier:.9},
  {id:'death-nova',kind:'support',color:'red',requiresTags:['projectile'],minLevel:3,effect:'on-kill-burst',costMultiplier:1.25,damageMultiplier:.9},
  {id:'crit-nova',kind:'support',color:'blue',requiresTags:['projectile'],minLevel:3,effect:'on-crit-burst',costMultiplier:1.25,damageMultiplier:.9}
];}
