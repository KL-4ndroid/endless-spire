import type { Modifier } from './index.ts';
import type { TalentBudget, TalentState, TalentTree } from './talents.ts';
import { KEYSTONE_IDS, PROTOTYPE_TREE_VERSION } from './prototype-talents.ts';

export type KeystoneCapability = 'life-cost'|'skill-transform'|'resource-transform'|'summon-death';
export type KeystonePolicy = Readonly<{
  active:readonly string[]; required:readonly KeystoneCapability[];
  lifeCost:boolean; noCrit:boolean; attackHaste:boolean; dotFocus:boolean; summonBurst:boolean; shieldTrade:boolean;
}>;
/** Validated allocation -> declarative policy; no silent unsupported keystone. */
export function compileKeystones(tree:TalentTree,state:TalentState,budget:TalentBudget):KeystonePolicy {
  const valid=tree.validate(state,budget);
  const active=tree.definition().nodes.filter(n=>n.tier==='keystone'&&valid.allocated.includes(n.id)).map(n=>n.id).sort();
  if(active.length&&(valid.treeVersion!==PROTOTYPE_TREE_VERSION||active.some(id=>!KEYSTONE_IDS.some(k=>k===id))))throw new RangeError('Unsupported keystone definition');
  const has=(i:number)=>active.includes(KEYSTONE_IDS[i]!);
  const required:KeystoneCapability[]=[];
  if(has(0))required.push('life-cost');
  if(has(1)||has(2)||has(3))required.push('skill-transform');
  if(has(4))required.push('summon-death');
  if(has(5))required.push('resource-transform');
  return {active,required,lifeCost:has(0),noCrit:has(1),attackHaste:has(2),dotFocus:has(3),summonBurst:has(4),shieldTrade:has(5)};
}
export function requireKeystoneCapabilities(policy:KeystonePolicy,available:readonly KeystoneCapability[]):void {
  const missing=policy.required.filter(c=>!available.includes(c));
  if(missing.length)throw new RangeError('Missing keystone capabilities: '+missing.join(','));
}
function nonnegative(n:number):number {if(!Number.isFinite(n)||n<0)throw new RangeError('Invalid numeric input');return n;}
export type KeystoneSkillInput = Readonly<{keystoneApplied?:boolean;manaCost:number;cooldownTicks:number;tags:readonly string[];critChance:number;modifiers:readonly Modifier[];ailments:readonly Readonly<{kind:string;magnitude:number;chance?:number}>[]}>;
/** Pure Build compiler adapter; apply once to final skill (after normal modifiers). */
export function transformKeystoneSkill(policy:KeystonePolicy,skill:KeystoneSkillInput){
  nonnegative(skill.manaCost);nonnegative(skill.cooldownTicks);nonnegative(skill.critChance);
  if(skill.keystoneApplied||!Number.isSafeInteger(skill.cooldownTicks)||skill.critChance>1||skill.modifiers.some(m=>m.id.startsWith('keystone:')))throw new RangeError('Invalid or already transformed skill');
  const attack=skill.tags.includes('attack');
  const modifiers=skill.modifiers.map(m=>({...m,...(m.requiresTags?{requiresTags:[...m.requiresTags]}:{})}));
  if(policy.attackHaste&&attack)modifiers.push({id:'keystone:haste',stat:'damage',operation:'more',value:-.2});
  if(policy.dotFocus)modifiers.push({id:'keystone:dot-focus',stat:'damage',operation:'more',value:-.35});
  return {keystoneApplied:true,manaCost:policy.lifeCost?0:skill.manaCost,lifeCost:policy.lifeCost?skill.manaCost:0,cooldownTicks:policy.attackHaste&&attack&&skill.cooldownTicks>0?Math.max(1,Math.ceil(skill.cooldownTicks/1.3)):skill.cooldownTicks,tags:[...skill.tags],critChance:policy.noCrit?0:skill.critChance,modifiers,ailments:skill.ailments.map(a=>({...a,magnitude:nonnegative(a.magnitude*(policy.dotFocus&&['ignite','bleed','poison'].includes(a.kind)?1.5:1)),...(policy.noCrit&&a.chance!==0?{chance:1}:{})}))};
}
/** Blood cost cannot kill the caster; reject before any resource mutation. */
export function canPayKeystoneCost(life:number,mana:number,cost:Readonly<{lifeCost:number;manaCost:number}>):boolean {
  nonnegative(life);nonnegative(mana);nonnegative(cost.lifeCost);nonnegative(cost.manaCost);
  return life>cost.lifeCost&&mana>=cost.manaCost;
}
/** Trade half of final max life for equal additional max shield; never lower life below 1. */
export function transformKeystoneResources(policy:KeystonePolicy,maxLife:number,maxShield:number){
  nonnegative(maxLife);nonnegative(maxShield);if(maxLife<1)throw new RangeError('Invalid max life');
  const exchange=policy.shieldTrade?Math.min(Math.floor(maxLife/2),maxLife-1):0;
  return {maxLife:maxLife-exchange,maxShield:nonnegative(maxShield+exchange)};
}
