// Read-only consistency check; remote refs/CI evidence must be independently verified.
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';
export const requiredPaths=['GAME_CONSTITUTION.md','MASTER_PLAN.md','ARCHITECTURE_MAP.md','SYSTEM_CONTRACTS.md','PROJECT_STATE.json','TASK_REGISTRY.md','DECISION_RECORD.md','ACCEPTANCE_MATRIX.md','TECHNICAL_DEBT.md','HANDOVER.md','AGENTS.md','DEVELOPMENT_PLAN.md','DEVELOPMENT_LOG.md','CHANGELOG.md'];
const assert=(ok,msg)=>{if(!ok)throw Error('Governance: '+msg);};
const sha=v=>typeof v==='string'&&/^[0-9a-f]{40}$/.test(v);
const integer=v=>Number.isSafeInteger(v)&&v>=0;
export function loadGovernance(root=fileURLToPath(new URL('../',import.meta.url))){
 return Object.fromEntries(requiredPaths.map(p=>[p,readFileSync(resolve(root,p),'utf8')]));
}
export function validateGovernance(files){
 for(const p of requiredPaths)assert(typeof files[p]==='string'&&files[p].trim().length>0,'missing '+p);
 assert(files['HANDOVER.md'].length<=12000&&files['PROJECT_STATE.json'].length<=10000,'bootstrap size');
 const s=JSON.parse(files['PROJECT_STATE.json']);
 assert(s.schemaVersion===1&&s.repository==='KL-4ndroid/endless-spire','state identity');
 assert(typeof s.authority?.branch==='string'&&s.authority.branch.length>0&&((integer(s.authority.pr)&&s.authority.pr>0)||(s.authority.branch==='main'&&s.authority.pr===null&&s.governance?.status==='accepted'&&s.integration?.kind==='core-play')),'authority');
 const p=files['DEVELOPMENT_PLAN.md'].match(/^計畫修訂：([0-9]+)（LOG-(\d{4,})）[ \t]*$/m);
 assert(p&&s.revision?.plan===Number(p[1])&&s.revision.log==='LOG-'+p[2],'plan revision');
 const ids=[...files['DEVELOPMENT_LOG.md'].matchAll(/^## \d{4}-\d{2}-\d{2}｜[^\n]+? \/ LOG-(\d{4,})｜[^\n]+$/gm)].map(m=>m[1]);
 assert(ids.length>0&&ids.every((id,i)=>Number(id)>(i?Number(ids[i-1]):0)),'log order');
 assert('LOG-'+ids.at(-1)===s.revision.log,'log revision');
 const e=s.lastVerifiedCore;
 assert(e&&sha(e.commit)&&sha(e.tree)&&sha(s.observed?.main)&&sha(s.observed?.play?.head)&&sha(s.observed?.play?.pinnedCore)&&sha(s.observed?.play?.verifiedCommit),'evidence SHA');
 assert(integer(e.run)&&e.run>0&&integer(e.job)&&e.job>0&&integer(e.core)&&integer(e.guard)&&e.core>0&&e.guard>0&&e.total===e.core+e.guard&&integer(e.tracked)&&e.tracked>0&&e.matched===e.tracked&&['fail','cancelled','skipped','todo'].every(k=>e[k]===0)&&e.typecheck==='pass','core evidence counts');
 const taskIds=new Set([...files['TASK_REGISTRY.md'].matchAll(/^\| ([A-Za-z0-9.-]+) \|/gm)].map(m=>m[1]));
 assert(taskIds.has(s.work?.active)&&taskIds.has(s.work?.next)&&taskIds.has(s.work?.resumeAfter)&&Array.isArray(s.work?.blocked)&&s.work.blocked.every(x=>taskIds.has(x)),'task registry');
 assert(['pending-ci','review-required','accepted'].includes(s.governance?.status),'governance status');
 if(s.governance.status!=='accepted')assert(/^GOV-01[a-c]$/.test(s.work.active)&&/^GOV-01[a-c]$/.test(s.work.next)&&s.work.blocked.includes('V18.2'),'premature gameplay resume');
 else assert(s.governance.reviewEvidence&&typeof s.governance.reviewEvidence==='object','independent review required');
 assert(s.limits?.jobMinutes===30&&s.limits.mainMerge==='owner-approval'&&s.limits.playWrite==='separate-authorization','authority limits');
 assert(integer(s.work.expected?.core)&&integer(s.work.expected?.guard)&&integer(s.work.expected?.governance)&&s.work.expected.core>0&&s.work.expected.guard>0&&s.work.expected.governance>0,'expected counts');
 return {repository:s.repository,revision:s.revision,active:s.work.active,next:s.work.next,governance:s.governance.status,lastVerifiedCore:e.commit};
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 try{console.log(JSON.stringify(validateGovernance(loadGovernance()),null,2));}
 catch(e){console.error(e.message);process.exitCode=1;}
}
