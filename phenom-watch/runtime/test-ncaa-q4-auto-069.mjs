import assert from 'node:assert/strict';
import {autoCapture,autoStatus,parseProvisional,KEY} from './ncaa-q4-auto-069.mjs';
const now=Date.parse('2026-12-04T23:30Z'),kickoffMs=now-7200000;
const raw={id:101,status:'in_progress',period:3,clock:'0:00',possession:'Alpha',situation:'1st & 10 at Alpha 25',homeTeam:{id:1,name:'Alpha',classification:'fbs',points:14},awayTeam:{id:2,name:'Beta',classification:'fbs',points:21}};
const f={gameId:'101',homeId:1,awayId:2,teamId:1,favorite:'Alpha',spread:-3,kickoffMs,captureMs:kickoffMs-60000,source:'CFBD_SCOREBOARD_PREGAME',observedBeforeScheduledKickoff:true,fbsVsFbs:true};
const map={gameId:'101',eventId:'event1',home:'Alpha Bears',away:'Beta Cats',homeTeamId:1,awayTeamId:2,kickoffMs};
const event={eventId:map.eventId,home:map.home,away:map.away,kickoffMs};
const body={id:'event1',sport_key:'americanfootball_ncaaf',home_team:map.home,away_team:map.away,bookmakers:[{key:'fanduel',markets:[{key:'h2h_q4',last_update:new Date(now-30000).toISOString(),outcomes:[{name:map.home,price:-120},{name:map.away,price:100}]},{key:'spreads_q4',last_update:new Date(now).toISOString(),outcomes:[{name:map.home,point:-1.5,price:-110},{name:map.away,point:1.5,price:-110}]}]}]};
function fixture(credits=500,withMap=true){
 const m=new Map([['ncaa-q4-preflight-065:2026-12-03',{status:'metadata_verified',quotaVerified:true,remaining:credits,observedMs:now-86400000,events:[event]}],['cfbd-observation-041',{frozenFavorites:{101:f}}],['ncaa-q4-mapping-068',{observedMs:now,mappings:withMap?{101:map}:{}}]]);
 let lock=Promise.resolve();const s={get:async k=>m.has(k)?JSON.parse(JSON.stringify(m.get(k))):undefined,put:async(k,v)=>{m.set(k,JSON.parse(JSON.stringify(v)))},transaction:fn=>{const n=lock.then(()=>fn(s));lock=n.catch(()=>{});return n;}};return s;
}
let calls=0;const req=async id=>{assert.equal(id,'event1');calls++;return {status:200,headers:{get:k=>({'x-requests-remaining':'498','x-requests-last':'2'})[k]},json:async()=>body}};
const clock=()=>now,s=fixture();
await autoCapture(s,[{...raw,clock:'0:01'}],now,req,clock);assert.equal(calls,0);
await Promise.all([autoCapture(s,[raw],now,req,clock),autoCapture(s,[raw],now,req,clock)]);assert.equal(calls,1);
let status=await autoStatus(s,now);assert.equal(status.records[0].status,'PROVISIONAL_CAPTURED');assert.equal(status.records[0].ML.quoteBeforeObservedZero,true);assert.equal(status.records[0].ATS.favoriteLine,-1.5);assert.equal(status.records[0].certified,false);assert.equal(status.remaining,498);
await autoCapture(s,[raw],now,req,clock);assert.equal(calls,1);
const t=fixture();await autoCapture(t,[{...raw,period:4}],now,req,clock);await autoCapture(t,[raw],now,req,clock);assert.equal(calls,1);
await autoCapture(fixture(101),[raw],now,req,clock);assert.equal(calls,1);
await autoCapture(fixture(500,false),[raw],now,req,clock);assert.equal(calls,1);
await autoCapture(fixture(),[raw],now,req,()=>now+15001);assert.equal(calls,1);
await autoCapture(fixture(),[raw,raw],now,req,clock);assert.equal(calls,1);
await autoCapture(fixture(),[{...raw,possession:'Beta'}],now,req,clock);assert.equal(calls,1);
const u=fixture();await autoCapture(u,[raw],now,async()=>{throw Error('network')},clock);status=await autoStatus(u,now);assert.equal(status.halted,true);assert.equal(status.automaticOddsEnabled,false);assert.equal(status.records[0].status,'REQUEST_FAILED');
assert.equal(parseProvisional({...body,id:'wrong'},map,1,now,now).ML,null);
console.log('NCAA Q4 zero-clock provisional capture tests passed');
