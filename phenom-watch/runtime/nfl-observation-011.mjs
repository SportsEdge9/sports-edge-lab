import {liveWindow,belongsToWindow} from './nfl-monitor-window-082.mjs';
import {captureNflQ4} from './nfl-q4-auto-081.mjs';
import { provisionalNflClock, mapPregame, boundaryInput, delayedBoundary } from './nfl-boundary-015.mjs';
// NFL scoreboard shadow observation — isolated storage, existing feed, no odds/inference calls.
export async function observeNfl(storage,request,now,normalize,merge,receivedClock=Date.now,service=null,oddsRequest=null){
 const key='nfl-observation-007',reg='watch-lifecycle-010:NFL';
 if(!Number.isSafeInteger(now))throw Error('invalid timestamp');
 const window=liveWindow(now);
 if(!window)return {status:'outside_test_window',providerRequests:0};
 const reservation=await storage.transaction(async tx=>{
  const p=await tx.get(key)||{};
  const day=new Date(now).toISOString().slice(0,10),same=p.quotaDay===day;
  if(p.inFlight&&now-p.lastAttempt<120000)return null;
  if(same&&(p.dailyAttempts>=100||p.quotaRemaining===0||['access_denied','rate_limited','quota_exhausted'].includes(p.status)))return null;
  const fast=(p.games??[]).some(g=>g.status==='inprogress'&&g.period===3&&belongsToWindow(g.kickoffMs,window));
  const due=Object.values(p.pendingBoundaries??{}).some(b=>b.status==='pending'&&b.dueMs<=now);
  if(Number.isSafeInteger(p.lastAttempt)&&now-p.lastAttempt<(due?25000:fast?60000:window.id==='2026-12-06'?600000:300000))return null;
  const next={...p,windowId:window.id,status:'request_in_flight',providerStatus:'request_in_flight',httpStatus:null,quotaDay:day,dailyAttempts:(same?p.dailyAttempts??0:0)+1,providerRequests:(p.providerRequests??0)+1,lastAttempt:now,inFlight:true,quotaRemaining:same?p.quotaRemaining??null:null};
  await tx.put(key,next);return next;
 });
 if(!reservation)return {status:'skipped_by_quota_or_cadence'};
 const result={...reservation,inFlight:false,httpStatus:null,providerStatus:'request_failed'};
 try{
  const r=await request();
  result.httpStatus=r.status;
  const rem=r.headers.get('RateLimit-Remaining');
  if(rem!==null&&/^\d+$/.test(rem))result.quotaRemaining=Number(rem);
  if(r.status!==200){result.status=r.status===429?'rate_limited':[401,403].includes(r.status)?'access_denied':'provider_error';result.providerStatus=result.status;}
  else{
   const body=await r.json(),receivedMs=receivedClock();
   result.rawBoardCount=Array.isArray(body?.data)?body.data.length:null;
   result.rawNflLeagueCount=Array.isArray(body?.data)?body.data.filter(g=>g?.league?.id===201295).length:null;
   const games=normalize(body,receivedMs,'unverified'),raw=new Map(body.data.map(g=>['nfl:datasports:'+g.id,g]));
   result.boardGameCount=games.length;
   result.games=games.filter(g=>belongsToWindow(g.kickoffMs,window)).map(g=>{
    const f=raw.get(g.gameId),name=t=>typeof t?.name==='string'?t.name.slice(0,128):null;
    const terminal=g.status==='finished'&&g.homeScore!==null&&g.awayScore!==null;
    return {...g,secondsLeft:provisionalNflClock(g,f),homeName:name(f?.home),awayName:name(f?.away),terminalVerified:terminal,clockEvidence:{playedSeconds:f?.clock?.playedSeconds??null,playedAt:f?.clock?.playedAt??null,periodLengthSeconds:f?.clock?.periodLengthSeconds??null,running:f?.clock?.running??null,periodStartedAt:f?.clock?.periodStartedAt??null}};
   });
   result.receivedMs=receivedMs;result.status='observing';result.liveGameCount=result.games.filter(g=>g.status==='inprogress'||g.status==='interrupted').length;result.providerStatus=result.liveGameCount?'nfl_live_payload_received':'authenticated_no_nfl_live_games';result.clockSemanticsVerified=false;result.firstSnapVerified=false;
   const pregame=await storage.get('nfl-pregame-012'),priorRegistry=await storage.get(reg);
   const previous=new Map((reservation.games??[]).map(g=>[g.gameId,g]));
   result.seenQ4={...(reservation.seenQ4??{})};
   result.landmarks={...(reservation.landmarks??{})};
   const boundaries=[],oddsJobs=[];
   result.pendingBoundaries={...(reservation.pendingBoundaries??{})};
   for(const g of result.games){
    const prev=previous.get(g.gameId);
    const previouslySeenQ4=!!result.seenQ4[g.gameId];
    if(g.period>=4||g.terminalVerified)result.seenQ4[g.gameId]=true;
    const p=mapPregame(g,pregame?.records);
    g.pregame=p?{favorite:p.favorite,spread:p.favoriteSpread,captureMs:p.captureMs,source:p.source}:null;
    g.deficit=p&&Number.isSafeInteger(g.homeScore)&&Number.isSafeInteger(g.awayScore)?(p.side==='home'?g.awayScore-g.homeScore:g.homeScore-g.awayScore):null;
    g.qualification=p?(g.deficit>=1&&g.deficit<=21&&g.possession===p.side?'PROVISIONAL_FOOTBALL_CANDIDATE':'OUTSIDE_CURRENT_COHORT'):'PREGAME_FAVORITE_UNVERIFIED';
    if(g.period===3&&Number.isInteger(g.secondsLeft)){
     const seen=result.landmarks[g.gameId]??[];
     result.landmarks[g.gameId]=[...seen,...[480,240,120,60,0].filter(n=>!seen.some(x=>x.threshold===n)&&g.secondsLeft<=n&&(prev?.period===3&&Number.isInteger(prev.secondsLeft)?prev.secondsLeft>n:g.secondsLeft===n)).map(n=>({threshold:n,actualSecondsLeft:g.secondsLeft,observedMs:receivedMs,exact:g.secondsLeft===n}))];
    }
    const observed=boundaryInput(g,p,prev,previouslySeenQ4);
    if(observed?.boundaryEvidence==='Q3_BREAK_REPORTED'&&oddsRequest)oddsJobs.push(captureNflQ4(storage,g,p,observed,pregame,oddsRequest,receivedClock).catch(()=>{}));
    const decision=delayedBoundary(result.pendingBoundaries[g.gameId],g,observed,receivedMs);
    if(decision.record)result.pendingBoundaries[g.gameId]=decision.record;
    const input=decision.input;
    if(decision.action!=='evaluate'||!input||priorRegistry?.games?.['NFL:'+g.gameId]?.frozen?.ML||priorRegistry?.games?.['NFL:'+g.gameId]?.frozen?.ATS||!service)continue;
    // A persistent single claim prevents recapturing a boundary or changing its frozen outputs.
    const claimed=await storage.transaction(async tx=>{
     const k='nfl-boundary-015:'+g.gameId;if(await tx.get(k))return false;
     await tx.put(k,{status:'reserved',observedMs:receivedMs});return true;
    });
    if(!claimed)continue;
    result.pendingBoundaries[g.gameId]={...decision.record,status:'attempted',attemptMs:receivedMs};
    let b=null;
    try{
     const q=await service.evaluateNflObservedBoundary(input);
     if(q?.status==='provisional_observed_boundary'&&q.gameId===g.gameId&&q.certified===false&&q.firstSnapVerified===false&&q.approvalEnabled===false&&(q.ML||q.ATS))b={...q,observedMs:receivedMs,boundaryCapturedMs:input.boundaryCapturedMs,boundaryEvidence:input.boundaryEvidence,timingStatus:input.timingStatus,executionPeriod:input.executionPeriod,executionSecondsLeft:input.executionSecondsLeft,favorite:p.favorite,opponent:p.side==='home'?g.awayName:g.homeName,favoriteScore:input.favoriteScore,opponentScore:input.opponentScore,pregameSpread:p.favoriteSpread};
    }catch{}
    if(b)boundaries.push(b);
    result.pendingBoundaries[g.gameId].status=b?'frozen':'inference_unavailable';
    await storage.put('nfl-boundary-015:'+g.gameId,b??{status:'inference_unavailable',observedMs:receivedMs});
   }
   await Promise.all(oddsJobs);
   const rows=result.games.map(g=>({gameId:g.gameId,status:g.status,terminalVerified:g.terminalVerified,period:g.period,secondsLeft:g.secondsLeft,home:g.homeName,away:g.awayName,homeScore:g.homeScore,awayScore:g.awayScore,possession:g.possession==='home'?g.homeName:g.possession==='away'?g.awayName:null,down:g.down,distance:g.distance,yardsToGoal:g.yardsToGoal}));
   await storage.transaction(async tx=>{
    const latest=await tx.get(key);
    if(latest?.lastAttempt!==now)return;
    const next=merge(await tx.get(reg),'NFL',receivedMs,rows,boundaries);
    for(const g of result.games){
      const rec=next.games['NFL:'+g.gameId],fav=rec?.frozen?.ML?.favorite??rec?.frozen?.ATS?.favorite;
      if(!rec?.terminal||rec.settlement||!fav||!Number.isSafeInteger(g.q4MarginHome))continue;
      const side=fav===g.homeName?1:fav===g.awayName?-1:0;
      if(side){const m=side*g.q4MarginHome;rec.settlement={status:'PROVISIONAL_REGULATION_RESULT',margin:m,ML:m>0?'win':m<0?'loss':'tie',ATS:'NO_VERIFIED_MARKET',hypothetical:true};}
    }
    await tx.put(reg,next);
    await tx.put(key,result);
   });
   return {status:result.status,providerRequests:result.providerRequests,quotaRemaining:result.quotaRemaining,gameCount:result.games.length,clockSemanticsVerified:false};
  }
 }catch{result.status='request_or_schema_error';result.providerStatus=result.status;}
 await storage.transaction(async tx=>{if((await tx.get(key))?.lastAttempt===now)await tx.put(key,result)});
 return {status:result.status,providerRequests:result.providerRequests,quotaRemaining:result.quotaRemaining};
}
