import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {inWindow,observe} from './cfbd-observation.mjs';
import {watchSnapshot} from './watch-snapshot.mjs';
import worker from '../hosting-probe/worker.mjs';
const config=JSON.parse(readFileSync(new URL('../hosting-probe/wrangler.jsonc',import.meta.url),'utf8'));
const expected=['*/15 * 1-3 12 *','* * 4-7 12 *'];
assert.deepEqual(config.triggers.crons,expected);
const range=(x,field)=>field==='*'||field.split(',').some(s=>{const a=s.split('-').map(Number);return a.length===1?x===a[0]:x>=a[0]&&x<=a[1]});
const ticks=(d,expr)=>{const [min,h,day,mon]=expr.split(' ');return min==='*'&&range(d.getUTCHours(),h)&&range(d.getUTCDate(),day)&&range(d.getUTCMonth()+1,mon)};
let covered=0;for(let t=Date.parse('2026-12-04T00:00Z');t<Date.parse('2026-12-07T00:00Z');t+=60000){if(inWindow(t)){assert.equal(config.triggers.crons.filter(c=>ticks(new Date(t),c)).length,1);covered++}}
assert.equal(covered,1200);
 // Exercise actual shared cron dispatch, not only calendar arithmetic. No live providers.
 const requests=[];
 const env={CFBD_PROBE:{idFromName:name=>name,get:name=>({fetch:async (url,opts)=>{requests.push({name,url,method:opts?.method});return new Response('{}')}})}};
 const realNow=Date.now;
 try {
  for(let t=Date.parse('2026-12-04T22:00Z');t<Date.parse('2026-12-06T06:00Z');t+=60000){
   Date.now=()=>t;requests.length=0;
   await worker.scheduled({cron:expected[1]},env);
   assert.equal(requests.filter(x=>x.name==='single-probe-040'&&x.url==='https://internal/observe'&&x.method==='POST').length,Number(inWindow(t)),new Date(t).toISOString());
   assert.equal(requests.some(x=>x.name==='nfl-watch-003'),false);
  }
  Date.now=()=>Date.parse('2026-12-02T17:00Z');requests.length=0;
  await worker.scheduled({cron:expected[0]},env);
  assert.equal(requests.filter(x=>x.name==='single-probe-040'&&x.url==='https://internal/ncaa-q4-preflight'&&x.method==='POST').length,1);
 }finally{Date.now=realNow;}

const now=Date.parse('2026-12-04T23:30:00Z');
const candidate={gameId:'101',home:'Alpha',away:'Beta',homeScore:14,awayScore:21,clockSeconds:60,observedMs:now,qualification:'PROVISIONAL_FOOTBALL_CANDIDATE',fit:85};
const pending={...candidate,gameId:'102',qualification:'PENDING_FOOTBALL_BOUNDARY',fit:null};
const boundary={gameId:'100',status:'provisional_observed_boundary',certified:false,observedMs:now,favorite:'Alpha',opponent:'Beta'};
const state=new Map([['cfbd-observation-041',{status:'observing',lastSuccess:now,radar:[candidate,pending]}],['observed-boundaries-058',{records:{100:boundary}}]]);
const storage={get:async k=>state.get(k)};
let s=await watchSnapshot(storage,now);assert.equal(s.provisionalCandidateCount,1);assert.equal(s.radarCount,2);assert.equal(s.radar[0].gameId,'101');assert.equal(s.provisionalBoundaries[0].gameId,'100');assert.equal(s.provisionalBoundaryCount,1);assert.equal(s.qualifiedCount,null);assert.deepEqual(s.rankings,[]);assert.equal(s.approvalEnabled,false);assert.equal(s.automaticOddsEnabled,false);
assert.equal(s.operations.monitoringStatus,'LIVE_FEED_OBSERVED');assert.equal(s.operations.liveBoundaryEvaluations,0);assert.equal(s.operations.productionEnabled,false);
state.set('ncaa-pregame-083',{slots:{a:{status:'pregame_inputs_observed',observedMs:now-60000,expectedCount:2,pregameCount:2}},latest:{status:'pregame_inputs_observed'}});
state.set('observed-boundaries-058',{records:{100:{...boundary,ML:{win:.6,loss:.4,tie:0}}}});
s=await watchSnapshot(storage,now);assert.equal(s.operations.pregameCaptured,true);assert.equal(s.operations.liveBoundaryEvaluations,1);assert.equal(s.operations.strictCertification,false);
state.set('engine-bridge-052',{revision:'055',status:'bridge_pass',q4CaptureReplay:true});
state.set('ncaa-q4-preflight-065:2026-12-03',{status:'metadata_verified',quotaVerified:true,remaining:500,observedMs:now-86400000,events:[]});
state.set('observed-boundaries-058',{records:{100:{...boundary,ML:{win:.6,loss:.4,tie:0},ATS:{minimum:1,maximum:4,modelCount:2}}}});
state.set('ncaa-q4-auto-069',{remaining:498,attempts:1,halted:false,records:{100:{gameId:'100',favorite:'Alpha',observedMs:now,status:'PROVISIONAL_CAPTURED',ML:{favoritePrice:-150},ATS:{favoriteLine:-1.5,favoritePrice:-110}}}});
s=await watchSnapshot(storage,now);assert.equal(s.livePublicationEnabled,true);assert.equal(s.operations.liveWatchReady,true);assert.equal(s.operations.completeObservedEvaluations,1);assert.equal(s.productionEnabled,false);assert.equal(s.approvalEnabled,false);
state.get('ncaa-q4-auto-069').records[100].favorite='Wrong';s=await watchSnapshot(storage,now);assert.equal(s.operations.completeObservedEvaluations,0);assert.equal(s.observedEvaluations[0].market,null);
state.get('ncaa-q4-auto-069').records[100].favorite='Alpha';state.get('ncaa-q4-auto-069').records[100].observedMs=now-1000;s=await watchSnapshot(storage,now);assert.equal(s.operations.joinedLiveEvaluations,0);
s=await watchSnapshot(storage,now+90001);assert.equal(s.provisionalCandidateCount,null);assert.equal(s.radar.length,0);
s=await watchSnapshot(storage,now+300001);assert.equal(s.operations.liveFeedFresh,false);assert.equal(s.operations.monitoringStatus,'LIVE_FEED_UNVERIFIED');assert.equal(s.livePublicationEnabled,false);
const html=readFileSync(new URL('../hosting-probe/public/phenom-watch.html',import.meta.url),'utf8');const js=html.match(/<script>([\s\S]*?)<\/script>/)[1];new Function(js);
assert.ok(js.includes("phase+':'+g.gameId"));assert.ok(js.includes('mode(true)'));assert.ok(js.includes('PROVISIONAL ALERT'));assert.ok(html.includes('phenom-header.png')&&html.includes('phenom-footer.png'));
console.log('1,200 scheduled observation minutes covered; snapshot, browser syntax, and alert wiring assertions passed; synthetic only.');
