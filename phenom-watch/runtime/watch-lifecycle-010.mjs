// Shared additive observation lifecycle. No provider calls, model changes or approval authority.
export function mergeWatchLifecycle(prior, sport, observedMs, rows, boundaries=[]){
 if(!['NFL','NCAA'].includes(sport)||!Number.isSafeInteger(observedMs)||!Array.isArray(rows)||!Array.isArray(boundaries))throw Error('invalid lifecycle input');
 const state=prior?JSON.parse(JSON.stringify(prior)):{schema:'watch-lifecycle-v1',sport,games:{}};
 if(state.sport!==sport)throw Error('sport mismatch');
 const idOk=id=>typeof id==='string'&&/^[A-Za-z0-9:_-]{1,128}$/.test(id);
 const num=x=>Number.isSafeInteger(x)?x:null;
 const text=x=>typeof x==='string'?x.slice(0,128):null;
 const seen=new Set();
 for(const row of rows){
  if(!idOk(row.gameId)||seen.has(row.gameId))throw Error('duplicate/invalid game');seen.add(row.gameId);
  const k=sport+':'+row.gameId,p=state.games[k];
  if(p?.terminal||p?.live?.observedMs>=observedMs)continue;
  const terminal=row.terminalVerified===true&&['final','finished','completed','closed','canceled','cancelled'].includes(row.status);
  const entering=row.period===3&&Number.isInteger(row.secondsLeft)&&row.secondsLeft>=0&&row.secondsLeft<=480;
  const openingCandidate=sport==='NFL'&&row.period===4&&row.secondsLeft===900&&boundaries.some(b=>b.gameId===row.gameId&&b.observedMs===observedMs&&b.boundaryEvidence==='Q4_15_00_REPORTED'&&b.status==='provisional_observed_boundary'&&b.certified===false);
  if(!p&&!entering&&!openingCandidate)continue;
  if(!terminal&&p&&Number.isInteger(p.live.period)&&(!Number.isInteger(row.period)||row.period<p.live.period))continue;
  const live={observedMs,status:text(row.status),period:num(row.period),secondsLeft:num(row.secondsLeft),home:text(row.home),away:text(row.away),homeScore:num(row.homeScore),awayScore:num(row.awayScore),possession:text(row.possession),down:num(row.down),distance:num(row.distance),yardsToGoal:num(row.yardsToGoal),fit:num(row.fit)??p?.live?.fit??null};
  state.games[k]={gameId:row.gameId,live,frozen:p?.frozen??{},terminal:terminal?{status:row.status,observedMs}:null};
 }
 // Only accept immutable original boundary outputs associated with the exact current observation.
 for(const b of boundaries){
  if(!idOk(b.gameId)||b.observedMs!==observedMs||b.status!=='provisional_observed_boundary'||b.certified!==false||b.firstSnapVerified!==false||b.approvalEnabled!==false)continue;
  const g=state.games[sport+':'+b.gameId];
  if(!g||g.live.observedMs!==observedMs)continue;
  const exactBreak=!g.terminal&&g.live.period===3&&g.live.secondsLeft===0;
  const capturedEarlier=sport==='NFL'&&Number.isSafeInteger(b.boundaryCapturedMs)&&b.boundaryCapturedMs<=observedMs&&b.timingStatus==='Q4_OR_LATER_OBSERVED'&&(g.live.period>=4||g.terminal);
  if(!exactBreak&&!capturedEarlier)continue;
  for(const track of ['ML','ATS']){
   if(g.frozen[track]||!b[track]||typeof b[track]!=='object')continue;
   g.frozen[track]={track,evidenceStatus:'PROVISIONAL',boundaryMs:sport==='NFL'&&Number.isSafeInteger(b.boundaryCapturedMs)?b.boundaryCapturedMs:b.observedMs,executionObservationMs:b.observedMs,timingStatus:sport==='NFL'?(b.timingStatus??'Q3_BREAK_OBSERVED'):null,boundaryEvidence:sport==='NFL'?b.boundaryEvidence??null:null,executionPeriod:sport==='NFL'?b.executionPeriod??g.live.period:null,executionSecondsLeft:sport==='NFL'?b.executionSecondsLeft??g.live.secondsLeft:null,freezeMs:Number.isSafeInteger(b.freezeMs)&&b.freezeMs>=b.observedMs?b.freezeMs:null,output:JSON.parse(JSON.stringify(b[track])),favorite:text(b.favorite),opponent:text(b.opponent),favoriteScore:num(b.favoriteScore),opponentScore:num(b.opponentScore),pregameSpread:Number.isFinite(b.pregameSpread)?b.pregameSpread:null,grades:b.grades??null,fit:num(b.fit),marketStatus:'MARKET_PENDING',firstSnapVerified:false};
  }
 }
 return state;
}
export function lifecycleView(state,now){
 const active=[],history=[];
 for(const g of Object.values(state?.games??{})){
  const hasFrozen=Boolean(g.frozen?.ML||g.frozen?.ATS),stale=g.live.observedMs>now||now-g.live.observedMs>90000;
  const row={...g,hasFrozen,stale};
  if(g.terminal){if(hasFrozen)history.push(row);continue;}
  if(hasFrozen||(!stale&&g.live.period===3&&Number.isInteger(g.live.secondsLeft)&&g.live.secondsLeft>=0&&g.live.secondsLeft<=480))active.push(row);
 }
 active.sort((a,b)=>Number(b.hasFrozen)-Number(a.hasFrozen)||(b.live.fit??-1)-(a.live.fit??-1)||a.gameId.localeCompare(b.gameId));
 return {active:active.map((g,i)=>({...g,rank:i+1})),history,hasFrozen:active.some(g=>g.hasFrozen),standbyEligible:active.length===0};
}
