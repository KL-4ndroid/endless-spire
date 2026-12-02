import { compileBuild } from '../../../../packages/core/src/build.ts';
import { createStarterTalentTree } from '../../../../packages/core/src/talent-content.ts';
import { starterEquipmentCatalog,type EquipmentState } from '../../../../packages/core/src/equipment.ts';
import { expandedGems,type Gem } from '../../../../packages/core/src/gems.ts';
import { CoreAdapter } from '../core/adapter.ts';
import { starterBuild } from './starter.ts';
export type BuildChoice=Readonly<{mode:'starter'|'practice';active:string;supports:readonly string[];talents:readonly string[]}>;
export const defaultChoice=():BuildChoice=>({mode:'starter',active:'piercing-shot',supports:[],talents:[]});
export const practiceChoice=():BuildChoice=>({...defaultChoice(),mode:'practice'});
const tree=createStarterTalentTree();
const defs=expandedGems();
export const gemOptions=()=>defs.map(d=>({...d}));
export const talentOptions=()=>tree.definition().nodes.filter(n=>n.tier!=='origin');
const budget={level:3,earned:2} as const;
export function changeTalent(choice:BuildChoice,id:string):BuildChoice{
  if(choice.mode!=='practice')throw new RangeError('僅練習模式可配置天賦');
  const state={...tree.empty(),allocated:choice.talents};
  const next=tree.change(state,budget,choice.talents.includes(id)?{refund:[id]}:{allocate:[id]});
  return {...choice,talents:next.allocated};
}
export function gemName(id:string):string{
  const names:Record<string,string>={'piercing-shot':'穿刺射擊','storm-bolt':'風暴彈','summon-wisp':'召喚微光','scatter':'多重投射','pierce':'穿透','chain':'連鎖','venom':'毒擊','death-nova':'擊殺爆發','crit-nova':'暴擊爆發'};
  return names[id]??id;
}
/** Ephemeral, explicitly selected level-3 lab loadout. Never grants permanent resources. */
export function compileChoice(choice:BuildChoice){
  if(choice.mode==='starter'){
    if(choice.active!=='piercing-shot'||choice.supports.length||choice.talents.length)throw new RangeError('初始配置不可修改');
    return starterBuild();
  }
  if(choice.mode!=='practice')throw new RangeError('未知練習模式');
  if(!defs.some(d=>d.id===choice.active&&d.kind==='active'))throw new RangeError('主動技能無效');
  if(choice.supports.length>3||new Set(choice.supports).size!==choice.supports.length||!choice.supports.every(id=>defs.some(d=>d.id===id&&d.kind==='support')))throw new RangeError('最多三顆不同的輔助技能石');
  const gems:Gem[]=[choice.active,...choice.supports].map((definitionId,i)=>({id:'g'+i,definitionId,level:1,xp:0,quality:0}));
  const equipment:EquipmentState={items:[{id:'w',baseId:'storm-wand',itemLevel:1,rarity:'normal',affixes:[],graph:{itemId:'w',sockets:gems.map((g,i)=>({id:'s'+i,color:'white',gemId:g.id})),links:gems.slice(1).map((_,i):[string,string]=>['s'+i,'s'+(i+1)])}}],bag:[],equipped:{weapon:'w'}};
  return compileBuild({tree,talents:{...tree.empty(),allocated:choice.talents},budget,catalog:starterEquipmentCatalog(),definitions:defs,gems,equipment,bagCapacity:4,base:{maxLife:100,maxMana:100,armor:0,maxShield:0,lifeRegen:1,manaRegen:3,moveSpeed:100,critChance:0,critMultiplier:1.5}});
}
export function validatedChoice(choice:BuildChoice){
  const copy:BuildChoice={mode:choice.mode,active:choice.active,supports:[...choice.supports],talents:[...choice.talents]};
  const build=compileChoice(copy);
  // Isolated candidate arena invokes actual capability validation, never the live tower.
  new CoreAdapter(42).startFloor(build);
  return {choice:copy,build};
}
