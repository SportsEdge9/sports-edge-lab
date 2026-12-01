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

// User-approved commercial-break delay; recheck before invoking engines.
export function delayedBoundary(pending,g,input,now){
 if(pending?.status&&pending.status!=='pending')return {action:'none',record:pending};
 if(!pending){
  if(!input)return {action:'none',record:null};
  return {action:'wait',record:{status:'pending',boundaryCapturedMs:now,dueMs:now+60000,input}};
 }
 const missed=reason=>({action:'missed',record:{...pending,status:'missed',reason,closedMs:now}});
 if(g.period>=4||g.terminalVerified)return missed('Q4_OR_FINAL_ALREADY_OBSERVED');
 if(now>pending.dueMs+60000)return missed('DELAYED_WINDOW_EXPIRED');
 if(now<pending.dueMs)return {action:'wait',record:pending};
 if(!input||g.phase!=='break'||g.period!==3||g.secondsLeft!==0)return missed('BREAK_NOT_RECONFIRMED');
 const original=pending.input;
 for(const k of ['gameId','kickoffMs','pregameCaptureMs','pregameSpread','favoriteScore','opponentScore','possessionMatchesFavorite','down','distance','yardsToGoal']){
  if((original[k]??null)!==(input[k]??null))return missed('BOUNDARY_STATE_CHANGED');
 }
 return {action:'evaluate',record:pending,input:{...original,observedMs:now,boundaryCapturedMs:pending.boundaryCapturedMs}};
}
