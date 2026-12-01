import { performance } from 'node:perf_hooks';
import { PackArena } from '../packages/core/src/arena.ts';
import { compileBuild } from '../packages/core/src/build.ts';
import { createStarterTalentTree } from '../packages/core/src/talent-content.ts';
import { starterEquipmentCatalog } from '../packages/core/src/equipment.ts';
import { starterGems, expandedGems } from '../packages/core/src/gems.ts';
const tree=createStarterTalentTree();
const withMixed=process.argv.includes('--mixed');
const withLinked=process.argv.includes('--linked')||withMixed;
if(withLinked&&['--triggers','--dots','--controls','--summons'].some(f=>process.argv.includes(f)))throw new RangeError('--linked cannot be combined with prototype flags');
const gems=(withMixed?['storm-bolt','venom','crit-nova','summon-wisp']:withLinked?['storm-bolt','chain','venom','crit-nova']:['storm-bolt','scatter','chain']).map((definitionId,i)=>({id:'g'+i,definitionId,level:1,xp:0,quality:0}));
const item={id:'w',baseId:'storm-wand',itemLevel:1,rarity:'normal',affixes:[],graph:{itemId:'w',sockets:gems.map((g,i)=>({id:'s'+i,color:'white',gemId:g.id})),links:gems.slice(1).map((_,i)=>['s'+i,'s'+(i+1)])}};
const original=compileBuild({tree,talents:tree.empty(),budget:{level:10,earned:0},catalog:starterEquipmentCatalog(),definitions:withLinked?expandedGems():starterGems(),gems,equipment:{items:[item],bag:[],equipped:{weapon:'w'}},bagCapacity:4,base:{maxLife:100,maxMana:1e6,maxShield:0,armor:0,lifeRegen:0,manaRegen:0,moveSpeed:0,critChance:0,critMultiplier:1.5}});
// Synthetic workload: one triple-projectile cast/tick, not a balanced player build.
const withTriggers=process.argv.includes('--triggers');
const withControls=process.argv.includes('--controls');
const withDots=process.argv.includes('--dots')||withControls;
const withSummons=process.argv.includes('--summons');
const baseTriggers=withTriggers||withDots?{rules:[{id:'crit-nova',sourceId:'player',on:'critical',skillId:'nova'}],skills:[{id:'nova',radius:70,maxTargets:16,hit:{base:{fire:20},tags:['fire','area']}}],...(withDots?{ailments:[{skillId:'g0',specs:[{kind:'poison',magnitude:1,durationTicks:30},...(withControls?[{kind:'shock',magnitude:.3,durationTicks:30},{kind:'chill',magnitude:.25,durationTicks:30},{kind:'freeze',magnitude:.5,durationTicks:15}]:[])]},{skillId:'nova',specs:[{kind:'ignite',magnitude:1,durationTicks:30}]}]}:{})}:undefined;
const triggers=withSummons?{...(baseTriggers??{rules:[],skills:[]}),summon:{id:'wisp',manaCost:0,cooldownTicks:1,count:16,durationTicks:60,life:100,moveSpeed:120,range:6,attackTicks:3,damage:8}}:baseTriggers;
const build={...original,skills:original.skills.map(s=>({...s,cooldownTicks:1,hit:{...s.hit,critChance:withLinked||withTriggers||withDots?1:s.hit.critChance}}))};
const percentile=(sorted,p)=>sorted[Math.ceil(sorted.length*p)-1];
function run(count,mode){
  const enemies=Array.from({length:count},(_,i)=>({id:'e'+i,x:(i%25)*32-384,y:Math.floor(i/25)*32-304,radius:4,life:1e9,shield:0,armor:0}));
  const arena=new PackArena(build,{x:0,y:0},enemies,42,mode,triggers),times=[];let impacts=0,bursts=0,dotPulses=0,minionHits=0;
  for(let i=0;i<700;i++){
    const angle=i*2.399963229728653;const command=withMixed&&i%30===0?{skillId:'g3',aim:{x:0,y:0}}:withSummons&&i%61===0?{skillId:'wisp',aim:{x:0,y:0}}:{skillId:'g0',aim:{x:Math.cos(angle)*200,y:Math.sin(angle)*200}};
    const start=performance.now();const result=arena.step(command);const elapsed=performance.now()-start;
    if(i>=100){times.push(elapsed);impacts+=result.impacts.length;bursts+=result.bursts.length;dotPulses+=result.impacts.filter(i=>i.via==='dot').length;minionHits+=result.impacts.filter(i=>i.via==='minion').length;}
  }
  times.sort((a,b)=>a-b);
  return {count,mode,withMixed,withLinked,withTriggers,withDots,withControls,withSummons,ticks:times.length,impacts,bursts,dotPulses,minionHits,p50:+percentile(times,.5).toFixed(3),p95:+percentile(times,.95).toFixed(3),p99:+percentile(times,.99).toFixed(3),max:+times.at(-1).toFixed(3)};
}
for(const count of [100,300,500])for(const mode of ['scan','grid'])console.log(JSON.stringify(run(count,mode)));
