import test from 'node:test';
import assert from 'node:assert/strict';
import { CoreAdapter, TICK_HZ, CORE_BASELINE } from '../src/core/adapter.ts';
import { TowerRun } from '../../../packages/core/src/tower.ts';
import { compileBuild } from '../../../packages/core/src/build.ts';
import { createStarterTalentTree } from '../../../packages/core/src/talent-content.ts';
import { starterEquipmentCatalog } from '../../../packages/core/src/equipment.ts';
import { expandedGems } from '../../../packages/core/src/gems.ts';

function build(base = {}) {
  const tree = createStarterTalentTree();
  const gems = [{id:'g0', definitionId:'piercing-shot',level:1,xp:0,quality:0}];
  const item = {id:'w',baseId:'storm-wand',itemLevel:1,rarity:'normal',affixes:[],graph:{itemId:'w',sockets:[{id:'s0',color:'white',gemId:'g0'}],links:[]}};
  return compileBuild({tree,talents:tree.empty(),budget:{level:10,earned:0},catalog:starterEquipmentCatalog(),definitions:expandedGems(),gems,equipment:{items:[item],bag:[],equipped:{weapon:'w'}},bagCapacity:4,base:{maxLife:100,maxMana:100,armor:0,maxShield:0,lifeRegen:0,manaRegen:0,moveSpeed:100,critChance:0,critMultiplier:1.5,...base}});
}
function strongFixture() {
  const b=build({maxLife:1e6,maxMana:1e6});
  return {...b,skills:b.skills.map(s=>({...s,cooldownTicks:1,hit:{...s.hit,base:{physical:10000}}}))};
}
test('fixed version, tick frequency and real initial tower state',()=>{
  assert.equal(CORE_BASELINE,'a37bb1c45bfa6572e6c7e78b91539e583c1c4165'); assert.equal(TICK_HZ,30);
  assert.deepEqual(new CoreAdapter(42).snapshot(),new TowerRun(42).snapshot());
});
test('no invalid phase transitions or floor skipping',()=>{
  const a=new CoreAdapter(42);
  assert.throws(()=>a.step(),/not fighting/);
  assert.throws(()=>a.advance(),/not cleared/);
  a.startFloor(build()); assert.throws(()=>a.startFloor(build()),/preparation/);
  assert.throws(()=>a.restart(43),/terminal/);
  assert.equal(a.snapshot().floor,1);
});
test('real commands, events and snapshots exactly match direct core over 120 ticks',()=>{
  const a=new CoreAdapter(42),r=new TowerRun(42),b=build({maxLife:1000,maxMana:1000});
  assert.deepEqual(a.startFloor(b),r.startFloor(b));
  for(let i=0;i<120;i++){
    const movement={x:i%2,y:0},cast=i%12===0?{skillId:'g0',aim:{x:120,y:15}}:undefined;
    assert.deepEqual(a.step({movement,cast}),r.step(cast,movement));
    assert.deepEqual(a.snapshot(),r.snapshot());
    if(a.snapshot().phase!=='fighting') break;
  }
  assert.ok(a.snapshot().arena.tick>0);
});
test('detached snapshots cannot mutate real tower state',()=>{
  const a=new CoreAdapter(42);a.startFloor(build());
  const s=a.snapshot();s.floor=20;s.arena.life=999999;s.arena.player.x=999;
  assert.equal(a.snapshot().floor,1);assert.equal(a.snapshot().arena.life,100);assert.equal(a.snapshot().arena.player.x,0);
});
test('real clear gates advance; overpowered fixture is test-only',()=>{
  const a=new CoreAdapter(42);a.startFloor(strongFixture());
  for(let i=0;i<2500&&a.snapshot().phase==='fighting';i++){
    const s=a.snapshot(),e=s.arena.enemies.find(e=>e.life>0);
    a.step(e?{cast:{skillId:'g0',aim:{x:e.x===s.arena.player.x&&e.y===s.arena.player.y?e.x+1:e.x,y:e.y}}}:{});
  }
  assert.equal(a.snapshot().phase,'floor-cleared');
  assert.equal(a.snapshot().arena.waveProgress.defeated,a.snapshot().arena.waveProgress.total);
  assert.equal(a.advance().floor,2);
});
test('actual defeat and restart use the real tower lifecycle',()=>{
  const a=new CoreAdapter(42);a.startFloor(build({maxLife:1}));
  for(let i=0;i<1500&&a.snapshot().phase==='fighting';i++)a.step();
  assert.equal(a.snapshot().phase,'defeated');
  assert.equal(a.restart(43).floor,1);assert.equal(a.snapshot().runNumber,2);
});
