import test from 'node:test';
import assert from 'node:assert/strict';
import {starterEquipmentCatalog,EquipmentInventory} from '../src/equipment.ts';
import {enabledLegendaryDefinition} from '../src/legendary.ts';
import {compileBuild,requireBuildCapabilities} from '../src/build.ts';
import {expandedGems} from '../src/gems.ts';
import {createStarterTalentTree} from '../src/talent-content.ts';
import {PackArena} from '../src/arena.ts';
const catalog=starterEquipmentCatalog(),definitions=expandedGems(),tree=createStarterTalentTree(),origin={x:0,y:0},seed=42;
const base={maxLife:100,maxMana:100,maxShield:0,armor:0,lifeRegen:0,manaRegen:0,moveSpeed:100,critChance:0,critMultiplier:1.5};
const item=(id,baseId,gems,legendary=false)=>({id,baseId,itemLevel:39,rarity:legendary?'legendary':'normal',...(legendary?{legendaryId:'thunder-end'}:{}),affixes:[],graph:{itemId:id,sockets:gems.map((gemId,i)=>({id:'s'+i,color:'white',gemId})),links:gems.slice(1).map((_,i)=>['s'+i,'s'+(i+1)])}});
function input(ids=['storm-bolt','chain'],legendary=true,helmetIds=[]){
  const gems=[...ids,...helmetIds].map((definitionId,i)=>({id:'g'+i,definitionId,level:1,xp:0,quality:0}));
  const w=item('wand','storm-wand',gems.slice(0,ids.length).map(g=>g.id),legendary);
  const h=item('helm','iron-helm',gems.slice(ids.length).map(g=>g.id));
  return {tree,talents:tree.empty(),budget:{level:20,earned:0},catalog,definitions,gems,bagCapacity:6,base,equipment:{items:[w,...(helmetIds.length?[h]:[])],bag:[],equipped:{weapon:'wand',...(helmetIds.length?{helmet:'helm'}:{})}}};
}
const build=(...args)=>compileBuild(input(...args));
const enemy=(id,x,y=0,life=100,radius=1,extra={})=>({id,x,y,life,radius,shield:0,armor:0,...extra});
const cmd={skillId:'g0',aim:{x:200,y:0}};
const arena=(b,e,mode='grid')=>new PackArena(b,origin,e,seed,mode);
const pack=()=>[enemy('a',6),enemy('b',66),enemy('c',126),enemy('d',156)];
const finals=r=>r.impacts.filter(x=>x.via==='chain-finale');
const bursts=r=>r.bursts.filter(x=>x.ruleId==='legendary-chain-finale');
function fire(w,command=cmd){const results=[w.step(command)];for(let i=0;i<20;i++)results.push(w.step());return results;}
test('trusted thunder-end wand, scope and capability with no effect in bag or without chain',()=>{
  const i=input(),w=i.equipment.items[0];catalog.validateItem(w);assert.equal(enabledLegendaryDefinition('thunder-end').effect.kind,'chain-finale');
  for(const q of [{...w,itemLevel:19},{...w,baseId:'wind-bow'},{...w,effect:{radius:999}},{...w,affixes:[{affixId:'fake',value:1}]}])assert.throws(()=>catalog.validateItem(q));
  const b=compileBuild(i),a=build(['storm-bolt','chain'],false);
  assert.equal(b.skills[0].chainFinale,true);assert.ok(b.required.includes('chain-finale'));assert.throws(()=>requireBuildCapabilities(b,['projectile','chain']),/chain-finale/);
  assert.deepEqual(b.skills[0].hit,a.skills[0].hit);assert.equal(b.skills[0].manaCost,a.skills[0].manaCost);assert.equal(b.skills[0].cooldownTicks,a.skills[0].cooldownTicks);
  const inv=new EquipmentInventory(catalog,definitions,i.gems,20,6),stored=inv.unequip(i.equipment,'weapon');
  assert.deepEqual(compileBuild({...i,equipment:stored}).skills,[]);
  assert.deepEqual(build(['storm-bolt']),build(['storm-bolt'],false));
  assert.deepEqual(build(['piercing-shot']),build(['piercing-shot'],false));
});
test('actual two jumps end in one lightning finale on fresh nearby target only',()=>{
  const b=build(),w=arena(b,pack()),a=arena(build(['storm-bolt','chain'],false),pack());
  const r=w.step(cmd),normal=a.step(cmd);
  assert.deepEqual(normal.impacts.map(x=>[x.targetId,x.via]),[['a','projectile'],['b','chain'],['c','chain']]);
  assert.deepEqual(r.impacts.slice(0,3),normal.impacts);
  assert.deepEqual(finals(r).map(x=>[x.targetId,x.damage]),[['d',12]]);
  assert.equal(bursts(r).length,1);assert.deepEqual(bursts(r)[0].center,{x:126,y:0});assert.equal(bursts(r)[0].targets,1);
  assert.equal(w.snapshot().mana,a.snapshot().mana);
});
test('no successful jump means no finale; one real jump can end at killed target',()=>{
  const w=arena(build(),[enemy('a',6),enemy('far',100)]);
  assert.equal(fire(w).flatMap(bursts).length,0);
  // b is killed by the only chain jump; the second jump is not available.
  const v=arena(build(),[enemy('a',6),enemy('b',66,0,1)]);
  const r=v.step(cmd);assert.equal(r.impacts.filter(i=>i.via==='chain').length,1);assert.equal(bursts(r).length,1);assert.deepEqual(bursts(r)[0].center,{x:66,y:0});assert.equal(bursts(r)[0].targets,0);
});
test('nearest six stable ties, exact radius and exclusion of every prior cast hit',()=>{
  const e=[enemy('a',6),enemy('b',66),enemy('c',126),...Array.from({length:8},(_,i)=>enemy('n'+i,156,i%2?1:-1)),enemy('outside',161.001)];
  const r=arena(build(),e).step(cmd);assert.deepEqual(finals(r).map(x=>x.targetId),['n0','n1','n2','n3','n4','n5']);
  const edge=arena(build(),[enemy('a',6),enemy('b',66),enemy('c',126),enemy('edge',161),enemy('far',161.001)]);
  assert.deepEqual(finals(edge.step(cmd)).map(x=>x.targetId),['edge']);
});
test('finale uses resolved half lightning damage, resistance and shields without critical or double modifier',()=>{
  const i=input(['storm-bolt','chain']);i.base={...base,critChance:1};
  const b=compileBuild(i),e=[...pack().slice(0,3),enemy('d',156,0,100,1,{shield:2,resistance:{lightning:.5}})];
  const w=arena(b,e),r=w.step(cmd),hit=finals(r)[0];assert.equal(hit.damage,6);assert.equal(hit.critical,false);assert.equal(w.snapshot().enemies.find(n=>n.id==='d').shield,0);assert.equal(w.snapshot().enemies.find(n=>n.id==='d').life,96);
  assert.ok(r.impacts.slice(0,3).every(x=>x.critical));
});
test('finale kill retains player and original cast attribution but does not fire linked proc or apply venom',()=>{
  const b=build(['storm-bolt','chain','venom','death-nova']);
  const e=[...pack().slice(0,3).map(n=>({...n,life:1000})),enemy('d',156,0,1),enemy('z',156,20,1000)];
  const w=arena(b,e),r=w.step(cmd),k=r.events.filter(x=>x.kind==='kill');assert.equal(k.length,1);assert.equal(k[0].sourceId,'player');assert.equal(k[0].skillId,'g0');assert.equal(k[0].targetId,'enemy:d');assert.ok(k[0].tags.includes('chain-finale'));assert.equal(finals(r).find(x=>x.targetId==='d').castId,1);
  assert.equal(r.bursts.filter(x=>x.ruleId!=='legendary-chain-finale').length,0);
  assert.ok(!w.snapshot().dots['enemy:z']);assert.ok(w.snapshot().dots['enemy:a']?.some(a=>a.kind==='poison'));
});
test('only locally socketed lightning chain skill on equipped wand gains effect',()=>{
  const a=build(['piercing-shot'],true,['storm-bolt','chain']);assert.ok(!a.required.includes('chain-finale'));assert.deepEqual(a,build(['piercing-shot'],false,['storm-bolt','chain']));
  const b=build(['storm-bolt','chain'],true,['storm-bolt','chain']);
  assert.equal(b.skills.find(s=>s.id==='g0').chainFinale,true);assert.equal(b.skills.find(s=>s.id==='g2').chainFinale,undefined);
  assert.equal(fire(arena(b,pack()),{...cmd,skillId:'g2'}).flatMap(bursts).length,0);
  assert.equal(fire(arena(b,pack())).flatMap(bursts).length,1);
});
test('scatter chain uses at most one finale per cast across pellets and shares target dedupe',()=>{
  const b=build(['storm-bolt','chain','scatter']);
  const e=[...pack(),enemy('p',141,51,100,3),enemy('q',200,73,100,3),enemy('r',225,73,100,3)];
  const results=fire(arena(b,e)),hits=results.flatMap(x=>x.impacts);
  assert.equal(results.flatMap(bursts).length,1);assert.ok(hits.some(h=>h.targetId==='p'&&h.via==='projectile'));assert.ok(hits.some(h=>h.targetId==='q'&&h.via==='chain'));assert.equal(hits.length,new Set(hits.map(h=>h.targetId)).size);
});
test('in-flight checkpoint persists cast finale state; grid scan identical and malformed flag rejected',()=>{
  const b=build(['storm-bolt','chain','scatter']),e=[...pack(),enemy('p',141,51,100,3),enemy('q',200,73,100,3)];
  const w=arena(b,e),v=arena(b,[...e].reverse(),'scan');
  assert.deepEqual(w.step(cmd),v.step(cmd));assert.equal(w.snapshot().casts[0].finaleUsed,true);
  const cp=w.exportCheckpoint('finale-test'),u=PackArena.restoreCheckpoint(cp,'finale-test',b,origin,e,seed,'scan');
  assert.deepEqual(u.snapshot(),w.snapshot());const raw=JSON.parse(cp);delete raw.state.casts[0].finaleUsed;
  assert.throws(()=>PackArena.restoreCheckpoint(JSON.stringify(raw),'finale-test',b,origin,e,seed));
  assert.throws(()=>PackArena.restoreCheckpoint(cp,'finale-test',build(['storm-bolt','chain','scatter'],false),origin,e,seed));
  for(let i=0;i<20;i++){const r=w.step();assert.deepEqual(v.step(),r);assert.deepEqual(u.step(),r);assert.deepEqual(u.snapshot(),w.snapshot());assert.deepEqual(bursts(r),[]);}
});
test('runtime rejects inconsistent finale capability; independent casts get independent finale budget',()=>{
  const b=build();assert.throws(()=>arena({...b,required:b.required.filter(x=>x!=='chain-finale')},pack()));
  assert.throws(()=>arena({...b,skills:b.skills.map(s=>({...s,chains:0}))},pack()));
  const w=arena(b,pack().map(e=>({...e,life:1000})));const first=fire(w);
  assert.equal(first.flatMap(bursts).length,1);const second=fire(w);
  assert.equal(second.flatMap(bursts).length,1);assert.equal(second.flatMap(finals)[0].castId,2);
});
