// Docs-based provisional clock and pregame mapping. No verified first-snap assertion or model changes.
export function provisionalNflClock(game,raw){
 if(game.period!==3&&game.period!==4)return null;
 if(game.period===3&&game.phase==='break'&&game.status==='inprogress')return 0;
 const c=raw?.clock,ms=Date.parse(c?.playedAt),p=c?.playedSeconds;
 if(game.phase!=='inprogress'||!Number.isSafeInteger(p)||c?.periodLengthSeconds!==900||!Number.isFinite(ms)||ms>game.receivedMs||game.receivedMs-ms>30000)return null;
 if(Number.isFinite(Date.parse(c.periodStartedAt))&&ms<Date.parse(c.periodStartedAt))return null;
 const vals=[p,p-(game.period-1)*900].filter(x=>x>=0&&x<=900);
 // Do not extrapolate. Only use the unambiguous observed reading.
 return vals.length===1?900-vals[0]:null;
}
export function mapPregame(game,records){
 const norm=s=>typeof s==='string'?s.trim().toLowerCase().replace(/\s+/g,' '):'';
 if(!game.homeName||!game.awayName||!Number.isSafeInteger(game.kickoffMs))return null;
 const matches=(records??[]).filter(r=>norm(r.home)===norm(game.homeName)&&norm(r.away)===norm(game.awayName)&&Number.isSafeInteger(r.kickoffMs)&&Math.abs(r.kickoffMs-game.kickoffMs)<=30*60000&&Number.isSafeInteger(r.captureMs)&&r.captureMs<Math.min(r.kickoffMs,game.kickoffMs)&&r.source==='THE_ODDS_API_FANDUEL'&&r.market==='FULL_GAME_PREGAME_SPREAD'&&Number.isFinite(r.favoriteSpread)&&r.favoriteSpread<0);
 if(matches.length!==1)return null;
 const r=matches[0],side=norm(r.favorite)===norm(game.homeName)?'home':norm(r.favorite)===norm(game.awayName)?'away':null;
 return side?{...r,side}:null;
}
export function boundaryInput(g,p,previous,seenQ4){
 if(!p||!previous||previous.gameId!==g.gameId||previous.period!==3||previous.receivedMs>=g.receivedMs||seenQ4||g.period!==3||g.phase!=='break'||g.status!=='inprogress'||g.secondsLeft!==0||g.possession!==p.side)return null;
 const fav=p.side==='home'?g.homeScore:g.awayScore,opp=p.side==='home'?g.awayScore:g.homeScore;
 if(!Number.isSafeInteger(fav)||!Number.isSafeInteger(opp)||opp-fav<1||opp-fav>21)return null;
 // A source-reported break is NOT independent verification of the opening possession or first snap.
 const scores=[g.homePeriods,g.awayPeriods],totals=[g.homeScore,g.awayScore];
 if(scores.some((s,i)=>![1,2,3].every(k=>Number.isSafeInteger(s?.[k]))||[1,2,3].reduce((n,k)=>n+s[k],0)!==totals[i]||!(s[4]===null||s[4]===0)))return null;
 return {source:'DATASPORTS_SCOREBOARD',gameId:g.gameId,period:3,secondsLeft:0,firstSnapVerified:false,knownQ4Play:false,possessionMatchesFavorite:true,observedMs:g.receivedMs,pregameCaptureMs:p.captureMs,kickoffMs:g.kickoffMs,favoriteScore:fav,opponentScore:opp,pregameSpread:p.favoriteSpread,down:g.down,distance:g.distance,yardsToGoal:g.yardsToGoal};
}

// Immediate evaluation from captured Q3 boundary; timing is an audit flag.
export function delayedBoundary(pending,g,input,now){
 if(pending?.status&&pending.status!=='pending')return {action:'none',record:pending};
 // No artificial waiting. An already captured Q3 boundary remains usable after Q4 begins.
 const original=pending?.input??input;
 if(!original)return {action:'none',record:null};
 const captured=pending?.boundaryCapturedMs??original.observedMs;
 if(!Number.isSafeInteger(captured)||captured>now||original.gameId!==g.gameId)return {action:'none',record:pending??null};
 const record={status:'pending',boundaryCapturedMs:captured,dueMs:captured,input:original};
 return {action:'evaluate',record,input:{...original,boundaryCapturedMs:captured,executionObservationMs:now,observedMs:now,executionPeriod:g.period??null,executionSecondsLeft:g.secondsLeft??null,timingStatus:g.period>=4||g.terminalVerified?'Q4_OR_LATER_OBSERVED':'Q3_BREAK_OBSERVED'}};
}
