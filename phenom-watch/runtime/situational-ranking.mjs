// Staging-only observational ranking. Mirrors descriptive WATCH core weights; no probability, market, approval, or live enrollment logic. Input flags require independent evidence. Not a replacement for protected engines.
function halfEven(x){const n=Math.floor(x),d=x-n;return Math.abs(d-.5)<1e-9?n+(n%2):Math.round(x);}
function grade(x){return x==null?'N/V':x>=85?'A':x>=70?'B':x>=55?'C':x>=40?'D':'F';}
function rankSituations(games,now){
  if(!Array.isArray(games)||!Number.isSafeInteger(now))throw Error('invalid input');
  const ids=new Set(),out=[];
  for(const g of games){
    if(typeof g?.gameId!=='string'||!g.gameId||ids.has(g.gameId))throw Error('invalid or duplicate game id');ids.add(g.gameId);
    const f=g.frozenFavorite,teams=[g.home,g.away],fav=teams.find(t=>t?.id===f?.teamId),opp=teams.find(t=>t&&t.id!==fav?.id);
    const pregame=!!(fav&&opp&&f.gameId===g.gameId&&f.verifiedPregame===true&&f.fbsVsFbs===true&&Number.isFinite(f.spread)&&f.spread<0&&Number.isSafeInteger(f.quoteMs)&&Number.isSafeInteger(f.kickoffMs)&&f.quoteMs<f.kickoffMs&&f.kickoffMs<=now);
    const scores=pregame&&[fav.points,opp.points].every(v=>Number.isSafeInteger(v)&&v>=0);
    const deficit=scores?opp.points-fav.points:null;
    const clock=g.period===3&&Number.isInteger(g.clockSeconds)&&g.clockSeconds>=0&&g.clockSeconds<=900;
    const freshness=Number.isSafeInteger(g.sourceEventMs)&&g.sourceEventMs<=now&&now-g.sourceEventMs<=30000;
    const situation=g.situation,field=Number.isInteger(situation?.yardsToGoal)&&situation.yardsToGoal>=0&&situation.yardsToGoal<=100?100-situation.yardsToGoal:null;
    const down=Number.isInteger(situation?.down)&&situation.down>=1&&situation.down<=4?situation.down:null;
    const dist=Number.isInteger(situation?.distance)&&situation.distance>=1&&situation.distance<=100?situation.distance:null;
    const possession=pregame&&[fav.id,opp.id].includes(g.possessionTeamId)&&['strict','corroborated'].includes(g.possessionConfidence)?g.possessionTeamId:null;
    const pv=possession===null?null:possession===fav.id?(g.possessionConfidence==='strict'?100:75):0;
    const fv=field===null||pv===null||pv===0?null:field>=75?95:field>=50?80:field>=25?65:40;
    const dv=down===null?null:[95,75,50,20][down-1];
    const zv=dist===null?null:dist<=3?95:dist<=6?80:dist<=10?60:30;
    const joint=down===null||dist===null?null:[[98,90,80,65],[90,80,65,40],[80,60,40,20],[55,35,15,5]][down-1][dist<=3?0:dist<=6?1:dist<=10?2:3];
    const prg=pv===null||joint===null||!freshness||g.contradiction!==false?null:halfEven(.55*pv+.45*joint);
    const pfg=prg===null||fv===null||!scores||deficit<1||deficit>21?null:halfEven(.65*prg+.35*fv);
    let status='UNRESOLVED';
    if(g.status==='completed')status='COMPLETED';
    else if(g.period===4||g.firstSnapStatus==='STARTED')status='MISSED';
    else if(pregame&&scores&&clock&&freshness&&g.contradiction===false&&g.status==='in_progress'){
      if(deficit>21)status='EXPLORATORY';else if(deficit<=0)status='NOT_TRAILING';
      else if(g.clockSeconds===0&&g.openingBoundaryVerified===true&&g.firstSnapStatus==='NOT_STARTED'&&g.openingPossessionConfirmed===true&&g.possessionConfidence==='strict'&&possession===fav.id&&field!==null&&down!==null&&dist!==null)status='QUALIFIED_PENDING_SNAP_RECONCILIATION';
      else if(g.clockSeconds===0)status='UNRESOLVED';else if(g.clockSeconds<=120)status='IMMINENT';else if(g.clockSeconds<=300)status='DEVELOPING';else status='OUTSIDE_WINDOW';
    }
    out.push({gameId:g.gameId,status,deficit,fit:pfg,grades:{possession:grade(pv),field:grade(fv),down:grade(dv),distance:grade(zv),joint:grade(joint),PRG:grade(prg),PFG:grade(pfg)},clockSeconds:clock?g.clockSeconds:null,automaticOddsAllowed:false,enrollmentAllowed:false});
  }
  const order=['QUALIFIED_PENDING_SNAP_RECONCILIATION','IMMINENT','DEVELOPING','UNRESOLVED','EXPLORATORY','OUTSIDE_WINDOW','NOT_TRAILING','MISSED','COMPLETED'];
  return out.sort((a,b)=>order.indexOf(a.status)-order.indexOf(b.status)||(b.fit??-1)-(a.fit??-1)||(a.clockSeconds??999)-(b.clockSeconds??999)||a.gameId.localeCompare(b.gameId));
}
export {rankSituations};
