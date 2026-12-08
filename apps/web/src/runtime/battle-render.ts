import * as Phaser from 'phaser';
import { BattleProjection, screenPoint, VIEW_WIDTH as W, VIEW_HEIGHT as H, WORLD_SCALE as S } from './battle-view.ts';
import type { TowerView } from '../core/adapter.ts';
type Frame=ReturnType<BattleProjection['frame']>;
const mod=(v:number,n:number)=>((v%n)+n)%n;
export function drawBattle(g: Phaser.GameObjects.Graphics, f: Frame, state: TowerView) {
  g.clear();g.fillStyle(0x101820,1);g.fillRect(0,0,W,H);
  const grid=40*S, ox=mod(W/2-f.camera.x*S,grid), oy=mod(H/2-f.camera.y*S,grid);
  // World-anchored decorative stone tiles; no collision geometry.
  for(let x=ox-grid,i=0;x<W;x+=grid,i++)for(let y=oy-grid,j=0;y<H;y+=grid,j++){
    const wx=Math.floor((x-W/2)/grid+f.camera.x/40+0.01),wy=Math.floor((y-H/2)/grid+f.camera.y/40+0.01);
    g.fillStyle((wx+wy)%2===0?0x17222a:0x141e26,1);g.fillRect(x+1,y+1,grid-2,grid-2);
  }
  const p=(v:{x:number;y:number})=>screenPoint(v,f.camera);
  const circle=(x:number,y:number,r:number,c:number,a=1)=>{g.fillStyle(c,a);g.fillCircle(x,y,r);};
  const ring=(x:number,y:number,r:number,c:number,a=1,w=2)=>{g.lineStyle(w,c,a);g.strokeCircle(x,y,r);};
  const line=(x:number,y:number,x2:number,y2:number,c:number,a=1,w=2)=>{g.lineStyle(w,c,a);g.beginPath();g.moveTo(x,y);g.lineTo(x2,y2);g.strokePath();};
  const origin=p({x:0,y:0});ring(origin.x,origin.y,65*S,0x52616a,.2,1);ring(origin.x,origin.y,72*S,0x52616a,.14,1);
  if(f.spawn)for(const at of f.spawn.positions){const q=p(at);circle(q.x,q.y,10,0xd5a05e,.16);ring(q.x,q.y,10,0xf5bf75,.9);line(q.x-5,q.y,q.x+5,q.y,0xf5bf75);line(q.x,q.y-5,q.x,q.y+5,0xf5bf75);}
  for(const t of f.warnings){const a=p(t.from),b=p(t.to),r=t.radius*S;
    if(t.kind==='dash'){line(a.x,a.y,b.x,b.y,0xe1514f,.24,r*2);circle(a.x,a.y,r,0xe1514f,.24);circle(b.x,b.y,r,0xe1514f,.24);line(a.x,a.y,b.x,b.y,0xff9077,.95,2);ring(b.x,b.y,r,0xff9077,.9);}
    else {circle(b.x,b.y,r,0xe1514f,.24);ring(b.x,b.y,r,0xff9077,.95);}
  }
  for(const v of f.enemies){const e=v.enemy,q=p(e),r=Math.max(6,e.radius*S);
    if(q.x < -40||q.x>W+40||q.y < -40||q.y>H+40)continue;
    const c=v.rank==='boss'?0xd4a36c:v.rank==='elite'?0xc69cf4:0xd27779;
    circle(q.x+1,q.y+3,r+2,0x05080d,.65);
    if(v.windup)ring(q.x,q.y,r+5,0xff8764,.95,2);
    if(v.rank!=='normal')ring(q.x,q.y,r+3,c,.8);
    circle(q.x,q.y,r,0x482d3c);circle(q.x,q.y,r-2,c);
    circle(q.x-r*.23,q.y-r*.22,Math.max(1,r*.24),0xffe1c7,.8);
    const bw=Math.max(16,r*2.8),by=q.y-r-8;
    if(v.lifeFraction!==null){g.fillStyle(0x080d12,1);g.fillRect(q.x-bw/2,by,bw,3);g.fillStyle(0xe07a79,1);g.fillRect(q.x-bw/2,by,bw*v.lifeFraction,3);}
    if(v.shieldFraction!==null&&v.shieldFraction>0){g.fillStyle(0x77c7ed,1);g.fillRect(q.x-bw/2,by-3,bw*v.shieldFraction,2);}
  }
  for(const m of f.minions){const q=p(m);circle(q.x,q.y,9,0xb49aef,.15);ring(q.x,q.y,6,0xb49aef,.85);circle(q.x,q.y,3,0xe2d7ff);}
  for(const shot of f.shots){const q=p(shot);line(q.x-shot.dx*17,q.y-shot.dy*17,q.x,q.y,0x4c91a9,.38,3);line(q.x-shot.dx*9,q.y-shot.dy*9,q.x,q.y,0x8bcde7,.85,2);circle(q.x,q.y,3,0xe1faff);}
  if(f.player){const q=p(f.player);circle(q.x,q.y+4,13,0x05090d,.7);ring(q.x,q.y,12,0x75d9d0,.85);circle(q.x,q.y,8,f.playerAlive?0x75d9d0:0x637078);circle(q.x-1,q.y-2,4,0xe5f4e9,.85);}
  // Border is viewport ornament, never a wall.
  g.lineStyle(1,0x60717a,.4);g.strokeRect(9,9,W-18,H-18);
  if(state.phase==='defeated'){g.fillStyle(0x30131b,.22);g.fillRect(0,0,W,H);}
}
