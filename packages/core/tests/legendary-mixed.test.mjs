import test from 'node:test';
import assert from 'node:assert/strict';
import {starterEquipmentCatalog,EquipmentInventory} from '../src/equipment.ts';
import {instantiateEquipmentDropsWithLegendary,validateGeneratedEquipmentDrop} from '../src/equipment-drop.ts';
import {planEquipmentDrops} from '../src/loot.ts';
import {encounterSeed,generateTowerFloor} from '../src/tower.ts';
import {expandedGems} from '../src/gems.ts';
import {createStarterTalentTree} from '../src/talent-content.ts';
import {compileBuild} from '../src/build.ts';
import {PackArena} from '../src/arena.ts';
import {createProfile,exportProfile,restoreProfile,prepareProfileTransaction,profileTowerSnapshot} from '../src/profile.ts';
const catalog=starterEquipmentCatalog(),tree=createStarterTalentTree(),origin={x:0,y:0},seed=42;
const base={maxLife:1000,maxMana:1000,maxShield:0,armor:0,lifeRegen:0,manaRegen:0,moveSpeed:100,critChance:0,critMultiplier:1.5};
// Test-only stationary short-lived summon; genuine projectile/poison/chain rules.
const definitions=expandedGems().map(d=>d.id==='summon-wisp'?{...d,baseDamage:0,summon:{...d.summon,count:1,durationTicks:2,moveSpeed:0}}:d);
const budget={level:20,earned:0},gems=['piercing-shot','venom','storm-bolt','chain','piercing-shot','venom','summon-wisp'].map((definitionId,i)=>({id:'g'+i,definitionId,level:1,xp:0,quality:0}));
const content={version:'mixed-legendary-fixture-v1',catalog,tree,definitions,base,bagCapacity:10};
function generated(){
  const result={};
  for(const [runNumber,id] of [[2726,'splitfeather'],[82,'thunder-end'],[122,'rotbreath'],[13,'soul-ember']]){
    const floor=20,runSeed=42,encounterSerial=0,s=encounterSeed(runSeed,encounterSerial),e=generateTowerFloor(s,floor).plan.waves.flatMap(w=>w.enemies).find(e=>e.boss);
    const p=planEquipmentDrops(1,{cycle:1,frontier:0},[{kind:'kill',receiptId:'p1/'+runNumber+'/20/kill/enemy:'+e.id,runNumber,runSeed,floor,replay:false,encounterSerial,encounterSeed:s,preLevel:1,preCycle:1,preFrontier:0,enemyId:e.id,sourceId:'player'}])[0];
    const g=instantiateEquipmentDropsWithLegendary('p1',[p],catalog,Object.values(result).map(g=>g.item.id))[0];
    assert.equal(g.item.legendaryId,id);assert.deepEqual(validateGeneratedEquipmentDrop('p1',p,catalog,g),g);result[id]=g;
  }
  return result;
}
function fixture(){
  const records=generated(),bow=records.splitfeather.item,wand=records['thunder-end'].item,ring=records.rotbreath.item,amulet=records['soul-ember'].item;
  // Ordinary starter-style fixture armor, not claimed generated loot.
  const chest={id:'fixture-chest',baseId:'woven-coat',itemLevel:1,rarity:'normal',affixes:[],graph:{itemId:'fixture-chest',sockets:[{id:'s0',color:'green'},{id:'s1',color:'green'}],links:[['s0','s1']]}};
  const helm={id:'fixture-helm',baseId:'iron-helm',itemLevel:1,rarity:'normal',affixes:[],graph:{itemId:'fixture-helm',sockets:[{id:'s0',color:'purple'}],links:[]}};
  const items=[bow,wand,ring,amulet,chest,helm],initial={items,bag:items.map(i=>i.id),equipped:{}};
  const inv=new EquipmentInventory(catalog,definitions,gems,20,10);
  const assignments=[[bow.id,'s0','g0'],[bow.id,'s1','g1'],[wand.id,'s1','g2'],[wand.id,'s2','g3'],[chest.id,'s0','g4'],[chest.id,'s1','g5'],[helm.id,'s0','g6']];
  let s=initial;for(const [id,socket,gem] of assignments)s=inv.socket(s,id,socket,gem);
  const equipped=[[ring.id,'ring1'],[amulet.id,'amulet'],[chest.id,'chest'],[helm.id,'helmet'],[bow.id,'weapon']];
  for(const [id,slot] of equipped)s=inv.equip(s,id,slot);
  const a=s,b=inv.equip(a,wand.id,'weapon');
  return {records,bow,wand,ring,amulet,chest,helm,initial,assignments,equipped,inv,a,b};
}
function build(s){return compileBuild({...content,talents:tree.empty(),budget,gems,equipment:s});}
const enemy=(id,x,y=0,life=100,radius=1)=>({id,x,y,life,radius,armor:0,shield:0});
const aim=(skillId,x=200,y=0)=>({skillId,aim:{x,y}});
const arena=(b,e,mode='grid')=>new PackArena(b,origin,e,seed,mode);
const has=(b,id)=>b.required.includes(id);
const kills=rs=>rs.flatMap(r=>r.events.filter(e=>e.kind==='kill'));
const hit=(rs,via)=>rs.flatMap(r=>r.impacts.filter(i=>i.via===via));
const spread=rs=>rs.flatMap(r=>r.events.filter(e=>e.tags.includes('poison-spread')));
const burst=rs=>rs.flatMap(r=>r.bursts.filter(b=>b.ruleId==='legendary-chain-finale'));
const bowPack=()=>[enemy('a',6,0,24),enemy('b',6,20,8),enemy('c',-30,0,20),enemy('d',50,18,15,3),enemy('e',50,-18,15,3),enemy('guard',200,200,1000)];
const wandPack=()=>[enemy('a',-6,0,24),enemy('b',-6,20,8),enemy('c',0,-34,20),enemy('d',100,0,100),enemy('e',160,0,100),enemy('f',220,0,100),enemy('g',250,0,1),enemy('guard',-200,200,1000)];
function commands(kind){return kind==='bow'?[aim('g0'),aim('g6',0,0),...Array(20).fill(undefined)]:[aim('g4',-200,0),aim('g6',0,0),...Array(6).fill(undefined),aim('g2'),...Array(20).fill(undefined)];}
function play(kind,b,e,mode='grid'){const w=arena(b,e,mode),rs=commands(kind).map(c=>w.step(c));return {w,rs};}
function requireMix(b,kind){
  assert.ok(has(b,'poison-spread')&&has(b,'summon-expiry-burst'));
  assert.equal(has(b,'chain-finale'),kind==='wand');assert.equal(has(b,'multi-projectile'),kind==='bow');
  assert.equal(b.skills.some(s=>s.id===(kind==='bow'?'g2':'g0')),false);
}
test('real generated weapon graphs remain unchanged apart from legal gem attachment',()=>{
  const f=fixture();for(const s of [f.a,f.b])for(const g of Object.values(f.records)){
    const item=s.items.find(i=>i.id===g.item.id),bare={...item,graph:{...item.graph,sockets:item.graph.sockets.map(({gemId,...x})=>x)}};
    assert.deepEqual(bare,g.item);
  }
  assert.deepEqual(f.bow.graph.links,[['s0','s1'],['s1','s2']]);assert.deepEqual(f.wand.graph.links,[['s1','s2'],['s2','s3']]);
  assert.ok(f.initial.items.every(i=>i.graph.sockets.every(s=>s.gemId===undefined)));
});
test('two legal mixed builds compile correct local effects and independent global jewelry',()=>{
  const f=fixture(),a=build(f.a),b=build(f.b);requireMix(a,'bow');requireMix(b,'wand');
  assert.equal(a.skills.find(s=>s.id==='g0').projectiles,3);assert.equal(a.skills.find(s=>s.id==='g4').projectiles,1);
  assert.equal(b.skills.find(s=>s.id==='g2').chains,2);assert.equal(b.skills.find(s=>s.id==='g2').chainFinale,true);assert.equal(b.skills.find(s=>s.id==='g4').chainFinale,undefined);
  assert.deepEqual(a.arenaEffects.summon,b.arenaEffects.summon);assert.equal(a.arenaEffects.poisonSpread,true);assert.equal(b.arenaEffects.summonExpiryBurst,true);
});
test('weapon swapping preserves all original gem attachments and item identity',()=>{
  const f=fixture();assert.deepEqual(f.a.items,f.b.items);assert.ok(f.b.bag.includes(f.bow.id));assert.equal(f.b.equipped.weapon,f.wand.id);
  const again=f.inv.equip(f.b,f.bow.id,'weapon');assert.deepEqual(again,f.a);assert.deepEqual(build(again),build(f.a));
  assert.throws(()=>f.inv.equip(f.a,f.wand.id,'offhand'));assert.deepEqual(f.inv.validate(f.a),f.a);
});
test('bow mixed build executes volley, poison spread and natural expiry in one arena',()=>{
  const f=fixture(),{rs}=play('bow',build(f.a),bowPack());
  assert.deepEqual(hit(rs,'projectile').filter(i=>i.skillId==='g0').map(i=>i.targetId).sort(),['a','d','e']);
  assert.ok(kills(rs).some(e=>e.targetId==='enemy:a'&&e.cause==='dot'&&e.sourceId==='player'));
  assert.ok(spread(rs).some(e=>e.targetId==='enemy:b'&&e.kind==='kill'&&e.sourceId==='player'));
  assert.ok(hit(rs,'minion-expiry').some(i=>i.targetId==='c'&&i.defeated));assert.ok(kills(rs).some(e=>e.targetId==='enemy:c'&&e.sourceId.startsWith('minion:')));
  assert.equal(burst(rs).length,0);assert.equal(hit(rs,'minion-burst').length,0);
  assert.equal(kills(rs).length,new Set(kills(rs).map(e=>e.targetId)).size);
});
test('wand mixed build executes chain finale, poison spread and natural expiry in one arena',()=>{
  const f=fixture(),{rs}=play('wand',build(f.b),wandPack());
  assert.ok(kills(rs).some(e=>e.targetId==='enemy:a'&&e.cause==='dot'&&e.sourceId==='player'));
  assert.ok(spread(rs).some(e=>e.targetId==='enemy:b'&&e.kind==='kill'));
  assert.ok(hit(rs,'minion-expiry').some(i=>i.targetId==='c'&&i.defeated));
  assert.deepEqual(hit(rs,'chain').filter(i=>i.skillId==='g2').map(i=>i.targetId),['e','f']);
  assert.equal(burst(rs).length,1);assert.deepEqual(hit(rs,'chain-finale').map(i=>i.targetId),['g']);
  assert.ok(kills(rs).some(e=>e.targetId==='enemy:g'&&e.sourceId==='player'&&e.tags.includes('chain-finale')));
  assert.equal(kills(rs).length,new Set(kills(rs).map(e=>e.targetId)).size);
});
test('removing either jewelry disables only that effect in both mixed builds',()=>{
  const f=fixture();for(const [kind,s] of [['bow',f.a],['wand',f.b]]){
    const e=kind==='bow'?bowPack:wandPack,noRing=build(f.inv.unequip(s,'ring1')),noAmulet=build(f.inv.unequip(s,'amulet'));
    assert.equal(has(noRing,'poison-spread'),false);assert.ok(has(noRing,'summon-expiry-burst'));
    assert.equal(has(noAmulet,'summon-expiry-burst'),false);assert.ok(has(noAmulet,'poison-spread'));
    assert.equal(spread(play(kind,noRing,e()).rs).length,0);assert.equal(hit(play(kind,noAmulet,e()).rs,'minion-expiry').length,0);
    assert.ok(hit(play(kind,noRing,e()).rs,'minion-expiry').length>0);assert.ok(spread(play(kind,noAmulet,e()).rs).length>0);
  }
});
test('grid and scan preserve same combined combat events and terminal snapshots',()=>{
  const f=fixture();for(const [kind,s,e] of [['bow',f.a,bowPack()],['wand',f.b,wandPack()]]){
    const a=play(kind,build(s),e),b=play(kind,build(s),[...e].reverse(),'scan');assert.deepEqual(a.rs,b.rs);assert.deepEqual(a.w.snapshot(),b.w.snapshot());
  }
});
test('active mixed checkpoint restores before poison pulse and natural expiry and rejects swapped build',()=>{
  const f=fixture();for(const [kind,s,other,e] of [['bow',f.a,f.b,bowPack()],['wand',f.b,f.a,wandPack()]]){
    const b=build(s),w=arena(b,e),cs=commands(kind);
    w.step(cs[0]);w.step(cs[1]);assert.ok(w.snapshot().minions.length>0);assert.ok(Object.values(w.snapshot().dots).flat().some(d=>d.kind==='poison'));
    const cp=w.exportCheckpoint('mixed-v1'),u=PackArena.restoreCheckpoint(cp,'mixed-v1',b,origin,e,seed,'scan');
    assert.deepEqual(u.snapshot(),w.snapshot());assert.throws(()=>PackArena.restoreCheckpoint(cp,'mixed-v1',build(other),origin,e,seed));
    for(const c of cs.slice(2)){assert.deepEqual(u.step(c),w.step(c));assert.deepEqual(u.snapshot(),w.snapshot());}
  }
});
test('profile configuration uses genuine generated assets and preserves all assets through safe swap and active restore',()=>{
  const f=fixture(),assets={equipment:f.initial,gems,resources:{gold:7}};
  // Existing level20 preparation fixture in non-experience mode, not a progression grant.
  const initial=createProfile('p1',42,assets,content),raw=JSON.parse(exportProfile(initial,content));raw.profile.level=20;
  let s=restoreProfile(JSON.stringify(raw),content);
  const tx=(action)=>{const r=prepareProfileTransaction(s,s.revision,action,content);assert.deepEqual(r.receipts,[]);s=r.save;};
  for(const [itemId,socketId,gemId] of f.assignments)tx({kind:'socket',itemId,socketId,gemId});
  for(const [itemId,slot] of f.equipped)tx({kind:'equip',itemId,slot,confirmOffhandReturn:true});
  assert.deepEqual(s.profile.equipment,f.a);assert.deepEqual(s.profile.gems,gems);
  tx({kind:'equip',itemId:f.wand.id,slot:'weapon',confirmOffhandReturn:true});assert.deepEqual(s.profile.equipment,f.b);
  tx({kind:'start'});assert.equal(profileTowerSnapshot(s,content).phase,'fighting');const restored=restoreProfile(exportProfile(s,content),content,'scan');assert.deepEqual(restored,s);
  assert.throws(()=>prepareProfileTransaction(s,s.revision,{kind:'equip',itemId:f.bow.id,slot:'weapon',confirmOffhandReturn:true},content));assert.deepEqual(s.profile.equipment,f.b);
  assert.deepEqual(s.profile.resources,{gold:7});assert.deepEqual(prepareProfileTransaction(s,s.revision,{kind:'step',command:aim('g2')},content),prepareProfileTransaction(restored,restored.revision,{kind:'step',command:aim('g2')},content,'scan'));
});
test('unaltered production summon definition compiles in both generated mixed builds',()=>{
  const f=fixture(),production=expandedGems();for(const [kind,s] of [['bow',f.a],['wand',f.b]]){
    const b=compileBuild({...content,definitions:production,talents:tree.empty(),budget,gems,equipment:s});requireMix(b,kind);assert.equal(b.arenaEffects.summon.durationTicks,180);assert.equal(b.arenaEffects.summon.count,2);
  }
});
