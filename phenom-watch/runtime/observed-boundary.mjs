import {normalizeScoreboardGame} from './cfbd-scoreboard.mjs';
import {provisionalFootballFit} from './scoreboard-pregame.mjs';
// Separate observation-only inference. No sportsbook request, no certified enrollment, no source-time fabrication.
async function runObservedBoundary(storage,rows,observedMs,service,now){
 if(!Array.isArray(rows)||rows.length>1000||!Number.isSafeInteger(observedMs)||!Number.isSafeInteger(now)||observedMs>now||now-observedMs>30000)return {status:'input_unavailable'};
 const state=await storage.get('cfbd-observation-041');
 const prefix=await storage.get('cfbd-prefix-proxy-061');
 const key='observed-boundaries-058';
 const existing=await storage.get(key)||{records:{},q4Seen:{}};
 const ids=new Map();for(const g of rows)if(Number.isSafeInteger(g?.id))ids.set(g.id,(ids.get(g.id)??0)+1);
 // Record reported Q4 even when it is not a candidate; never re-enter on a feed rollback.
 const q4Seen={...existing.q4Seen};for(const g of rows)if(Number.isSafeInteger(g?.id)&&Number.isInteger(g.period)&&g.period>=4)q4Seen[String(g.id)]=true;
 await storage.transaction(async tx=>{const current=await tx.get(key)||{records:{},q4Seen:{}};await tx.put(key,{records:current.records,q4Seen:{...current.q4Seen,...q4Seen}})});
 if(!service||typeof service.evaluateObservedBoundary!=='function')return {status:'binding_pending'};
 let attempted=0;
 for(const raw of rows){
  if(attempted>=8||raw?.status!=='in_progress'||raw.period!==3||raw.clock!=='0:00'||ids.get(raw.id)!==1||q4Seen[String(raw.id)]||raw.homeTeam?.classification!=='fbs'||raw.awayTeam?.classification!=='fbs')continue;
  const game=normalizeScoreboardGame(raw,{},observedMs);if(!game)continue;
  const f=state?.frozenFavorites?.[game.gameId],fit=provisionalFootballFit(game,f,now);
  if(fit.qualification!=='PROVISIONAL_FOOTBALL_CANDIDATE'||!f||!game.situation)continue;
  const favorite=game.home.id===f.teamId?game.home:game.away,opp=favorite===game.home?game.away:game.home;
  const id=game.gameId,claimed=await storage.transaction(async tx=>{
   const current=await tx.get(key)||{records:{},q4Seen:{}};
   if(current.records[id]||current.q4Seen[id]||Object.keys(current.records).length>=100)return false;
   current.records[id]={status:'reserved',observedMs};await tx.put(key,current);return true;
  });
  if(!claimed)continue;attempted++;
  const x={gameId:id,source:'CFBD_SCOREBOARD',pregameSource:'CFBD_SCOREBOARD_PREGAME',fbsVsFbs:true,period:3,clockSeconds:0,possessionMatchesFavorite:game.possessionTeamId===favorite.id,knownQ4Play:false,observedMs,pregameCaptureMs:f.captureMs,kickoffMs:f.kickoffMs,favoriteScore:favorite.points,opponentScore:opp.points,pregameSpread:f.spread,down:game.situation.down,distance:game.situation.distance,yardsToGoal:game.situation.yardsToGoal,home:typeof raw.neutralSite==='boolean'?(raw.neutralSite?0:Number(favorite===game.home)):null,neutral:typeof raw.neutralSite==='boolean'?Number(raw.neutralSite):null};
  if(prefix?.gameId===id&&prefix.favoriteId===favorite.id&&prefix.receivedMs>=observedMs&&prefix.receivedMs<=now&&now-prefix.receivedMs<=30000)x.prefixProxy=prefix;
  let record={status:'unavailable',observedMs};
  try{
   const p=await service.evaluateObservedBoundary(x);
   if(p?.status==='provisional_observed_boundary'&&p.certified===false&&p.approvalEnabled===false&&p.gameId===id){
    const ml=p.ML,validProb=q=>q&&['win','loss','tie'].every(k=>Number.isFinite(q[k])&&q[k]>=0&&q[k]<=1)&&Math.abs(q.win+q.loss+q.tie-1)<1e-8;
    const validML=['historical_baseline_only','provisional_matchup_proxy'].includes(ml?.status)&&validProb(ml);const validProxy=x.prefixProxy&&ml?.status==='provisional_matchup_proxy'&&validProb(ml.direct)&&validProb(ml.hurdle);const publicProb=q=>({win:q.win,loss:q.loss,tie:q.tie});
    const margins=Object.values(p.ATS?.models??{}).map(v=>v?.marginMean).filter(v=>Number.isFinite(v)&&Math.abs(v)<=100);
    record={status:'provisional_observed_boundary',gameId:id,observedMs,favorite:favorite.name,opponent:opp.name,favoriteScore:favorite.points,opponentScore:opp.points,pregameSpread:f.spread,deficit:fit.deficit,fit:fit.fit,grades:fit.grades,ML:validML?{status:validProxy?'provisional_matchup_proxy':'historical_baseline_only',...publicProb(ml),...(validProxy?{direct:publicProb(ml.direct),hurdle:publicProb(ml.hurdle)}:{})}:null,ATS:p.ATS?.status==='provisional_margin'&&margins.length?{status:'provisional_margin',featureStatus:x.prefixProxy&&p.ATS.featureStatus==='cfbd_prefix_proxy'?'cfbd_prefix_proxy':'context_only',minimum:Math.min(...margins),maximum:Math.max(...margins),modelCount:margins.length}:null,certified:false,firstSnapVerified:false,approvalEnabled:false,marketStatus:'MARKET_PENDING'};
   }
  }catch{}
  await storage.transaction(async tx=>{const current=await tx.get(key);if(current?.records[id]?.status==='reserved'){current.records[id]=record;await tx.put(key,current)}});
 }
 return {status:'observed_boundary_processed',attempted};
}
export {runObservedBoundary};
