import { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import type { TowerView } from './core/adapter.ts';
import { CORE_BASELINE, TICK_HZ } from './core/adapter.ts';
import { mountGame, Session } from './runtime/scene.ts';
import { bindDesktop } from './runtime/desktop-bindings.ts';
import { fraction } from './runtime/battle-view.ts';
import './style.css';

function Resource({label,value,max}:{label:string;value:number;max:number}){
  return <div className={'resource '+(label==='生命'?'life':label==='魔力'?'mana':'shield')}><span>{label} <strong>{Math.ceil(value)} / {Math.ceil(max)}</strong></span><progress aria-label={label} value={fraction(value,max)} max={1}/></div>;
}
function App(){
  const host=useRef<HTMLDivElement>(null);
  const session=useRef<Session|null>(null);
  const [state,setState]=useState<TowerView|null>(null);
  const [ready,setReady]=useState(false),[error,setError]=useState('');
  const [paused,setPaused]=useState(true);
  const [reduced,setReduced]=useState(()=>window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  useEffect(()=>{
    const s=new Session(v=>{setState(v);setPaused(s.paused);},setError);session.current=s;s.reducedEffects=reduced;setState(s.snapshot);
    const suspend=()=>{if(document.hidden)s.suspend();};
    document.addEventListener('visibilitychange',suspend);
    let game: ReturnType<typeof mountGame>|undefined,unbind:(()=>void)|undefined;
    try{if(host.current){game=mountGame(host.current,s,()=>setReady(true));unbind=bindDesktop(host.current,s.input,()=>!s.paused&&!s.failed&&s.snapshot.phase==='fighting',()=>s.suspend());}}
    catch(e){s.fail(e);}
    return()=>{document.removeEventListener('visibilitychange',suspend);unbind?.();s.pause();game?.destroy(true);session.current=null;};
  },[]);
  const phase=state?.phase??'preparation',a=state?.arena;
  const build=session.current?.build,skill=build?.skills[0];
  const remaining=skill&&a?Math.max(0,(a.ready['skill:'+skill.id]??a.tick)-a.tick):0;
  const focus=()=>host.current?.focus({preventScroll:true});
  return <main>
    <header><p className="eyebrow">PLAY LAB / 04 · CORE {CORE_BASELINE.slice(0,8)}</p><h1>無盡之塔 <span>THE ENDLESS SPIRE</span></h1><p>桌機戰鬥測試 · 真實核心 · 本次工作階段不保存</p></header>
    <section className="hud" aria-label="核心狀態"><div>樓層 <strong data-testid="floor">{state?.floor??1}F</strong></div><div>階段 <strong data-testid="phase">{phase}</strong></div><div>核心 Tick <strong data-testid="tick">{a?.tick??0}</strong></div><div>在場怪物 <strong data-testid="alive">{a?.waveProgress?.alive??0}</strong></div><div>已擊敗 <strong data-testid="kills">{state?.ownedKills??0}</strong></div><div>波次 <strong>{a?String(a.waveProgress?.nextWave??0)+' / '+String(a.waveProgress?.totalWaves??0):'—'}</strong></div></section>
    <div className="resources">{a&&build?<><Resource label="生命" value={a.life} max={build.stats.maxLife}/><Resource label="魔力" value={a.mana} max={build.stats.maxMana}/>{build.stats.maxShield>0&&<Resource label="護盾" value={a.shield} max={build.stats.maxShield}/>}</>:<p>開始測試以顯示核心資源。</p>}</div>
    <div ref={host} tabIndex={0} className="viewport" data-testid="viewport" data-ready={ready?'true':'false'} aria-label="遊戲畫面" aria-describedby="game-help"/>
    <div className="legend" aria-label="戰鬥圖例"><span className="player-key">玩家</span><span className="enemy-key">普通怪物</span><span className="elite-key">精英</span><span className="boss-key">Boss</span><span className="spawn-key">生成預警</span><span className="danger-key">攻擊預警</span></div>
    <section className="skillbar" aria-label="技能欄"><div className="skill-icon">➶</div><div><strong>{skill?.definitionId==='piercing-shot'?'穿刺射擊':skill?.definitionId??'尚未開始'}</strong><small>滑鼠左鍵 / Space{skill?' · 魔力 '+skill.manaCost:''}</small></div><span data-testid="cooldown">{remaining>0?(remaining/TICK_HZ).toFixed(1)+'s':'就緒'}</span></section>
    <section className="controls"><button disabled={!ready||phase!=='preparation'||!!error} onClick={()=>{session.current?.start();setPaused(session.current?.paused??true);focus();}}>開始 1F 測試</button><button disabled={!ready||phase!=='fighting'||!!error} onClick={()=>{session.current?.suspend();setPaused(true);}}>暫停</button><button disabled={!ready||phase!=='fighting'||!paused||!!error} onClick={()=>{const s=session.current;if(!s)return;s.resume();setPaused(s.paused);focus();}}>繼續</button><label className="fx-toggle"><input type="checkbox" checked={reduced} onChange={e=>{setReduced(e.target.checked);if(session.current)session.current.reducedEffects=e.target.checked;}}/>減少特效</label><span className="pause-state" data-testid="paused">{paused?'已暫停':'執行中'}</span></section>
    {error&&<p role="alert">執行錯誤：{error}</p>}
    <p className="hint" id="game-help">WASD / 方向鍵移動 · 滑鼠瞄準 · 點擊或按住左鍵施放 · Space 持續施放（需滑鼠瞄準） · Esc 暫停。點選畫面取得鍵盤焦點。手機操作與高塔完整流程尚未接入。</p>
  </main>;
}
const root=document.getElementById('root');if(!root)throw new Error('Missing React root');createRoot(root).render(<App/>);
