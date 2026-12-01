import type { Modifier } from './index.ts';

export type TalentTier = 'origin' | 'minor' | 'notable' | 'core' | 'keystone';
export type TalentNode = Readonly<{ id:string; name:string; tier:TalentTier; x:number; y:number; neighbors:readonly string[]; minLevel?:number; requires?:readonly string[]; modifiers?:readonly Modifier[] }>;
export type TalentDefinition = Readonly<{ version:string; origin:string; nodes:readonly TalentNode[] }>;
/** Authoritative level and earned points come from the profile, never a talent save. */
export type TalentBudget = Readonly<{ level:number; earned:number }>;
export type TalentState = Readonly<{ schemaVersion:1; treeVersion:string; allocated:readonly string[] }>;
export type TalentChange = Readonly<{ allocate?:readonly string[]; refund?:readonly string[] }>;
const MAX_NODES=4096;
const cmp=(a:string,b:string)=>a<b?-1:a>b?1:0;
function requireValid(value:unknown,message:string):asserts value { if(!value) throw new RangeError('Talent: '+message); }
function validId(value:unknown):value is string {return typeof value==='string'&&/^[a-zA-Z0-9_-]{1,80}$/.test(value);}
function validInt(value:number,min:number,max:number):boolean {return Number.isSafeInteger(value)&&value>=min&&value<=max;}
function list(values:readonly string[],max=MAX_NODES):void {
  requireValid(Array.isArray(values)&&values.length<=max&&values.every(validId)&&new Set(values).size===values.length,'invalid ID list');
}
function copyModifier(m:Modifier):Modifier {return {...m,...(m.requiresTags?{requiresTags:[...m.requiresTags]}:{})};}
function copyNode(n:TalentNode):TalentNode {return {...n,neighbors:[...n.neighbors],requires:[...(n.requires??[])],modifiers:(n.modifiers??[]).map(copyModifier)};}

/** Immutable definition; all allocation changes are validated atomically. No storage or UI dependency. */
export class TalentTree {
  private readonly nodes=new Map<string,TalentNode>();
  private readonly origin:string;
  private readonly version:string;
  constructor(def:TalentDefinition){
    requireValid(validId(def.version)&&validId(def.origin)&&Array.isArray(def.nodes)&&def.nodes.length>0&&def.nodes.length<=MAX_NODES,'definition');
    this.origin=def.origin;this.version=def.version;
    for(const raw of def.nodes){
      requireValid(validId(raw.id)&&!this.nodes.has(raw.id)&&typeof raw.name==='string'&&raw.name.length>0&&raw.name.length<=128,'node ID/name');
      requireValid(['origin','minor','notable','core','keystone'].includes(raw.tier)&&Number.isFinite(raw.x)&&Number.isFinite(raw.y)&&Math.abs(raw.x)<=10000&&Math.abs(raw.y)<=10000,'tier/coordinates');
      requireValid((raw.id===def.origin)===(raw.tier==='origin'),'origin tier');
      list(raw.neighbors);list(raw.requires??[]);
      requireValid(!raw.neighbors.includes(raw.id)&&!(raw.requires??[]).includes(raw.id),'self reference');
      requireValid(validInt(raw.minLevel??1,1,1000),'level');
      const mods=raw.modifiers??[];requireValid(Array.isArray(mods)&&mods.length<=32,'modifiers');
      const ids=new Set<string>();
      for(const m of mods){
        requireValid(validId(m.id)&&!ids.has(m.id)&&validId(m.stat)&&['flat','increased','more'].includes(m.operation)&&Number.isFinite(m.value)&&Math.abs(m.value)<=1e9&&(m.operation!=='more'||m.value>=-1),'modifier');
        list(m.requiresTags??[],64);ids.add(m.id);
      }
      if(raw.id===def.origin)requireValid(!mods.length&&!(raw.requires??[]).length&&(raw.minLevel??1)===1,'origin must be free and inert');
      this.nodes.set(raw.id,copyNode(raw));
    }
    requireValid(this.nodes.has(this.origin),'missing origin');
    for(const n of this.nodes.values()){
      for(const id of n.neighbors)requireValid(this.nodes.get(id)?.neighbors.includes(n.id),'asymmetric or missing edge');
      for(const id of n.requires??[])requireValid(this.nodes.has(id),'unknown prerequisite');
    }
    // A monotonic closure proves every node can be reached AND its prerequisites satisfied.
    const reached=this.reachable(new Set(this.nodes.keys()),1000);
    requireValid(reached.size===this.nodes.size,'unreachable node or prerequisite cycle');
  }
  private reachable(selected:ReadonlySet<string>,level:number):Set<string>{
    const reached=new Set([this.origin]);
    let progress=true;
    while(progress){
      progress=false;
      for(const id of selected){
        if(reached.has(id))continue;
        const n=this.nodes.get(id);
        if(n&&(n.minLevel??1)<=level&&n.neighbors.some(x=>reached.has(x))&&(n.requires??[]).every(x=>reached.has(x))){reached.add(id);progress=true;}
      }
    }
    return reached;
  }
  definition():TalentDefinition {return {version:this.version,origin:this.origin,nodes:[...this.nodes.values()].sort((a,b)=>cmp(a.id,b.id)).map(copyNode)};}
  empty():TalentState {return {schemaVersion:1,treeVersion:this.version,allocated:[]};}
  validate(state:TalentState,budget:TalentBudget):TalentState {
    requireValid(state!==null&&typeof state==='object'&&state.schemaVersion===1&&state.treeVersion===this.version,'save version');
    requireValid(validInt(budget.level,1,1000)&&validInt(budget.earned,0,10000),'budget');
    list(state.allocated);
    requireValid(state.allocated.length<=budget.earned,'insufficient points');
    const selected=new Set(state.allocated);
    requireValid(!selected.has(this.origin)&&[...selected].every(id=>this.nodes.has(id)),'unknown or origin allocation');
    requireValid(this.reachable(selected,budget.level).size===selected.size+1,'disconnected or unmet prerequisite');
    return {schemaVersion:1,treeVersion:this.version,allocated:[...selected].sort(cmp)};
  }
  points(state:TalentState,budget:TalentBudget){const clean=this.validate(state,budget);return {earned:budget.earned,spent:clean.allocated.length,available:budget.earned-clean.allocated.length};}
  change(state:TalentState,budget:TalentBudget,change:TalentChange):TalentState {
    const selected=new Set(this.validate(state,budget).allocated);
    const add=change.allocate??[],remove=change.refund??[];list(add);list(remove);
    for(const id of remove){requireValid(selected.has(id)&&!add.includes(id),'invalid refund');selected.delete(id);}
    for(const id of add){requireValid(!selected.has(id),'already allocated');selected.add(id);}
    return this.validate({schemaVersion:1,treeVersion:this.version,allocated:[...selected]},budget);
  }
  reset(state:TalentState,budget:TalentBudget):TalentState {this.validate(state,budget);return this.empty();}
  modifiers(state:TalentState,budget:TalentBudget):Modifier[]{
    return this.validate(state,budget).allocated.flatMap(id=>(this.nodes.get(id)!.modifiers??[]).map(m=>({...copyModifier(m),id:'talent:'+id+':'+m.id})));
  }
  serialize(state:TalentState,budget:TalentBudget):string {return JSON.stringify(this.validate(state,budget));}
  restore(text:string,budget:TalentBudget):TalentState {
    requireValid(typeof text==='string'&&text.length<=500000,'save size');
    const raw:unknown=JSON.parse(text);
    requireValid(raw!==null&&typeof raw==='object'&&!Array.isArray(raw),'save shape');
    const state=raw as TalentState;
    requireValid(Object.keys(raw).sort().join(',')==='allocated,schemaVersion,treeVersion','save fields');
    return this.validate(state,budget);
  }
}
