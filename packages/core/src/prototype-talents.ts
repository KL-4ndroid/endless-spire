import { TalentTree, type TalentNode } from './talents.ts';
import { createStarterTalentTree } from './talent-content.ts';
import type { Modifier } from './index.ts';

export const PROTOTYPE_TREE_VERSION = 'prototype-v1';
export const KEYSTONE_IDS = ['strength-10','critical-10','dexterity-10','elements-10','summons-10','defense-10'] as const;
const regions = ['strength','critical','dexterity','elements','summons','defense'] as const;
const names = ['血之契約','無相之力','疾風之心','元素共鳴','亡魂餘燼','不滅壁壘'];
const flat = (stat:string,value:number):Modifier => ({id:'effect',stat,operation:'flat',value});
const inc = (stat:string,value:number,tags?:readonly string[]):Modifier => ({id:'effect',stat,operation:'increased',value,...(tags?{requiresTags:tags}:{})});
const more = (stat:string,value:number,tags?:readonly string[]):Modifier => ({id:'effect',stat,operation:'more',value,...(tags?{requiresTags:tags}:{})});
const extras:readonly (readonly [string,Modifier][])[] = [
  [['堅毅',flat('maxLife',12)],['重刃',inc('damage',.1,['physical'])],['血脈',inc('maxLife',.08)],['裂刃',inc('damage',.15,['physical'])],['厚甲',inc('armor',.12)],['鋼骨',more('damage',.1,['physical'])]],
  [['凝神',flat('critChance',.015)],['銳意',flat('critMultiplier',.12)],['精準',inc('critChance',.12)],['破綻',flat('critMultiplier',.18)],['敏銳',inc('damage',.08)],['極意',inc('critChance',.2)]],
  [['輕步',inc('attackSpeed',.08)],['飛矢',inc('damage',.12,['projectile'])],['迅影',inc('attackSpeed',.1)],['疾步',inc('moveSpeed',.1)],['穩弓',inc('damage',.15,['projectile'])],['凌風',more('attackSpeed',.08)]],
  [['火種',inc('damage',.12,['fire'])],['霜雷',inc('damage',.1,['spell'])],['靈泉',flat('maxMana',15)],['餘燼',inc('dotDamage',.15)],['回流',inc('manaRegen',.15)],['聚能',more('damage',.08,['spell'])]],
  [['牽引',inc('damage',.1,['minion'])],['守魂',inc('minionLife',.15)],['魂契',inc('damage',.12,['minion'])],['靈盾',inc('minionLife',.2)],['軍勢',inc('minionAttackSpeed',.1)],['魂火',more('damage',.1,['minion'])]],
  [['鐵壁',inc('armor',.12)],['護身',flat('maxLife',12)],['屏障',flat('maxShield',15)],['回春',inc('lifeRegen',.15)],['壁壘',inc('maxShield',.15)],['磐石',inc('maxLife',.08)]]
];

/** 60 allocatable nodes + free origin. Starter-v1 remains available for old builds. */
export function createPrototypeTalentTree():TalentTree {
  const old=createStarterTalentTree().definition();
  const nodes:TalentNode[]=old.nodes.map(n=>({...n,neighbors:[...n.neighbors]}));
  const byId=new Map(nodes.map(n=>[n.id,n]));
  const connect=(a:string,b:string)=>{for(const [from,to] of [[a,b],[b,a]] as const){const n=byId.get(from)!;const next={...n,neighbors:[...n.neighbors,to]};byId.set(from,next);}};
  for(const [i,region] of regions.entries()){
    const anchor=byId.get(region+'-3')!;
    const radius=Math.hypot(anchor.x,anchor.y), ux=anchor.x/radius,uy=anchor.y/radius;
    const positions=[[400,-45],[400,45],[485,0],[570,-45],[570,45],[655,0],[750,0]] as const;
    for(let j=4;j<=10;j++){
      const [r,offset]=positions[j-4]!;
      const entry=extras[i]![j-4];
      const node:TalentNode={id:region+'-'+j,name:j===10?names[i]!:entry![0],tier:j===10?'keystone':j===9?'core':j===6?'notable':'minor',x:Math.round(ux*r-uy*offset),y:Math.round(uy*r+ux*offset),neighbors:[],minLevel:j===10?10:j>=7?6:3,modifiers:j===10?[]:[entry![1]],...(j===10?{requires:[region+'-9']}:{})};
      byId.set(node.id,node);
    }
    for(const [a,b] of [[3,4],[3,5],[4,6],[5,6],[6,7],[6,8],[7,9],[8,9],[9,10]] as const)connect(region+'-'+a,region+'-'+b);
  }
  for(const [i,region] of regions.entries())connect(region+'-6',regions[(i+1)%regions.length]!+'-6');
  return new TalentTree({version:PROTOTYPE_TREE_VERSION,origin:old.origin,nodes:[...byId.values()]});
}
