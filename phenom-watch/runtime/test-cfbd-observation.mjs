import assert from 'node:assert/strict';
import {inWindow,publicStatus,observe} from './cfbd-observation.mjs';
let checks=0;const eq=(a,b)=>{assert.deepEqual(a,b);checks++};
const base=Date.parse("2026-12-04T23:00:00Z"),k="cfbd-observation-041";
const clone=v=>v===undefined?undefined:JSON.parse(JSON.stringify(v));
function mock(){const map=new Map();let chain=Promise.resolve();const s={get:async k=>clone(map.get(k)),put:async(k,v)=>map.set(k,clone(v)),transaction:fn=>{const p=chain.then(()=>fn(s));chain=p.catch(()=>{});return p}};return s;}
let s=mock(),calls=0;let rows=[{id:1,status:"in_progress",period:3,clock:"8:05",possession:"A",situation:"1st & 10 at A 20"}];const fetcher=async()=>{calls++;return {status:200,json:async()=>rows}};
eq(inWindow(base),true);eq(inWindow(Date.parse("2026-12-06T05:30:00Z")),false);
eq((await observe(s,fetcher,base)).status,"authentication_pending");eq(calls,0);
await s.put("cfbd-probe-040",{status:"authenticated_no_live_games",httpStatus:200});eq((await observe(s,fetcher,base-86400000)).status,"not_started");eq(calls,0);
let r=await observe(s,fetcher,base);eq(r.attempts,1);eq(r.completeSituations,1);eq(r.thirdQuarterObservations,1);eq(r.sourceEventFreshnessVerified,false);eq("previous" in r,false);
eq((await observe(s,fetcher,base+30000)).attempts,1);eq(calls,1);
rows=[{...rows[0],clock:"7:56"}];await Promise.all([observe(s,fetcher,base+60000),observe(s,fetcher,base+60000)]);eq(calls,2);r=publicStatus(await s.get(k));eq(r.checkpointsCrossed,1);eq(r.exactCheckpoints,0);eq(r.maximumObservedClockJumpSeconds,9);
rows=[{...rows[0],clock:"0:00"}];r=await observe(s,fetcher,base+120000);eq(r.exactQ3EndObservations,1);eq(r.checkpointsCrossed,5);eq(r.exactCheckpoints,1);
rows=[{...rows[0],period:4,clock:"14:50"}];r=await observe(s,fetcher,base+180000);eq(r.observedQ3ToQ4Transitions,1);eq(r.firstQ4SnapVerified,false);eq(r.automaticOddsEnabled,false);
eq((await observe(s,fetcher,base+240000)).attempts,4);
r=await observe(s,async()=>({status:429}),base+480000);eq(r.status,"halted");eq(r.attempts,5);eq((await observe(s,fetcher,base+780000)).attempts,5);
s=mock();await s.put("cfbd-probe-040",{status:"live_payload_received",httpStatus:200});const st={status:"not_started",attempts:479,successes:0,liveObservations:0,completeSituations:0,thirdQuarterObservations:0,exactQ3EndObservations:0,observedQ3ToQ4Transitions:0,checkpointsCrossed:0,exactCheckpoints:0,maximumObservedClockJumpSeconds:0,nearQ3:false,lastAttempt:null,lastSuccess:null,inFlight:false,previous:{}};await s.put(k,st);r=await observe(s,fetcher,base);eq(r.attempts,480);eq(r.status,"cap_reached");eq((await observe(s,fetcher,base+600000)).attempts,480);
console.log(checks+' assertions passed; synthetic fixtures only.');
