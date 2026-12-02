// NCAA-only zero-credit preflight. No market requests, no browser-triggered provider calls.
export const KEY='ncaa-q4-preflight-065';
const START=Date.parse('2026-12-02T00:00:00Z'),END=Date.parse('2026-12-04T00:00:00Z');
const count=v=>typeof v==='string'&&/^\d{1,6}$/.test(v)?Number(v):null;
export function parsePreflight(body,headers,now){
 const remaining=count(headers.get('x-requests-remaining')),used=count(headers.get('x-requests-used')),last=count(headers.get('x-requests-last'));
 const quotaVerified=remaining!==null&&used!==null&&last===0&&remaining+used<=500;
 if(!Array.isArray(body)||body.length>500)return {status:'unrecognized_payload',quotaVerified:false,events:[]};
 const seen=new Set(),events=[];
 for(const e of body){
  if(e?.sport_key!=='americanfootball_ncaaf'||typeof e.id!=='string'||!/^[a-zA-Z0-9_-]{1,128}$/.test(e.id)||typeof e.home_team!=='string'||typeof e.away_team!=='string'||e.home_team.length>120||e.away_team.length>120||!e.home_team.trim()||!e.away_team.trim()||e.home_team===e.away_team)continue;
  const kickoffMs=Date.parse(e.commence_time);
  if(!Number.isSafeInteger(kickoffMs)||kickoffMs<=now||kickoffMs>=Date.parse('2026-12-07T00:00:00Z'))continue;
  if(seen.has(e.id))return {status:'duplicate_event_id',quotaVerified:false,events:[]};
  seen.add(e.id);events.push({eventId:e.id,home:e.home_team,away:e.away_team,kickoffMs});
 }
 return {status:quotaVerified?'metadata_verified':'quota_unverified',quotaVerified,remaining:quotaVerified?remaining:null,used:quotaVerified?used:null,last:quotaVerified?last:null,events};
}
export async function preflight(storage,secret,request,now){
 if(!Number.isSafeInteger(now)||now<START||now>=END)return {status:'outside_window',providerRequests:0};
 if(typeof secret!=='string'||!secret.trim())return {status:'credential_missing',providerRequests:0};
 const day=new Date(now).toISOString().slice(0,10),key=KEY+':'+day;
 const claimed=await storage.transaction(async tx=>{if(await tx.get(key))return false;await tx.put(key,{status:'reserved',providerRequests:1,observedMs:now});return true});
 if(!claimed)return await storage.get(key);
 let result={status:'request_failed',providerRequests:1,observedMs:now};
 try{const r=await request(secret.trim());result.httpStatus=r.status;if(r.status===200)Object.assign(result,parsePreflight(await r.json(),r.headers,now));else result.status='provider_error';}catch{}
 await storage.put(key,result);return result;
}
export async function preflightStatus(storage){
 const a=await storage.get(KEY+':2026-12-02'),b=await storage.get(KEY+':2026-12-03'),p=b??a;
 return {status:p?.status??'not_attempted',httpStatus:p?.httpStatus??null,quotaVerified:p?.quotaVerified===true,remaining:p?.quotaVerified===true?p.remaining:null,eventCount:p?.events?.length??0,observedMs:p?.observedMs??null,providerRequests:(a?.providerRequests??0)+(b?.providerRequests??0),marketRequests:0,automaticOddsEnabled:false};
}
