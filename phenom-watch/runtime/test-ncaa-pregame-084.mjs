import assert from 'node:assert/strict';
import {pregameSlot,runPregame} from './ncaa-pregame-083.mjs';
const KEY='cfbd-observation-041', t=Date.parse('2026-12-05T13:52Z'), next=Date.parse('2026-12-05T15:00Z'), start=Date.parse('2026-12-05T13:00Z'), prior=Date.parse('2026-12-05T01:00Z');
const state=(lastAttempt=prior,attempts=32)=>({status:'halted',attempts,lastAttempt,inFlight:false,nearQ3:true,previous:{old:{}},radar:[{}]});
const store=()=>{const m=new Map();let chain=Promise.resolve();const s={get:async k=>structuredClone(m.get(k)),put:async(k,v)=>m.set(k,structuredClone(v)),transaction:f=>{const p=chain.then(()=>f(s));chain=p.catch(()=>{});return p}};return s};
const rows=[{id:1,status:'scheduled',startTimeTBD:false,period:0,startDate:'2026-12-05T17:00:00Z',homeTeam:{id:1,name:'Alpha',classification:'fbs',points:0},awayTeam:{id:2,name:'Beta',classification:'fbs',points:0},betting:{spread:-3,homeMoneyline:-150,awayMoneyline:130}}];
let calls=0;const ok=async()=>{calls++;return Response.json(rows)};
assert.equal(pregameSlot(t),start);assert.equal(pregameSlot(Date.parse('2026-12-05T16:25Z')),null);
let s=store();await s.put(KEY,state());await Promise.all([runPregame(s,ok,t,()=>t),runPregame(s,ok,t,()=>t)]);let b=await s.get(KEY);
assert.equal(calls,1);assert.equal(b.status,'not_started');assert.equal(b.attempts,33);assert.equal(b.recoveredMs,t);assert.equal(b.nearQ3,false);assert.equal(b.frozenFavorites['1'].spread,-3);assert.deepEqual(b.previous,{});
s=store();await s.put(KEY,state());calls=0;await runPregame(s,async()=>{calls++;return new Response('',{status:429})},t,()=>t);await runPregame(s,ok,next,()=>next);b=await s.get(KEY);assert.equal(calls,1);assert.equal(b.status,'halted');assert.equal(b.attempts,33);
s=store();await s.put(KEY,state(t-60000));calls=0;await runPregame(s,ok,t,()=>t);assert.equal(calls,0);
s=store();await s.put(KEY,state(prior,480));await runPregame(s,ok,t,()=>t);assert.equal(calls,0);
s=store();await s.put(KEY,state());await runPregame(s,async()=>Response.json([]),t,()=>t);assert.equal((await s.get(KEY)).status,'halted');
s=store();await s.put(KEY,state());calls=0;let failure=await runPregame(s,async()=>{calls++;throw new TypeError('synthetic transport failure')},t,()=>t);assert.equal(failure.latest.failurePhase,'before_http_response');assert.equal(failure.latest.errorCategory,'TypeError');await runPregame(s,ok,next,()=>next);b=await s.get(KEY);assert.equal(calls,2);assert.equal(b.status,'not_started');assert.equal(b.attempts,34);
s=store();await s.put(KEY,state());calls=0;await runPregame(s,async()=>{calls++;return new Response('bad JSON',{status:200})},t,()=>t);await runPregame(s,ok,next,()=>next);assert.equal(calls,1);
// Existing revision 084 persisted failure had no error fields; allow its next allocated slot.
s=store();await s.put(KEY,{...state(),recoveryDay:Date.parse('2026-12-05T05:00Z')});await s.put('ncaa-pregame-083',{slots:{[start]:{status:'request_failed',slotMs:start,observedMs:null}},latest:{status:'request_failed',slotMs:start,observedMs:null}});calls=0;await runPregame(s,ok,next,()=>next);assert.equal(calls,1);assert.equal((await s.get(KEY)).status,'not_started');
console.log('Pregame 085: bounded transport recovery, legacy failure recovery, response-processing/429/same-day stops, dedupe and cap; synthetic only.');
