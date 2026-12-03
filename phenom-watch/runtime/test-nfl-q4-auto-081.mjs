import assert from 'node:assert/strict';
import {captureNflQ4,nflQ4Status,parseNflQ4} from './nfl-q4-auto-081.mjs';
const t=Date.parse('2026-12-04T03:30:00Z'),kick=Date.parse('2026-12-04T01:15:00Z');
const p={oddsGameId:'event1',home:'Los Angeles Rams',away:'Kansas City Chiefs',favorite:'Kansas City Chiefs',side:'away',captureMs:kick-1800000};
const pre={status:'pregame_captured',httpStatus:200,remaining:200,captureMs:p.captureMs,records:[p]};
const g={gameId:'nfl:datasports:1',receivedMs:t,period:3,secondsLeft:0,possession:'away'};
const input={boundaryEvidence:'Q3_BREAK_REPORTED',favoriteScore:14,opponentScore:21};
const body={id:'event1',sport_key:'americanfootball_nfl',home_team:p.home,away_team:p.away,bookmakers:[{key:'fanduel',markets:[{key:'h2h_q4',last_update:new Date(t).toISOString(),outcomes:[{name:p.home,price:120},{name:p.away,price:-140}]},{key:'spreads_q4',last_update:new Date(t).toISOString(),outcomes:[{name:p.home,price:-110,point:1.5},{name:p.away,price:-110,point:-1.5}]}]}]};
function store(pregame=pre){const m=new Map([['nfl-pregame-012',pregame]]);const s={get:async k=>m.get(k),put:async(k,v)=>m.set(k,v),transaction:async f=>f(s)};return s;}
let n=0;const request=async()=>{n++;return {status:200,headers:new Headers({'x-requests-remaining':'198','x-requests-last':'2'}),json:async()=>body}};
let s=store();assert.equal((await nflQ4Status(s,t,true)).automaticOddsEnabled,true);
await captureNflQ4(s,g,p,input,pre,request,()=>t+1000);await captureNflQ4(s,g,p,input,pre,request,()=>t+1000);
let v=await nflQ4Status(s,t+1000,true);assert.equal(n,1);assert.equal(v.records[0].ATS.favoriteLine,-1.5);assert.equal(v.records[0].ML.favoritePrice,-140);assert.equal(v.records[0].firstSnapVerified,false);assert.equal(v.automaticOddsEnabled,false);
s=store();await captureNflQ4(s,{...g,period:4,secondsLeft:900},p,input,pre,request,()=>t);assert.equal(n,1);
s=store({...pre,remaining:121});await captureNflQ4(s,g,p,input,{...pre,remaining:121},request,()=>t);assert.equal(n,1);
s=store();await captureNflQ4(s,g,p,input,pre,request,()=>t+16000);assert.equal(n,1);
assert.deepEqual(parseNflQ4({...body,sport_key:'americanfootball_ncaaf'},p,t,t+1000),{ML:null,ATS:null});
console.log('NFL Q4 pilot synthetic checks passed');