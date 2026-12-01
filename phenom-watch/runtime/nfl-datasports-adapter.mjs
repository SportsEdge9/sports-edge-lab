// NFL WATCH provider adapter — docs-based, shadow only. No network calls or automatic approvals.
export function normalizeNflBoard(payload,receivedMs,clockMode='unverified'){
 if(!Number.isSafeInteger(receivedMs)||!Array.isArray(payload?.data))throw Error('invalid board');
 const side=x=>x==='home'||x==='away'?x:null;
 const integer=(v,min,max)=>Number.isSafeInteger(v)&&v>=min&&v<=max?v:null;
 const score=v=>integer(v,0,200);
 const periodScore=s=>Object.fromEntries([1,2,3,4].map(p=>[p,score(s?.periods?.['period'+p])]));
 const seen=new Set(),games=[];
 for(const f of payload.data){
  if(f?.sport!=='american-football'||f?.league?.id!==201295)continue;
  if(!Number.isSafeInteger(f.id)||f.id<=0||seen.has(f.id)||!Number.isSafeInteger(f.home?.id)||!Number.isSafeInteger(f.away?.id)||f.home.id===f.away.id)throw Error('invalid NFL identity');
  seen.add(f.id);
  const period=/^period[1-4]$/.test(f.status?.period)?Number(f.status.period.slice(6)):null;
  const c=f.clock||{}, d=f.downAndDistance||{},poss=side(d.possession),ballOn=side(d.ballOn),yardLine=integer(d.yardLine,0,50);
  const playedAt=Date.parse(c.playedAt),played=integer(c.playedSeconds,0,3600);
  let secondsLeft=null;
  // Never extrapolate a stopped clock or guess whether the elapsed reading is cumulative.
  if(period&&played!==null&&Number.isFinite(playedAt)&&playedAt<=receivedMs&&receivedMs-playedAt<=30000&&c.periodLengthSeconds===900){
   const elapsed=clockMode==='cumulative'?played-(period-1)*900:clockMode==='period_elapsed'?played:null;
   if(elapsed!==null&&elapsed>=0&&elapsed<=900)secondsLeft=900-elapsed;
  }
  const home=periodScore(f.homeScore),away=periodScore(f.awayScore);
  const complete=[1,2,3,4].every(p=>home[p]!==null&&away[p]!==null);
  games.push({gameId:'nfl:datasports:'+f.id,homeId:f.home.id,awayId:f.away.id,kickoffMs:Number.isFinite(Date.parse(f.startTime))?Date.parse(f.startTime):null,receivedMs,period,status:f.status?.type??null,phase:f.status?.phase??null,secondsLeft,clockSourceMs:Number.isFinite(playedAt)?playedAt:null,homeScore:score(f.homeScore?.current),awayScore:score(f.awayScore?.current),possession:poss,down:integer(d.down,1,4),distance:integer(d.yardsToGo,0,100),yardsToGoal:poss&&ballOn&&yardLine!==null?(poss===ballOn?100-yardLine:yardLine):null,playType:d.playType??null,homePeriods:home,awayPeriods:away,q4MarginHome:f.status?.type==='finished'&&complete&&f.awarded===false?home[4]-away[4]:null,openingPossessionConfirmed:false,firstSnapVerified:false});
 }
 return games;
}
export function scanLandmarks(previous,current,already=[]){
 if(!current||!Number.isSafeInteger(current.receivedMs)||current.period!==3||current.secondsLeft===null)return [];
 const upper=previous?.gameId===current.gameId&&previous.period===3&&Number.isFinite(previous.secondsLeft)&&previous.receivedMs<current.receivedMs?previous.secondsLeft:null;
 // Missed checkpoints are not backfilled. A later snapshot is labeled at its actual clock.
 const thresholds=[480,240,120,60,0];
 return thresholds.filter(t=>!already.includes(t)&&current.secondsLeft<=t&&(upper===null?current.secondsLeft===t:upper>t)).map(t=>({threshold:t,actualSecondsLeft:current.secondsLeft,status:current.secondsLeft===t?'observed_at_landmark':'crossed_between_observations',finalQualification:false}));
}
