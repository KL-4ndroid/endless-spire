import test from 'node:test';
import assert from 'node:assert/strict';
import {FixedClock, STEP_MS} from '../src/runtime/clock.ts';
test('30 fixed ticks per active second across 60 frames',()=>{const c=new FixedClock();let n=0;for(let i=0;i<60;i++)c.advance(1000/60,()=>{n++;return true});assert.equal(n,30);});
test('bounded work retains active backlog',()=>{const c=new FixedClock();let n=0;const f=()=>{n++;return true};assert.equal(c.advance(STEP_MS*12,f),5);assert.equal(c.advance(0,f),5);assert.equal(c.advance(0,f),2);assert.equal(n,12);});
test('explicit suspension and terminal stop clear wall-time debt',()=>{const c=new FixedClock();c.advance(STEP_MS/2,()=>true);c.reset();assert.equal(c.advance(STEP_MS/2,()=>true),0);assert.equal(c.advance(STEP_MS*10,()=>false),1);assert.equal(c.advance(0,()=>true),0);});
test('invalid deltas fail closed',()=>{const c=new FixedClock();for(const x of [-1,NaN,Infinity])assert.throws(()=>c.advance(x,()=>true),RangeError);assert.equal(c.advance(STEP_MS,()=>true),1);});
