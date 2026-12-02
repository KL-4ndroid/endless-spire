import { SeededRng } from './index.ts';
import { safeInt } from './checkpoint.ts';
import { monsterLevel, MAX_CHARACTER_LEVEL, type EnemyRank } from './experience.ts';
import { encounterSeed, generateTowerFloor, MAX_REPLAY_SERIAL, TOWER_FLOORS } from './tower.ts';
import { survivalMomentum, type SurvivalState } from './survival.ts';
import type { Rarity } from './equipment.ts';
import type { SettlementFact } from './profile.ts';

/** Provisional, versioned equipment drop planning. No items, ownership or payout are created here. */
export const LOOT_RULE_VERSION='loot-prototype-v1';
export type EquipmentDropPlan=Readonly<{id:string;receiptId:string;drawIndex:number;itemLevel:number;rarity:Rarity;affixCount:number;legendaryEligible:boolean;itemSeed:number}>;
type Weights=Readonly<Record<Rarity,number>>;
const baseWeights:Readonly<Record<EnemyRank,Weights>>={
  normal:{normal:850,magic:140,rare:10},
  elite:{normal:600,magic:340,rare:60},
  boss:{normal:350,magic:500,rare:150}
};
const extraChance:Readonly<Record<EnemyRank,number>>={normal:250,elite:350,boss:500};
const guaranteed:Readonly<Record<EnemyRank,number>>={normal:0,elite:1,boss:2};
function check(ok:unknown,msg:string):asserts ok{if(!ok)throw new RangeError('Loot: '+msg);}
function rankCheck(rank:EnemyRank){check(Object.hasOwn(baseWeights,rank),'rank');}
function rng(seed:number){check(safeInt(seed,0,0xffffffff),'seed');return new SeededRng(seed);}
const cmp=(a:string,b:string)=>a<b?-1:a>b?1:0;

/** Quantity is separate from rarity, floor and survival. One optional extra equipment draw per kill. */
export function equipmentQuantity(rank:EnemyRank,seed:number):number{
  rankCheck(rank);
  return guaranteed[rank]+(rng(seed).next()*1000<extraChance[rank]?1:0);
}
/** Tier 1..5: 0/5/10/15/20 percent relative boost to eligible non-normal weights.
 * Integer weights normalize at draw time; not percentage points, never changes quantity/ilvl. */
export function survivalRarityPercent(s:SurvivalState){return 5*Math.max(0,survivalMomentum(s).tier-1);}
export function equipmentRarityWeights(floor:number,rank:EnemyRank,s:SurvivalState):Weights{
  monsterLevel(floor);rankCheck(rank);const b=baseWeights[rank],boost=100+survivalRarityPercent(s);
  return {normal:b.normal*100,magic:b.magic*boost,rare:floor>=3?b.rare*boost:0};
}
export function equipmentRarity(floor:number,rank:EnemyRank,s:SurvivalState,seed:number):Rarity{
  const w=equipmentRarityWeights(floor,rank,s);
  const x=rng(seed).next()*(w.normal+w.magic+w.rare);
  return x<w.normal?'normal':x<w.normal+w.magic?'magic':'rare';
}
export function equipmentItemLevel(floor:number){return monsterLevel(floor);}
/** Eligibility only, not a legendary roll. The actual special effect/content is a later gate. */
export function legendaryEligibility(floor:number,rank:EnemyRank){
  monsterLevel(floor);rankCheck(rank);return rank==='boss'&&(floor===10||floor===20);
}
export function equipmentAffixCount(rarity:Rarity,seed:number){
  const x=rng(seed).next();
  check(rarity==='normal'||rarity==='magic'||rarity==='rare','rarity');
  return rarity==='normal'?0:rarity==='magic'?1+Math.floor(x*2):3+Math.floor(x*4);
}
/** FNV-1a over ASCII receipt scope with an explicit version/domain/draw index. 32-bit seeds
 * may collide; the full receipt-based drop ID, NOT the hash, is identity. No combat RNG read. */
function seedFor(f:SettlementFact,draw:number,domain:string){
  const key=LOOT_RULE_VERSION+'|'+f.encounterSeed+'|'+f.receiptId+'|'+draw+'|'+domain;
  let h=0x811c9dc5;
  for(let i=0;i<key.length;i++)h=Math.imul(h^key.charCodeAt(i),0x01000193)>>>0;
  return h;
}
/** Internal pure policy; facts must be from the actual same-tick authoritative candidate.
 * Validation is defense in depth, not historical proof or a public grant API.
 * Shared by detached equipment and additional reward planners. */
export function validateLootFacts(preLevel:number,s:SurvivalState,facts:readonly SettlementFact[]):{f:SettlementFact;rank:EnemyRank}[]{
  check(safeInt(preLevel,1,MAX_CHARACTER_LEVEL),'level');survivalMomentum(s);
  check(Array.isArray(facts)&&facts.length<=151,'fact count');
  if(!facts.length)return [];
  const first=facts[0]!;
  check(safeInt(first.runNumber,1,Number.MAX_SAFE_INTEGER)&&safeInt(first.encounterSerial,0,MAX_REPLAY_SERIAL)&&typeof first.replay==='boolean'&&first.replay===(first.encounterSerial>0),'encounter identity');
  check(encounterSeed(first.runSeed,first.encounterSerial)===first.encounterSeed,'encounter seed');
  const floor=generateTowerFloor(first.encounterSeed,first.floor);
  const enemies=new Map(floor.plan.waves.flatMap(w=>w.enemies).map(e=>[e.id,e]));
  const seen=new Set<string>(),enemySeen=new Set<string>(),kills:{f:SettlementFact;rank:EnemyRank}[]=[];
  let profileId:string|undefined;
  for(const f of facts){
    check(f.runNumber===first.runNumber&&f.runSeed===first.runSeed&&f.floor===first.floor&&f.replay===first.replay&&f.encounterSerial===first.encounterSerial&&f.encounterSeed===first.encounterSeed,'mixed encounters');
    check(f.preLevel===preLevel&&f.preCycle===s.cycle&&f.preFrontier===s.frontier,'pre-reward context');
    check(typeof f.receiptId==='string'&&!seen.has(f.receiptId),'duplicate receipt');seen.add(f.receiptId);
    let suffix:string;
    if(f.kind==='first-clear'){
      check(!f.replay&&f.enemyId===undefined&&f.sourceId===undefined,'first clear context');
      suffix='/first-clear/'+f.floor;
    }else{
      check(f.kind==='kill'&&typeof f.enemyId==='string'&&(f.sourceId==='player'||(typeof f.sourceId==='string'&&f.sourceId.startsWith('minion:'))),'owned kill fact');
      const enemy=enemies.get(f.enemyId);check(enemy&&!enemySeen.has(enemy.id),'enemy identity');enemySeen.add(enemy.id);
      suffix='/'+f.runNumber+'/'+f.floor+(f.replay?'/replay-'+f.encounterSerial:'')+'/kill/enemy:'+enemy.id;
      kills.push({f,rank:enemy.boss?'boss':enemy.id.includes('-elite-')?'elite':'normal'});
    }
    const prefix=f.receiptId.slice(0,-suffix.length);
    check(f.receiptId.endsWith(suffix)&&/^[A-Za-z0-9_-]{1,64}$/.test(prefix),'receipt scope');
    check(profileId===undefined||profileId===prefix,'mixed profile');profileId=prefix;
  }
  return kills.sort((a,b)=>cmp(a.f.receiptId,b.f.receiptId));
}
/** Detached equipment plans; the original seed domains and outputs are unchanged. */
export function planEquipmentDrops(preLevel:number,s:SurvivalState,facts:readonly SettlementFact[]):EquipmentDropPlan[]{
  const kills=validateLootFacts(preLevel,s,facts);
  const plans:EquipmentDropPlan[]=[];
  for(const {f,rank} of kills){
    const count=equipmentQuantity(rank,seedFor(f,0,'quantity'));
    for(let i=0;i<count;i++){
      const rarity=equipmentRarity(f.floor,rank,s,seedFor(f,i,'rarity'));
      plans.push({id:f.receiptId+'/equipment/'+i,receiptId:f.receiptId,drawIndex:i,itemLevel:equipmentItemLevel(f.floor),rarity,affixCount:equipmentAffixCount(rarity,seedFor(f,i,'affix-count')),legendaryEligible:legendaryEligibility(f.floor,rank),itemSeed:seedFor(f,i,'item')});
    }
  }
  return plans;
}
