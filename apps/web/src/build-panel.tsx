import {useMemo,useState} from 'react';
import {type BuildChoice,defaultChoice,practiceChoice,compileChoice,gemOptions,talentOptions,gemName,changeTalent} from './runtime/practice-build.ts';
import {TICK_HZ} from './core/adapter.ts';
const gems=gemOptions(),nodes=talentOptions();
function message(e:unknown){return e instanceof Error?e.message:String(e);}
export function BuildPanel({applied,editable,onApply}:{applied:BuildChoice;editable:boolean;onApply:(choice:BuildChoice)=>string|null}){
  const [draft,setDraft]=useState<BuildChoice>(applied);
  const [error,setError]=useState('');
  const [open,setOpen]=useState(false);
  const dirty=JSON.stringify(draft)!==JSON.stringify(applied);
  const preview=useMemo(()=>{try{return {build:compileChoice(draft),error:''};}catch(e){return {build:null,error:message(e)};}},[draft]);
  const build=preview.build,skill=build?.skills[0],lab=draft.mode==='practice';
  const mutate=(next:BuildChoice)=>{setDraft(next);setError('');};
  const effective=skill?.supports??[];
  return <section className="build-panel" aria-label="構築練習">
    <div className="build-heading"><div><h2>角色與 Build</h2><p data-testid="applied-build">{applied.mode==='starter'?'初始 1 級':'練習 3 級'} · {gemName(applied.active)}</p></div><button type="button" aria-expanded={open} onClick={()=>setOpen(!open)}>{open?'收合構築':'查看構築'}</button></div>
    {open&&<>
      <p className="hint">練習模式提供 3 級角色、2 點練習天賦、白色連線插槽；不發放正式 XP、物品或永久點數。最高紀錄可能來自不同練習構築。</p>
      <fieldset disabled={!editable}>
        <legend>配置模式</legend>
        <label><input type="radio" name="build-mode" checked={!lab} onChange={()=>mutate(defaultChoice())}/>初始 1 級</label>
        <label><input type="radio" name="build-mode" checked={lab} onChange={()=>mutate(practiceChoice())}/>練習 3 級</label>
        {lab&&<>
          <label className="build-select">主動技能石 <select value={draft.active} onChange={e=>mutate({...draft,active:e.target.value})}>{gems.filter(g=>g.kind==='active').map(g=><option key={g.id} value={g.id}>{gemName(g.id)} · Lv.{g.minLevel}</option>)}</select></label>
          <div className="support-grid">{gems.filter(g=>g.kind==='support').map(g=><label key={g.id}><input type="checkbox" checked={draft.supports.includes(g.id)} disabled={!draft.supports.includes(g.id)&&draft.supports.length>=3} onChange={e=>mutate({...draft,supports:e.target.checked?[...draft.supports,g.id]:draft.supports.filter(id=>id!==g.id)})}/>{gemName(g.id)}</label>)}</div>
          <div className="socket-row" aria-label="技能石連線"><span className="socket active">{gemName(draft.active)}</span>{Array.from({length:3},(_,i)=>{const id=draft.supports[i];const active=effective.includes('g'+(i+1));return <span className={'socket '+(id?(active?'linked':'inactive'):'empty')} key={i}>{id?gemName(id)+(active?' · 生效':' · 未生效'):'空插槽'}</span>;})}</div>
          <h3>練習天賦 <span data-testid="talent-points">{build?.points.available??0} / 2 可用</span></h3>
          <div className="talent-grid">{nodes.map(n=>{const chosen=draft.talents.includes(n.id);let next:BuildChoice|null=null;try{next=changeTalent(draft,n.id);}catch{}return <button type="button" key={n.id} aria-pressed={chosen} disabled={!next} title={(n.modifiers??[]).map(m=>m.stat+' '+m.operation+' '+m.value).join(', ')} onClick={()=>{if(next)mutate(next);}}>{n.name}{chosen?' · 已配置':''}</button>;})}</div>
        </>}
        <div className="build-actions"><button type="button" disabled={!dirty||!build} onClick={()=>{const failure=onApply(draft);setError(failure??'');}}>套用構築</button><button type="button" disabled={!dirty} onClick={()=>mutate(applied)}>取消未套用修改</button><span data-testid="build-status">{dirty?'尚未套用':'已套用'}</span></div>
      </fieldset>
      {!editable&&<p className="hint">只可在樓層準備階段修改；戰鬥及暫停時均鎖定。未套用的候選不會改變正在使用的構築。</p>}
      {(error||preview.error)&&<p className="hint" data-testid="build-error">{error||preview.error}</p>}
      {build&&skill&&<div className="build-preview"><h3>{dirty?'候選':'目前'}核心編譯結果</h3><dl>
        <div><dt>最大生命</dt><dd>{build.stats.maxLife}</dd></div><div><dt>最大魔力</dt><dd>{build.stats.maxMana}</dd></div><div><dt>護甲</dt><dd>{build.stats.armor}</dd></div><div><dt>移速</dt><dd>{build.stats.moveSpeed}</dd></div>
        <div><dt>單次魔力成本</dt><dd>{skill.manaCost}</dd></div><div><dt>冷卻秒數</dt><dd>{(skill.cooldownTicks/TICK_HZ).toFixed(2)}</dd></div>
        {build.arenaEffects?.summon?<><div><dt>召喚數量</dt><dd>{build.arenaEffects.summon.count}</dd></div><div><dt>召喚物傷害</dt><dd>{build.arenaEffects.summon.damage}</dd></div></>:<><div><dt>編譯基礎傷害（未扣防禦）</dt><dd>{Object.entries(skill.hit.base).map(([k,v])=>k+' '+Number(v).toFixed(2)).join(' / ')}</dd></div><div><dt>投射物／穿透／連鎖</dt><dd data-testid="skill-behavior">{skill.projectiles} / {skill.pierces} / {skill.chains}</dd></div></>}
        <div><dt>實際生效輔助</dt><dd>{skill.supports.length}</dd></div><div><dt>未生效輔助</dt><dd>{skill.inactive.map(s=>gemName(draft.supports[Number(s.gemId.slice(1))-1]??s.gemId)+' ('+s.reason+')').join('、')||'無'}</dd></div>
      </dl></div>}
    </>}
  </section>;
}
