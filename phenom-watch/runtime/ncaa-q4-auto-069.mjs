// Owner-approved observed-Q3-zero pilot. Provisional only; strict certification adapter untouched.
import {normalizeScoreboardGame} from './cfbd-scoreboard.mjs';
import {provisionalFootballFit} from './scoreboard-pregame.mjs';
import {inWindow} from './cfbd-observation.mjs';
export const KEY='ncaa-q4-auto-069';
const MAX=10,RESERVE=100,COST=2;
const initial=()=>({attempts:0,remaining:null,halted:false,records:{},q4Seen:{}});
const validCredits=n=>Number.isSafeInteger(n)&&n>=0&&n<=500;
const numberHeader=(h,k)=>{const s=h?.get(k);return typeof s==='string'&&/^\d{1,6}$/.test(s)?Number(s):null};
async function metadata(storage,now){
 const p=await storage.get('ncaa-q4-preflight-065:2026-12-03')??await storage.get('ncaa-q4-preflight-065:2026-12-02');
 return p?.status==='metadata_verified'&&p.quotaVerified===true&&validCredits(p.remaining)&&Number.isSafeInteger(p.observedMs)&&p.observedMs<=now&&now-p.observedMs<=345600000&&Array.isArray(p.events)?p:null;
}
export function parseProvisional(body,m,favoriteId,observedMs,receivedMs){
 const empty={ML:null,ATS:null};
 if(!body||body.id!==m.eventId||body.sport_key!=='americanfootball_ncaaf'||body.home_team!==m.home||body.away_team!==m.away||![m.homeTeamId,m.awayTeamId].includes(favoriteId)||!Array.isArray(body.bookmakers))return empty;
 const books=body.bookmakers.filter(b=>b?.key==='fanduel');if(books.length!==1||!Array.isArray(books[0].markets))return empty;
 const parse=(key,spread)=>{
  const matches=books[0].markets.filter(v=>v?.key===key);if(matches.length!==1)return null;
  const q=matches[0],updatedMs=Date.parse(q.last_update);
  // Permit a recent pre-observation quote, but explicitly label it; never certify first-snap timing.
  if(!Number.isSafeInteger(updatedMs)||updatedMs>receivedMs||receivedMs-updatedMs>60000||!Array.isArray(q.outcomes)||q.outcomes.length!==2)return null;
  const home=q.outcomes.filter(o=>o?.name===m.home),away=q.outcomes.filter(o=>o?.name===m.away);
  if(home.length!==1||away.length!==1||![home[0].price,away[0].price].every(v=>Number.isSafeInteger(v)&&Math.abs(v)>=100&&Math.abs(v)<=100000))return null;
  const f=favoriteId===m.homeTeamId?home[0]:away[0],o=f===home[0]?away[0]:home[0];
  if(spread&&(![f.point,o.point].every(v=>Number.isFinite(v)&&Math.abs(v)<=28&&v*2===Math.round(v*2))||f.point!==-o.point))return null;
  return {bookmaker:'fanduel',market:key,updatedMs,quoteBeforeObservedZero:updatedMs<observedMs,favoritePrice:f.price,opponentPrice:o.price,...(spread?{favoriteLine:f.point}:{})};
 };
 return {ML:parse('h2h_q4',false),ATS:parse('spreads_q4',true)};
}
export async function autoCapture(storage,rows,observedMs,request,clock=Date.now){
 const now=clock();
 if(!Array.isArray(rows)||rows.length>1000||!Number.isSafeInteger(observedMs)||!Number.isSafeInteger(now)||!inWindow(observedMs)||now<observedMs||now-observedMs>15000)return;
 const [p,map,board]=await Promise.all([metadata(storage,now),storage.get('ncaa-q4-mapping-068'),storage.get('cfbd-observation-041')]);
 const counts=new Map();for(const g of rows)if(Number.isSafeInteger(g?.id))counts.set(g.id,(counts.get(g.id)??0)+1);
 // Persist Q4 seen even for nonqualifying games. Never recapture on a feed rollback.
 await storage.transaction(async tx=>{const s=await tx.get(KEY)||initial();for(const g of rows)if(Number.isSafeInteger(g?.id)&&Number.isInteger(g.period)&&g.period>=4)s.q4Seen[String(g.id)]=true;await tx.put(KEY,s)});
 const jobs=[];
 for(const raw of rows){
  if(raw?.status!=='in_progress'||raw.period!==3||raw.clock!=='0:00'||counts.get(raw.id)!==1||raw.homeTeam?.classification!=='fbs'||raw.awayTeam?.classification!=='fbs')continue;
  const g=normalizeScoreboardGame(raw,{},observedMs);if(!g)continue;
  const f=board?.frozenFavorites?.[g.gameId];
  if(provisionalFootballFit(g,f,now).qualification!=='PROVISIONAL_FOOTBALL_CANDIDATE')continue;
  const id=g.gameId,m=map?.observedMs===observedMs?map.mappings?.[id]:null;
  const reserved=await storage.transaction(async tx=>{
   const s=await tx.get(KEY)||initial();
   if(s.records[id]||s.q4Seen[id])return false;
   const record={gameId:id,observedMs,favorite:f.favorite,status:'MARKET_UNAVAILABLE',ML:null,ATS:null,certified:false,firstSnapVerified:false};
   const mappingOk=m&&m.gameId===id&&[m.homeTeamId,m.awayTeamId].includes(f.teamId)&&m.kickoffMs===f.kickoffMs&&p?.events.some(e=>e.eventId===m.eventId&&e.home===m.home&&e.away===m.away);
   if(p)s.remaining=s.remaining===null?p.remaining:Math.min(s.remaining,p.remaining);
   if(!mappingOk)record.status='MAPPING_UNAVAILABLE';
   else if(!p||s.halted||s.attempts>=MAX||s.remaining<RESERVE+COST||typeof request!=='function')record.status='QUOTA_OR_ACCESS_UNAVAILABLE';
   else if(clock()-observedMs>15000)record.status='WINDOW_MISSED';
   else {record.status='RESERVED';record.attemptedMs=clock();s.attempts++;s.remaining-=COST;}
   s.records[id]=record;await tx.put(KEY,s);return record.status==='RESERVED';
  });
  if(reserved)jobs.push({id,m,f});
 }
 // Start every reserved request without waiting for model inference or another game's response.
 await Promise.all(jobs.map(async({id,m,f})=>{
  let patch={status:'REQUEST_FAILED',ML:null,ATS:null},remaining=null,halt=false;
  try{
   if(clock()-observedMs>15000){patch.status='WINDOW_MISSED';}
   else{
    const r=await request(m.eventId);const receivedMs=clock();
    remaining=numberHeader(r.headers,'x-requests-remaining');
    const last=numberHeader(r.headers,'x-requests-last');
    halt=r.status!==200||!validCredits(remaining)||last===null||last>COST;
    if(r.status===200&&receivedMs>=observedMs&&receivedMs-observedMs<=15000){
     const quotes=parseProvisional(await r.json(),m,f.teamId,observedMs,receivedMs);
     if(clock()-observedMs<=15000)patch={...quotes,receivedMs,status:quotes.ML||quotes.ATS?'PROVISIONAL_CAPTURED':'MARKET_UNAVAILABLE'};
     else patch.status='WINDOW_MISSED';
    }else if(r.status===200)patch.status='WINDOW_MISSED';
   }
  }catch{halt=true}
  await storage.transaction(async tx=>{
   const s=await tx.get(KEY)||initial();
   if(s.records[id]?.status==='RESERVED')s.records[id]={...s.records[id],...patch};
   if(validCredits(remaining))s.remaining=Math.min(s.remaining,remaining);
   if(halt)s.halted=true;
   await tx.put(KEY,s);
  });
 }));
}
export async function autoStatus(storage,now){
 const s=await storage.get(KEY)||initial(),p=await metadata(storage,now);
 const remaining=p?Math.min(p.remaining,s.remaining??p.remaining):null;
 const enabled=!!p&&!s.halted&&s.attempts<MAX&&remaining>=RESERVE+COST&&now<Date.parse('2026-12-06T05:30:00Z');
 return {revision:'069',trigger:'FIRST_OBSERVED_Q3_0:00',automaticOddsEnabled:enabled,marketRequestsReserved:s.attempts,maxPilotRequests:MAX,maxCredits:MAX*COST,remaining,halted:s.halted,certified:false,records:Object.values(s.records).filter(r=>r.status!=='RESERVED').map(r=>({...r}))};
}
