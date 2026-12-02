import test from 'node:test';
import assert from 'node:assert/strict';
import {ADDITIONAL_REWARD_VERSION,gemDropCount,shardDropCount,killGold,eligibleRewardGems,planAdditionalRewards} from '../src/additional-rewards.ts';
import {planEquipmentDrops} from '../src/loot.ts';
import {generateTowerFloor,encounterSeed} from '../src/tower.ts';
import {SeededRng} from '../src/index.ts';
import {compileGemLinks,expandedGems} from '../src/gems.ts';
const s=(frontier=0)=>({cycle:1,frontier});
function facts(floor=10,runNumber=1,serial=0,runSeed=42,frontier=0,preLevel=1,profile='p1'){
  const seed=encounterSeed(runSeed,serial);
  return generateTowerFloor(seed,floor).plan.waves.flatMap(w=>w.enemies).map((e,i)=>({kind:'kill',receiptId:profile+'/'+runNumber+'/'+floor+(serial?'/replay-'+serial:'')+'/kill/enemy:'+e.id,runNumber,runSeed,floor,replay:serial>0,encounterSerial:serial,encounterSeed:seed,preLevel,preCycle:1,preFrontier:frontier,enemyId:e.id,sourceId:i%2?'minion:wisp':'player'}));
}
const clear=f=>{const {enemyId,sourceId,...rest}=f;return {...rest,kind:'first-clear',receiptId:f.receiptId.split('/')[0]+'/first-clear/'+f.floor};};
const plan=(f,level=1,frontier=0)=>planAdditionalRewards(level,s(frontier),f);
const cmp=(a,b)=>a.id<b.id?-1:a.id>b.id?1:0;
test('version and bounded rank gem and material quantities; invalid rank/seed reject',()=>{
  assert.equal(ADDITIONAL_REWARD_VERSION,'additional-rewards-v1');
  for(const r of ['normal','elite','boss'])for(let i=0;i<1000;i++){
    assert.ok([0,1].includes(gemDropCount(r,i)));assert.ok((r==='boss'?[2]:[0,1]).includes(shardDropCount(r,i)));
    if(r==='boss')assert.equal(gemDropCount(r,i),1);
  }
  for(const f of [gemDropCount,shardDropCount]){assert.throws(()=>f('unknown',1));for(const seed of [-1,NaN,2**32,1.2])assert.throws(()=>f('normal',seed));}
});
test('fixed seeded independent quantity samples match provisional rank probabilities',()=>{
  const rng=new SeededRng(9137),n=12000;
  for(const [rank,g,m] of [['normal',.03,.1],['elite',.25,.5],['boss',1,1]]){
    let gems=0,shards=0;for(let i=0;i<n;i++){gems+=gemDropCount(rank,rng.nextUint32());shards+=Number(shardDropCount(rank,rng.nextUint32())>0);}
    assert.ok(Math.abs(gems/n-g)<.02);assert.ok(Math.abs(shards/n-m)<.02);
  }
});
test('gold respects floor/rank and pre-level efficiency boundaries with minimum one',()=>{
  assert.equal(killGold(1,'normal',1),3);assert.equal(killGold(10,'boss',19),72);
  for(const [level,p] of [[21,100],[22,85],[24,85],[25,50],[28,50],[29,15]])assert.equal(killGold(10,'boss',level),Math.floor(72*p/100));
  assert.equal(killGold(1,'normal',1000),1);
  for(const floor of [0,21,1.5])assert.throws(()=>killGold(floor,'normal',1));
  for(const level of [0,1001,1.1])assert.throws(()=>killGold(1,'normal',level));
});
test('gem pool uses floor-derived eligibility and trusted catalog without character-level bypass',()=>{
  assert.deepEqual(eligibleRewardGems(1).map(d=>d.id),['piercing-shot','storm-bolt']);
  assert.equal(eligibleRewardGems(2).length,9);assert.deepEqual(eligibleRewardGems(20).map(d=>d.id),expandedGems().map(d=>d.id).sort());
  const pool=eligibleRewardGems(1);pool[0].id='forged';assert.equal(eligibleRewardGems(1)[0].id,'piercing-shot');
  assert.throws(()=>eligibleRewardGems(0));
});
test('all twenty floors produce bounded valid detached resources and gems with stable receipt IDs',()=>{
  const ids=new Set(),instances=new Set(),defs=new Set();
  for(let floor=1;floor<=20;floor++){
    const f=facts(floor),p=plan(f),by=new Map(f.map(x=>[x.receiptId,x]));
    for(const x of p){
      const fact=by.get(x.receiptId);assert.ok(fact);assert.ok(!ids.has(x.id));ids.add(x.id);
      if(x.kind==='gem'){assert.equal(x.id,x.receiptId+'/gem/0');assert.ok(!instances.has(x.gem.id));instances.add(x.gem.id);defs.add(x.gem.definitionId);assert.ok(eligibleRewardGems(floor).some(d=>d.id===x.gem.definitionId));assert.deepEqual([x.gem.level,x.gem.xp,x.gem.quality],[1,0,0]);compileGemLinks(expandedGems(),[x.gem],[],1);}
      else{assert.equal(x.id,x.receiptId+'/resource/'+x.resource);assert.ok(Number.isSafeInteger(x.amount)&&x.amount>0);assert.ok(['gold','craft-shard'].includes(x.resource));}
    }
    for(const fact of f){
      const rank=fact.enemyId.split('-')[1],a=p.filter(x=>x.receiptId===fact.receiptId);
      assert.equal(a.filter(x=>x.resource==='gold').length,1);assert.ok(a.length<=3);assert.ok(a.filter(x=>x.kind==='gem').length<=1);
      if(rank==='boss'){assert.equal(a.find(x=>x.resource==='craft-shard').amount,2);assert.equal(a.filter(x=>x.kind==='gem').length,1);}
    }
  }
  assert.ok(defs.size>=2);console.log('additional reward coverage',JSON.stringify({records:ids.size,gems:instances.size,definitions:[...defs].sort()}));
});
test('same inputs, fact order and partition are exact; equipment and caller RNG untouched',()=>{
  const f=facts(),before=JSON.stringify(f),a=plan(f),equipment=planEquipmentDrops(1,s(),f),rng=new SeededRng(42),snapshot=rng.snapshot();
  assert.deepEqual(plan(f),a);assert.deepEqual(plan([...f].reverse()),a);
  const n=Math.floor(f.length/2);assert.deepEqual([...plan(f.slice(0,n)),...plan(f.slice(n))].sort(cmp),a);
  assert.equal(JSON.stringify(f),before);assert.deepEqual(planEquipmentDrops(1,s(),f),equipment);assert.equal(rng.snapshot(),snapshot);
});
test('owner source parity; pre-reward momentum does not alter gem/material/gold or eligibility',()=>{
  const f=facts(20),a=plan(f);assert.deepEqual(plan(f.map(x=>({...x,sourceId:'player'}))),a);
  assert.deepEqual(plan(facts(20,1,0,42,20),1,20),a);
  const high=plan(facts(20,1,0,42,0,1000),1000);
  assert.deepEqual(high.filter(x=>x.resource!=='gold'),a.filter(x=>x.resource!=='gold'));
  assert.ok(high.filter(x=>x.resource==='gold').every((x,i)=>x.amount<=a.filter(x=>x.resource==='gold')[i].amount));
});
test('first-clear fixed rewards every floor, milestone gems, independent of seed/run/level/tier',()=>{
  const milestone={1:'storm-bolt',5:'scatter',10:'chain',15:'venom',20:'summon-wisp'};
  for(let floor=1;floor<=20;floor++){
    const c=clear(facts(floor)[0]),a=plan([c]);assert.equal(a.find(x=>x.resource==='gold').amount,10*floor);
    const m=a.find(x=>x.resource==='craft-shard');if(floor%5===0)assert.equal(m.amount,floor/5);else assert.equal(m,undefined);
    const gem=a.find(x=>x.kind==='gem');assert.equal(gem?.gem.definitionId,milestone[floor]);if(gem)assert.equal(gem.gem.id,'gem-clear1-'+floor.toString(36));
    assert.deepEqual(plan([clear(facts(floor,2,0,999,20,1000)[0])],1000,20),a);
    assert.deepEqual(plan([...facts(floor),c]),[...plan(facts(floor)),...a].sort(cmp));
  }
});
test('new runs and replay have distinct kill rewards and compact gem IDs; clear never replayed',()=>{
  const a=plan(facts(10)),b=plan(facts(10,2)),c=plan(facts(10,1,3)),all=[...a,...b,...c];
  assert.equal(new Set(all.map(x=>x.id)).size,all.length);
  const gems=all.filter(x=>x.kind==='gem').map(x=>x.gem.id);assert.equal(new Set(gems).size,gems.length);
  const extreme=plan(facts(20,Number.MAX_SAFE_INTEGER,0xffffffff,42,0,1,'x'.repeat(64)));
  assert.ok(extreme.filter(x=>x.kind==='gem').every(x=>/^[A-Za-z0-9_-]{1,80}$/.test(x.gem.id)));
  assert.throws(()=>plan([clear(facts(10,1,3)[0])]));
});
test('invalid/mixed/duplicate facts fail closed and detached outputs do not grant assets',()=>{
  const f=facts(),a=f[0],c=clear(a);
  for(const invalid of [[a,a],[c,c],[{...a,sourceId:'enemy:x'}],[{...a,receiptId:'fake'}],[{...a,preLevel:2}],[{...a,preFrontier:1}],[{...c,enemyId:a.enemyId}],[{...c,receiptId:'p1/first-clear/9'}],[a,...facts(10,2).slice(0,1)]])assert.throws(()=>plan(invalid));
  assert.deepEqual(plan([]),[]);const before=JSON.stringify(f),p=plan(f),copy=structuredClone(p);p[0].id='modified';assert.deepEqual(plan(f),copy);assert.equal(JSON.stringify(f),before);
});
