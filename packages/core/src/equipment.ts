import { SeededRng, type Modifier } from './index.ts';
import { compileGemLinks, type Gem, type GemDefinition, type SocketGraph, type Behavior } from './gems.ts';
import { enabledLegendaryDefinition } from './legendary.ts';
export const SLOTS=['weapon','offhand','helmet','chest','gloves','boots','amulet','ring1','ring2'] as const;
export type Slot=typeof SLOTS[number];
export type ItemKind=Exclude<Slot,'ring1'|'ring2'>|'ring';
/** Ordinary drop/affix rarity stays separate from special item rarity. */
export type Rarity='normal'|'magic'|'rare';
export type ItemRarity=Rarity|'legendary';
export type Base=Readonly<{id:string;kind:ItemKind;minLevel:number;twoHanded?:boolean}>;
export type Affix=Readonly<{id:string;side:'prefix'|'suffix';group:string;kinds:readonly ItemKind[];minItemLevel:number;weight:number;stat:string;operation:Modifier['operation'];min:number;max:number;tags?:readonly string[]}>;
export type Roll=Readonly<{affixId:string;value:number}>;
export type Item=Readonly<{id:string;baseId:string;itemLevel:number;rarity:ItemRarity;legendaryId?:string;affixes:readonly Roll[];graph:SocketGraph}>;
export type EquipmentState=Readonly<{items:readonly Item[];bag:readonly string[];equipped:Readonly<Partial<Record<Slot,string>>>}>;
const kinds:readonly ItemKind[]=['weapon','offhand','helmet','chest','gloves','boots','amulet','ring'];
const bounds:Record<Rarity,readonly [number,number]>={normal:[0,0],magic:[1,2],rare:[3,6]};
const cmp=(a:string,b:string)=>a<b?-1:a>b?1:0;
function check(ok:unknown,msg:string):asserts ok {if(!ok)throw new RangeError('Equipment: '+msg);}
function id(v:unknown):v is string{return typeof v==='string'&&/^[A-Za-z0-9_-]{1,80}$/.test(v);}
function int(n:number,min:number,max:number):boolean{return Number.isSafeInteger(n)&&n>=min&&n<=max;}
function finite(n:number):boolean{return Number.isFinite(n)&&Math.abs(n)<=1e9;}
function clone<T>(v:T):T {return JSON.parse(JSON.stringify(v)) as T;}
const fits=(kind:ItemKind,slot:Slot)=>kind==='ring'?slot==='ring1'||slot==='ring2':kind===slot;

/** Validated affix catalog; roll only on a private RNG so failed rolls never advance caller state. */
export class EquipmentCatalog {
  private readonly bases=new Map<string,Base>();
  private readonly affixes=new Map<string,Affix>();
  constructor(bases:readonly Base[],affixes:readonly Affix[]){
    check(bases.length<=512&&affixes.length<=512,'catalog size');
    for(const b of bases){check(id(b.id)&&!this.bases.has(b.id)&&kinds.includes(b.kind)&&int(b.minLevel,1,1000)&&(b.twoHanded===undefined||typeof b.twoHanded==='boolean')&&(!b.twoHanded||b.kind==='weapon'),'base');this.bases.set(b.id,clone(b));}
    for(const a of affixes){check(id(a.id)&&!this.affixes.has(a.id)&&id(a.group)&&id(a.stat)&&['prefix','suffix'].includes(a.side)&&a.kinds.length>0&&a.kinds.every(k=>kinds.includes(k))&&new Set(a.kinds).size===a.kinds.length&&int(a.minItemLevel,1,1000)&&int(a.weight,1,1000000)&&['flat','increased','more'].includes(a.operation)&&finite(a.min)&&finite(a.max)&&a.min<=a.max&&(a.operation!=='more'||a.min>=-1),'affix definition');check((a.tags??[]).length<=32&&(a.tags??[]).every(id)&&new Set(a.tags??[]).size===(a.tags??[]).length,'affix tags');this.affixes.set(a.id,clone(a));}
  }
  base(baseId:string):Base {const b=this.bases.get(baseId);check(b,'unknown base');return clone(b);}
  private eligible(a:Affix,b:Base,ilvl:number):boolean{return a.kinds.includes(b.kind)&&a.minItemLevel<=ilvl;}
  /** Prototype drop pool: sorted eligible bases, all must support the requested count.
   * The existing minLevel also gates base drop availability in this rule version.
   * Reject incomplete content rather than silently changing rarity, count or pool. */
  dropBases(ilvl:number,rarity:Rarity,count:number):Base[]{
    const range=bounds[rarity];
    check(int(ilvl,1,1000)&&Object.hasOwn(bounds,rarity)&&range&&int(count,range[0],range[1]),'drop request');
    const bases=[...this.bases.values()].filter(b=>b.minLevel<=ilvl).sort((a,b)=>cmp(a.id,b.id));
    check(bases.length>0,'no eligible drop bases');
    const cap=rarity==='magic'?1:3;
    for(const b of bases){
      const pool=[...this.affixes.values()].filter(a=>this.eligible(a,b,ilvl));
      const pg=new Set(pool.filter(a=>a.side==='prefix').map(a=>a.group)),sg=new Set(pool.filter(a=>a.side==='suffix').map(a=>a.group));
      check(Math.min(cap*2,pg.size+cap,sg.size+cap,new Set([...pg,...sg]).size)>=count,'infeasible drop base '+b.id);
    }
    return clone(bases);
  }
  validateItem(item:Item):void {
    const b=this.base(item.baseId);
    if(item.rarity==='legendary'){
      const keys=['id','baseId','itemLevel','rarity','legendaryId','affixes','graph'];
      check(Object.keys(item).length===keys.length&&keys.every(k=>Object.hasOwn(item,k)),'legendary item fields');
      check(id(item.id)&&id(item.legendaryId)&&int(item.itemLevel,1,1000)&&Array.isArray(item.affixes)&&item.affixes.length===0,'legendary item');
      const d=enabledLegendaryDefinition(item.legendaryId);
      check(item.baseId===d.baseId&&b.kind===d.kind&&b.minLevel<=item.itemLevel&&item.itemLevel>=2*d.minFloor-1&&(item.itemLevel===19||item.itemLevel===39),'legendary base or level');
      check(d.id!=='splitfeather'||b.twoHanded===true,'legendary bow base');
      check(item.graph.itemId===item.id&&(!['ring','amulet'].includes(b.kind)||item.graph.sockets.length===0),'socket owner or jewelry sockets');
      return;
    }
    check(!Object.hasOwn(item,'legendaryId'),'ordinary item has legendary definition');
    const range=bounds[item.rarity];
    check(id(item.id)&&int(item.itemLevel,1,1000)&&Object.hasOwn(bounds,item.rarity)&&range&&item.affixes.length>=range[0]&&item.affixes.length<=range[1],'item rarity/level');
    check(item.graph.itemId===item.id&&(!['ring','amulet'].includes(b.kind)||item.graph.sockets.length===0),'socket owner or jewelry sockets');
    const groups=new Set<string>(),seen=new Set<string>();let pre=0,suf=0;
    for(const r of item.affixes){const a=this.affixes.get(r.affixId);check(a&&this.eligible(a,b,item.itemLevel)&&!seen.has(a.id)&&!groups.has(a.group)&&finite(r.value)&&r.value>=a.min&&r.value<=a.max,'invalid affix roll');seen.add(a.id);groups.add(a.group);if(a.side==='prefix')pre++;else suf++;}
    check(pre<=(item.rarity==='magic'?1:3)&&suf<=(item.rarity==='magic'?1:3),'prefix/suffix cap');
  }
  roll(baseId:string,ilvl:number,rarity:Rarity,count:number,seed:number):{affixes:Roll[];nextSeed:number}{
    const b=this.base(baseId),range=bounds[rarity];check(Object.hasOwn(bounds,rarity)&&range&&int(count,range[0],range[1])&&int(ilvl,1,1000),'roll request');
    const rng=new SeededRng(seed),pool=[...this.affixes.values()].filter(a=>this.eligible(a,b,ilvl)).sort((a,b)=>cmp(a.id,b.id));
    const groups=new Set<string>(),rolls:Roll[]=[];let pre=0,suf=0;const cap=rarity==='magic'?1:3;
    // Only pick candidates that leave enough distinct groups on the remaining sides.
    const feasible=(selected:Affix):boolean=>{
      const p=cap-pre-(selected.side==='prefix'?1:0),s=cap-suf-(selected.side==='suffix'?1:0);
      if(p<0||s<0)return false;
      const rest=pool.filter(a=>a.group!==selected.group&&!groups.has(a.group));
      const pg=new Set(rest.filter(a=>a.side==='prefix').map(a=>a.group)),sg=new Set(rest.filter(a=>a.side==='suffix').map(a=>a.group));
      return Math.min(p+s,pg.size+s,sg.size+p,new Set([...pg,...sg]).size)>=count-rolls.length-1;
    };
    while(rolls.length<count){const candidates=pool.filter(a=>!groups.has(a.group)&&feasible(a));check(candidates.length,'insufficient eligible affixes');let ticket=rng.next()*candidates.reduce((n,a)=>n+a.weight,0);let picked=candidates.at(-1)!;for(const a of candidates){ticket-=a.weight;if(ticket<0){picked=a;break;}}const value=picked.min+(picked.max-picked.min)*rng.next();rolls.push({affixId:picked.id,value});groups.add(picked.group);if(picked.side==='prefix')pre++;else suf++;}
    return {affixes:rolls.sort((a,b)=>cmp(a.affixId,b.affixId)),nextSeed:rng.snapshot()};
  }
  modifiers(item:Item):Modifier[]{this.validateItem(item);return [...item.affixes].sort((a,b)=>cmp(a.affixId,b.affixId)).map(r=>{const a=this.affixes.get(r.affixId)!;return {id:'item:'+item.id+':'+a.id,stat:a.stat,operation:a.operation,value:r.value,...(a.tags?{requiresTags:[...a.tags]}:{})};});}
}

/** Item instances own their sockets, even in the bag. No implicit gem removal or loss. */
export class EquipmentInventory {
  private readonly catalog:EquipmentCatalog; private readonly definitions:readonly GemDefinition[]; private readonly gems:readonly Gem[]; private readonly level:number; private readonly capacity:number;
  constructor(catalog:EquipmentCatalog,definitions:readonly GemDefinition[],gems:readonly Gem[],level:number,capacity:number){check(int(level,1,1000)&&int(capacity,0,10000),'inventory bounds');this.catalog=catalog;this.definitions=clone(definitions);this.gems=clone(gems);this.level=level;this.capacity=capacity;}
  validate(state:EquipmentState):EquipmentState {
    check(state.items.length<=10009&&state.bag.length<=this.capacity,'bag capacity');
    const items=new Map<string,Item>(),usedGems=new Set<string>();
    // Validate all gem definitions/instances even if nothing is equipped.
    compileGemLinks(this.definitions,this.gems,[],this.level);
    const storageDefinitions=this.definitions.map(d=>({...d,minLevel:1}));
    for(const item of state.items){this.catalog.validateItem(item);check(!items.has(item.id),'duplicate item');items.set(item.id,item);compileGemLinks(storageDefinitions,this.gems,[item.graph],1000);for(const s of item.graph.sockets)if(s.gemId!==undefined){check(!usedGems.has(s.gemId),'gem duplicated across inventory');usedGems.add(s.gemId);}}
    const used=new Set<string>();for(const itemId of state.bag){check(items.has(itemId)&&!used.has(itemId),'invalid bag reference');used.add(itemId);}
    for(const [slot,itemId] of Object.entries(state.equipped)){check(SLOTS.includes(slot as Slot)&&typeof itemId==='string'&&items.has(itemId)&&!used.has(itemId),'invalid equipped reference');const b=this.catalog.base(items.get(itemId)!.baseId);check(fits(b.kind,slot as Slot)&&this.level>=b.minLevel,'slot or level');used.add(itemId);}
    check(used.size===items.size,'unassigned item');
    if(state.equipped.weapon&&this.catalog.base(items.get(state.equipped.weapon)!.baseId).twoHanded)check(!state.equipped.offhand,'two-handed conflict');
    compileGemLinks(this.definitions,this.gems,Object.values(state.equipped).map(i=>items.get(i)!.graph),this.level);
    return clone(state);
  }
  equip(state:EquipmentState,itemId:string,slot:Slot):EquipmentState{
    const clean=this.validate(state);check(SLOTS.includes(slot)&&clean.bag.includes(itemId),'item not in bag or invalid slot');
    const item=clean.items.find(i=>i.id===itemId)!,b=this.catalog.base(item.baseId);check(fits(b.kind,slot)&&this.level>=b.minLevel,'slot or level');
    const equipped={...clean.equipped},bag=clean.bag.filter(i=>i!==itemId);
    if(equipped[slot])bag.push(equipped[slot]!);
    if(slot==='weapon'&&b.twoHanded&&equipped.offhand){bag.push(equipped.offhand);delete equipped.offhand;}
    equipped[slot]=itemId;return this.validate({...clean,bag,equipped});
  }
  unequip(state:EquipmentState,slot:Slot):EquipmentState{const clean=this.validate(state),equipped={...clean.equipped};check(SLOTS.includes(slot)&&equipped[slot],'empty or invalid slot');const bag=[...clean.bag,equipped[slot]!];delete equipped[slot];return this.validate({...clean,bag,equipped});}
  /** Explicit socket edit; a removed gem remains owned in the supplied gem inventory. */
  socket(state:EquipmentState,itemId:string,socketId:string,gemId?:string):EquipmentState{
    const clean=this.validate(state),item=clean.items.find(i=>i.id===itemId);check(item&&item.graph.sockets.some(s=>s.id===socketId),'unknown socket');
    const sockets=item.graph.sockets.map(s=>s.id===socketId?{id:s.id,color:s.color,...(gemId===undefined?{}:{gemId})}:s);
    return this.validate({...clean,items:clean.items.map(i=>i.id===itemId?{...i,graph:{...i.graph,sockets}}:i)});
  }
  compile(state:EquipmentState){
    const clean=this.validate(state),items=Object.values(clean.equipped).map(i=>clean.items.find(x=>x.id===i)!);
    const byId=new Map(items.map(i=>[i.id,i]));
    const skills=compileGemLinks(this.definitions,this.gems,items.map(i=>i.graph),this.level).map(g=>{
      const item=byId.get(g.itemId)!;
      if(item.rarity!=='legendary'||!g.tags.includes('attack')||!g.tags.includes('projectile')||g.summon)return g;
      const effect=enabledLegendaryDefinition(item.legendaryId!).effect;
      if(effect.kind!=='attack-volley')return g;
      // Replacement, not addition: preserves scatter's existing cost/damage and shared cast dedupe.
      if(g.projectiles===effect.projectiles&&g.required.includes('multi-projectile'))return g;
      // Match compileGemLinks' canonical per-skill order: projectile, multi-projectile, then other effects.
      const required:Behavior[]=g.required.includes('multi-projectile')?[...g.required]:[g.required[0]!,'multi-projectile',...g.required.slice(1)];
      return {...g,projectiles:effect.projectiles,required};
    });
    const poisonSpread=items.some(i=>i.rarity==='legendary'&&enabledLegendaryDefinition(i.legendaryId!).effect.kind==='poison-spread');
    const summonExpiryBurst=items.some(i=>i.rarity==='legendary'&&enabledLegendaryDefinition(i.legendaryId!).effect.kind==='summon-expiry-burst');
    const chainFinaleIds=skills.filter(g=>{
      const item=byId.get(g.itemId)!;
      return item.rarity==='legendary'&&enabledLegendaryDefinition(item.legendaryId!).effect.kind==='chain-finale'&&!g.summon&&g.tags.includes('projectile')&&g.damageType==='lightning'&&g.chains>0;
    }).map(g=>g.gemId).sort(cmp);
    return {modifiers:items.flatMap(i=>this.catalog.modifiers(i)).sort((a,b)=>cmp(a.id,b.id)),skills,...(poisonSpread?{poisonSpread:true as const}:{}),...(summonExpiryBurst?{summonExpiryBurst:true as const}:{}),...(chainFinaleIds.length?{chainFinaleIds}:{})};
  }
}

/** Original prototype bases and weighted affix templates; not final loot balance. */
export function starterEquipmentCatalog():EquipmentCatalog{
  const bases:Base[]=[{id:'wind-bow',kind:'weapon',minLevel:1,twoHanded:true},{id:'storm-wand',kind:'weapon',minLevel:1},{id:'guard-shield',kind:'offhand',minLevel:1},{id:'iron-helm',kind:'helmet',minLevel:1},{id:'woven-coat',kind:'chest',minLevel:1},{id:'grip-gloves',kind:'gloves',minLevel:1},{id:'trail-boots',kind:'boots',minLevel:1},{id:'ember-charm',kind:'amulet',minLevel:1},{id:'rune-ring',kind:'ring',minLevel:1}];
  const all=kinds,armor:readonly ItemKind[]=['offhand','helmet','chest','gloves','boots'];
  const make=(id:string,side:Affix['side'],group:string,kinds:readonly ItemKind[],stat:string,operation:Modifier['operation'],min:number,max:number,minItemLevel=1,weight=100,tags?:readonly string[]):Affix=>({id,side,group,kinds,stat,operation,min,max,minItemLevel,weight,...(tags?{tags}:{})});
  return new EquipmentCatalog(bases,[
    make('power-1','prefix','power',all,'damage','increased',.08,.14),
    make('power-2','prefix','power',all,'damage','increased',.18,.28,10,40),
    make('vigor','prefix','vigor',all,'maxLife','flat',12,25),
    make('focus','prefix','focus',all,'maxMana','flat',8,20),
    make('keen','suffix','keen',all,'critChance','flat',.01,.025),
    make('fury','suffix','fury',all,'critMultiplier','flat',.08,.18),
    make('renew','suffix','renew',all,'manaRegen','flat',.5,1.5),
    make('guard','prefix','guard',armor,'armor','flat',15,35),
    make('barrier','prefix','barrier',armor,'maxShield','flat',10,25),
    make('swift','suffix','swift',['weapon','gloves'],'attackSpeed','increased',.06,.12),
    make('trail','suffix','trail',['boots'],'moveSpeed','increased',.06,.12),
    make('voltage','prefix','voltage',['weapon','amulet'],'damage','increased',.1,.2,1,80,['lightning'])
  ]);
}
