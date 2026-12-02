import {useState} from 'react';
import type {PerfDiagnostics} from './runtime/perf-diagnostics.ts';
import {CORE_BASELINE} from './core/adapter.ts';
export function PerfPanel({perf,editable}:{perf:PerfDiagnostics|undefined;editable:boolean}){
  const [enabled,setEnabled]=useState(false),[report,setReport]=useState<ReturnType<PerfDiagnostics['report']>|null>(null);
  const [json,setJson]=useState('');
  const update=()=>{if(!perf)return;const r=perf.report();setReport(r);setJson(JSON.stringify({coreBaseline:CORE_BASELINE,scope:'session-only local diagnostics',viewport:{width:window.innerWidth,height:window.innerHeight,dpr:window.devicePixelRatio},...r},null,2));};
  const fmt=(n:number|null|undefined)=>n==null?'—':n.toFixed(2);
  return <section className="perf-panel" aria-label="本地效能診斷">
    <h2>本地效能診斷</h2>
    <p className="hint">選擇性收集戰鬥中的量測，僅保留在本頁記憶體，不上傳。請在準備或暫停階段操作。</p>
    <label><input type="checkbox" checked={enabled} disabled={!perf||!editable} onChange={e=>{perf?.setEnabled(e.target.checked);setEnabled(e.target.checked);}}/>啟用效能診斷</label>
    <div className="build-actions"><button disabled={!perf||!editable} onClick={update}>產生 JSON 報告</button><button disabled={!perf||!editable} onClick={()=>{perf?.reset();setReport(null);setJson('');}}>清除診斷資料</button></div>
    {report&&<><dl><div><dt>畫面更新頻率（估計 Hz）</dt><dd>{fmt(report.estimatedUpdateHz)}</dd></div><div><dt>更新間隔 p95 / p99 (ms)</dt><dd>{fmt(report.frame.p95Ms)} / {fmt(report.frame.p99Ms)}</dd></div><div><dt>核心 step p95 (ms)</dt><dd>{fmt(report.coreStep.p95Ms)}</dd></div><div><dt>前端 session step p95 (ms)</dt><dd>{fmt(report.sessionStep.p95Ms)}</dd></div><div><dt>峰值怪物／投射物</dt><dd>{report.population.peakEnemies} / {report.population.peakProjectiles}</dd></div><div><dt>累計戰鬥更新間隔</dt><dd>{fmt(report.activeFrameIntervalMs/1000)} 秒</dd></div></dl><p className="hint">分位數為最近最多 4096 樣本；平均與峰值為自清除後的累計。更新頻率不是 GPU 實際呈現 FPS，尚未量測輸入延遲或記憶體。</p><textarea data-testid="perf-report" aria-label="效能 JSON 報告" readOnly rows={8} value={json} onFocus={e=>e.target.select()}/></>}
  </section>;
}
