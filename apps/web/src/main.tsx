import { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import type { TowerView } from './core/adapter.ts';
import { CORE_BASELINE } from './core/adapter.ts';
import { mountGame, Session } from './runtime/scene.ts';
import './style.css';

function App(){
  const host=useRef<HTMLDivElement>(null);
  const session=useRef<Session|null>(null);
  const [state,setState]=useState<TowerView|null>(null);
  const [ready,setReady]=useState(false),[error,setError]=useState('');
  const [paused,setPaused]=useState(true);
  useEffect(()=>{
    const s=new Session(v=>{setState(v);setPaused(s.paused);},setError);session.current=s;setState(s.adapter.snapshot());
    const suspend=()=>{if(document.hidden){s.pause();setPaused(true);}};
    document.addEventListener('visibilitychange',suspend);
    let game: ReturnType<typeof mountGame>|undefined;
    try{if(host.current)game=mountGame(host.current,s,()=>setReady(true));}
    catch(e){s.fail(e);}
    return()=>{document.removeEventListener('visibilitychange',suspend);s.pause();game?.destroy(true);session.current=null;};
  },[]);
  const phase=state?.phase??'preparation',a=state?.arena;
  return <main>
    <header><p className="eyebrow">PLAY LAB / 01 · CORE {CORE_BASELINE.slice(0,8)}</p><h1>無盡之塔 <span>THE ENDLESS SPIRE</span></h1><p>瀏覽器執行環境測試 · 只使用真實核心 · 本次工作階段不保存</p></header>
    <section className="hud" aria-label="核心狀態"><div>樓層 <strong data-testid="floor">{state?.floor??1}F</strong></div><div>階段 <strong data-testid="phase">{phase}</strong></div><div>核心 Tick <strong data-testid="tick">{a?.tick??0}</strong></div><div>生命 <strong>{a?Math.ceil(a.life):'—'}</strong></div><div>在場怪物 <strong>{a?.waveProgress?.alive??0}</strong></div></section>
    <div ref={host} className="viewport" data-testid="viewport" data-ready={ready?'true':'false'} aria-label="遊戲畫面"/>
    <section className="controls"><button disabled={!ready||phase!=='preparation'||!!error} onClick={()=>{session.current?.start();setPaused(session.current?.paused??true);}}>開始 1F 測試</button><button disabled={!ready||phase!=='fighting'||!!error} onClick={()=>{const s=session.current;if(!s)return;s.pause();setPaused(true);}}>暫停</button><button disabled={!ready||phase!=='fighting'||!paused||!!error} onClick={()=>{const s=session.current;if(!s)return;s.resume();setPaused(s.paused);}}>繼續</button></section>
    {error&&<p role="alert">執行錯誤：{error}</p>}
    <p className="hint">目前僅驗證核心 Tick、場景與暫停。角色移動、攻擊、高塔完整操作將於後續工作包接入。</p>
  </main>;
}
const root=document.getElementById('root');if(!root)throw new Error('Missing React root');createRoot(root).render(<App/>);
