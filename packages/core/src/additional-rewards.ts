import { SeededRng } from './index.ts';
import { safeInt } from './checkpoint.ts';
import { levelEfficiencyPercent, monsterLevel, type EnemyRank } from './experience.ts';
import { expandedGems, type Gem, type GemDefinition } from './gems.ts';
import { validateLootFacts } from './loot.ts';
import type { SettlementFact } from './profile.ts';
import type { SurvivalState } from './survival.ts';

/** Detached, provisional definitions only. Never apply to profile or replayed acknowledgements. */
export const ADDITIONAL_REWARD_VERSION='additional-rewards-v1';
export type RewardResource='gold'|'craft-shard';
export type AdditionalReward=Readonly<{id:string;receiptId:string;kind:'gem';gem:Gem}>|
  Readonly<{id:string;receiptId:string;kind:'resource';resource:RewardResource;amount:number}>;
const gemChance:Readonly<Record<EnemyRank,number>>={normal:30,elite:250,boss:1000};
const shardChance:Readonly<Record<EnemyRank,number>>={normal:100,elite:500,boss:1000};
const rankFactor:Readonly<Record<EnemyRank,number>>={normal:1,elite:3,boss:6};
const milestones:Readonly<Partial<Record<number,string>>>={1:'storm-bolt',5:'scatter',10:'chain',15:'venom',20:'summon-wisp'};
const cmp=(a:string,b:string)=>a<b?-1:a>b?1:0;
function check(ok:unknown,msg:string):asserts ok{if(!ok)throw new RangeError('Additional rewards: '+msg);}
function draw(seed:number){check(safeInt(seed,0,0xffffffff),'seed');return new SeededRng(seed).next();}
function validRank(rank:EnemyRank){check(Object.hasOwn(rankFactor,rank),'rank');}
export function gemDropCount(rank:EnemyRank,seed:number){validRank(rank);return draw(seed)*1000<gemChance[rank]?1:0;}
export function shardDropCount(rank:EnemyRank,seed:number){validRank(rank);return draw(seed)*1000<shardChance[rank]?(rank==='boss'?2:1):0;}
/** Gold only is level-efficiency scaled. Minimum one retains a small repeat-kill reward.
 * Existing equipment survival rarity weighting remains independent; no gem/shard/gold multiplier. */
export function killGold(floor:number,rank:EnemyRank,preLevel:number){
  validRank(rank);const ilvl=monsterLevel(floor);
  return Math.max(1,Math.floor((floor+2)*rankFactor[rank]*levelEfficiencyPercent(preLevel,ilvl)/100));
}
/** Use the trusted current nine-definition catalog, sorted independently of its declaration order.
 * The unlock gate is monster level (not character level); equip requirements remain in gems.ts. */
export function eligibleRewardGems(floor:number):GemDefinition[]{
  const ilvl=monsterLevel(floor);
  return expandedGems().filter(d=>d.minLevel<=ilvl).sort((a,b)=>cmp(a.id,b.id));
}
function seedFor(f:SettlementFact,domain:string){
  const key=ADDITIONAL_REWARD_VERSION+'|'+f.encounterSeed+'|'+f.receiptId+'|'+domain;
  let h=0x811c9dc5;for(let i=0;i<key.length;i++)h=Math.imul(h^key.charCodeAt(i),0x01000193)>>>0;
  return h;
}
function resource(f:SettlementFact,key:RewardResource,amount:number):AdditionalReward{
  return {id:f.receiptId+'/resource/'+key,receiptId:f.receiptId,kind:'resource',resource:key,amount};
}
function gemReward(f:SettlementFact,definitionId:string):AdditionalReward{
  // Profile scope is external, as for equipment. Full receipt is reward identity.
  const id=f.kind==='first-clear'?'gem-clear1-'+f.floor.toString(36):
    'gem-loot1-'+[f.runNumber,f.floor,f.encounterSerial,Number(f.enemyId!.split('-').at(-1))].map(n=>n.toString(36)).join('-');
  check(/^[A-Za-z0-9_-]{1,80}$/.test(id),'gem instance identity');
  return {id:f.receiptId+'/gem/0',receiptId:f.receiptId,kind:'gem',gem:{id,definitionId,level:1,xp:0,quality:0}};
}
/** All facts must come from the same authoritative pre-tick candidate. These are reward
 * descriptions, not a grant API, historical entitlement proof, or persistent ledger. */
export function planAdditionalRewards(preLevel:number,s:SurvivalState,facts:readonly SettlementFact[]):AdditionalReward[]{
  const kills=validateLootFacts(preLevel,s,facts);
  const out:AdditionalReward[]=[];
  for(const {f,rank} of kills){
    out.push(resource(f,'gold',killGold(f.floor,rank,preLevel)));
    const shards=shardDropCount(rank,seedFor(f,'shard-count'));
    if(shards)out.push(resource(f,'craft-shard',shards));
    if(gemDropCount(rank,seedFor(f,'gem-count'))){
      const pool=eligibleRewardGems(f.floor);
      const d=pool[Math.floor(draw(seedFor(f,'gem-definition'))*pool.length)]!;
      out.push(gemReward(f,d.id));
    }
  }
  for(const f of facts)if(f.kind==='first-clear'){
    out.push(resource(f,'gold',10*f.floor));
    if(f.floor%5===0)out.push(resource(f,'craft-shard',f.floor/5));
    const id=milestones[f.floor];
    if(id){check(eligibleRewardGems(f.floor).some(d=>d.id===id),'milestone definition');out.push(gemReward(f,id));}
  }
  return out.sort((a,b)=>cmp(a.id,b.id));
}
