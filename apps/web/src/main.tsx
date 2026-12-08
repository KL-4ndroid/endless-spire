import { useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import type { TowerView } from './core/adapter.ts';
import { CORE_BASELINE, TICK_HZ } from './core/adapter.ts';
import { mountGame, Session } from './runtime/scene.ts';
import { bindDesktop } from './runtime/desktop-bindings.ts';
import { bindTouch } from './runtime/touch-bindings.ts';
import { fraction } from './runtime/battle-view.ts';
import { floorInfo,towerActions,towerSummary,TOWER_FLOORS } from './runtime/tower-flow.ts';
import { BuildPanel } from './build-panel.tsx';
import { PerfPanel } from './perf-panel.tsx';
import { defaultChoice,gemName } from './runtime/practice-build.ts';
import './style.css';

function Resource({label,value,max}:{label:string;value:number;max:number}){
  return <div className={'resource '+(label==='生命'?'life':label==='魔力'?'mana':'shield')}><span>{label} <strong>{Math.ceil(value)} / {Math.ceil(max)}</strong></span><progress aria-label={label} value={fraction(value,max)} max={1}/></div>;
}
function App(){
  const host=useRef<HTMLDivElement>(null);
  const stick=useRef<HTMLDivElement>(null),cast=useRef<HTMLButtonElement>(null);
  const session=useRef<Session|null>(null);
  const [state,setState]=useState<TowerView|null>(null);
  const [ready,setReady]=useState(false),[error,setError]=useState('');
  const [paused,setPaused]=useState(true);
  const [reduced,setReduced]=useState(()=>window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  useEffect(()=>{
    const s=new Session(v=>{setState(v);setPaused(s.paused);},setError);session.current=s;s.reducedEffects=reduced;setState(s.snapshot);
    const suspend=()=>{if(document.hidden)s.suspend();};
    const pageHide=()=>s.suspend();
    document.addEventListener('visibilitychange',suspend);
    window.addEventListener('pagehide',pageHide);
    let game: ReturnType<typeof mountGame>|undefined,unbind:(()=>void)|undefined,unbindTouch:(()=>void)|undefined;
    try{if(host.current){game=mountGame(host.current,s,()=>setReady(true),stick.current,cast.current);unbind=bindDesktop(host.current,s.input,()=>!s.paused&&!s.failed&&s.snapshot.phase==='fighting',()=>s.suspend(),()=>s.selectInput('desktop'));if(stick.current&&cast.current)unbindTouch=bindTouch(host.current,stick.current,cast.current,s.touch,()=>!s.paused&&!s.failed&&s.snapshot.phase==='fighting',()=>s.selectInput('touch'),()=>s.snapshot,()=>s.suspend());}}
    catch(e){s.fail(e);}
    return()=>{document.removeEventListener('visibilitychange',suspend);window.removeEventListener('pagehide',pageHide);unbind?.();unbindTouch?.();s.pause();game?.destroy(true);session.current=null;};
  },[]);
  const phase=state?.phase??'preparation',a=state?.arena;
  const build=session.current?.build,skill=build?.skills[0];
  const floor=state?.floor??1,runSeed=state?.runSeed??42,replay=state?.replay??false,replaySerial=state?.replaySerial??0;
  const info=useMemo(()=>floorInfo({floor,runSeed,replay,replaySerial}),[floor,runSeed,replay,replaySerial]);
  const allowed=state?towerActions(state):{start:false,advance:false,restart:false};
  const summary=state?towerSummary(state):null;
  const floorKind=info.kind==='boss'?'Boss 挑戰':info.kind==='elite'?'精英挑戰':'普通樓層';
  const remaining=skill&&a?Math.max(0,(a.ready['skill:'+skill.id]??a.tick)-a.tick):0;
  const focus=()=>{const view=host.current;if(!view)return;if(!window.matchMedia('(any-pointer:coarse)').matches)view.scrollIntoView({block:'center',inline:'nearest',behavior:'auto'});view.focus({preventScroll:true});};
  return <main data-phase={phase} data-paused={paused?'true':'false'}>
    <header><p className="eyebrow">PLAY LAB / 06 · CORE {CORE_BASELINE.slice(0,8)}</p><h1>無盡之塔 <span>THE ENDLESS SPIRE</span></h1><p>20 層高塔挑戰 · 真實核心 · 本次工作階段不保存</p></header>
    <div className="combat-layout" data-testid="combat-layout">
    <div className="tower-record"><span className="mobile-floor">{floor}F</span><span className="run-record">第 <strong data-testid="run">{state?.runNumber??1}</strong> 次挑戰</span><span data-testid="floor-kind">{floorKind}</span><span className="highest-record">最高通關 <strong data-testid="highest">{state?.highestCleared??0}F</strong> / {TOWER_FLOORS}F</span></div>
    <section className="hud" aria-label="核心狀態"><div>樓層 <strong data-testid="floor">{state?.floor??1}F</strong></div><div>階段 <strong data-testid="phase">{phase}</strong></div><div>核心 Tick <strong data-testid="tick">{a?.tick??0}</strong></div><div>在場怪物 <strong data-testid="alive">{a?.waveProgress?.alive??0}</strong></div><div>已擊敗 <strong data-testid="kills">{state?.ownedKills??0}</strong></div><div>波次 <strong>{a?String(a.waveProgress?.nextWave??0)+' / '+String(a.waveProgress?.totalWaves??0):'—'}</strong></div></section>
    <div className="floor-progress"><span>樓層擊敗進度 <strong data-testid="floor-progress">{summary?.defeated??0} / {summary?.total??info.total}</strong></span><progress aria-label="樓層擊敗進度" value={summary?.defeated??0} max={summary?.total??info.total}/></div>
    <div className="resources">{a&&build?<><Resource label="生命" value={a.life} max={build.stats.maxLife}/><Resource label="魔力" value={a.mana} max={build.stats.maxMana}/>{build.stats.maxShield>0&&<Resource label="護盾" value={a.shield} max={build.stats.maxShield}/>}</>:<p>開始測試以顯示核心資源。</p>}</div>
    <div className="battle-stage" data-testid="battle-stage">
    <div ref={host} tabIndex={0} className="viewport" data-testid="viewport" data-ready={ready?'true':'false'} aria-label="遊戲畫面" aria-describedby="game-help"/>
    <section className="touch-controls" aria-label="手機觸控操作"><div ref={stick} className="touch-stick" data-testid="touch-stick" aria-label="虛擬搖桿" aria-disabled={!ready||paused||phase!=='fighting'||!!error}><span className="touch-knob">移動</span></div><p>拖曳技能鍵瞄準<br/>點擊或按住施法</p><button ref={cast} className="touch-cast" data-testid="touch-cast" disabled={!ready||paused||phase!=='fighting'||!!error} type="button"><strong>施法</strong><small>{skill?gemName(skill.definitionId):"技能"} · {remaining>0?(remaining/TICK_HZ).toFixed(1)+"s":"就緒"}</small></button></section>
    </div>
    <div className="legend" aria-label="戰鬥圖例"><span className="player-key">玩家</span><span className="enemy-key">普通怪物</span><span className="elite-key">精英</span><span className="boss-key">Boss</span><span className="spawn-key">生成預警</span><span className="danger-key">攻擊預警</span></div>
    <section className="skillbar" aria-label="技能欄"><div className="skill-icon">➶</div><div><strong>{skill?gemName(skill.definitionId):'尚未開始'}</strong><small><span className="desktop-help">滑鼠左鍵 / Space</span><span className="mobile-help">點擊／按住施法</span>{skill?' · 魔力 '+skill.manaCost:''}</small></div><span data-testid="cooldown">{remaining>0?(remaining/TICK_HZ).toFixed(1)+'s':'就緒'}</span></section>
    {summary&&phase!=='fighting'&&<section className={'tower-panel '+phase} aria-label="高塔階段" data-testid="tower-panel"><h2>{phase==='preparation'?floor+'F · 準備進入':phase==='floor-cleared'?floor+'F 通關':phase==='completed'?'20F 高塔挑戰完成':'本次挑戰結束'}</h2><p>{phase==='preparation'?floorKind+' · 預計 '+info.total+' 隻怪物': '本層擊敗 '+summary.defeated+' / '+(summary.total??info.total)+' · 玩家擊殺 '+summary.ownedKills}</p>{phase==='defeated'&&<p>死亡樓層：{floor}F。重新挑戰從 1F 開始，保留本次工作階段最高通關紀錄。沒有永久養成存檔。</p>}{phase==='completed'&&<p>所有樓層已由核心判定完成。可重新從 1F 挑戰。</p>}{allowed.advance&&<button disabled={!ready||!!error} onClick={()=>{session.current?.changeFloor('advance');}}>前往下一層</button>}{allowed.restart&&<button disabled={!ready||!!error} onClick={()=>{session.current?.changeFloor('restart');}}>從 1F 重新挑戰</button>}</section>}
    <section className="controls"><button className="start-control" disabled={!ready||!allowed.start||!!error} onClick={()=>{session.current?.start();setPaused(session.current?.paused??true);focus();}}>{floor===1?'開始 1F 測試':'開始 '+floor+'F 挑戰'}</button><button disabled={!ready||phase!=='fighting'||!!error} className="pause-control" onClick={()=>{session.current?.suspend();setPaused(true);}}>暫停</button><button disabled={!ready||phase!=='fighting'||!paused||!!error} className="resume-control" onClick={()=>{const s=session.current;if(!s)return;s.resume(!document.hidden);setPaused(s.paused);focus();}}>繼續</button><label className="fx-toggle"><input type="checkbox" checked={reduced} onChange={e=>{setReduced(e.target.checked);if(session.current)session.current.reducedEffects=e.target.checked;}}/>減少特效</label><span className="pause-state" data-testid="paused">{paused?'已暫停':'執行中'}</span></section>
    </div>
    <BuildPanel applied={session.current?.choice??defaultChoice()} editable={ready&&phase==='preparation'&&!error} onApply={choice=>session.current?session.current.applyChoice(choice):'遊戲尚未初始化'}/>
    <PerfPanel perf={session.current?.perf} editable={paused||phase!=='fighting'}/>
    {error&&<p role="alert">執行錯誤：{error}</p>}
    <p className="hint" id="game-help">WASD / 方向鍵移動 · 滑鼠瞄準 · 點擊或按住左鍵施放 · Space 持續施放（需滑鼠瞄準） · Esc 暫停。點選畫面取得鍵盤焦點。本版最高樓層只保留於本次工作階段；手機可使用左側搖桿與右側技能鍵；永久養成尚未接入。</p>
  </main>;
}
const root=document.getElementById('root');if(!root)throw new Error('Missing React root');createRoot(root).render(<App/>);
