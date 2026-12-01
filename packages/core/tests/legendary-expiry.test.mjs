import test from 'node:test';
import assert from 'node:assert/strict';
import {starterEquipmentCatalog,EquipmentInventory} from '../src/equipment.ts';
import {enabledLegendaryDefinition} from '../src/legendary.ts';
import {compileBuild,requireBuildCapabilities} from '../src/build.ts';
import {expandedGems} from '../src/gems.ts';
import {createStarterTalentTree} from '../src/talent-content.ts';
import {createPrototypeTalentTree} from '../src/prototype-talents.ts';
import {PackArena} from '../src/arena.ts';
const catalog=starterEquipmentCatalog(),origin={x:0,y:0},seed=42;
const amulet={id:'soul',baseId:'ember-charm',itemLevel:39,rarity:'legendary',legendaryId:'soul-ember',affixes:[],graph:{itemId:'soul',sockets:[],links:[]}};
const base={maxLife:100,maxMana:100,maxShield:0,armor:0,lifeRegen:0,manaRegen:0,moveSpeed:300,critChance:0,critMultiplier:1.5};
function input({enabled=true,stored=false,policy=false,active='summon-wisp',spec={},stats={},production=false,withAttack=false}={}){
  const tree=policy?createPrototypeTalentTree():createStarterTalentTree(),budget={level:20,earned:policy?8:0};
  const talents=policy?tree.change(tree.empty(),budget,{allocate:[1,2,3,4,6,7,9,10].map(i=>'summons-'+i)}):tree.empty();
  const definitions=expandedGems().map(d=>d.id==='summon-wisp'&&!production?{...d,baseDamage:0,cooldownTicks:1,summon:{...d.summon,count:1,durationTicks:2,moveSpeed:0,...spec}}:d);
  const gems=[active,...(withAttack?['piercing-shot']:[])].map((definitionId,i)=>({id:'g'+i,definitionId,level:1,xp:0,quality:0}));
  const w={id:'w',baseId:'storm-wand',itemLevel:1,rarity:'normal',affixes:[],graph:{itemId:'w',sockets:gems.map((g,i)=>({id:'s'+i,color:'white',gemId:g.id})),links:[]}};
  const items=[w,...(enabled?[structuredClone(amulet)]:[])];
  return {tree,talents,budget,catalog,definitions,gems,bagCapacity:6,base:{...base,...stats},equipment:{items,bag:enabled&&stored?['soul']:[],equipped:{weapon:'w',...(enabled&&!stored?{amulet:'soul'}:{})}}};
}
const build=opts=>compileBuild(input(opts));
const enemy=(id,x,y=0,life=100,extra={})=>({id,x,y,life,radius:1,shield:0,armor:0,...extra});
const mobile=(id,x,life=100,damage=100)=>enemy(id,x,0,life,{ai:{moveSpeed:0,attackRange:100,damage,windupTicks:1,cooldownTicks:1}});
const cmd={skillId:'g0',aim:origin},attack={skillId:'g1',aim:{x:200,y:0}};
const arena=(b,e,mode='grid',plan)=>new PackArena(b,origin,e,seed,mode,undefined,plan);
const expiry=r=>r.impacts.filter(i=>i.via==='minion-expiry');
function untilExpiry(w){w.step(cmd);w.step();w.step();return w.step();}
test('trusted soul ember item and equipped summon capability, no effect in bag or without summon',()=>{
  catalog.validateItem(amulet);assert.equal(enabledLegendaryDefinition('soul-ember').effect.kind,'summon-expiry-burst');
  for(const x of [{...amulet,itemLevel:19},{...amulet,baseId:'rune-ring'},{...amulet,effect:{damage:999}},{...amulet,graph:{itemId:'soul',sockets:[{id:'s',color:'white'}],links:[]}}])assert.throws(()=>catalog.validateItem(x));
  const i=input(),inv=new EquipmentInventory(catalog,i.definitions,i.gems,20,6);
  assert.deepEqual(build({stored:true}),build({enabled:false}));assert.deepEqual(build({active:'piercing-shot'}),build({active:'piercing-shot',enabled:false}));
  assert.equal(build().arenaEffects.summonExpiryBurst,true);assert.ok(build().required.includes('summon-expiry-burst'));assert.throws(()=>requireBuildCapabilities(build(),['summon','minion-stats']));
  assert.deepEqual(compileBuild({...i,equipment:inv.unequip(i.equipment,'amulet')}),build({enabled:false}));
});
test('natural expiry occurs at original removal tick only, preserves mana and owned source',()=>{
  const b=build(),e=[enemy('a',20,0,20)],w=arena(b,e),v=arena(build({enabled:false}),e);
  w.step(cmd);v.step(cmd);const m=w.snapshot().minions[0];assert.equal(m.endTick,3);
  for(let i=0;i<2;i++){assert.deepEqual(expiry(w.step()),[]);assert.deepEqual(expiry(v.step()),[]);}
  const r=w.step();assert.equal(r.tick,4);assert.equal(expiry(r).length,1);assert.equal(expiry(r)[0].castId,1);assert.equal(expiry(r)[0].defeated,true);
  const k=r.events.filter(x=>x.kind==='kill');assert.equal(k.length,1);assert.equal(k[0].sourceId,m.id);assert.ok(k[0].tags.includes('summon-expiry'));
  assert.equal(w.snapshot().mana,93);assert.deepEqual(w.snapshot().minions,[]);assert.deepEqual(expiry(v.step()),[]);assert.equal(v.snapshot().enemies[0].life,20);assert.deepEqual(expiry(w.step()),[]);
});
test('nearest sixteen with stable ties and exact radius; original compiled fire damage',()=>{
  const b=build(),e=[...Array.from({length:17},(_,i)=>enemy('n'+String(i).padStart(2,'0'),10,0,100)),enemy('far',36)];
  const w=arena(b,e),r=untilExpiry(w);assert.deepEqual(expiry(r).map(i=>i.targetId),Array.from({length:16},(_,i)=>'n'+String(i).padStart(2,'0')));assert.ok(expiry(r).every(i=>i.damage===b.arenaEffects.summon.deathBurst.damage));
  const v=arena(b,[enemy('edge',35),enemy('outside',35.001)]);assert.deepEqual(expiry(untilExpiry(v)).map(i=>i.targetId),['edge']);
});
test('expiry uses fire resistance and shields, with no second modifier application',()=>{
  const b=build({policy:true}),w=arena(b,[enemy('a',20,0,1000,{shield:5,resistance:{fire:.5}})]);
  const r=untilExpiry(w),damage=b.arenaEffects.summon.deathBurst.damage*.5;assert.equal(expiry(r)[0].damage,damage);assert.equal(w.snapshot().enemies[0].life,1000-(damage-5));assert.equal(w.snapshot().enemies[0].shield,0);
});
test('death before expiry never becomes natural expiry with or without death keystone',t=>{
  // Record actual bounded per-tick evidence. Emit the entire current scenario on failure,
  // or its significant transitions on success. Do not change simulation or RNG.
  let scenario='',trace=[];
  const begin=label=>{scenario=label;trace=[];};
  const tick=(w,command,movement)=>{
    const before=w.snapshot(),r=w.step(command,movement),after=w.snapshot();
    trace.push({tick:r.tick,before:{life:before.life,player:before.player,locks:before.windupTargets,windups:before.windups,minions:before.minions},after:{life:after.life,player:after.player,locks:after.windupTargets,windups:after.windups,minions:after.minions,enemyReady:after.enemyReady},actions:r.enemyActions,events:r.events,impacts:r.impacts});
    return r;
  };
  const evidence=()=>t.diagnostic(JSON.stringify({scenario,trace:trace.filter(x=>x.tick===1||x.actions.some(a=>a.kind==='miss')||x.events.some(e=>e.kind==='kill'&&e.targetId.startsWith('minion:'))||x.impacts.some(i=>i.via==='minion-expiry'))}));
  try{
  for(const policy of [false,true]){
    // Reuse the already-regressed melee target-lock geometry: range 6, retreat 10 units,
    // stationary minion survives the initial player miss, then receives a lethal hit.
    const b=build({policy,spec:{durationTicks:30,life:1},stats:{maxLife:1000}});
    const e=[enemy('a',6,0,1000,{ai:{moveSpeed:0,attackRange:6,damage:20,windupTicks:1,cooldownTicks:5}}),enemy('b',15,0,1000)];
    const w=arena(b,e);begin('melee policy='+policy);tick(w,cmd);const m=w.snapshot().minions[0];
    assert.equal(w.snapshot().windupTargets['enemy:a'],'player');
    const first=tick(w,undefined,{x:-1,y:0});assert.equal(first.playerDefeated,false);
    // Ordinary melee summaries intentionally have no targetId; pre-step lock is the target.
    assert.ok(first.enemyActions.some(a=>a.enemyId==='a'&&a.kind==='miss'&&a.damage===0&&a.lifeLost===0));
    assert.equal(w.snapshot().life,b.stats.maxLife);
    assert.ok(!first.events.some(x=>x.sourceId==='enemy:a'&&x.targetId==='player'&&x.kind==='damage'));
    assert.equal(w.snapshot().minions[0].id,m.id);assert.deepEqual(expiry(first),[]);
    let deaths=0,bursts=0;
    for(let i=0;i<35;i++){
      const r=tick(w,undefined,{x:-1,y:0});assert.equal(r.playerDefeated,false);
      for(const k of r.events.filter(x=>x.kind==='kill'&&x.targetId.startsWith('minion:'))){
        assert.equal(k.targetId,m.id);assert.equal(k.sourceId,'enemy:a');assert.ok(r.tick<=m.endTick);deaths++;
      }
      bursts+=r.impacts.filter(x=>x.via==='minion-burst').length;assert.deepEqual(expiry(r),[]);
    }
    assert.equal(deaths,1);assert.equal(bursts,policy?2:0);assert.deepEqual(w.snapshot().minions,[]);assert.equal(w.snapshot().life,b.stats.maxLife);evidence();
    // Guardian's proven 30-tick mark resolves on tick 31, independently of melee targeting.
    // With duration 30 this is exactly the last living tick; duration 120 covers early death.
    for(const durationTicks of [30,120]){
      const g=build({policy,spec:{durationTicks,life:1},stats:{maxLife:1000}});
      const boss={...enemy('g',6,0,1000,{ai:{moveSpeed:0,attackRange:6,damage:10,windupTicks:3,cooldownTicks:5,bossKit:'guardian'}}),radius:3,boss:true};
      const v=arena(g,[boss]);begin('guardian policy='+policy+' duration='+durationTicks);const initial=tick(v,cmd),minion=v.snapshot().minions[0];
      assert.equal(initial.enemyActions[0].telegraph.allTargets,true);
      assert.equal(initial.enemyActions[0].telegraph.resolvesTick,31);
      for(let t=0;t<29;t++){const r=tick(v);assert.deepEqual(expiry(r),[]);assert.equal(v.snapshot().minions[0].id,minion.id);}
      const hit=tick(v);assert.equal(hit.tick,31);assert.equal(hit.playerDefeated,false);
      assert.ok(hit.enemyActions.some(a=>a.targetId==='player'&&a.kind==='hit'));
      assert.ok(hit.enemyActions.some(a=>a.targetId===minion.id&&a.kind==='hit'));
      const kills=hit.events.filter(x=>x.kind==='kill'&&x.targetId.startsWith('minion:'));
      assert.equal(kills.length,1);assert.equal(kills[0].targetId,minion.id);assert.equal(kills[0].sourceId,'enemy:g');
      assert.ok(hit.tick<=minion.endTick);if(durationTicks===30)assert.equal(hit.tick,minion.endTick);
      assert.equal(hit.impacts.filter(x=>x.via==='minion-burst').length,policy?1:0);assert.deepEqual(expiry(hit),[]);assert.deepEqual(v.snapshot().minions,[]);
      for(let i=0;i<durationTicks+2;i++){const r=tick(v);assert.deepEqual(expiry(r),[]);assert.equal(r.impacts.filter(x=>x.via==='minion-burst').length,0);assert.ok(!r.events.some(x=>x.kind==='kill'&&x.targetId===minion.id));}
      evidence();
    }
  }
  }catch(error){
    // One scenario has at most 153 ticks; print each record separately for readable CI logs.
    for(const record of trace)t.diagnostic(JSON.stringify({scenario,...record}));
    throw error;
  }
});
test('owner defeated on expiry tick cancels expiry; prior owner defeat clears minions',()=>{
  const b=build({stats:{maxLife:1}}),e=[enemy('a',20,0,1000,{ai:{moveSpeed:0,attackRange:100,damage:20,windupTicks:3,cooldownTicks:1}})],w=arena(b,e);
  w.step(cmd);w.step();w.step();const r=w.step();assert.equal(r.playerDefeated,true);assert.deepEqual(expiry(r),[]);assert.deepEqual(w.snapshot().minions,[]);
  const v=arena(b,[mobile('a',6)]);v.step(cmd);assert.equal(v.step().playerDefeated,true);for(let i=0;i<5;i++)assert.deepEqual(expiry(v.step()),[]);
});
test('terminal wave cleanup is not expiry, including direct clear on due tick',()=>{
  const b=build({withAttack:true}),plan={maxAlive:1,waves:[{delayTicks:0,enemies:[enemy('a',6,0,1)]}]};
  for(const delay of [0,2]){const w=arena(b,[],'grid',plan);w.step(cmd);for(let i=0;i<delay;i++)w.step();const r=w.step(attack);assert.equal(r.waveProgress.phase,'cleared');assert.deepEqual(expiry(r),[]);assert.deepEqual(w.snapshot().minions,[]);assert.deepEqual(expiry(w.step()),[]);}
});
test('capacity rejects replacement; independent simultaneous natural expirations each fire once',()=>{
  const b=build({spec:{count:16}}),w=arena(b,[enemy('a',20,0,1000)]);w.step(cmd);assert.equal(w.step(cmd).rejected,'summon capacity');assert.equal(w.step(cmd).rejected,'summon capacity');const r=w.step();
  assert.equal(expiry(r).length,16);assert.equal(new Set(r.events.filter(x=>x.tags.includes('summon-expiry')).map(x=>x.sourceId)).size,16);assert.deepEqual(w.snapshot().minions,[]);assert.deepEqual(expiry(w.step()),[]);
});
test('grid scan and checkpoint before and after expiry replay without duplicate blast',()=>{
  const b=build(),e=[enemy('a',20),enemy('b',30),enemy('c',100)],w=arena(b,e),v=arena(b,[...e].reverse(),'scan');
  assert.deepEqual(w.step(cmd),v.step(cmd));for(let i=0;i<2;i++)assert.deepEqual(w.step(),v.step());
  const cp=w.exportCheckpoint('soul-test'),u=PackArena.restoreCheckpoint(cp,'soul-test',b,origin,e,seed,'scan');assert.deepEqual(u.snapshot(),w.snapshot());
  const r=w.step();assert.equal(expiry(r).length,2);assert.deepEqual(u.step(),r);assert.deepEqual(v.step(),r);assert.deepEqual(u.snapshot(),w.snapshot());
  const after=w.exportCheckpoint('soul-test'),q=PackArena.restoreCheckpoint(after,'soul-test',b,origin,e,seed);assert.deepEqual(q.step(),w.step());assert.deepEqual(expiry(q.step()),[]);
  assert.throws(()=>PackArena.restoreCheckpoint(cp,'soul-test',build({enabled:false}),origin,e,seed));
});
test('production summon spec retained; injected external expiry contract rejected',()=>{
  const a=build({production:true}),b=build({production:true,enabled:false});assert.deepEqual(a.arenaEffects.summon,b.arenaEffects.summon);assert.equal(a.arenaEffects.summon.durationTicks,180);assert.equal(a.arenaEffects.summon.count,2);
  assert.throws(()=>new PackArena(build({active:'piercing-shot',enabled:false}),origin,[],seed,'grid',{rules:[],skills:[],summonExpiryBurst:true}));
  assert.throws(()=>new PackArena(a,origin,[],seed,'grid',{rules:[],skills:[]}));
});
