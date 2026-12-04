import {pregameWindow} from './nfl-monitor-window-082.mjs';
// NFL pregame single-attempt capture; existing odds account, no Q4 market requests.
export function parsePregameOdds(body,now){
 if(!Array.isArray(body)||!Number.isSafeInteger(now))throw Error('invalid odds payload');
 const out=[],ids=new Set();
 for(const g of body){
  if(g?.sport_key!=='americanfootball_nfl'||typeof g.id!=='string'||ids.has(g.id))continue;
  ids.add(g.id);
  const kick=Date.parse(g.commence_time);
  if(!Number.isFinite(kick)||kick<=now||kick-now>36*3600000||typeof g.home_team!=='string'||typeof g.away_team!=='string'||g.home_team===g.away_team)continue;
  const book=g.bookmakers?.find(b=>b.key==='fanduel'),m=book?.markets?.find(m=>m.key==='spreads');
  const timestamp=Date.parse(m?.last_update??book?.last_update);
  if(!Number.isFinite(timestamp)||timestamp>now||now-timestamp>30*60000||m?.outcomes?.length!==2)continue;
  const h=m.outcomes.find(x=>x.name===g.home_team),a=m.outcomes.find(x=>x.name===g.away_team);
  if(!Number.isFinite(h?.point)||!Number.isFinite(a?.point)||h.point!==-a.point||h.point*2!==Math.round(h.point*2))continue;
  out.push({oddsGameId:g.id,home:g.home_team,away:g.away_team,kickoffMs:kick,captureMs:now,sourceQuoteMs:timestamp,homeSpread:h.point,awaySpread:a.point,favorite:h.point<0?g.home_team:a.point<0?g.away_team:null,favoriteSpread:-Math.abs(h.point),source:'THE_ODDS_API_FANDUEL',market:'FULL_GAME_PREGAME_SPREAD'});
 }
 return out;
}
export async function captureNflPregame(storage,request,now){
 const key='nfl-pregame-012';
 const window=pregameWindow(now);
 if(!window)return {status:'outside_pregame_window',providerRequests:0};
 const claimed=await storage.transaction(async tx=>{const prior=await tx.get(key);
 if(prior?.windowId===window.id||(!prior?.windowId&&prior?.captureMs>=window.preStart&&prior?.captureMs<window.preEnd))return false;
 if(prior)await tx.put(key+':archive:'+(prior.windowId??'2026-12-03'),prior);
 await tx.put(key,{windowId:window.id,status:'reserved',providerRequests:1,captureMs:now});return true;});
 if(!claimed)return await storage.get(key);
 const result={windowId:window.id,status:'request_failed',providerRequests:1,captureMs:now,records:[]};
 try{const r=await request();result.httpStatus=r.status;const credits=r.headers?.get('x-requests-remaining');result.remaining=typeof credits==='string'&&/^\d{1,6}$/.test(credits)?Number(credits):null;if(r.status===200){result.records=parsePregameOdds(await r.json(),now);result.status=result.records.length?'pregame_captured':'no_valid_pregame_spreads';}else result.status=r.status===429?'rate_limited':[401,403].includes(r.status)?'access_denied':'provider_error';}catch{}
 await storage.put(key,result);return result;
}
