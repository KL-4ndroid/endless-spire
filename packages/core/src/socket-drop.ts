import { SeededRng } from './index.ts';
import { safeInt } from './checkpoint.ts';
import type { ItemKind } from './equipment.ts';
import { compileGemLinks, type Color, type Socket, type SocketGraph } from './gems.ts';

export const SOCKET_DROP_VERSION='socket-drop-v1';
const kinds:readonly ItemKind[]=['weapon','offhand','helmet','chest','gloves','boots','amulet','ring'];
const countWeights=[10,40,30,15,5] as const;
const colorWeights:readonly (readonly [Color,number])[]=[['red',28],['green',28],['blue',28],['purple',14],['white',2]];
function check(ok:unknown,msg:string):asserts ok{if(!ok)throw new RangeError('Socket drop: '+msg);}
function stream(seed:number,domain:number){return new SeededRng(new SeededRng((seed^domain)>>>0).nextUint32());}
/** Generation-only limits; legacy, starter and later crafted graphs retain the existing validator. */
export function dropSocketCap(kind:ItemKind,ilvl:number):number{
  check(kinds.includes(kind)&&safeInt(ilvl,1,1000),'kind or item level');
  if(kind==='ring'||kind==='amulet')return 0;
  const tier=ilvl>=19?4:ilvl>=9?3:2;
  const slotCap=kind==='weapon'||kind==='chest'?4:kind==='helmet'||kind==='offhand'?3:2;
  return Math.min(tier,slotCap);
}
/** Truncate and normalize the count weights, never roll an illegal count then clamp. */
export function dropSocketCount(kind:ItemKind,ilvl:number,seed:number):number{
  const cap=dropSocketCap(kind,ilvl);check(safeInt(seed,0,0xffffffff),'seed');
  const weights=countWeights.slice(0,cap+1);
  let ticket=stream(seed,0x13198a2e).next()*weights.reduce((a,b)=>a+b,0);
  for(let i=0;i<weights.length;i++){ticket-=weights[i]!;if(ticket<0)return i;}
  return cap;
}
/** Detached empty graph. Independent count/color/link substreams and local socket IDs.
 * Adjacent links form disjoint contiguous components; no duplicate edges or cycles.
 * Generation is not a craft, gem grant or ownership operation. */
export function generateDropSocketGraph(itemId:string,kind:ItemKind,ilvl:number,seed:number):SocketGraph{
  check(typeof itemId==='string'&&/^[A-Za-z0-9_-]{1,80}$/.test(itemId),'item ID');
  const count=dropSocketCount(kind,ilvl,seed);
  const colorRng=stream(seed,0x03707344),linkRng=stream(seed,0xa4093822);
  const sockets:Socket[]=[],links:[string,string][]=[];
  for(let i=0;i<count;i++){
    let ticket=colorRng.next()*100,color:Color='white';
    for(const [c,w] of colorWeights){ticket-=w;if(ticket<0){color=c;break;}}
    sockets.push({id:'s'+i,color});
    if(i>0&&linkRng.chance(.55))links.push(['s'+(i-1),'s'+i]);
  }
  const graph:SocketGraph={itemId,sockets,links};
  compileGemLinks([],[],[graph],1);
  return graph;
}
