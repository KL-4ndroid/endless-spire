import test from 'node:test';
import assert from 'node:assert/strict';
import {SOCKET_DROP_VERSION,dropSocketCap,dropSocketCount,generateDropSocketGraph} from '../src/socket-drop.ts';
import {instantiateEquipmentDrops,equipmentItemId} from '../src/equipment-drop.ts';
import {EquipmentInventory,starterEquipmentCatalog,EquipmentCatalog} from '../src/equipment.ts';
import {compileGemLinks,starterGems} from '../src/gems.ts';
import {compileBuild} from '../src/build.ts';
import {createPrototypeTalentTree} from '../src/prototype-talents.ts';
import {SeededRng} from '../src/index.ts';
const kinds=['weapon','offhand','helmet','chest','gloves','boots','amulet','ring'];
const graph=(kind,ilvl,seed,id='item')=>generateDropSocketGraph(id,kind,ilvl,seed);
const catalog=starterEquipmentCatalog();
const plan=(floor,seed,rarity='normal',affixCount=0)=>{
  const ordinal=floor===10?'079':'149',receiptId='p1/1/'+floor+'/kill/enemy:f'+floor+'-boss-'+ordinal;
  return {id:receiptId+'/equipment/0',receiptId,drawIndex:0,itemLevel:floor*2-1,rarity,affixCount,legendaryEligible:true,itemSeed:seed};
};
const instantiate=(p,c=catalog)=>instantiateEquipmentDrops('p1',[p],c,[])[0].item;
const subSeed=(seed,domain)=>new SeededRng((seed^domain)>>>0).nextUint32();
test('version and all slot and item-level boundary caps',()=>{
  assert.equal(SOCKET_DROP_VERSION,'socket-drop-v1');
  const expected=[[2,2,2,2,2,2,0,0],[3,3,3,3,2,2,0,0],[4,3,3,4,2,2,0,0]];
  for(const [i,levels] of [[0,[1,8]],[1,[9,18]],[2,[19,39,1000]]])for(const l of levels)assert.deepEqual(kinds.map(k=>dropSocketCap(k,l)),expected[i]);
});
test('invalid seed, item level, slot and ID fail closed even for jewelry',()=>{
  for(const seed of [-1,2**32,NaN,1.1])assert.throws(()=>graph('ring',1,seed));
  for(const l of [0,1001,NaN,1.1])assert.throws(()=>graph('weapon',l,0));
  for(const k of ['ring1','bad','__proto__'])assert.throws(()=>graph(k,1,0));
  for(const id of ['', 'x/y','x'.repeat(81),null])assert.throws(()=>graph('weapon',1,0,id));
});
test('every generated graph is valid and bounded with empty sockets, jewelry never has sockets',()=>{
  for(const kind of kinds)for(const l of [1,8,9,18,19,39])for(let seed=0;seed<100;seed++){
    const g=graph(kind,l,seed);assert.equal(g.itemId,'item');assert.equal(g.sockets.length,dropSocketCount(kind,l,seed));assert.ok(g.sockets.length<=dropSocketCap(kind,l));assert.ok(g.links.length<=Math.max(0,g.sockets.length-1));
    assert.deepEqual(g.sockets.map(s=>s.id),g.sockets.map((_,i)=>'s'+i));assert.ok(g.sockets.every(s=>!Object.hasOwn(s,'gemId')));
    assert.deepEqual(compileGemLinks([],[],[g],1),[]);
  }
});
test('seeded graphs deterministic and detached; owner ID does not affect topology',()=>{
  for(let seed=0;seed<100;seed++){const g=graph('chest',39,seed),snapshot=structuredClone(g);assert.deepEqual(g,graph('chest',39,seed));assert.deepEqual({...g,itemId:'other'},graph('chest',39,seed,'other'));g.sockets.push({id:'modified',color:'red'});g.links.push(['x','y']);assert.deepEqual(graph('chest',39,seed),snapshot);}
});
test('fixed seed count distributions normalize weights at each cap',()=>{
  const weights=[10,40,30,15,5],n=12000;
  for(const [k,l,cap] of [['weapon',1,2],['helmet',39,3],['weapon',39,4]]){
    const counts=Array(cap+1).fill(0),total=weights.slice(0,cap+1).reduce((a,b)=>a+b,0);
    for(let seed=0;seed<n;seed++)counts[dropSocketCount(k,l,seed)]++;
    for(let i=0;i<=cap;i++)assert.ok(Math.abs(counts[i]/n-weights[i]/total)<.02);
  }
});
test('fixed seed color and link distributions include rare white and all legal groups',()=>{
  const colors={red:0,green:0,blue:0,purple:0,white:0};let sockets=0,edges=0,possible=0;const groupSizes=new Set();
  for(let seed=0;seed<12000;seed++){
    const g=graph('weapon',39,seed);let group=g.sockets.length?1:0;const linked=new Set(g.links.map(e=>e[1]));
    for(const s of g.sockets){colors[s.color]++;sockets++;if(s.id!=='s0'){if(linked.has(s.id))group++;else{groupSizes.add(group);group=1;}}}
    if(group)groupSizes.add(group);possible+=Math.max(0,g.sockets.length-1);edges+=g.links.length;
  }
  for(const [c,w] of Object.entries({red:.28,green:.28,blue:.28,purple:.14,white:.02}))assert.ok(Math.abs(colors[c]/sockets-w)<.015);
  assert.ok(Math.abs(edges/possible-.55)<.02);assert.deepEqual([...groupSizes].sort(),[1,2,3,4]);
});
test('existing v1 base and affix stream exact parity across rarity, seed and floor',()=>{
  for(const f of [10,20])for(const [r,count] of [['normal',0],['magic',2],['rare',6]])for(let seed=0;seed<100;seed++){
    const p=plan(f,seed,r,count),item=instantiate(p),bases=catalog.dropBases(p.itemLevel,r,count),base=bases[Math.floor(new SeededRng(subSeed(seed,0x243f6a88)).next()*bases.length)];
    assert.equal(item.id,equipmentItemId('p1',p));assert.equal(item.baseId,base.id);assert.deepEqual(item.affixes,catalog.roll(base.id,p.itemLevel,r,count,subSeed(seed,0x85a308d3)).affixes);
    assert.deepEqual(item.graph,graph(base.kind,p.itemLevel,seed,item.id));
  }
});
test('same base and seed sockets independent of rarity and affix count',()=>{
  for(let seed=0;seed<100;seed++){
    const a=instantiate(plan(20,seed,'normal',0)),b=instantiate(plan(20,seed,'rare',6));assert.equal(a.baseId,b.baseId);assert.deepEqual(a.graph,b.graph);
  }
});
test('generated linked sockets accept existing gems and change compiled Build only when equipped',()=>{
  const c=new EquipmentCatalog([{id:'bow',kind:'weapon',minLevel:1}],[]);
  let item,pair;
  for(let seed=0;seed<4096&&!pair;seed++){const candidate=instantiate(plan(20,seed),c);for(const [a,b] of candidate.graph.links){if([a,b].every(id=>['green','white'].includes(candidate.graph.sockets.find(s=>s.id===id).color))){item=candidate;pair=[a,b];break;}}}
  assert.ok(item&&pair);
  const definitions=starterGems(),gems=[{id:'active',definitionId:'piercing-shot',level:1,xp:0,quality:0},{id:'support',definitionId:'scatter',level:1,xp:0,quality:0}];
  const inv=new EquipmentInventory(c,definitions,gems,20,4),state={items:[item],bag:[item.id],equipped:{}};
  const a=inv.socket(state,item.id,pair[0],'active'),b=inv.socket(a,item.id,pair[1],'support');
  const tree=createPrototypeTalentTree(),input={tree,talents:tree.empty(),budget:{level:20,earned:20},catalog:c,definitions,gems,bagCapacity:4,base:{maxLife:100,maxMana:50,maxShield:20,armor:10,lifeRegen:1,manaRegen:2,moveSpeed:100,critChance:.1,critMultiplier:1.5}};
  assert.deepEqual(compileBuild({...input,equipment:b}).skills,[]);
  const equipped=inv.equip(b,item.id,'weapon'),linked=compileBuild({...input,equipment:equipped});
  assert.equal(linked.skills[0].projectiles,3);assert.deepEqual(linked.skills[0].supports,['support']);assert.equal(linked.skills[0].manaCost,7);
  const removed=inv.socket(equipped,item.id,pair[1]),unlinked=compileBuild({...input,equipment:removed});assert.equal(unlinked.skills[0].projectiles,1);assert.deepEqual(unlinked.skills[0].supports,[]);assert.equal(unlinked.skills[0].manaCost,5);assert.ok(state.items[0].graph.sockets.every(s=>!s.gemId));
});
test('generated disconnected components never share support; old socket graphs remain legal',()=>{
  let g;
  for(let seed=0;seed<4096&&!g;seed++){const q=graph('weapon',39,seed);if(q.sockets.length>=2&&q.links.length===0&&q.sockets.slice(0,2).every(s=>['green','white'].includes(s.color)))g=q;}
  assert.ok(g);
  const gems=[{id:'a',definitionId:'piercing-shot',level:1,xp:0,quality:0},{id:'b',definitionId:'scatter',level:1,xp:0,quality:0}];
  const inserted={...g,sockets:g.sockets.map((s,i)=>i<2?{...s,gemId:gems[i].id}:s)};
  const skill=compileGemLinks(starterGems(),gems,[inserted],20)[0];assert.equal(skill.projectiles,1);assert.deepEqual(skill.supports,[]);
  const legacy={itemId:'legacy',sockets:[{id:'1',color:'white'},{id:'2',color:'white'},{id:'3',color:'white'},{id:'4',color:'white'}],links:[['1','2'],['1','3'],['1','4'],['2','3'],['2','4'],['3','4']]};
  assert.deepEqual(compileGemLinks([],[],[legacy],1),[]);assert.equal(dropSocketCap('weapon',1),2);
});
