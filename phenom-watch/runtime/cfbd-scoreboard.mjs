// CFBD v4/v5 documented scoreboard schema. No provider calls, no odds, no engine changes.
// Possession/spot aliases must be independently verified. Receipt time is NOT source event time.
function clockSeconds(clock) {
  if (typeof clock !== 'string' || !/^\d{1,2}:[0-5]\d$/.test(clock)) return null;
  const [m,s]=clock.split(':').map(Number);
  return m*60+s<=900?m*60+s:null;
}

function resolveTeam(token,home,away,aliases) {
  if(typeof token!=='string'||!token.trim())return null;
  const norm=s=>s.trim().toLowerCase().replace(/\s+/g,' ');
  const t=norm(token);
  const hits=[home,away].filter(team=>[team.name,...(Array.isArray(aliases?.[team.id])?aliases[team.id]:[])].some(a=>typeof a==='string'&&norm(a)===t));
  return hits.length===1?hits[0].id:null;
}

function parseSituation(situation,poss,home,away,aliases){
  if(typeof situation!=='string'||poss==null)return null;
  const match=situation.trim().match(/^([1-4])(?:st|nd|rd|th)\s*(?:&|and)\s*(\d{1,2}|goal)\s+at\s+(.+)$/i);
  if(!match)return null;
  const [,downToken,distanceToken,spot]=match;let yardsToGoal=null;
  if(/^(?:the )?(?:50|midfield)$/i.test(spot))yardsToGoal=50;
  else{
    const field=spot.match(/^(.+?)\s+(\d{1,2})$/);
    if(!field)return null;
    const side=resolveTeam(field[1],home,away,aliases);
    const yard=Number(field[2]);if(side===null||yard<1||yard>50)return null;
    yardsToGoal=side===poss?100-yard:yard;
  }
  const distance=distanceToken.toLowerCase()==='goal'?yardsToGoal:Number(distanceToken);
  if(!Number.isInteger(distance)||distance<1||distance>yardsToGoal)return null;
  return {down:Number(downToken),distance,yardsToGoal};
}

function normalizeScoreboardGame(raw,aliases={},receivedMs=null){
  if(!raw||!Number.isSafeInteger(raw.id)||raw.id<=0)return null;
  const validTeam=t=>t&&Number.isSafeInteger(t.id)&&t.id>0&&typeof t.name==='string'&&t.name.trim().length>0;
  const home=raw.homeTeam,away=raw.awayTeam;if(!validTeam(home)||!validTeam(away)||home.id===away.id)return null;
  const score=t=>Number.isSafeInteger(t.points)&&t.points>=0?t.points:null;
  const period=Number.isInteger(raw.period)&&raw.period>=1?raw.period:null;
  const possessionTeamId=resolveTeam(raw.possession,home,away,aliases);
  const situation=parseSituation(raw.situation,possessionTeamId,home,away,aliases);
  const clock=period!==null&&period<=4?clockSeconds(raw.clock):null;
  return {gameId:String(raw.id),status:raw.status,period,clockSeconds:clock,home:{id:home.id,name:home.name,points:score(home)},away:{id:away.id,name:away.name,points:score(away)},possessionTeamId,situation,receivedMs:Number.isSafeInteger(receivedMs)?receivedMs:null,sourceEventTime:null,firstQ4Snap:null,source:'CFBD_SCOREBOARD'};
}

function evaluateQ3Candidate(game,frozenFavorite){
  if(!game||game.status!=='in_progress'||game.period!==3||game.clockSeconds===null||game.home.points===null||game.away.points===null)return {status:'STATE_UNVERIFIED'};
  if(!frozenFavorite||frozenFavorite.gameId!==game.gameId||frozenFavorite.verifiedPregame!==true||typeof frozenFavorite.spread!=='number'||!Number.isFinite(frozenFavorite.spread)||frozenFavorite.spread>=0)return {status:'PREGAME_FAVORITE_UNVERIFIED'};
  const fav=[game.home,game.away].find(t=>t.id===frozenFavorite.teamId);
  if(!fav)return {status:'PREGAME_FAVORITE_UNVERIFIED'};
  const opp=fav.id===game.home.id?game.away:game.home;
  const deficit=opp.points-fav.points;
  if(deficit<1||deficit>21)return {status:'OUTSIDE_PRIMARY_DEFICIT',deficit};
  if(game.possessionTeamId===null)return {status:'POSSESSION_UNVERIFIED',deficit};
  if(game.possessionTeamId!==fav.id)return {status:'FAVORITE_NOT_IN_POSSESSION',deficit};
  return {status:'FOOTBALL_CANDIDATE',deficit,situation:game.situation,openingWindowVerified:false,automaticOddsAllowed:false};
}

function crossedQ3Checkpoints(previous,current){
  if(!previous||!current||previous.gameId!==current.gameId||previous.status!=='in_progress'||current.status!=='in_progress'||previous.period!==3||current.period!==3||previous.clockSeconds===null||current.clockSeconds===null||current.clockSeconds>=previous.clockSeconds)return [];
  return [480,240,120,60,0].filter(s=>previous.clockSeconds>s&&current.clockSeconds<=s).map(s=>({checkpointSeconds:s,observedSeconds:current.clockSeconds,exact:current.clockSeconds===s,openingWindowVerified:false}));
}

export {clockSeconds,resolveTeam,parseSituation,normalizeScoreboardGame,evaluateQ3Candidate,crossedQ3Checkpoints};
