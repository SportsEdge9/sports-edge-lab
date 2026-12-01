// Optional pregame fallback from the documented CFBD scoreboard betting fields.
// A pre-kickoff receipt is not a provider quote timestamp, and the book is not named.
// Never feed these provisional records to frozen inference or certify opening-Q4 status.
function freezeScoreboardFavorites(previous,rows,now){
 const out=Object.create(null);
 for(const [id,f] of Object.entries(previous??{})){
  if(f&&Number.isSafeInteger(f.kickoffMs)&&now-f.kickoffMs<=86400000&&Object.keys(out).length<200)out[id]=f;
 }
 if(!Array.isArray(rows)||rows.length>1000||!Number.isSafeInteger(now))return out;
 const counts=new Map();for(const g of rows)if(Number.isSafeInteger(g?.id))counts.set(g.id,(counts.get(g.id)??0)+1);
 for(const g of rows){
  if(!Number.isSafeInteger(g?.id)||g.id<=0||counts.get(g.id)!==1||g.status!=='scheduled'||g.startTimeTBD!==false||g.period!==0)continue;
  const kickoff=Date.parse(g.startDate),h=g.homeTeam,a=g.awayTeam,b=g.betting;
  if(!Number.isSafeInteger(kickoff)||kickoff<=now||kickoff-now>604800000||h?.classification!=='fbs'||a?.classification!=='fbs'||!Number.isSafeInteger(h.id)||!Number.isSafeInteger(a.id)||h.id<=0||a.id<=0||h.id===a.id||typeof h.name!=='string'||typeof a.name!=='string')continue;
  // Require zero/null scores and American ML corroboration of the spread direction.
  if(![h.points,a.points].every(v=>v===0||v===null)||!Number.isFinite(b?.spread)||b.spread===0||Math.abs(b.spread)>70||b.spread*2!==Math.round(b.spread*2)||![b.homeMoneyline,b.awayMoneyline].every(v=>Number.isSafeInteger(v)&&Math.abs(v)>=100&&Math.abs(v)<=100000))continue;
  const prob=v=>v<0?-v/(-v+100):100/(v+100);
  const homeFav=b.spread<0;
  if(prob(b.homeMoneyline)===prob(b.awayMoneyline)||homeFav!==(prob(b.homeMoneyline)>prob(b.awayMoneyline)))continue;
  const id=String(g.id),prior=out[id];
  if(prior&&prior.captureMs>=now)continue;
  if(prior&&(prior.homeId!==h.id||prior.awayId!==a.id||prior.kickoffMs!==kickoff)){delete out[id];continue;}
  if(!prior&&Object.keys(out).length>=200)continue;
  out[id]={gameId:id,homeId:h.id,awayId:a.id,teamId:homeFav?h.id:a.id,favorite:homeFav?h.name:a.name,spread:-Math.abs(b.spread),kickoffMs:kickoff,captureMs:now,source:'CFBD_SCOREBOARD_PREGAME',bookmaker:null,sourceQuoteMs:null,verifiedPregame:false,observedBeforeScheduledKickoff:true,fbsVsFbs:true};
 }
 return out;
}
function provisionalFootballFit(game,record,now){
 const empty={favorite:null,pregameSpread:null,deficit:null,fit:null,grades:null,qualification:'PENDING_PREGAME_AND_BOUNDARY',marketStatus:'MARKET_PENDING'};
 if(!game||!record||record.gameId!==game.gameId||record.source!=='CFBD_SCOREBOARD_PREGAME'||record.observedBeforeScheduledKickoff!==true||record.fbsVsFbs!==true||record.homeId!==game.home.id||record.awayId!==game.away.id||!Number.isSafeInteger(record.captureMs)||!Number.isSafeInteger(record.kickoffMs)||record.captureMs>=record.kickoffMs||record.kickoffMs>now||!Number.isFinite(record.spread)||record.spread>=0||![game.home.id,game.away.id].includes(record.teamId))return empty;
 const favorite=game.home.id===record.teamId?game.home:game.away,opp=favorite===game.home?game.away:game.home;
 const deficit=[favorite.points,opp.points].every(v=>Number.isSafeInteger(v)&&v>=0)?opp.points-favorite.points:null;
 const result={...empty,favorite:favorite.name,pregameSpread:record.spread,pregameSource:'CFBD_SCOREBOARD_PREGAME',deficit,qualification:'PENDING_FOOTBALL_BOUNDARY'};
 if(deficit===null||deficit<1||deficit>21||game.possessionTeamId!==favorite.id||!game.situation)return result;
 const {down,distance,yardsToGoal}=game.situation;
 if(!Number.isInteger(down)||down<1||down>4||!Number.isInteger(distance)||distance<1||distance>100||!Number.isInteger(yardsToGoal)||yardsToGoal<0||yardsToGoal>100)return result;
 // Descriptive only, same WATCH weights; receipt time is not event freshness.
 const field=100-yardsToGoal,fieldValue=field>=75?95:field>=50?80:field>=25?65:40,distIndex=distance<=3?0:distance<=6?1:distance<=10?2:3;
 const joint=[[98,90,80,65],[90,80,65,40],[80,60,40,20],[55,35,15,5]][down-1][distIndex];
 const round=x=>{const n=Math.floor(x);return Math.abs(x-n-.5)<1e-9?n+n%2:Math.round(x)};
 const grade=x=>x>=85?'A':x>=70?'B':x>=55?'C':x>=40?'D':'F';
 const prg=round(.55*75+.45*joint),fit=round(.65*prg+.35*fieldValue);
 return {...result,fit,grades:{possession:grade(75),field:grade(fieldValue),down:grade([95,75,50,20][down-1]),distance:grade([95,80,60,30][distIndex]),PRG:grade(prg),PFG:grade(fit)},qualification:'PROVISIONAL_FOOTBALL_CANDIDATE'};
}
export {freezeScoreboardFavorites,provisionalFootballFit};
