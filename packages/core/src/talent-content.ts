import { TalentTree, type TalentNode } from './talents.ts';
import type { Modifier } from './index.ts';
/** Starter graph only; numbers and topology are provisional, not balanced content. */
export function createStarterTalentTree():TalentTree {
  const branches:readonly {id:string; name:string; x:number;y:number; mods:readonly Modifier[]}[]=[
    {id:'strength',name:'力量',x:0,y:-100,mods:[{id:'power',stat:'damage',operation:'increased',value:.12,requiresTags:['physical']},{id:'life',stat:'maxLife',operation:'flat',value:15},{id:'impact',stat:'damage',operation:'more',value:.12,requiresTags:['physical']}]},
    {id:'critical',name:'爆擊',x:87,y:-50,mods:[{id:'chance',stat:'critChance',operation:'flat',value:.02},{id:'mult',stat:'critMultiplier',operation:'flat',value:.15},{id:'focus',stat:'critChance',operation:'increased',value:.2}]},
    {id:'dexterity',name:'敏捷',x:87,y:50,mods:[{id:'speed',stat:'attackSpeed',operation:'increased',value:.08},{id:'shot',stat:'damage',operation:'increased',value:.18,requiresTags:['projectile']},{id:'swift',stat:'attackSpeed',operation:'more',value:.1}]},
    {id:'elements',name:'元素',x:0,y:100,mods:[{id:'spell',stat:'damage',operation:'increased',value:.1,requiresTags:['spell']},{id:'mana',stat:'maxMana',operation:'flat',value:20},{id:'surge',stat:'damage',operation:'more',value:.12,requiresTags:['spell']}]},
    {id:'summons',name:'召喚',x:-87,y:50,mods:[{id:'minion',stat:'damage',operation:'increased',value:.12,requiresTags:['minion']},{id:'minionlife',stat:'minionLife',operation:'increased',value:.2},{id:'legion',stat:'damage',operation:'more',value:.12,requiresTags:['minion']}]},
    {id:'defense',name:'防禦',x:-87,y:-50,mods:[{id:'armor',stat:'armor',operation:'increased',value:.15},{id:'life',stat:'maxLife',operation:'flat',value:20},{id:'shield',stat:'maxShield',operation:'increased',value:.2}]}
  ];
  const nodes:TalentNode[]=[{id:'origin',name:'塔之心',tier:'origin',x:0,y:0,neighbors:branches.map(b=>b.id+'-1')}];
  for(const b of branches)for(let i=1;i<=3;i++)nodes.push({id:b.id+'-'+i,name:b.name+' '+i,tier:i===1?'minor':i===2?'notable':'core',x:b.x*i,y:b.y*i,neighbors:[i===1?'origin':b.id+'-'+(i-1),...(i<3?[b.id+'-'+(i+1)]:[])],minLevel:i===3?3:1,modifiers:[b.mods[i-1]!]});
  return new TalentTree({version:'starter-v1',origin:'origin',nodes});
}
