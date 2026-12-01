import assert from 'node:assert/strict';
import {runProbe,PROBE_KEY,EXPIRES,CfbdProbe} from './cfbd-probe.mjs';
let n=0;const eq=(a,b)=>{assert.deepEqual(a,b);n++};
const store=()=>{const map=new Map();let tail=Promise.resolve();const s={get:async k=>map.get(k),put:async(k,v)=>{map.set(k,v)},transaction:fn=>{const p=tail.then(()=>fn(s));tail=p.catch(()=>{});return p;}};return s;};
const now=EXPIRES-10000;let calls=0;const key='test-only-secret';
const good=async k=>{eq(k,key);calls++;return {status:200,json:async()=>[{status:'in_progress',clock:'0:00',possession:'ABC',situation:'1st & 10 at ABC 20',lastPlay:'not published'},{status:'scheduled'}]};};
let s=store();eq((await runProbe(s,'',good,now)).status,'credential_missing');eq(calls,0);eq((await runProbe(s,key,good,EXPIRES)).status,'expired');eq(calls,0);
const pair=await Promise.all([runProbe(s,key,good,now),runProbe(s,key,good,now)]);eq(calls,1);const result=await s.get(PROBE_KEY);eq(result.status,'live_payload_received');eq(result.liveCount,1);eq(result.recordCount,2);eq(result.liveWithClock,1);eq(result.liveWithPossession,1);eq(result.liveWithSituation,1);eq(JSON.stringify(result).includes(key),false);eq(JSON.stringify(result).includes('not published'),false);eq((await runProbe(s,key,good,now)).status,'live_payload_received');eq(calls,1);
for(const [response,status] of [[{status:200,json:async()=>[]},'authenticated_no_live_games'],[{status:200,json:async()=>({error:'private'})},'unrecognized_payload'],[{status:403},'access_denied'],[{status:429},'provider_error']]){s=store();const r=await runProbe(s,key,async()=>response,now);eq(r.status,status);eq(r.providerRequests,1);eq(JSON.stringify(r).includes('private'),false);}
s=store();eq((await runProbe(s,key,async()=>{throw Error(key)},now)).status,'request_failed');eq(JSON.stringify(await s.get(PROBE_KEY)).includes(key),false);
const obj=new CfbdProbe({storage:s},{CFBD_API_KEY:key});eq((await obj.fetch(new Request('https://internal/status'))).status,200);eq((await obj.fetch(new Request('https://internal/probe'))).status,404);eq((await obj.fetch(new Request('https://internal/unknown',{method:'POST'}))).status,404);
console.log(`${n} assertions passed; fake provider only, no live requests in tests.`);
