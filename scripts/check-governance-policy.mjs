// Governance policy: scoped, fail-closed structural and Git checks, not proof of human identity.
import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';
import {checkRange} from './check-push-docs.mjs';
export const ANCHOR='19cc0a310220594fa71cd20323f1d9dbd7731622';
export const INTEGRATION_CORE='9be4d73cf6804e925fb91df396defd9838327da4';
export const INTEGRATION_PLAY='c685fe68489d425cd9517c3bb5df0b53f57d80db';
export const INTEGRATION_MAIN='a37bb1c45bfa6572e6c7e78b91539e583c1c4165';
export const CONSTITUTION='5214abb30230e252899eb4225d3254b17f20c1e9';
const ok=(v,m)=>{if(!v)throw Error('Governance policy: '+m);};
const sha=x=>typeof x==='string'&&/^[0-9a-f]{40}$/.test(x);
const int=x=>Number.isSafeInteger(x)&&x>=0;
const nonempty=x=>typeof x==='string'&&x.trim().length>0;
const govPaths=new Set(['AGENTS.md','GAME_CONSTITUTION.md','MASTER_PLAN.md','ARCHITECTURE_MAP.md','SYSTEM_CONTRACTS.md','PROJECT_STATE.json','TASK_REGISTRY.md','DECISION_RECORD.md','ACCEPTANCE_MATRIX.md','TECHNICAL_DEBT.md','HANDOVER.md','DEVELOPMENT_PLAN.md','DEVELOPMENT_LOG.md','CHANGELOG.md','docs/DEVELOPMENT_STATE.md','GOV_REVIEW.md','scripts/check-governance.mjs','scripts/check-governance.test.mjs','scripts/check-governance-policy.mjs','scripts/check-governance-policy.test.mjs','.github/workflows/core-recovery.yml']);
const mandatory=['PROJECT_STATE.json','DEVELOPMENT_PLAN.md','DEVELOPMENT_LOG.md','CHANGELOG.md'];
const integrationRecord={"kind":"core-play","mainBase":"a37bb1c45bfa6572e6c7e78b91539e583c1c4165","coreHead":"9be4d73cf6804e925fb91df396defd9838327da4","playHead":"c685fe68489d425cd9517c3bb5df0b53f57d80db","branch":"integration/v0.5-core-play","nextBranch":"feature/v0.5-continuation","ownerConfirmation":"2026-12-08 (Asia/Taipei): 先把目前驗證通過但尚未合併的部分都合併進入main 然後再接著繼續開發","scope":"exact-source-integration","playRun":47006503288};
const validIntegration=i=>i&&Object.keys(i).length===Object.keys(integrationRecord).length&&Object.entries(integrationRecord).every(([k,v])=>i[k]===v);
const govTask=x=>/^GOV-01[a-c]$/.test(x);
export function reviewRecord(e,kind,commit){
 ok(e&&e.kind===kind&&e.role==='REVIEW'&&sha(e.commit)&&(!commit||e.commit===commit)&&e.result==='pass'&&nonempty(e.report)&&nonempty(e.ownerConfirmation)&&Array.isArray(e.findings)&&e.findings.every(f=>f&&['P2','P3'].includes(f.severity)&&nonempty(f.description)),'structured review evidence');
}
export function validatePolicy(s){
 ok((s.authority?.branch==='feature/v0.5-inventory'&&s.authority.pr===5)||(s.authority?.branch==='main'&&s.authority.pr===null&&s.governance.status==='accepted'&&validIntegration(s.integration)),'authority scope');
 const g=s.governance?.lastVerified;
 ok(g&&sha(g.commit)&&int(g.run)&&g.run>0&&int(g.job)&&g.job>0&&int(g.tests)&&g.tests>=10&&int(g.tracked)&&g.tracked>0&&g.tracked===g.matched,'governance CI record');
 ok(['DIRECTOR','CORE','BUILD','BALANCE','REVIEW'].includes(s.work?.role)&&['governance','feature','repair','docs','review'].includes(s.work?.batchKind),'role or batch kind');
 const r=s.review,n=r?.effectiveBatchesSinceAdoption,a=r?.lastArchitectureBatch,d=r?.lastGameDesignBatch;
 ok([n,a,d].every(int)&&a<=n&&d<=n&&n-a<=5&&n-d<=10,'review cadence');
 if(a>0)reviewRecord(r.architectureEvidence,'architecture');
 if(d>0)reviewRecord(r.gameDesignEvidence,'game-design');
 if(s.governance.status==='accepted')reviewRecord(s.governance.reviewEvidence,'cold-start');
 else ok(s.work.role==='DIRECTOR'&&s.work.batchKind==='governance'&&govTask(s.work.active)&&govTask(s.work.next)&&s.governance.reviewEvidence===null&&n===0&&a===0&&d===0,'pending governance scope');
}
export function validateTransition(before,after,paths,previousHead){
 validatePolicy(after);
 const set=new Set(paths);
 ok(mandatory.every(p=>set.has(p)),'atomic state/plan/log/changelog');
 ok(!set.has('GAME_CONSTITUTION.md'),'constitution locked; separately approved policy amendment required');
 ok(!paths.some(p=>p.startsWith('apps/')||p.startsWith('.github/workflows/play-')),'PLAY path forbidden');
 const prevAccepted=before.governance.status==='accepted',nextAccepted=after.governance.status==='accepted';
 if(!prevAccepted){
  ok(paths.every(p=>govPaths.has(p)),'pending governance path scope');
  if(nextAccepted){
   ok(before.governance.status==='review-required'&&after.work.batchKind==='review'&&after.work.role==='REVIEW','cold-start transition');
   reviewRecord(after.governance.reviewEvidence,'cold-start',previousHead);
   ok(set.has('GOV_REVIEW.md'),'review report must be tracked');
   ok(after.review.effectiveBatchesSinceAdoption===0,'adoption counter');
  }
 }else{
  ok(nextAccepted,'cannot regress accepted governance');
  ok(JSON.stringify(before.authority)===JSON.stringify(after.authority)&&JSON.stringify(before.integration)===JSON.stringify(after.integration),'authority transition requires exact integration edge');
  ok(paths.every(p=>govPaths.has(p)||p.startsWith('packages/core/')||p.startsWith('docs/')||p.startsWith('scripts/')||p==='package.json'||p==='README.md'||p.startsWith('candidates/')),'CORE path scope');
  const n=before.review.effectiveBatchesSinceAdoption,a=after.review.effectiveBatchesSinceAdoption,feature=after.work.batchKind==='feature';
  ok(a===n+(feature?1:0),'batch counter transition');
  const runtime=paths.some(p=>p.startsWith('packages/core/src/')||p.startsWith('candidates/'));
  if(runtime)ok(['CORE','BUILD'].includes(after.work.role)&&['feature','repair'].includes(after.work.batchKind),'runtime role/batch scope');
  if(feature||runtime)ok(n-before.review.lastArchitectureBatch<5&&n-before.review.lastGameDesignBatch<10,'review overdue');
  for(const [key,kind,evidence] of [['lastArchitectureBatch','architecture','architectureEvidence'],['lastGameDesignBatch','game-design','gameDesignEvidence']]){
   if(after.review[key]!==before.review[key]){
    ok(after.work.role==='REVIEW'&&after.work.batchKind==='review'&&after.review[key]===n&&!runtime,'review reset transition');
    reviewRecord(after.review[evidence],kind,previousHead);
   }
  }
 }
}
const git=(...args)=>execFileSync('git',args,{encoding:'utf8',maxBuffer:16*1024*1024,stdio:['ignore','pipe','pipe']}).trim();

// The sole producer-authorized integration edge; never a blanket merge exemption.
export function validateIntegrationRecord(before,after,parents){
 validatePolicy(after);
 ok(parents.length===2&&parents[0]===INTEGRATION_CORE&&parents[1]===INTEGRATION_PLAY,'integration exact parents');
 ok(before.authority.branch==='feature/v0.5-inventory'&&before.authority.pr===5&&before.governance.status==='accepted'&&after.authority.branch==='main'&&after.authority.pr===null&&validIntegration(after.integration),'integration authority');
 ok(after.work.active==='INT-01'&&after.work.next==='V18.3'&&after.work.status==='pending-ci'&&after.work.blocked.includes('V18.3')&&after.work.batchKind==='docs'&&after.work.role==='DIRECTOR','integration gate');
 ok(JSON.stringify(before.review)===JSON.stringify(after.review)&&JSON.stringify(before.governance.reviewEvidence)===JSON.stringify(after.governance.reviewEvidence)&&after.lastVerifiedCore.commit===INTEGRATION_CORE&&after.governance.lastVerified.commit===INTEGRATION_CORE,'integration evidence/cadence');
}
function checkIntegration(before,after,prev,current,parents,paths){
 validateIntegrationRecord(before,after,parents);
 checkRange(INTEGRATION_MAIN,current);
 const allowedDocs=new Set(["PROJECT_STATE.json","DEVELOPMENT_PLAN.md","DEVELOPMENT_LOG.md","CHANGELOG.md","docs/DEVELOPMENT_STATE.md","AGENTS.md","HANDOVER.md","TASK_REGISTRY.md","DECISION_RECORD.md","ACCEPTANCE_MATRIX.md","scripts/check-governance.mjs","scripts/check-governance-policy.mjs","scripts/check-governance-policy.test.mjs",".github/workflows/core-recovery.yml",".github/workflows/play-lab.yml"]);
 const treeMap=sha=>new Map(git('ls-tree','-r','-z',sha).split('\0').filter(Boolean).map(l=>{const m=l.match(/^(\d+) blob ([0-9a-f]+)\t([^]*?)$/);ok(m,'integration regular tree entry');return [m[3],m[1]+' '+m[2]];}));
 const a=treeMap(prev),b=treeMap(INTEGRATION_PLAY),base=treeMap(INTEGRATION_MAIN),z=treeMap(current);
 const playPaths=[...b.keys()].filter(p=>b.get(p)!==base.get(p)&&p.startsWith('apps/web/'));
 const edits=new Set(['apps/web/src/core/adapter.ts','apps/web/tests/adapter.test.mjs','apps/web/PLAY_LAB.md']);
 ok(paths.every(p=>allowedDocs.has(p)||playPaths.includes(p)),'integration path scope');
 for(const p of new Set([...a.keys(),...b.keys(),...z.keys()])){
  if(allowedDocs.has(p)||edits.has(p))continue;
  const expected=playPaths.includes(p)?b.get(p):a.get(p);
  ok(z.get(p)===expected,'integration blob mismatch '+p);
 }
 for(const p of ['apps/web/src/core/adapter.ts','apps/web/tests/adapter.test.mjs'])
  ok(git('show',current+':'+p)===git('show',INTEGRATION_PLAY+':'+p).replaceAll(INTEGRATION_MAIN,INTEGRATION_CORE),'integration adapter baseline '+p);
 ok(git('show',current+':apps/web/PLAY_LAB.md').startsWith(git('show',INTEGRATION_PLAY+':apps/web/PLAY_LAB.md')),'integration PLAY history');
 ok(mandatory.every(p=>paths.includes(p)),'integration atomic docs');
}

export function checkHistory(head){
 ok(sha(head),'head SHA');
 git('merge-base','--is-ancestor',ANCHOR,head);
 ok(git('rev-parse',head+':GAME_CONSTITUTION.md')===CONSTITUTION,'constitution blob mismatch');
 const commits=git('rev-list','--first-parent','--reverse',ANCHOR+'..'+head).split('\n').filter(Boolean);
 let prev=ANCHOR;
 for(const current of commits){
  const parents=git('rev-list','--parents','-n','1',current).split(' ').slice(1);
  ok(parents[0]===prev,'first-parent governance history');
  checkRange(prev,current);
  const b=JSON.parse(git('show',prev+':PROJECT_STATE.json')),a=JSON.parse(git('show',current+':PROJECT_STATE.json'));
  const paths=git('diff','--name-only','--no-renames','-z',prev,current).split('\0').filter(Boolean);
  if(parents.length===1)validateTransition(b,a,paths,prev);
  else checkIntegration(b,a,prev,current,parents,paths);
  for(const e of [a.lastVerifiedCore,a.governance.lastVerified]){
   ok(e.commit!==current,'self evidence');
   git('merge-base','--is-ancestor',e.commit,prev);
  }
  prev=current;
 }
 ok(prev===head,'history head mismatch');
}
export function verifyRunMetadata(e,run,jobs,name){
 ok(run&&run.id===e.run&&run.head_sha===e.commit&&run.status==='completed'&&run.conclusion==='success','prior CI run metadata');
 const j=jobs?.find(x=>x.id===e.job);
 ok(j&&j.name===name&&j.status==='completed'&&j.conclusion==='success','prior CI job metadata');
}
async function verifyRemote(s){
 const token=process.env.GOV_GITHUB_TOKEN;
 ok(nonempty(token),'read-only Actions token required');
 const api='https://api.github.com/repos/KL-4ndroid/endless-spire/actions/runs/';
 const get=async u=>{const res=await fetch(u,{headers:{Authorization:'Bearer '+token,Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28'},signal:AbortSignal.timeout(15000)});ok(res.ok,'GitHub API '+res.status);return res.json();};
 for(const [e,name] of [[s.lastVerifiedCore,'core-baseline'],[s.governance.lastVerified,'governance-check']]){
  const run=await get(api+e.run),jobs=await get(api+e.run+'/jobs?per_page=100');
  verifyRunMetadata(e,run,jobs.jobs,name);
  console.log('Verified prior successful run/job '+e.run+'/'+e.job+' at '+e.commit);
 }
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 try{
  const s=JSON.parse(readFileSync('PROJECT_STATE.json','utf8'));validatePolicy(s);
  if(process.argv.includes('--history'))checkHistory(git('rev-parse','HEAD'));
  if(process.argv.includes('--remote'))await verifyRemote(s);
  console.log('Governance policy passed (structure, selected history and run metadata only)');
 }catch(e){console.error(e.message);process.exitCode=1;}
}
