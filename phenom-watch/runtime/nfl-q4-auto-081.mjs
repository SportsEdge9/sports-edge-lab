import {liveWindow} from './nfl-monitor-window-082.mjs';
// NFL Thursday Q3-zero shadow pilot. Same timing and quote validation policy as NCAA 069.
export const KEY='nfl-q4-auto-081';
const START=Date.parse('2026-12-04T01:15:00Z'),END=Date.parse('2026-12-04T06:30:00Z'),RESERVE=120,COST=2,MAX=1;
const initial=()=>({attempts:0,remaining:null,halted:false,records:{}});
const credits=n=>Number.isSafeInteger(n)&&n>=0&&n<=500;
const header=(h,k)=>{const s=h?.get(k);return typeof s==='string'&&/^\d{1,6}$/.test(s)?Number(s):null};
const preflight=(p,now)=>p?.status==='pregame_captured'&&p.httpStatus===200&&credits(p.remaining)&&Number.isSafeInteger(p.captureMs)&&p.captureMs<=now&&now-p.captureMs<=21600000;
export function parseNflQ4(body,p,observedMs,receivedMs){
 const empty={ML:null,ATS:null};
 if(!body||body.id!==p.oddsGameId||body.sport_key!=='americanfootball_nfl'||body.home_team!==p.home||body.away_team!==p.away||![p.home,p.away].includes(p.favorite)||!Array.isArray(body.bookmakers))return empty;
 const books=body.bookmakers.filter(b=>b?.key==='fanduel');if(books.length!==1||!Array.isArray(books[0].markets))return empty;
 const parse=(key,spread)=>{
  const a=books[0].markets.filter(m=>m?.key===key);if(a.length!==1)return null;
  const m=a[0],updatedMs=Date.parse(m.last_update);
  if(!Number.isSafeInteger(updatedMs)||updatedMs>receivedMs||receivedMs-updatedMs>60000||m.outcomes?.length!==2)return null;
  const home=m.outcomes.filter(o=>o?.name===p.home),away=m.outcomes.filter(o=>o?.name===p.away);
  if(home.length!==1||away.length!==1||![home[0].price,away[0].price].every(v=>Number.isSafeInteger(v)&&Math.abs(v)>=100&&Math.abs(v)<=100000))return null;
  const f=p.favorite===p.home?home[0]:away[0],o=f===home[0]?away[0]:home[0];
  if(spread&&(![f.point,o.point].every(v=>Number.isFinite(v)&&Math.abs(v)<=28&&v*2===Math.round(v*2))||f.point!==-o.point))return null;
  return {bookmaker:'fanduel',market:key,updatedMs,quoteBeforeObservedZero:updatedMs<observedMs,favoritePrice:f.price,opponentPrice:o.price,...(spread?{favoriteLine:f.point}:{})};
 };
 return {ML:parse('h2h_q4',false),ATS:parse('spreads_q4',true)};
}
export async function captureNflQ4(storage,g,p,input,pregame,request,clock=Date.now){
 const now=clock(),observedMs=g.receivedMs,id=g.gameId;
 if(!input||input.boundaryEvidence!=='Q3_BREAK_REPORTED'||g.period!==3||g.secondsLeft!==0||!Number.isSafeInteger(observedMs)||!liveWindow(observedMs)||now<observedMs||now-observedMs>15000||!p||g.possession!==p.side||!['home','away'].includes(p.side)||input.opponentScore-input.favoriteScore<1||input.opponentScore-input.favoriteScore>21)return;
 const reserved=await storage.transaction(async tx=>{
  const s=await tx.get(KEY)||initial();if(s.records[id])return false;
  const r={gameId:id,observedMs,favorite:p.favorite,ML:null,ATS:null,certified:false,firstSnapVerified:false,status:'MARKET_UNAVAILABLE'};
  if(!/^[A-Za-z0-9_-]{1,128}$/.test(p.oddsGameId??'')||!pregame?.records?.some(v=>v.oddsGameId===p.oddsGameId&&v.favorite===p.favorite&&v.captureMs===p.captureMs))r.status='MAPPING_UNAVAILABLE';
  else if(!preflight(pregame,now)||s.halted||s.attempts>=MAX||typeof request!=='function')r.status='QUOTA_OR_ACCESS_UNAVAILABLE';
  else {s.remaining=Math.min(pregame.remaining,s.remaining??pregame.remaining);
   if(s.remaining<RESERVE+COST)r.status='QUOTA_OR_ACCESS_UNAVAILABLE';
   else if(clock()-observedMs>15000)r.status='WINDOW_MISSED';
   else {r.status='RESERVED';r.attemptedMs=clock();s.attempts++;s.remaining-=COST;}
  }
  s.records[id]=r;await tx.put(KEY,s);return r.status==='RESERVED';
 });
 if(!reserved)return;
 let patch={status:'REQUEST_FAILED',ML:null,ATS:null},remaining=null,halt=false;
 try{
  if(clock()-observedMs>15000)patch.status='WINDOW_MISSED';
  else {const r=await request(p.oddsGameId),receivedMs=clock();
   remaining=header(r.headers,'x-requests-remaining');const last=header(r.headers,'x-requests-last');
   halt=r.status!==200||!credits(remaining)||last===null||last>COST;
   if(r.status===200&&receivedMs>=observedMs&&receivedMs-observedMs<=15000){const q=parseNflQ4(await r.json(),p,observedMs,receivedMs);
    patch=clock()-observedMs<=15000?{...q,receivedMs,status:q.ML||q.ATS?'PROVISIONAL_CAPTURED':'MARKET_UNAVAILABLE'}:{...patch,status:'WINDOW_MISSED'};
   }else if(r.status===200)patch.status='WINDOW_MISSED';
  }
 }catch{halt=true;}
 await storage.transaction(async tx=>{const s=await tx.get(KEY)||initial();if(s.records[id]?.status==='RESERVED')s.records[id]={...s.records[id],...patch};if(credits(remaining))s.remaining=Math.min(s.remaining,remaining);if(halt)s.halted=true;await tx.put(KEY,s);});
}
export async function nflQ4Status(storage,now,configured){
 const [s,p]=await Promise.all([storage.get(KEY),storage.get('nfl-pregame-012')]),v=s||initial();
 const remaining=preflight(p,now)?Math.min(p.remaining,v.remaining??p.remaining):null;
 return {revision:'081',trigger:'FIRST_OBSERVED_Q3_0:00',automaticOddsEnabled:!!configured&&!!liveWindow(now)&&!v.halted&&v.attempts<MAX&&remaining!==null&&remaining>=RESERVE+COST,marketRequestsReserved:v.attempts,maxPilotRequests:MAX,maxCredits:MAX*COST,remaining,certified:false,records:Object.values(v.records).filter(r=>r.status!=='RESERVED')};
}
