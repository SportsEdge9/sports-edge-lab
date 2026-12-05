import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import worker from '../hosting-probe/worker.mjs';
import {CfbdProbe} from './cfbd-probe.mjs';
import {observeNfl} from './nfl-observation-011.mjs';
import {normalizeNflBoard} from './nfl-datasports-adapter.mjs';
import {mergeWatchLifecycle,lifecycleView} from './watch-lifecycle-010.mjs';
import {captureNflPregame} from './nfl-pregame-012.mjs';
import {liveWindow,pregameWindow} from './nfl-monitor-window-082.mjs';
const ts=Date.parse, pre=ts('2026-12-06T17:30:00Z'), kick=ts('2026-12-06T18:00:00Z'), end=ts('2026-12-07T05:30:00Z'), q3=ts('2026-12-06T20:00:00Z');
const storage=()=>{const m=new Map();const s={get:async k=>structuredClone(m.get(k)),put:async(k,v)=>m.set(k,structuredClone(v)),transaction:async f=>f(s)};return s};
let calls=[];const originalNow=Date.now;
const mockEnv={DATASPORTS_API_KEY:'synthetic-only',CFBD_PROBE:{idFromName:n=>n,get:n=>({fetch:async url=>{calls.push([n,url]);return Response.json({})}})}};
try{
 let observations=0,pregames=0;
 for(let t=ts('2026-12-06T06:00:00Z');t<ts('2026-12-08T00:00:00Z');t+=60000){Date.now=()=>t;calls=[];await worker.scheduled({cron:'* * 4-7 12 *'},mockEnv);const o=calls.filter(c=>c[1].endsWith('/nfl-observe')).length,p=calls.filter(c=>c[1].endsWith('/nfl-pregame-capture')).length;assert.equal(o,Number(t>=kick&&t<end));assert.equal(p,Number(t===pre||t===pre+900000));observations+=o;pregames+=p;assert.ok(calls.every(c=>c[0]==='nfl-watch-003'));}
 assert.equal(observations,690);assert.equal(pregames,2);console.log('690 Sunday/Monday UTC observation dispatch minutes; two pregame trigger opportunities; no NCAA overlap');
 const s=storage();await s.put('nfl-pregame-012',{status:'pregame_captured',captureMs:ts('2026-12-04T00:30:00Z'),records:[{old:true}]});
 const home='Los Angeles Rams',away='Kansas City Chiefs',oddsBody=[{sport_key:'americanfootball_nfl',id:'synthetic1',home_team:home,away_team:away,commence_time:new Date(kick).toISOString(),bookmakers:[{key:'fanduel',last_update:new Date(pre).toISOString(),markets:[{key:'spreads',outcomes:[{name:home,point:1.5},{name:away,point:-1.5}]}]}]}];
 let oddsCalls=0;const odds=async()=>{oddsCalls++;return Response.json(oddsBody,{headers:{'x-requests-remaining':'200'}})};
 assert.equal((await captureNflPregame(s,odds,pre)).records.length,1);await captureNflPregame(s,odds,pre+900000);assert.equal(oddsCalls,1);assert.equal((await s.get('nfl-pregame-012:archive:2026-12-03')).records[0].old,true);
 const fixture=(period,phase,played,homeScore,awayScore,at,status='inprogress')=>({id:123,league:{id:201295},sport:'american-football',startTime:new Date(kick).toISOString(),home:{id:1,name:home},away:{id:2,name:away},status:{period:'period'+period,phase,type:status},clock:{playedSeconds:played,playedAt:new Date(at).toISOString(),periodLengthSeconds:900},homeScore:{current:homeScore,periods:{period1:7,period2:7,period3:7,period4:homeScore-21}},awayScore:{current:awayScore,periods:{period1:7,period2:7,period3:0,period4:awayScore-14}},downAndDistance:{possession:'away',ballOn:'home',yardLine:42,down:1,yardsToGo:10},awarded:false});
 let fetches=0,evals=0;
 const service={evaluateNflObservedBoundary:async input=>{evals++;assert.equal(input.favoriteScore,14);assert.equal(input.opponentScore,21);assert.equal(input.firstSnapVerified,false);return {status:'provisional_observed_boundary',gameId:input.gameId,certified:false,firstSnapVerified:false,approvalEnabled:false,freezeMs:input.observedMs,ML:{win:.6},ATS:{baseline:{cover:.55}}}}};
 const observe=async(at,row,status=200)=>observeNfl(s,async()=>{fetches++;return Response.json({data:[row]},{status,headers:{'RateLimit-Remaining':'90'}})},at,normalizeNflBoard,mergeWatchLifecycle,()=>at,service,null);
 await observe(q3,fixture(3,'inprogress',2400,21,14,q3));
 assert.equal((await s.get('nfl-observation-007')).liveGameCount,1);assert.equal(lifecycleView(await s.get('watch-lifecycle-010:NFL'),q3).active.length,1);
 const breakAt=q3+60000;await observe(breakAt,fixture(3,'break',2700,21,14,breakAt));assert.equal(evals,1);let view=lifecycleView(await s.get('watch-lifecycle-010:NFL'),breakAt);assert.equal(view.active[0].hasFrozen,true);assert.equal(view.active[0].frozen.ML.firstSnapVerified,false);
 await observe(breakAt+60000,fixture(4,'inprogress',2700,21,14,breakAt+60000));assert.equal(evals,1);
 // Use actual DO snapshot and public worker health, not a synthetic ready:true flag.
 Date.now=()=>breakAt+60000;const doEnv={THE_ODDS_API_KEY:'',DATASPORTS_API_KEY:'synthetic-only'},probe=new CfbdProbe({storage:s},doEnv);
 await s.put('nfl-datasports-003',{status:'authenticated_no_nfl_live_games',httpStatus:200});await s.put('nfl-engine-005',{status:'parity_pass',checks:196});
 const snapshot=await (await probe.fetch(new Request('https://internal/nfl-watch-snapshot'))).json();assert.equal(snapshot.scoreboard.length,1);assert.equal(snapshot.observation.liveGameCount,1);assert.equal(snapshot.lifecycle.active[0].hasFrozen,true);
 const publicEnv={...doEnv,PRIVATE_INFERENCE:service,CFBD_PROBE:{idFromName:n=>n,get:()=>({fetch:async u=>probe.fetch(new Request(u))})}};
 const health=await (await worker.fetch(new Request('https://stage.invalid/health/nfl-ready'),publicEnv)).json();assert.equal(health.providerStatus,'nfl_live_payload_received');assert.equal(health.providerProbeStatus,'authenticated_no_nfl_live_games');assert.equal(health.ready,false);assert.equal(health.firstSnapVerified,false);assert.equal(health.revision,'nfl-shadow-repair-082');assert.equal(health.liveGameCount,1);
 const f=fetches;await observe(breakAt+61000,fixture(4,'inprogress',2700,21,14,breakAt+61000));assert.equal(fetches,f);
 await observe(breakAt+660000,fixture(4,'inprogress',3000,21,17,breakAt+660000),429);Date.now=()=>breakAt+660000;
 const error=await (await probe.fetch(new Request('https://internal/nfl-watch-snapshot'))).json();assert.equal(error.observation.providerStatus,'rate_limited');assert.equal(error.observation.stale,true);assert.equal(error.lifecycle.active[0].hasFrozen,true);
 const prior=fetches;await observe(breakAt+1260000,fixture(4,'inprogress',3300,21,17,breakAt+1260000));assert.equal(fetches,prior);
 const quota=storage();await quota.put('nfl-observation-007',{quotaDay:'2026-12-06',dailyAttempts:100,lastAttempt:q3-600000,status:'observing'});let quotaCalls=0;await observeNfl(quota,()=>{quotaCalls++},q3,normalizeNflBoard,mergeWatchLifecycle);assert.equal(quotaCalls,0);
 const html=readFileSync(new URL('../hosting-probe/public/nfl-phenom-watch.html',import.meta.url),'utf8');new Function(html.match(/<script>([\s\S]*?)<\/script>/)[1]);for(const required of ["/nfl/watch/snapshot","v.lifecycle.active","active.forEach(renderGame)","Awaiting live scoreboard data","FROZEN RESULTS + LIVE RANKINGS","Game coverage not confirmed"])assert.ok(html.includes(required),`Missing approved viewer contract: ${required}`);
 console.log('Sunday pregame archive and dedupe, live board, Q3 candidate, frozen independent stub outputs, stale probe correction, error/quota stops, viewer syntax passed (synthetic only)');
}finally{Date.now=originalNow}
