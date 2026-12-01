import test from 'node:test';
import assert from 'node:assert/strict';
import {starterEquipmentCatalog,EquipmentCatalog,EquipmentInventory} from '../src/equipment.ts';
import {enabledLegendaryDefinition,legendaryDefinition,previewLegendaryDrop} from '../src/legendary.ts';
import {compileBuild,compileEquippedBuild,requireBuildCapabilities} from '../src/build.ts';
import {expandedGems} from '../src/gems.ts';
import {createStarterTalentTree} from '../src/talent-content.ts';
import {PackArena} from '../src/arena.ts';
import {instantiateEquipmentDrops} from '../src/equipment-drop.ts';
const catalog=starterEquipmentCatalog(),definitions=expandedGems(),tree=createStarterTalentTree();
const gems=(ids)=>ids.map((definitionId,i)=>({id:'g'+i,definitionId,level:1,xp:0,quality:0}));
function item(id='bow',baseId='wind-bow',ids=[],legendary=true){
  return {id,baseId,itemLevel:19,rarity:legendary?'legendary':'normal',...(legendary?{legendaryId:'splitfeather'}:{}),affixes:[],graph:{itemId:id,sockets:ids.map((gemId,i)=>({id:'s'+i,color:'white',gemId})),links:ids.slice(1).map((_,i)=>['s'+i,'s'+(i+1)])}};
}
const base={maxLife:100,maxMana:100,maxShield:0,armor:0,lifeRegen:0,manaRegen:0,moveSpeed:100,critChance:0,critMultiplier:1.5};
function input(ids=['piercing-shot'],legendary=true){
  const g=gems(ids),bow=item('bow','wind-bow',g.map(x=>x.id),legendary);
  return {tree,talents:tree.empty(),budget:{level:20,earned:0},catalog,definitions,gems:g,bagCapacity:6,base,equipment:{items:[bow],bag:[],equipped:{weapon:'bow'}}};
}
const enemy=(id,x,y=0,life=10,radius=3)=>({id,x,y,life,radius,armor:0,shield:0});
const pack=()=>[enemy('a',50),enemy('b',47,17),enemy('c',47,-17)];
const aim={skillId:'g0',aim:{x:200,y:0}};
function fire(b,e=pack(),seed=42,mode='grid'){const w=new PackArena(b,{x:0,y:0},e,seed,mode),hits=[...w.step(aim).impacts];for(let i=0;i<20;i++)hits.push(...w.step().impacts);return {w,hits};}
test('only trusted splitfeather item enabled; other definitions remain preview-only',()=>{
  const bow=item();assert.doesNotThrow(()=>catalog.validateItem(bow));assert.equal(enabledLegendaryDefinition('splitfeather').effect.kind,'attack-volley');
  const copy=enabledLegendaryDefinition('splitfeather');copy.effect.projectiles=99;assert.equal(enabledLegendaryDefinition('splitfeather').effect.projectiles,3);
  for(const id of ['rotbreath','soul-ember','thunder-end','fake']){assert.throws(()=>enabledLegendaryDefinition(id));if(id!=='fake'){const d=legendaryDefinition(id);assert.throws(()=>catalog.validateItem({...bow,baseId:d.baseId,itemLevel:39,legendaryId:id}));}}
});
test('legendary validation rejects missing/foreign ID, extra payload, mismatched base or ilvl and random affixes',()=>{
  const bow=item();
  for(const q of [{...bow,legendaryId:undefined},{...bow,legendaryId:'constructor'},{...bow,baseId:'storm-wand'},{...bow,itemLevel:18},{...bow,itemLevel:20},{...bow,itemLevel:40},{...bow,affixes:[{affixId:'power-1',value:.1}]},{...bow,effect:{kind:'fake'}},{...bow,graph:{...bow.graph,itemId:'foreign'}},{...bow,rarity:'normal'}])assert.throws(()=>catalog.validateItem(q));
  const wrong=new EquipmentCatalog([{id:'wind-bow',kind:'weapon',minLevel:1}],[]);assert.throws(()=>wrong.validateItem(bow));
  assert.doesNotThrow(()=>catalog.validateItem({...bow,itemLevel:39}));assert.doesNotThrow(()=>catalog.validateItem(item('old','wind-bow',[],false)));
});
test('ordinary roll and drop planner do not generate legendary items and all preview IDs remain separate',()=>{
  const receiptId='p1/1/10/kill/enemy:f10-boss-079',p={id:receiptId+'/equipment/0',receiptId,drawIndex:0,itemLevel:19,rarity:'normal',affixCount:0,legendaryEligible:true,itemSeed:42};
  assert.throws(()=>catalog.roll('wind-bow',19,'legendary',0,42));assert.throws(()=>catalog.dropBases(19,'legendary',0));
  assert.throws(()=>instantiateEquipmentDrops('p1',[{...p,rarity:'legendary'}],catalog,[]));
  let wins=0;for(let seed=0;seed<1000;seed++){const q={...p,itemSeed:seed};if(previewLegendaryDrop('p1',q,catalog)){wins++;assert.equal(instantiateEquipmentDrops('p1',[q],catalog,[])[0].item.rarity,'normal');}}assert.ok(wins);
});
test('equipped local attack changes from one to three projectiles with original mana and damage',()=>{
  const a=compileBuild(input(['piercing-shot'],false)),b=compileBuild(input());
  assert.equal(a.skills[0].projectiles,1);assert.equal(b.skills[0].projectiles,3);assert.deepEqual(b.skills[0].hit,a.skills[0].hit);assert.equal(b.skills[0].manaCost,5);assert.equal(b.skills[0].cooldownTicks,a.skills[0].cooldownTicks);
  assert.ok(b.required.includes('multi-projectile'));assert.throws(()=>requireBuildCapabilities(b,['projectile']),/multi-projectile/);assert.doesNotThrow(()=>requireBuildCapabilities(b,['projectile','multi-projectile']));
});
test('bag, equip and unequip preserve item and gems; effect only while equipped',()=>{
  const i=input(),state={...i.equipment,bag:['bow'],equipped:{}},inv=new EquipmentInventory(catalog,definitions,i.gems,20,6),before=JSON.stringify(state);
  assert.deepEqual(compileBuild({...i,equipment:state}).skills,[]);
  const {build,equipment}=compileEquippedBuild({...i,equipment:state},'bow','weapon');assert.equal(build.skills[0].projectiles,3);assert.equal(JSON.stringify(state),before);
  const u=inv.unequip(equipment,'weapon');assert.deepEqual(u,state);assert.equal(u.items[0].graph.sockets[0].gemId,'g0');
});
test('local bow effect excludes attacks on other equipment, spells and summon',()=>{
  const i=input(['piercing-shot','storm-bolt','summon-wisp','piercing-shot']);
  const bow=item('bow','wind-bow',['g0','g1','g2']),helm=item('helm','iron-helm',['g3'],false);
  const b=compileBuild({...i,equipment:{items:[bow,helm],bag:[],equipped:{weapon:'bow',helmet:'helm'}}});
  const byId=Object.fromEntries(b.skills.map(s=>[s.id,s]));assert.equal(byId.g0.projectiles,3);assert.equal(byId.g1.projectiles,1);assert.equal(byId.g2.projectiles,0);assert.equal(byId.g3.projectiles,1);
});
test('scatter replacement never stacks count or alters existing support damage and cost',()=>{
  const a=compileBuild(input(['piercing-shot','scatter'],false)),b=compileBuild(input(['piercing-shot','scatter']));
  assert.deepEqual(b,a);assert.equal(b.skills[0].projectiles,3);assert.equal(b.skills[0].manaCost,7);assert.deepEqual(b.skills[0].supports,['g1']);
  assert.deepEqual(b.skills[0].required,['projectile','multi-projectile']);
  const normal=compileBuild(input(['piercing-shot','scatter','pierce','venom'],false)),legend=compileBuild(input(['piercing-shot','scatter','pierce','venom']));
  assert.deepEqual(legend,normal);
  const freed=compileBuild(input(['piercing-shot','pierce','venom']));
  assert.deepEqual(freed.skills[0].required,normal.skills[0].required);
  assert.equal(freed.skills[0].projectiles,3);assert.equal(freed.skills[0].pierces,2);
  assert.deepEqual(freed.skills[0].supports,['g1','g2']);
});
test('actual arena pack clear improves across fixed seeds, costs paid once',()=>{
  const a=compileBuild(input(['piercing-shot'],false)),b=compileBuild(input());
  for(let seed=0;seed<20;seed++){const normal=fire(a,pack(),seed),legendary=fire(b,pack(),seed);assert.equal(normal.hits.filter(h=>h.defeated).length,1);assert.equal(legendary.hits.filter(h=>h.defeated).length,3);assert.equal(legendary.w.snapshot().mana,95);assert.equal(new Set(legendary.hits.map(h=>h.castId)).size,1);}
});
test('actual shared target dedupes three projectiles and pierce remains bounded',()=>{
  const b=compileBuild(input()),h=fire(b,[enemy('big',20,0,1000,15)]).hits;assert.equal(h.length,1);assert.equal(h[0].damage,24);
  const p=compileBuild(input(['piercing-shot','pierce']));assert.equal(p.skills[0].pierces,2);assert.equal(p.skills[0].projectiles,3);assert.equal(fire(p,[enemy('a',20),enemy('b',40),enemy('c',60),enemy('d',80)]).hits.length,3);
});
test('grid/scan and restored in-flight legendary cast match exact state and impacts',()=>{
  const b=compileBuild(input()),origin={x:0,y:0},e=pack(),w=new PackArena(b,origin,e,42,'grid'),scan=new PackArena(b,origin,[...e].reverse(),42,'scan');
  assert.deepEqual(w.step(aim),scan.step(aim));assert.equal(w.snapshot().shots.length,3);
  const checkpoint=w.exportCheckpoint('legendary-test'),restored=PackArena.restoreCheckpoint(checkpoint,'legendary-test',b,origin,e,42,'scan');
  assert.deepEqual(restored.snapshot(),w.snapshot());assert.throws(()=>PackArena.restoreCheckpoint(checkpoint,'legendary-test',compileBuild(input(['piercing-shot'],false)),origin,e,42,'scan'));
  for(let i=0;i<20;i++){const r=w.step();assert.deepEqual(scan.step(),r);assert.deepEqual(restored.step(),r);assert.deepEqual(restored.snapshot(),w.snapshot());assert.deepEqual(scan.snapshot(),w.snapshot());}
});
