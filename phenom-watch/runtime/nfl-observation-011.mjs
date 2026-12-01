// NFL scoreboard shadow observation — isolated storage, existing feed, no odds/inference calls.
export async function observeNfl(storage,request,now,normalize,merge,receivedClock=Date.now){
 const key='nfl-observation-007',reg='watch-lifecycle-010:NFL';
 if(!Number.isSafeInteger(now))throw Error('invalid timestamp');
 if(now<Date.parse('2026-12-04T01:15:00Z')||now>=Date.parse('2026-12-04T06:30:00Z'))return {status:'outside_test_window',providerRequests:0};
 const reservation=await storage.transaction(async tx=>{
  const p=await tx.get(key)||{};
  const day=new Date(now).toISOString().slice(0,10),same=p.quotaDay===day;
  if(p.inFlight&&now-p.lastAttempt<120000)return null;
  if(same&&(p.dailyAttempts>=100||p.quotaRemaining===0||['access_denied','rate_limited','quota_exhausted'].includes(p.status)))return null;
  const fast=(p.games??[]).some(g=>g.period===3);
  if(Number.isSafeInteger(p.lastAttempt)&&now-p.lastAttempt<(fast?60000:300000))return null;
  const next={...p,status:'observing',quotaDay:day,dailyAttempts:(same?p.dailyAttempts??0:0)+1,providerRequests:(p.providerRequests??0)+1,lastAttempt:now,inFlight:true,quotaRemaining:same?p.quotaRemaining??null:null};
  await tx.put(key,next);return next;
 });
 if(!reservation)return {status:'skipped_by_quota_or_cadence'};
 const result={...reservation,inFlight:false};
 try{
  const r=await request();
  result.httpStatus=r.status;
  const rem=r.headers.get('RateLimit-Remaining');
  if(rem!==null&&/^\d+$/.test(rem))result.quotaRemaining=Number(rem);
  if(r.status!==200){result.status=r.status===429?'rate_limited':[401,403].includes(r.status)?'access_denied':'provider_error';}
  else{
   const body=await r.json(),receivedMs=receivedClock();
   const games=normalize(body,receivedMs,'unverified'),raw=new Map(body.data.map(g=>['nfl:datasports:'+g.id,g]));
   result.games=games.map(g=>{
    const f=raw.get(g.gameId),name=t=>typeof t?.name==='string'?t.name.slice(0,128):null;
    const terminal=g.status==='finished'&&g.homeScore!==null&&g.awayScore!==null;
    return {...g,homeName:name(f?.home),awayName:name(f?.away),terminalVerified:terminal,clockEvidence:{playedSeconds:f?.clock?.playedSeconds??null,playedAt:f?.clock?.playedAt??null,periodLengthSeconds:f?.clock?.periodLengthSeconds??null,running:f?.clock?.running??null,periodStartedAt:f?.clock?.periodStartedAt??null}};
   });
   result.receivedMs=receivedMs;result.status='observing';result.clockSemanticsVerified=false;result.firstSnapVerified=false;
   const rows=result.games.map(g=>({gameId:g.gameId,status:g.status,terminalVerified:g.terminalVerified,period:g.period,secondsLeft:g.secondsLeft,home:g.homeName,away:g.awayName,homeScore:g.homeScore,awayScore:g.awayScore,possession:g.possession==='home'?g.homeName:g.possession==='away'?g.awayName:null,down:g.down,distance:g.distance,yardsToGoal:g.yardsToGoal}));
   await storage.transaction(async tx=>{
    const latest=await tx.get(key);
    if(latest?.lastAttempt!==now)return;
    await tx.put(reg,merge(await tx.get(reg),'NFL',receivedMs,rows,[]));
    await tx.put(key,result);
   });
   return {status:result.status,providerRequests:result.providerRequests,quotaRemaining:result.quotaRemaining,gameCount:result.games.length,clockSemanticsVerified:false};
  }
 }catch{result.status='request_or_schema_error';}
 await storage.transaction(async tx=>{if((await tx.get(key))?.lastAttempt===now)await tx.put(key,result)});
 return {status:result.status,providerRequests:result.providerRequests,quotaRemaining:result.quotaRemaining};
}
