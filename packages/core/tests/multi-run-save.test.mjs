import test from 'node:test';
import assert from 'node:assert/strict';
import {commitMultiRunSave,readMultiRunSave} from '../src/multi-run-save.ts';
const canonical19='{"commands":[],"legacySchema":17,"request":{},"schemaVersion":19,"source":"untrusted"}';
const action={kind:'gameplay',profileId:'p',sourceRevision:0,claimRevision:0,action:{kind:'step'}};
function noWrite(bytes=canonical19){return {read:()=>bytes,compareAndSwap:()=>assert.fail('unexpected write')};}
test('multi-run save rejects caller-supplied authority and empty/oversized batches before CAS',()=>{
 const store=noWrite();
 for(const request of [{expectedBytes:canonical19,commands:[action],projection:{}},{expectedBytes:canonical19,commands:[]},{expectedBytes:canonical19,commands:Array(301).fill(action)}])assert.throws(()=>commitMultiRunSave(store,request,{},100),/request|batch shape/);
});
test('multi-run save rejects forged schema20 records and noncanonical envelope before CAS',()=>{
 const raw={...JSON.parse(canonical19),schemaVersion:20,batches:[[action]]};
 assert.throws(()=>readMultiRunSave(JSON.stringify({...raw,inventory:{}}),{},100),/envelope/);
 assert.throws(()=>readMultiRunSave(JSON.stringify(raw),{},100),/canonical/);
 assert.throws(()=>commitMultiRunSave(noWrite(),{expectedBytes:JSON.stringify(raw),commands:[action]}, {},100),/canonical/);
});
// A malformed legacy proof deliberately cannot reach simulation. Distinguish
// the budget rejection from the subsequent proof rejection at the exact bound.
import {canonical} from '../src/checkpoint.ts';
test('multi-run save preflight counts legacy and nested extraction commands before replay',()=>{
 const anchor=canonical({...JSON.parse(canonical19),legacySchema:18,commands:[action]});
 const control={kind:'extract',profileId:'p',sourceRevision:0,claimRevision:0,actions:[{kind:'begin-extraction'},{kind:'cancel-extraction'}]};
 const atLimit=[...Array(149).fill(control),action],store=noWrite(anchor);
 assert.throws(()=>commitMultiRunSave(store,{expectedBytes:anchor,commands:atLimit}, {},100),e=>e instanceof Error&&!e.message.includes('combined command capacity'));
 assert.throws(()=>commitMultiRunSave(store,{expectedBytes:anchor,commands:[...atLimit,action]}, {},100),/combined command capacity/);
 assert.equal(store.read(),anchor);
});
test('multi-run save rejects malformed preparation options before replay or CAS',()=>{
 const retire={kind:'retire',profileId:'p',sourceRevision:0,claimRevision:0,action:{kind:'retreat'},restartSeed:null};
 const extract={kind:'extract',profileId:'p',sourceRevision:0,claimRevision:0,actions:[{kind:'begin-extraction'},{kind:'cancel-extraction'}]};
 for(const q of [{...retire,prepareOnly:false},{...extract,prepareOnly:1},{...action,prepareOnly:true}])assert.throws(()=>commitMultiRunSave(noWrite(),{expectedBytes:canonical19,commands:[q]}, {},100),/preparation mode/);
});
