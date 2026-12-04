import {runPregame,pregameStatus} from './ncaa-pregame-083.mjs';
import {currentWindow,belongsToWindow} from './nfl-monitor-window-082.mjs';
import {nflQ4Status} from './nfl-q4-auto-081.mjs';
import {autoCapture as autoNcaaQ4Capture,autoStatus as autoNcaaQ4Status} from './ncaa-q4-auto-069.mjs';
import {updateMapping as updateNcaaQ4Mapping,mappingStatus as ncaaQ4MappingStatus} from './ncaa-q4-mapping-068.mjs';
import {preflight as ncaaQ4Preflight,preflightStatus as ncaaQ4PreflightStatus} from './ncaa-q4-preflight-065.mjs';
import { replayFixture } from './nfl-cloud-replay-014.mjs';
import { captureNflPregame } from './nfl-pregame-012.mjs';
import { observeNfl } from './nfl-observation-011.mjs';
import { normalizeNflBoard } from './nfl-datasports-adapter.mjs';
import { mergeWatchLifecycle, lifecycleView } from './watch-lifecycle-010.mjs';
import { normalizeScoreboardGame } from './cfbd-scoreboard.mjs';
import { runObservedBoundary } from './observed-boundary.mjs';
import { watchSnapshot } from './watch-snapshot.mjs';
import { engineReplay } from './engine-bridge.mjs';
// Private, one-shot authenticated CFBD staging probe. No odds calls or game data publication.
import { observe, publicStatus } from './cfbd-observation.mjs';
import { probeTier2 } from './cfbd-tier2.mjs';
import { metadataProbe } from './odds-metadata.mjs';
import { pregameProbe } from './pregame-schema.mjs';
export const PROBE_KEY='cfbd-probe-040';
export const EXPIRES=Date.parse('2026-12-03T05:00:00Z');
const pending=()=>({status:'not_attempted',providerRequests:0});
const summarize=rows=>{
  if(!Array.isArray(rows)||rows.length>1000)return null;
  const live=rows.filter(r=>r&&r.status==='in_progress');
  const text=v=>typeof v==='string'&&v.trim().length>0;
  return {recordCount:rows.length,liveCount:live.length,liveWithClock:live.filter(r=>text(r.clock)).length,liveWithPossession:live.filter(r=>text(r.possession)).length,liveWithSituation:live.filter(r=>text(r.situation)).length};
};
export async function runProbe(storage,key,request,now=Date.now(),allowRecovery=false){
  if(!Number.isSafeInteger(now)||now>=EXPIRES)return {status:'expired',providerRequests:0};
  if(typeof key!=='string'||!key.trim())return {status:'credential_missing',providerRequests:0};
  const reserved=await storage.transaction(async tx=>{
    const prior=await tx.get(PROBE_KEY);
    const recovery=allowRecovery===true&&prior?.status==='request_failed'&&prior.providerRequests===1&&prior.httpStatus==null&&!prior.previousAttempt;
    if(prior&&!recovery)return null;
    const attempt={status:'reserved',providerRequests:recovery?2:1,attemptedAt:new Date(now).toISOString(),...(recovery?{previousAttempt:prior,repair:'manual_redirect'}:{})};
    await tx.put(PROBE_KEY,attempt);return attempt;
  });
  if(!reserved)return (await storage.get(PROBE_KEY))||pending();
  const result={...reserved,status:'request_failed'};
  try{
    const response=await request(key);
    result.httpStatus=Number.isInteger(response.status)?response.status:null;
    if(response.status===200){
      const counts=summarize(await response.json());
      if(counts){Object.assign(result,counts);result.status=counts.liveCount?'live_payload_received':'authenticated_no_live_games';}
      else result.status='unrecognized_payload';
    }else result.status=response.status===401||response.status===403?'access_denied':'provider_error';
  }catch(e){result.status='request_failed';result.failurePhase=result.httpStatus==null?'before_http_response':'response_processing';result.errorCategory=['TypeError','TimeoutError','AbortError','SyntaxError'].includes(e?.name)?e.name:'OtherError';}
  await storage.put(PROBE_KEY,result);return result;
}
export class CfbdProbe {
  constructor(ctx,env){this.storage=ctx.storage;this.env=env;}
  async fetch(req){
    const path=new URL(req.url).pathname;
    if(path==='/ncaa-pregame-083-status'&&req.method==='GET')return Response.json(await pregameStatus(this.storage),{headers:{'cache-control':'no-store'}});
    if(path==='/ncaa-pregame-083-run'&&req.method==='POST'){
      const key=this.env.CFBD_API_KEY;
      if(typeof key!=='string'||!key.trim())return Response.json({status:'credential_missing'},{status:503});
      return Response.json(await runPregame(this.storage,()=>fetch('https://api.collegefootballdata.com/scoreboard?classification=fbs',{headers:{authorization:'Bearer '+key.trim(),accept:'application/json'},redirect:'manual',signal:AbortSignal.timeout(10000)}),Date.now()));
    }

    // NFL WATCH: isolated one-attempt credential and schema probe. No live or odds calls from public requests.
    // Read-only NFL staging view; no inference or provider requests on visitor refresh.
    if(path==='/nfl-replay-status'&&req.method==='GET'){
      return Response.json((await this.storage.get('nfl-cloud-replay-014'))??{status:'not_attempted',synthetic:true,providerRequests:0},{headers:{'cache-control':'no-store'}});
    }
    if(path==='/nfl-replay-run'&&req.method==='POST'){
      const k='nfl-cloud-replay-014',now=Date.now();
      if(now>=Date.parse('2026-12-04T00:00:00Z')||!this.env.PRIVATE_INFERENCE)return Response.json({status:'unavailable',synthetic:true,providerRequests:0});
      const claim=await this.storage.transaction(async tx=>{
        const p=await tx.get(k);
        if(p?.status==='synthetic_replay_pass'||(p?.attempts??0)>=6||(p?.status==='reserved'&&now-p.attemptMs<120000))return null;
        const q={status:'reserved',attempts:(p?.attempts??0)+1,attemptMs:now,synthetic:true,providerRequests:0};await tx.put(k,q);return q;
      });
      if(!claim)return Response.json(await this.storage.get(k));
      let out={...claim,status:'synthetic_replay_failed'};
      try{const fixture=await this.env.PRIVATE_INFERENCE.nflReplayFixture();out={...claim,...replayFixture(fixture,mergeWatchLifecycle,lifecycleView)};}catch{}
      await this.storage.transaction(async tx=>{if((await tx.get(k))?.attemptMs===now)await tx.put(k,out)});
      return Response.json(out);
    }
    if(path==='/nfl-pregame-status'&&req.method==='GET'){
      const p=await this.storage.get('nfl-pregame-012');
      return Response.json({status:p?.status??'not_attempted',httpStatus:p?.httpStatus??null,recordCount:p?.records?.length??0,providerRequests:p?.providerRequests??0,captureMs:p?.captureMs??null},{headers:{'cache-control':'no-store'}});
    }
    if(path==='/nfl-pregame-capture'&&req.method==='POST'){
      const key=this.env.THE_ODDS_API_KEY;
      if(typeof key!=='string'||!key.trim())return Response.json({status:'credential_missing',providerRequests:0});
      const r=await captureNflPregame(this.storage,()=>fetch('https://api.the-odds-api.com/v4/sports/americanfootball_nfl/odds/?regions=us&markets=spreads&bookmakers=fanduel&oddsFormat=american&apiKey='+encodeURIComponent(key.trim()),{headers:{accept:'application/json'},redirect:'manual',signal:AbortSignal.timeout(10000)}),Date.now());
      return Response.json({status:r.status,providerRequests:r.providerRequests,recordCount:r.records?.length??0});
    }
    if(path==='/nfl-observe'&&req.method==='POST'){
      const key=this.env.DATASPORTS_API_KEY;
      if(typeof key!=='string'||!key.trim())return Response.json({status:'credential_missing',providerRequests:0},{status:503});
      const result=await observeNfl(this.storage,()=>fetch('https://api.datasportsapi.com/v2/livescores?sport=american-football&finished=30',{headers:{authorization:'Bearer '+key.trim(),accept:'application/json'},redirect:'manual',signal:AbortSignal.timeout(10000)}),Date.now(),normalizeNflBoard,mergeWatchLifecycle,Date.now,this.env.PRIVATE_INFERENCE,typeof this.env.THE_ODDS_API_KEY==='string'&&this.env.THE_ODDS_API_KEY.trim()?id=>fetch('https://api.the-odds-api.com/v4/sports/americanfootball_nfl/events/'+encodeURIComponent(id)+'/odds?regions=us&markets=h2h_q4,spreads_q4&bookmakers=fanduel&oddsFormat=american&apiKey='+encodeURIComponent(this.env.THE_ODDS_API_KEY.trim()),{headers:{accept:'application/json'},redirect:'manual',signal:AbortSignal.timeout(8000)}):null);
      return Response.json(result,{headers:{'cache-control':'no-store'}});
    }
    if(path==='/nfl-watch-snapshot'&&req.method==='GET'){
      const [provider,engine,observation]=await Promise.all(['nfl-datasports-003','nfl-engine-005','nfl-observation-007'].map(k=>this.storage.get(k)));
      const now=Date.now(),last=Number.isSafeInteger(observation?.receivedMs)?observation.receivedMs:null;
      const window=currentWindow(now);
      const fresh=observation?.status==='observing'&&last!==null&&last<=now&&now-last<=90000;
      const publicGame=g=>({gameId:g.gameId,home:g.homeName??'Home',away:g.awayName??'Away',homeScore:g.homeScore,awayScore:g.awayScore,period:g.period,secondsLeft:g.secondsLeft,possession:g.possession,down:g.down,distance:g.distance,yardsToGoal:g.yardsToGoal,qualification:g.qualification??'PENDING_BOUNDARY_AND_PREGAME',favorite:g.pregame?.favorite??null,pregameSpread:g.pregame?.spread??null,deficit:g.deficit??null,clockEvidenceStatus:'PROVISIONAL',ML:null,ATS:null,marketStatus:'MARKET_PENDING'});
      const lifecycle=lifecycleView(await this.storage.get('watch-lifecycle-010:NFL'),now);
      let q4;try{q4=await nflQ4Status(this.storage,now,typeof this.env.THE_ODDS_API_KEY==='string'&&!!this.env.THE_ODDS_API_KEY.trim());}catch{q4={records:[],automaticOddsEnabled:false,status:'market_status_unavailable'};}
      const scoreboard=(Array.isArray(observation?.games)?observation.games:[]).filter(g=>g&&Number.isSafeInteger(g.kickoffMs)&&belongsToWindow(g.kickoffMs,window)&&Number.isInteger(g.homeScore)&&Number.isInteger(g.awayScore)).map(g=>({...publicGame(g),status:g.status??null,kickoffMs:g.kickoffMs,receivedMs:g.receivedMs??last,stale:!fresh}));
      const markets=new Map(q4.records.map(r=>[r.gameId,r]));
      for(const g of [...lifecycle.active,...lifecycle.history])g.q4Market=markets.get(g.gameId)??null;
      return Response.json({lifecycle,schema:'nfl-watch-snapshot-v1',generatedMs:now,mode:'OBSERVATION_ONLY',coverageComplete:false,scoreboard,connections:{count:provider?.httpStatus===200||observation?.httpStatus===200?1:0,provider:observation?.httpStatus===200?'authenticated_observation':provider?.status??'not_attempted'},engines:{status:engine?.status??'not_attempted',syntheticOnly:true},observation:{status:observation?.status??'not_started',providerStatus:observation?.providerStatus??(observation?.httpStatus===200&&Array.isArray(observation.games)?(observation.games.some(g=>g.status==='inprogress'||g.status==='interrupted')?'nfl_live_payload_received':'authenticated_no_nfl_live_games'):null),httpStatus:observation?.httpStatus??null,lastAttempt:observation?.lastAttempt??null,lastSuccess:last,liveGameCount:observation?.liveGameCount??(Array.isArray(observation?.games)?observation.games.filter(g=>g.status==='inprogress'||g.status==='interrupted').length:null),boardGameCount:observation?.boardGameCount??observation?.games?.length??null,monitorWindow:window?.id??null,lastObservationWindow:observation?.windowId??null,rawBoardCount:observation?.rawBoardCount??null,rawNflLeagueCount:observation?.rawNflLeagueCount??null,stale:!fresh,providerRequests:observation?.providerRequests??0,clockSemanticsVerified:observation?.clockSemanticsVerified===true,firstSnapVerified:false,quotaRemaining:observation?.quotaRemaining??null},radar:fresh&&Array.isArray(observation.games)?observation.games.filter(g=>g.period===3&&Number.isInteger(g.secondsLeft)&&g.secondsLeft>=0&&g.secondsLeft<=480).map(publicGame):[],radarFresh:fresh&&observation?.clockSemanticsVerified===true,provisionalRadarFresh:fresh,qualifiedCount:null,approachingCount:null,rankings:[],provisionalBoundaries:[],q4Odds:q4.records,q4OddsStatus:{...q4,records:undefined},automaticOddsEnabled:q4.automaticOddsEnabled,productionEnabled:false,approvalEnabled:false},{headers:{'cache-control':'no-store'}});
    }
    if(path==='/nfl-engine-status'&&req.method==='GET'){
      return Response.json((await this.storage.get('nfl-engine-005'))||{status:'not_attempted',productionEnabled:false,providerRequests:0},{headers:{'cache-control':'no-store'}});
    }
    if(path==='/nfl-engine-probe'&&req.method==='POST'){
      const id='nfl-engine-005', now=Date.now();
      if(now>=Date.parse('2026-12-04T00:00:00Z'))return Response.json({status:'expired',productionEnabled:false,providerRequests:0});
      if(!this.env.PRIVATE_INFERENCE)return Response.json({status:'binding_missing',productionEnabled:false,providerRequests:0});
      const reserved=await this.storage.transaction(async tx=>{
        const prior=await tx.get(id);
        if(prior?.status==='parity_pass'||prior?.status==='reserved'||(prior?.attempts||0)>=3)return null;
        const row={status:'reserved',attempts:(prior?.attempts||0)+1,observedAt:new Date(now).toISOString(),productionEnabled:false,providerRequests:0};
        await tx.put(id,row);return row;
      });
      if(!reserved)return Response.json(await this.storage.get(id));
      let out={...reserved,status:'rpc_unavailable'};
      try{
        const q=await this.env.PRIVATE_INFERENCE.nflSelfTest();
        if(q?.status==='parity_pass'&&q.checks===196&&Number.isFinite(q.maxAbsoluteError)&&q.maxAbsoluteError<=1e-12&&q.providerRequests===0&&q.productionEnabled===false)out={...reserved,status:'parity_pass',checks:q.checks,maxAbsoluteError:q.maxAbsoluteError};
        else out.status='parity_failed';
      }catch{}
      await this.storage.put(id,out);return Response.json(out);
    }
    if(path==='/nfl-provider-status'&&req.method==='GET'){
      return Response.json((await this.storage.get('nfl-datasports-003'))||{status:'not_attempted',providerRequests:0,liveBoundaryValidated:false},{headers:{'cache-control':'no-store'}});
    }
    if(path==='/nfl-provider-probe'&&req.method==='POST'){
      const key=this.env.DATASPORTS_API_KEY;
      const now=Date.now();
      const id='nfl-datasports-003';
      if(now>=Date.parse('2026-12-04T00:00:00Z'))return Response.json({status:'expired',liveBoundaryValidated:false});
      if(typeof key!=='string'||!key.trim())return Response.json({status:'credential_missing',providerRequests:0,liveBoundaryValidated:false});
      const reserved=await this.storage.transaction(async tx=>{
        if(await tx.get(id))return null;
        const row={status:'reserved',providerRequests:1,attemptedAt:new Date(now).toISOString(),liveBoundaryValidated:false};
        await tx.put(id,row);return row;
      });
      if(!reserved)return Response.json(await this.storage.get(id));
      const result={...reserved,status:'request_failed'};
      try{
        const r=await fetch('https://api.datasportsapi.com/v2/livescores?sport=american-football',{headers:{authorization:'Bearer '+key.trim(),accept:'application/json'},redirect:'manual',signal:AbortSignal.timeout(10000)});
        result.httpStatus=r.status;
        if(r.status===200){
          const body=await r.json();
          if(Array.isArray(body?.data)){
            const games=body.data.filter(x=>x?.league?.id===201295);
            result.status=games.length?'nfl_live_payload_received':'authenticated_no_nfl_live_games';
            result.recordCount=games.length;
            result.withPossession=games.filter(x=>['home','away'].includes(x?.downAndDistance?.possession)).length;
            result.withFieldPosition=games.filter(x=>Number.isInteger(x?.downAndDistance?.yardLine)).length;
          }else result.status='unrecognized_payload';
        }else result.status=[401,403].includes(r.status)?'access_denied':r.status===429?'rate_limited':'provider_error';
      }catch(e){result.errorCategory=['TypeError','TimeoutError','AbortError','SyntaxError'].includes(e?.name)?e.name:'OtherError';}
      await this.storage.put(id,result);
      return Response.json(result,{headers:{'cache-control':'no-store'}});
    }
    if(path==='/status'&&req.method==='GET')return Response.json((await this.storage.get(PROBE_KEY))||pending(),{headers:{'cache-control':'no-store'}});
    if(path==='/observation-status'&&req.method==='GET')return Response.json(publicStatus(await this.storage.get('cfbd-observation-041')),{headers:{'cache-control':'no-store'}});
    if(path==='/tier2-status'&&req.method==='GET')return Response.json((await this.storage.get('cfbd-tier2-043'))||{status:'awaiting_live_game',providerRequests:0},{headers:{'cache-control':'no-store'}});
    if(path==='/watch-snapshot'&&req.method==='GET'){
      return Response.json(await watchSnapshot(this.storage,Date.now()),{headers:{'cache-control':'no-store'}});
    }
    if(path==='/engine-bridge-status'&&req.method==='GET'){
      return Response.json((await this.storage.get('engine-bridge-052'))||{status:'not_attempted',productionEnabled:false,providerRequests:0},{headers:{'cache-control':'no-store'}});
    }
    if(path==='/engine-bridge-replay'&&req.method==='POST'){
      return Response.json(await engineReplay(this.storage,this.env.PRIVATE_INFERENCE,Date.now()),{headers:{'cache-control':'no-store'}});
    }
    if(path==='/pregame-schema-status'&&req.method==='GET'){
      return Response.json((await this.storage.get('pregame-schema-045'))||{status:'not_attempted',providerRequests:0,q4MarketRequests:0},{headers:{'cache-control':'no-store'}});
    }
    if(path==='/pregame-schema-probe'&&req.method==='POST'){
      const result=await pregameProbe(this.storage,this.env.ODDSPAPI_API_KEY,key=>fetch('https://api.oddspapi.io/v4/odds-by-tournaments?tournamentIds=27653&bookmaker=fanduel&apiKey='+encodeURIComponent(key),{headers:{accept:'application/json'},redirect:'manual',signal:AbortSignal.timeout(10000)}),Date.now());
      return Response.json(result,{headers:{'cache-control':'no-store'}});
    }
    if(path==='/ncaa-q4-preflight'&&req.method==='POST'){
      await ncaaQ4Preflight(this.storage,this.env.THE_ODDS_API_KEY,key=>fetch('https://api.the-odds-api.com/v4/sports/americanfootball_ncaaf/events?apiKey='+encodeURIComponent(key),{headers:{accept:'application/json'},redirect:'manual',signal:AbortSignal.timeout(10000)}),Date.now());
      return Response.json(await ncaaQ4PreflightStatus(this.storage),{headers:{'cache-control':'no-store'}});
    }
    if(path==='/odds-metadata-status'&&req.method==='GET'){
      const read=async provider=>(await this.storage.get('odds-metadata-044-'+provider))||{status:'not_attempted',providerRequests:0,marketRequests:0};
      return Response.json({oddspapi:await read('oddspapi'),theOddsApi:await read('the-odds-api'),ncaaQ4Preflight:await ncaaQ4PreflightStatus(this.storage),ncaaQ4Mapping:await ncaaQ4MappingStatus(this.storage),ncaaQ4Auto:await autoNcaaQ4Status(this.storage,Date.now()),automaticOddsEnabled:(await autoNcaaQ4Status(this.storage,Date.now())).automaticOddsEnabled},{headers:{'cache-control':'no-store'}});
    }
    if(path==='/odds-metadata-probe'&&req.method==='POST'){
      const now=Date.now();
      const query=(url,key)=>fetch(url+'?apiKey='+encodeURIComponent(key),{headers:{accept:'application/json'},redirect:'manual',signal:AbortSignal.timeout(10000)});
      const oddspapi=await metadataProbe(this.storage,'oddspapi',this.env.ODDSPAPI_API_KEY,key=>query('https://api.oddspapi.io/v4/account',key),now);
      const theOddsApi=await metadataProbe(this.storage,'the-odds-api',this.env.THE_ODDS_API_KEY,key=>fetch('https://api.the-odds-api.com/v4/sports/?all=true',{headers:{accept:'application/json','x-api-key':key},redirect:'manual',signal:AbortSignal.timeout(10000)}),now);
      return Response.json({oddspapi,theOddsApi,automaticOddsEnabled:false},{headers:{'cache-control':'no-store'}});
    }
    if(path==='/observe'&&req.method==='POST'){
      const key=this.env.CFBD_API_KEY;
      if(typeof key!=='string'||!key.trim())return Response.json({status:'credential_missing'},{status:503});
      let observedRows=null,observedMs=null;
      const result=await observe(this.storage,async()=>{
        const response=await fetch('https://api.collegefootballdata.com/scoreboard?classification=fbs',{headers:{authorization:'Bearer '+key,accept:'application/json'},redirect:'manual',signal:AbortSignal.timeout(10000)});
        if(response.status===200){observedRows=await response.clone().json();observedMs=Date.now();}
        return response;
      },Date.now());
      if(observedRows&&result.status!=='halted'){
        try{await updateNcaaQ4Mapping(this.storage,observedRows,observedMs);}catch{}
        // Start odds capture at the observed zero, independently of football inference.
        const oddsKey=this.env.THE_ODDS_API_KEY;
        const oddsJob=autoNcaaQ4Capture(this.storage,observedRows,observedMs,typeof oddsKey==='string'&&oddsKey.trim()?id=>fetch('https://api.the-odds-api.com/v4/sports/americanfootball_ncaaf/events/'+encodeURIComponent(id)+'/odds?regions=us&markets=h2h_q4,spreads_q4&bookmakers=fanduel&oddsFormat=american&apiKey='+encodeURIComponent(oddsKey.trim()),{headers:{accept:'application/json'},redirect:'manual',signal:AbortSignal.timeout(8000)}):null).catch(()=>{});

        // Football-only inference cannot depend on the optional Tier 2 boundary diagnostic.
        // Reuse the one existing Tier 2 probe before freezing the first candidate;
        // failure or missing features never blocks the football-only fallback.
        try { await probeTier2(this.storage,observedRows,id=>fetch('https://api.collegefootballdata.com/live/plays?gameId='+encodeURIComponent(id),{headers:{authorization:'Bearer '+key,accept:'application/json'},redirect:'manual',signal:AbortSignal.timeout(10000)}),Date.now()); } catch {}
        try { await runObservedBoundary(this.storage,observedRows,observedMs,this.env.PRIVATE_INFERENCE,Date.now()); } catch {}
        await oddsJob;
        // Persist the display lifecycle from the same accepted NCAA scoreboard receipt.
        // This records existing provisional outputs only; it does not certify or recalculate them.
        try {
          const state=await this.storage.get('cfbd-observation-041');
          const boundaries=await this.storage.get('observed-boundaries-058');
          const fit=new Map((state?.radar??[]).map(g=>[g.gameId,g.fit]));
          const counts=new Map();
          for(const raw of observedRows)if(Number.isSafeInteger(raw?.id))counts.set(raw.id,(counts.get(raw.id)??0)+1);
          const rows=[];
          for(const raw of observedRows){
            if(counts.get(raw?.id)!==1||raw.homeTeam?.classification!=='fbs'||raw.awayTeam?.classification!=='fbs')continue;
            const g=normalizeScoreboardGame(raw,{},observedMs);if(!g)continue;
            const status=typeof g.status==='string'?g.status.toLowerCase():null;
            if(!['in_progress','completed','final','finished','closed','canceled','cancelled'].includes(status))continue;
            const terminalVerified=['completed','final','finished','closed','canceled','cancelled'].includes(status)&&g.home.points!==null&&g.away.points!==null;
            rows.push({gameId:g.gameId,status,terminalVerified,period:g.period,secondsLeft:g.clockSeconds,home:g.home.name,away:g.away.name,homeScore:g.home.points,awayScore:g.away.points,possession:[g.home,g.away].find(t=>t.id===g.possessionTeamId)?.name??null,down:g.situation?.down,distance:g.situation?.distance,yardsToGoal:g.situation?.yardsToGoal,fit:fit.get(g.gameId)});
          }
          await this.storage.transaction(async tx=>{
            const k='watch-lifecycle-010:NCAA';
            const next=mergeWatchLifecycle(await tx.get(k),'NCAA',observedMs,rows,Object.values(boundaries?.records??{}));
            await tx.put(k,next);
          });
        } catch { /* existing NCAA observation result remains available */ }

      }
      return Response.json(result,{headers:{'cache-control':'no-store'}});
    }
    if(path!=='/probe'||req.method!=='POST')return new Response(null,{status:404});
    const result=await runProbe(this.storage,this.env.CFBD_API_KEY,key=>fetch('https://api.collegefootballdata.com/scoreboard?classification=fbs',{headers:{authorization:'Bearer '+key.trim(),accept:'application/json'},redirect:'manual',signal:AbortSignal.timeout(10000)}),Date.now(),true);
    return Response.json(result,{headers:{'cache-control':'no-store'}});
  }
}
