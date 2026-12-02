import { resolveStat, type Modifier } from './index.ts';
import type { HitInput } from './damage.ts';
import type { AreaSkill, ArenaTriggers, SummonSpec } from './arena.ts';
import type { TriggerRule } from './events.ts';
import type { AilmentSpec } from './ailments.ts';
import { EquipmentInventory, type EquipmentCatalog, type EquipmentState } from './equipment.ts';
import type { Gem, GemDefinition, Behavior } from './gems.ts';
import type { TalentTree, TalentState, TalentBudget } from './talents.ts';
import { compileKeystones, transformKeystoneResources, transformKeystoneSkill } from './keystones.ts';

export type BaseStats=Readonly<{maxLife:number;maxMana:number;maxShield:number;armor:number;lifeRegen:number;manaRegen:number;moveSpeed:number;critChance:number;critMultiplier:number}>;
export type BuildCapability=Behavior|'life-cost'|'summon-death'|'movement'|'dot-damage'|'minion-stats'|'poison-spread'|'summon-expiry-burst'|'chain-finale';
export type BuildInput=Readonly<{tree:TalentTree;talents:TalentState;budget:TalentBudget;catalog:EquipmentCatalog;definitions:readonly GemDefinition[];gems:readonly Gem[];equipment:EquipmentState;bagCapacity:number;base:BaseStats}>;
const resourceStats=['maxLife','maxMana','maxShield','armor','lifeRegen','manaRegen','moveSpeed'] as const;
const skillStats=['damage','critChance','critMultiplier','attackSpeed'] as const;
const futureStats=['dotDamage','minionLife','minionAttackSpeed'] as const;
const cmp=(a:string,b:string)=>a<b?-1:a>b?1:0;
function check(ok:unknown,msg:string):asserts ok{if(!ok)throw new RangeError('Build: '+msg);}
function bounded(n:number,min=0,max=1e9):number{check(Number.isFinite(n)&&n>=min&&n<=max,'invalid or out-of-range stat');return n;}
function validateModifiers(mods:readonly Modifier[]):void{
  const seen=new Set<string>();
  for(const m of mods){check(!seen.has(m.id),'duplicate modifier ID');seen.add(m.id);check([...resourceStats,...skillStats,...futureStats].some(s=>s===m.stat),'unknown stat: '+m.stat);check(m.stat!=='damage'||m.operation!=='flat','flat damage requires typed added vector');check(!resourceStats.some(s=>s===m.stat)||!(m.requiresTags??[]).length,'conditional global stat unsupported');}
}
/** Preview is pure and carries capability requirements, never a live character or cast. */
export function compileBuild(input:BuildInput){
  const {tree,talents,budget,base}=input;
  for(const stat of [...resourceStats,'critChance','critMultiplier'] as const)bounded(base[stat],stat==='maxLife'||stat==='critMultiplier'?1:0,stat==='critChance'?1:1e9);
  const allocation=tree.validate(talents,budget);
  const inventory=new EquipmentInventory(input.catalog,input.definitions,input.gems,budget.level,input.bagCapacity);
  const gear=inventory.compile(input.equipment),policy=compileKeystones(tree,allocation,budget);
  const modifiers=[...tree.modifiers(allocation,budget),...gear.modifiers].sort((a,b)=>cmp(a.id,b.id));validateModifiers(modifiers);
  const resources=Object.fromEntries(resourceStats.map(stat=>[stat,bounded(resolveStat(base[stat],stat,modifiers),stat==='maxLife'?1:0)])) as Record<typeof resourceStats[number],number>;
  const stats={...resources,...transformKeystoneResources(policy,resources.maxLife,resources.maxShield)};bounded(stats.maxShield);
  const required=new Set<BuildCapability>();
  if(policy.lifeCost)required.add('life-cost');if(policy.summonBurst)required.add('summon-death');
  if(modifiers.some(m=>m.stat==='moveSpeed'))required.add('movement');
  // These stats have no applicable current gem; preserve provenance and block silent runtime use.
  const deferred=modifiers.filter(m=>futureStats.some(s=>s===m.stat));
  if(deferred.some(m=>m.stat==='dotDamage')||policy.dotFocus)required.add('dot-damage');
  if(deferred.some(m=>m.stat==='minionLife'||m.stat==='minionAttackSpeed'))required.add('minion-stats');
  let summon:SummonSpec|undefined;
  const skills=gear.skills.map(g=>{
    for(const c of g.required)required.add(c);
    const tags=g.summon?['minion','physical']:[...new Set([...g.tags,g.damageType])].sort(cmp);
    const critChance=Math.min(1,bounded(resolveStat(base.critChance,'critChance',modifiers,tags)));
    const critMultiplier=Math.max(1,bounded(resolveStat(base.critMultiplier,'critMultiplier',modifiers,tags)));
    const speed=tags.includes('attack')?bounded(resolveStat(1,'attackSpeed',modifiers,tags),0.000001):1;
    const cooldownTicks=Math.max(1,Math.ceil(g.cooldownTicks/speed));check(cooldownTicks<=1000000,'cooldown bound');
    const adjusted=transformKeystoneSkill(policy,{manaCost:g.manaCost,cooldownTicks,tags,critChance,modifiers,ailments:[]});
    const damage=bounded(resolveStat(g.baseDamage,'damage',adjusted.modifiers,tags));
    // Bake damage exactly once. Do not pass the original modifiers to resolveHit again.
    const hit:HitInput={base:{[g.damageType]:damage},tags,critChance:g.summon?0:adjusted.critChance,critMultiplier};
    if(g.summon){
      check(!summon,'only one summon active supported');const spec=g.summon;
      const life=bounded(resolveStat(spec.life,'minionLife',modifiers,['minion']),1);
      const attackTicks=Math.max(1,Math.ceil(spec.attackTicks/bounded(resolveStat(1,'minionAttackSpeed',modifiers,['minion']),0.000001)));
      check(attackTicks<=1000000,'summon attack interval');
      const burst=bounded(resolveStat(spec.deathBurst.damage,'damage',modifiers,['minion','fire','area'])*(policy.dotFocus?.65:1));
      summon={...spec,id:g.gemId,manaCost:g.manaCost,cooldownTicks:adjusted.cooldownTicks,life,damage,attackTicks,deathBurst:{radius:spec.deathBurst.radius,damage:burst}};
    }
    const chainFinale=gear.chainFinaleIds?.includes(g.gemId)===true;
    if(chainFinale)required.add('chain-finale');
    return {id:g.gemId,definitionId:g.definitionId,itemId:g.itemId,socketId:g.socketId,...(chainFinale?{chainFinale:true as const}:{}),hit,manaCost:adjusted.manaCost,lifeCost:adjusted.lifeCost,cooldownTicks:adjusted.cooldownTicks,projectiles:g.projectiles,pierces:g.pierces,chains:g.chains,supports:[...g.supports],inactive:g.inactive.map(x=>({...x})),required:[...g.required]};
  });
  // Linked effects are scoped to the originating active instance, never the whole character.
  const rules:TriggerRule[]=[],areas:AreaSkill[]=[],ailments:{skillId:string;specs:readonly AilmentSpec[]}[]=[];
  const usedIds=new Set(skills.map(s=>s.id));let nextArea=0;
  const poison:AilmentSpec={kind:'poison',magnitude:4,durationTicks:15,chance:1};
  for(const skill of skills){
    const venom=skill.required.includes('poison-on-hit');
    if(venom){required.add('dot-damage');ailments.push({skillId:skill.id,specs:[{...poison}]});}
    for(const effect of ['on-kill-burst','on-crit-burst'] as const){
      if(!skill.required.includes(effect))continue;
      check(rules.length<32,'linked trigger catalog capacity');
      let id:string;do{id='linked-area-'+nextArea++;}while(usedIds.has(id));usedIds.add(id);
      const tags=['area','fire','spell'];
      const damage=bounded(resolveStat(20,'damage',modifiers,tags)*(policy.dotFocus?.65:1));
      areas.push({id,radius:45,maxTargets:16,hit:{base:{fire:damage},tags,critChance:0}});
      rules.push({id:'rule-'+id,sourceId:'player',on:effect==='on-kill-burst'?'kill':'critical',skillId:id,requiresSkillId:skill.id,cooldownTicks:6,allowDot:effect==='on-kill-burst'});
      if(venom)ailments.push({skillId:id,specs:[{...poison}]});
    }
  }
  check(ailments.length<=64,'linked ailment catalog capacity');
  if(gear.poisonSpread)required.add('poison-spread');
  const summonExpiryBurst=gear.summonExpiryBurst&&summon!==undefined;
  if(summonExpiryBurst)required.add('summon-expiry-burst');
  const arenaEffects:ArenaTriggers|null=rules.length||ailments.length||summon||gear.poisonSpread?{rules,skills:areas,ailments,...(summon?{summon}:{}),...(gear.poisonSpread?{poisonSpread:true as const}:{}),...(summonExpiryBurst?{summonExpiryBurst:true as const}:{})}:null;
  return {arenaEffects,schemaVersion:1 as const,treeVersion:allocation.treeVersion,points:tree.points(allocation,budget),stats,skills,keystones:policy,modifiers,deferredModifierIds:deferred.map(m=>m.id),required:[...required].sort(cmp)};
}
export type CompiledBuild=ReturnType<typeof compileBuild>;
/** Required at the runtime boundary; caller must advertise only implemented capabilities. */
export function requireBuildCapabilities(build:CompiledBuild,available:readonly BuildCapability[]):void{
  const missing=build.required.filter(c=>!available.includes(c));check(!missing.length,'missing capabilities: '+missing.join(','));
}
/** Equip candidate and compile as one pure operation; failure leaves input unchanged. */
export function compileEquippedBuild(input:BuildInput,itemId:string,slot:Parameters<EquipmentInventory['equip']>[2]){
  const inventory=new EquipmentInventory(input.catalog,input.definitions,input.gems,input.budget.level,input.bagCapacity);
  const equipment=inventory.equip(input.equipment,itemId,slot);
  return {equipment,build:compileBuild({...input,equipment})};
}
