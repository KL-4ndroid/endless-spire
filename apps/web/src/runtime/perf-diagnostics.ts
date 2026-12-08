/** Local opt-in diagnostics. Never influences game commands, time or authority. */
export const SAMPLE_CAP=4096;
class SampleSeries{
  readonly #samples=new Float64Array(SAMPLE_CAP);
  #count=0;#sum=0;#long=0;#max=0;
  add(ms:number){if(!Number.isFinite(ms)||ms<0)return;this.#samples[this.#count%SAMPLE_CAP]=ms;this.#count++;this.#sum+=ms;this.#max=Math.max(this.#max,ms);if(ms>50)this.#long++;}
  reset(){this.#count=0;this.#sum=0;this.#long=0;this.#max=0;}
  summary(){
    const n=Math.min(this.#count,SAMPLE_CAP),sorted=Array.from(this.#samples.subarray(0,n)).sort((a,b)=>a-b);
    const q=(p:number)=>n?sorted[Math.max(0,Math.ceil(n*p)-1)]??null:null;
    return {totalSamples:this.#count,windowSamples:n,meanMs:this.#count?this.#sum/this.#count:null,p50Ms:q(.5),p95Ms:q(.95),p99Ms:q(.99),maxMs:this.#count?this.#max:null,over50ms:this.#long,totalMs:this.#sum};
  }
}
export class PerfDiagnostics{
  #enabled=false;
  readonly #frame=new SampleSeries();readonly #core=new SampleSeries();readonly #session=new SampleSeries();
  #maxEnemies=0;#maxShots=0;#lastEnemies=0;#lastShots=0;#firstFloor:number|null=null;#lastFloor:number|null=null;#maxFloor=0;
  get enabled(){return this.#enabled;}
  setEnabled(enabled:boolean){this.#enabled=enabled;}
  reset(){this.#frame.reset();this.#core.reset();this.#session.reset();this.#maxEnemies=0;this.#maxShots=0;this.#lastEnemies=0;this.#lastShots=0;this.#firstFloor=null;this.#lastFloor=null;this.#maxFloor=0;}
  frame(ms:number){if(this.#enabled)this.#frame.add(ms);}
  core(ms:number){if(this.#enabled)this.#core.add(ms);}
  session(ms:number){if(this.#enabled)this.#session.add(ms);}
  population(enemies:number,shots:number,floor:number){
    if(!this.#enabled||![enemies,shots,floor].every(v=>Number.isSafeInteger(v)&&v>=0))return;
    this.#lastEnemies=enemies;this.#lastShots=shots;this.#maxEnemies=Math.max(this.#maxEnemies,enemies);this.#maxShots=Math.max(this.#maxShots,shots);this.#firstFloor??=floor;this.#lastFloor=floor;this.#maxFloor=Math.max(this.#maxFloor,floor);
  }
  report(){
    const frame=this.#frame.summary(),core=this.#core.summary(),session=this.#session.summary();
    return {schema:1,enabled:this.#enabled,percentileWindowLimit:SAMPLE_CAP,activeFrameIntervalMs:frame.totalMs,estimatedUpdateHz:frame.totalMs>0?frame.totalSamples*1000/frame.totalMs:null,frame,coreStep:core,sessionStep:session,population:{lastEnemies:this.#lastEnemies,peakEnemies:this.#maxEnemies,lastProjectiles:this.#lastShots,peakProjectiles:this.#maxShots,firstFloor:this.#firstFloor,lastFloor:this.#lastFloor,highestObservedFloor:this.#maxFloor},inputToRenderMs:null,memoryBytes:null};
  }
}
