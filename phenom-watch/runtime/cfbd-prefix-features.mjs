// Provisional CFBD prefix feature adapter. No new provider requests.
// Uses the frozen 50/70/100 success formula, but CFBD statYardage and
// rushPass are proxies for the original cfbfastR receiving/rushing/sack flags.
import {inspectBoundary} from './q4-boundary-evidence.mjs';
const mean=a=>a.length?a.reduce((s,x)=>s+x,0)/a.length:null;
const ordinary=new Set(['rush','rushing touchdown','pass reception','pass reception touchdown','passing touchdown','pass incompletion','sack','sack touchdown','interception','interception return','interception return touchdown','pass interception','pass interception return','pass interception return touchdown','fumble recovery (opponent)','fumble recovery (opponent) touchdown','fumble recovery (own)','fumble recovery (own) touchdown','fumble return touchdown']);
const turnover=t=>t.includes('interception')||t.startsWith('fumble recovery (opponent)')||t==='fumble return touchdown'||t==='sack touchdown';
function prefixFeatures(game,body,favoriteId,receivedMs){
 const rejected=reason=>({status:'prefix_proxy_unavailable',reason});
 if(inspectBoundary(game,body,receivedMs).status!=='corroborated_boundary_observation')return rejected('boundary_mismatch');
 const ids=[game.homeTeam.id,game.awayTeam.id];if(!ids.includes(favoriteId))return rejected('favorite_identity');
 const seen=new Set(),teams=new Map(ids.map(id=>[id,[]]));
 for(const d of body.drives)for(const p of d.plays){
  if(typeof p.id!=='string'||!p.id||seen.has(p.id))return rejected('duplicate_or_missing_play_id');seen.add(p.id);
  if(p.rushPass==='other')continue;
  if(!['pass','rush'].includes(p.rushPass)||!ids.includes(p.teamId)||p.teamId!==d.offenseId)return rejected('play_identity_or_class');
  const t=typeof p.playType==='string'?p.playType.toLowerCase().trim():'';
  if(!ordinary.has(t)||!Number.isFinite(p.yardsGained)||Math.abs(p.yardsGained)>100||!Number.isInteger(p.down)||p.down<1||p.down>4||!Number.isInteger(p.distance)||p.distance<1||p.distance>100)return rejected('unmapped_scrimmage_play');
  const sack=t==='sack'||t==='sack touchdown';if(sack&&p.rushPass!=='pass')return rejected('sack_class');
  const yards=t.includes('interception')||t==='pass incompletion'?0:sack?-Math.abs(p.yardsGained):p.yardsGained;
  teams.get(p.teamId).push({period:p.period,down:p.down,pass:p.rushPass==='pass',sack:Number(sack),turnover:Number(turnover(t)),yards,success:Number(yards>=p.distance*[0,.5,.7,1,1][p.down])});
 }
 const f=teams.get(favoriteId),o=teams.get(ids.find(id=>id!==favoriteId)),q3=f.filter(p=>p.period===3);
 const features={fav_yards:mean(f.map(p=>p.yards)),fav_success:mean(f.map(p=>p.success)),fav_thirdconv:mean(f.filter(p=>p.down===3).map(p=>p.success)),fav_sack:mean(f.filter(p=>p.pass).map(p=>p.sack)),opp_sack:mean(o.filter(p=>p.pass).map(p=>p.sack)),fav_is_pos_team_turnover:mean(f.map(p=>p.turnover)),opp_is_pos_team_turnover:mean(o.map(p=>p.turnover)),fav_q3_yp:mean(q3.map(p=>p.yards)),fav_q3_success:mean(q3.map(p=>p.success))};
 if(!Object.values(features).every(Number.isFinite))return rejected('insufficient_denominators');
 return {status:'provisional_cfbd_prefix_proxy',gameId:String(game.id),favoriteId,receivedMs,features,playCounts:{favorite:f.length,opponent:o.length,favoriteQ3:q3.length},certified:false};
}
export {prefixFeatures};
