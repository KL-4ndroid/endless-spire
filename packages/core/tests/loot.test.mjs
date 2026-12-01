import test from 'node:test';
import assert from 'node:assert/strict';
import {LOOT_RULE_VERSION,equipmentQuantity,equipmentRarityWeights,equipmentRarity,survivalRarityPercent,equipmentItemLevel,legendaryEligibility,equipmentAffixCount,planEquipmentDrops} from '../src/loot.ts';
import {generateTowerFloor,encounterSeed} from '../src/tower.ts';
import {SeededRng} from '../src/index.ts';
import {starterEquipmentCatalog} from '../src/equipment.ts';
const s=(frontier=0)=>({cycle:1,frontier});
function facts(floor=10,serial=0,runNumber=1,runSeed=42,frontier=0,profile='p1'){
  const seed=encounterSeed(runSeed,serial);
  return generateTowerFloor(seed,floor).plan.waves.flatMap(w=>w.enemies).map(e=>({kind:'kill',receiptId:profile+'/'+runNumber+'/'+floor+(serial?'/replay-'+serial:'')+'/kill/enemy:'+e.id,runNumber,runSeed,floor,replay:serial>0,encounterSerial:serial,encounterSeed:seed,preLevel:1,preCycle:1,preFrontier:frontier,enemyId:e.id,sourceId:'player'}));
}
const clear=f=>{const {enemyId,sourceId,...rest}=f;return {...rest,kind:'first-clear',receiptId:'p1/first-clear/'+f.floor};};
const tally=(fn,n=12000)=>{const rng=new SeededRng(9137),out={};for(let i=0;i<n;i++){const v=fn(rng.nextUint32());out[v]=(out[v]??0)+1;}return out;};
test('loot policy version, bounded quantity and invalid inputs',()=>{
  assert.equal(LOOT_RULE_VERSION,'loot-prototype-v1');
  for(const [rank,min,max] of [['normal',0,1],['elite',1,2],['boss',2,3]])for(let i=0;i<1000;i++){const q=equipmentQuantity(rank,i);assert.ok(Number.isInteger(q)&&q>=min&&q<=max);}
  for(const seed of [-1,2**32,NaN,1.1])assert.throws(()=>equipmentQuantity('normal',seed));
  assert.throws(()=>equipmentQuantity('unknown',0));
});
test('fixed seed quantity distribution matches provisional rank odds',()=>{
  for(const [rank,extra,p] of [['normal',1,.25],['elite',2,.35],['boss',3,.5]]){const t=tally(seed=>equipmentQuantity(rank,seed));assert.ok(Math.abs(t[extra]/12000-p)<.02);}
});
test('survival boost is relative, highest tier only, and respects rare gate',()=>{
  for(const [f,b] of [[0,0],[4,0],[5,0],[10,5],[20,10],[35,15],[50,20]])assert.equal(survivalRarityPercent(s(f)),b);
  assert.deepEqual(equipmentRarityWeights(10,'normal',s(10)),{normal:85000,magic:14700,rare:1050});
  assert.deepEqual(equipmentRarityWeights(1,'boss',s(50)),{normal:35000,magic:60000,rare:0});
  for(let i=0;i<1000;i++)assert.notEqual(equipmentRarity(2,'normal',s(50),i),'rare');
});
test('fixed seed rarity distribution matches normalized eligible weights',()=>{
  for(const [floor,rank,frontier] of [[1,'normal',0],[10,'elite',10],[20,'boss',20]]){
    const w=equipmentRarityWeights(floor,rank,s(frontier)),total=Object.values(w).reduce((a,b)=>a+b,0),t=tally(seed=>equipmentRarity(floor,rank,s(frontier),seed));
    for(const rarity of ['normal','magic','rare'])assert.ok(Math.abs((t[rarity]??0)/12000-w[rarity]/total)<.02);
    if(!w.rare)assert.equal(t.rare,undefined);
  }
});
test('item level is independent of rank, survival and character level; special eligibility gated',()=>{
  for(let f=1;f<=20;f++){assert.equal(equipmentItemLevel(f),2*f-1);for(const rank of ['normal','elite','boss'])assert.equal(legendaryEligibility(f,rank),rank==='boss'&&(f===10||f===20));}
  for(const f of [0,21,1.2,NaN])assert.throws(()=>equipmentItemLevel(f));
});
test('all planned affix counts are feasible on every starter base at all current item levels',()=>{
  const catalog=starterEquipmentCatalog(),bases=['wind-bow','storm-wand','guard-shield','iron-helm','woven-coat','grip-gloves','trail-boots','ember-charm','rune-ring'];
  for(const base of bases)for(let floor=1;floor<=20;floor++)for(const [rarity,min,max] of [['normal',0,0],['magic',1,2],['rare',3,6]])for(let count=min;count<=max;count++){
    const itemLevel=equipmentItemLevel(floor),roll=catalog.roll(base,itemLevel,rarity,count,42),id='candidate';
    assert.equal(roll.affixes.length,count);catalog.validateItem({id,baseId:base,itemLevel,rarity,affixes:roll.affixes,graph:{itemId:id,sockets:[],links:[]}});
  }
  for(let i=0;i<1000;i++){assert.equal(equipmentAffixCount('normal',i),0);assert.ok([1,2].includes(equipmentAffixCount('magic',i)));assert.ok([3,4,5,6].includes(equipmentAffixCount('rare',i)));}
});
test('same inputs and shuffled/partitioned fact batches yield identical stable plans',()=>{
  const f=facts(),before=JSON.stringify(f),a=planEquipmentDrops(1,s(),f);
  assert.ok(a.length>=2);assert.deepEqual(planEquipmentDrops(1,s(),f),a);assert.deepEqual(planEquipmentDrops(1,s(),[...f].reverse()),a);
  const split=f.flatMap(k=>planEquipmentDrops(1,s(),[k])).sort((x,y)=>x.id<y.id?-1:x.id>y.id?1:0);
  assert.deepEqual([...a].sort((x,y)=>x.id<y.id?-1:x.id>y.id?1:0),split);assert.equal(JSON.stringify(f),before);
  assert.equal(new Set(a.map(x=>x.id)).size,a.length);for(const p of a)assert.equal(p.id,p.receiptId+'/equipment/'+p.drawIndex);
});
test('run, replay and profile scopes have distinct drop IDs; independent item seed domain',()=>{
  const get=(serial,run,profile='p1')=>planEquipmentDrops(1,s(),facts(10,serial,run,42,0,profile));
  const a=get(0,1),b=get(1,1),c=get(0,2),d=get(0,1,'p2'),all=[...a,...b,...c,...d];
  assert.equal(new Set(all.map(x=>x.id)).size,all.length);
  const boss=a.filter(x=>x.legendaryEligible);assert.ok(boss.length>=2);assert.notEqual(boss[0].itemSeed,boss[1].itemSeed);
  const unrelated=new SeededRng(42);const snapshot=unrelated.snapshot();get(0,1);assert.equal(unrelated.snapshot(),snapshot);
});
test('survival changes only rarity/count-of-affixes, not quantity, identity, level or item seed',()=>{
  const base=planEquipmentDrops(1,s(),facts()),boosted=planEquipmentDrops(1,s(20),facts(10,0,1,42,20));
  const project=a=>a.map(({rarity,affixCount,...rest})=>rest);
  assert.deepEqual(project(base),project(boosted));
});
test('first-clear fact has no equipment payout in b.1; owned summon uses same rule',()=>{
  const f=facts().find(x=>x.enemyId.includes('-boss-')),a=planEquipmentDrops(1,s(),[f]);
  assert.deepEqual(planEquipmentDrops(1,s(),[clear(f)]),[]);assert.deepEqual(planEquipmentDrops(1,s(),[f,clear(f)]),a);
  assert.deepEqual(planEquipmentDrops(1,s(),[{...f,sourceId:'minion:wisp'}]),a);
  assert.deepEqual(planEquipmentDrops(1,s(),[]),[]);
});
test('malformed receipts, mixed contexts, duplicates and ineligible facts fail closed',()=>{
  const f=facts().find(x=>x.enemyId.includes('-boss-')),other=facts().find(x=>x.enemyId!==f.enemyId);
  for(const invalid of [[f,f],[f,{...other,receiptId:other.receiptId.replace('p1/','p2/')}],[{...f,sourceId:'enemy:x'}],[{...f,enemyId:'fake'}],[{...f,receiptId:'fake'}],[{...f,encounterSeed:0}],[{...f,preLevel:2}],[{...f,preCycle:2}],[{...f,preFrontier:1}],[f,...facts(10,1).slice(0,1)],[{...clear(f),receiptId:'p1/first-clear/9'}],[clear(f),clear(f)],[{...clear(f),replay:true}]]){
    assert.throws(()=>planEquipmentDrops(1,s(),invalid));
  }
  assert.throws(()=>planEquipmentDrops(1,s(),Array(152).fill(f)));
});
test('rank and floor caps from generated facts; no legendary label or high ilvl on low floors',()=>{
  for(const floor of [1,3,5,10,15,20]){const f=facts(floor),p=planEquipmentDrops(1,s(),f);
    for(const drop of p){assert.equal(drop.itemLevel,2*floor-1);assert.ok(['normal','magic','rare'].includes(drop.rarity));if(floor<3)assert.notEqual(drop.rarity,'rare');assert.equal(drop.legendaryEligible,(floor===10||floor===20)&&drop.receiptId.includes('-boss-'));}
    for(const k of f){const q=p.filter(x=>x.receiptId===k.receiptId).length;assert.ok(q<=(k.enemyId.includes('-boss-')?3:k.enemyId.includes('-elite-')?2:1));}
  }
});
