import { inspectBoundary } from './q4-boundary-evidence.mjs';
import {prefixFeatures} from './cfbd-prefix-features.mjs';
import {normalizeScoreboardGame} from './cfbd-scoreboard.mjs';
import {provisionalFootballFit} from './scoreboard-pregame.mjs';
// One bounded Tier 2 entitlement observation; no odds requests, raw provider publication or live approvals.
async function probeTier2(storage,rows,request,now){
  const key="cfbd-tier2-043";
  const prior=await storage.get(key);
  if(prior)return prior;
  if(!Array.isArray(rows)||!Number.isSafeInteger(now))return {status:"awaiting_exact_q3_end",providerRequests:0};
  const candidates=rows.filter(r=>r&&r.status==="in_progress"&&r.period===3&&Number.isSafeInteger(r.id)&&r.id>0&&r.homeTeam?.classification==='fbs'&&r.awayTeam?.classification==='fbs');
  // Reserve the existing single request for an exact observed boundary, rather than spending it early in Q3.
  const state=await storage.get('cfbd-observation-041');
  const game=candidates.find(r=>r.clock==='0:00'&&candidates.filter(v=>v.id===r.id).length===1&&provisionalFootballFit(normalizeScoreboardGame(r,{},now),state?.frozenFavorites?.[String(r.id)],now).qualification==='PROVISIONAL_FOOTBALL_CANDIDATE');
  if(!game)return {status:"awaiting_exact_q3_end",providerRequests:0};
  const reserved=await storage.transaction(async tx=>{
    if(await tx.get(key))return false;
    await tx.put(key,{status:"reserved",providerRequests:1,attemptedAt:new Date(now).toISOString()});
    return true;
  });
  if(!reserved)return await storage.get(key);
  const result={status:"request_failed",providerRequests:1,attemptedAt:new Date(now).toISOString(),sourceTimingVerified:false,firstQ4SnapVerified:false};
  try{
    const r=await request(game.id);result.httpStatus=r.status;
    if(r.status===200){
      const data=await r.json();
      if(!data||data.id!==game.id||!Array.isArray(data.drives)||!Array.isArray(data.teams))result.status="unrecognized_payload";
      else{
        const plays=data.drives.flatMap(d=>Array.isArray(d?.plays)?d.plays:[]);
        result.status="authenticated_live_payload";
        result.periodPresent=Number.isInteger(data.period);
        result.situationPresent=typeof data.possession==="string"&&data.possession.trim().length>0&&Number.isInteger(data.down)&&Number.isInteger(data.distance)&&Number.isInteger(data.yardsToGoal);
        result.playCount=plays.length;
        const receivedMs=Date.now();result.boundary=inspectBoundary(game,data,receivedMs);
        const f=state?.frozenFavorites?.[String(game.id)];
        const prefix=prefixFeatures(game,data,f?.teamId,receivedMs);
        result.featureStatus=prefix.status;result.featureReason=prefix.reason??null;
        if(prefix.status==='provisional_cfbd_prefix_proxy')await storage.put('cfbd-prefix-proxy-061',prefix);
        result.wallClockCount=plays.filter(p=>typeof p?.wallClock==="string"&&Number.isFinite(Date.parse(p.wallClock))).length;
      }
    }else result.status=r.status===401||r.status===403?"access_denied":"provider_error";
  }catch{result.status="request_failed";}
  await storage.put(key,result);return result;
}
export {probeTier2};
