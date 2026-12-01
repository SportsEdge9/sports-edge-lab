// Private, one-shot authenticated CFBD staging probe. No odds calls or game data publication.
import { observe, publicStatus } from './cfbd-observation.mjs';
import { probeTier2 } from './cfbd-tier2.mjs';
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
    if(path==='/status'&&req.method==='GET')return Response.json((await this.storage.get(PROBE_KEY))||pending(),{headers:{'cache-control':'no-store'}});
    if(path==='/observation-status'&&req.method==='GET')return Response.json(publicStatus(await this.storage.get('cfbd-observation-041')),{headers:{'cache-control':'no-store'}});
    if(path==='/tier2-status'&&req.method==='GET')return Response.json((await this.storage.get('cfbd-tier2-043'))||{status:'awaiting_live_game',providerRequests:0},{headers:{'cache-control':'no-store'}});
    if(path==='/observe'&&req.method==='POST'){
      const key=this.env.CFBD_API_KEY;
      if(typeof key!=='string'||!key.trim())return Response.json({status:'credential_missing'},{status:503});
      let observedRows=null;
      const result=await observe(this.storage,async()=>{
        const response=await fetch('https://api.collegefootballdata.com/scoreboard?classification=fbs',{headers:{authorization:'Bearer '+key,accept:'application/json'},redirect:'manual',signal:AbortSignal.timeout(10000)});
        if(response.status===200){observedRows=await response.clone().json();}
        return response;
      },Date.now());
      if(observedRows&&result.status!=='halted'){
        await probeTier2(this.storage,observedRows,id=>fetch('https://api.collegefootballdata.com/live/plays?gameId='+encodeURIComponent(id),{headers:{authorization:'Bearer '+key,accept:'application/json'},redirect:'manual',signal:AbortSignal.timeout(10000)}),Date.now());
      }
      return Response.json(result,{headers:{'cache-control':'no-store'}});
    }
    if(path!=='/probe'||req.method!=='POST')return new Response(null,{status:404});
    const result=await runProbe(this.storage,this.env.CFBD_API_KEY,key=>fetch('https://api.collegefootballdata.com/scoreboard?classification=fbs',{headers:{authorization:'Bearer '+key.trim(),accept:'application/json'},redirect:'manual',signal:AbortSignal.timeout(10000)}),Date.now(),true);
    return Response.json(result,{headers:{'cache-control':'no-store'}});
  }
}
