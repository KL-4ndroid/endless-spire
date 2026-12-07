// Governance policy: scoped, fail-closed structural and Git checks, not proof of human identity.
import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';
import {checkRange} from './check-push-docs.mjs';
export const ANCHOR='19cc0a310220594fa71cd20323f1d9dbd7731622';
export const CONSTITUTION='5214abb30230e252899eb4225d3254b17f20c1e9';
const ok=(v,m)=>{if(!v)throw Error('Governance policy: '+m);};
const sha=x=>typeof x==='string'&&/^[0-9a-f]{40}$/.test(x);
const int=x=>Number.isSafeInteger(x)&&x>=0;
const nonempty=x=>typeof x==='string'&&x.trim().length>0;
const govPaths=new Set(['AGENTS.md','GAME_CONSTITUTION.md','MASTER_PLAN.md','ARCHITECTURE_MAP.md','SYSTEM_CONTRACTS.md','PROJECT_STATE.json','TASK_REGISTRY.md','DECISION_RECORD.md','ACCEPTANCE_MATRIX.md','TECHNICAL_DEBT.md','HANDOVER.md','DEVELOPMENT_PLAN.md','DEVELOPMENT_LOG.md','CHANGELOG.md','docs/DEVELOPMENT_STATE.md','GOV_REVIEW.md','scripts/check-governance.mjs','scripts/check-governance.test.mjs','scripts/check-governance-policy.mjs','scripts/check-governance-policy.test.mjs','.github/workflows/core-recovery.yml']);
const mandatory=['PROJECT_STATE.json','DEVELOPMENT_PLAN.md','DEVELOPMENT_LOG.md','CHANGELOG.md'];
const govTask=x=>/^GOV-01[a-c]$/.test(x);
export function reviewRecord(e,kind,commit){
 ok(e&&e.kind===kind&&e.role==='REVIEW'&&sha(e.commit)&&(!commit||e.commit===commit)&&e.result==='pass'&&nonempty(e.report)&&nonempty(e.ownerConfirmation)&&Array.isArray(e.findings)&&e.findings.every(f=>f&&['P2','P3'].includes(f.severity)&&nonempty(f.description)),'structured review evidence');
}
export function validatePolicy(s){
 ok(s.authority?.branch==='feature/v0.5-inventory'&&s.authority.pr===5,'authority scope');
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
export function checkHistory(head){
 ok(sha(head),'head SHA');
 git('merge-base','--is-ancestor',ANCHOR,head);
 ok(git('rev-parse',head+':GAME_CONSTITUTION.md')===CONSTITUTION,'constitution blob mismatch');
 const commits=git('rev-list','--first-parent','--reverse',ANCHOR+'..'+head).split('\n').filter(Boolean);
 let prev=ANCHOR;
 for(const current of commits){
  ok(git('rev-list','--parents','-n','1',current)===current+' '+prev,'linear governance history; integration separately reviewed');
  checkRange(prev,current);
  const b=JSON.parse(git('show',prev+':PROJECT_STATE.json')),a=JSON.parse(git('show',current+':PROJECT_STATE.json'));
  const paths=git('diff','--name-only','--no-renames','-z',prev,current).split('\0').filter(Boolean);
  validateTransition(b,a,paths,prev);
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
