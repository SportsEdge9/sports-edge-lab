// One bounded pregame schema observation; no raw data persistence or Q4 odds.
function inspectPregame(body,now){
  const rows=Array.isArray(body)?body:body?.fixtureId?[body]:null;
  if(!rows||rows.length>1000)return {status:'unrecognized_payload'};
  let upcoming=0,bookActive=0,pairedMainMarkets=0,timestamped=0;
  for(const g of rows){
    if(g?.sportId!==14||g?.tournamentId!==27653||g.statusId!==0||g.trueStartTime!=null||!Number.isFinite(Date.parse(g.startTime))||Date.parse(g.startTime)<=now)continue;
    upcoming++;
    const b=g.bookmakerOdds?.fanduel;if(b?.bookmakerIsActive!==true||b.suspended!==false)continue;
    bookActive++;
    for(const m of Object.values(b.markets||{})){
      if(m?.marketActive!==true)continue;
      const leaves=Object.values(m.outcomes||{}).map(o=>o?.players?.['0']);
      if(leaves.length!==2||!leaves.every(v=>v?.active===true&&v.mainLine===true&&typeof v.price==='number'&&v.price>1))continue;
      pairedMainMarkets++;
      if(leaves.every(v=>Number.isFinite(Date.parse(v.changedAt))&&Date.parse(v.changedAt)<=now))timestamped++;
    }
  }
  return {status:'payload_received',fixtureCount:rows.length,upcoming,bookActive,pairedMainMarkets,timestamped,spreadMappingVerified:false,automaticOddsEnabled:false};
}
async function pregameProbe(storage,key,request,now){
  const storeKey='pregame-schema-045';
  if(!Number.isSafeInteger(now)||now>=Date.parse('2026-12-03T05:00:00Z'))return {status:'expired',providerRequests:0};
  if(typeof key!=='string'||!key.trim())return {status:'credential_missing',providerRequests:0};
  const meta=await storage.get('odds-metadata-044-oddspapi');
  if(meta?.status!=='authenticated'||meta.americanFootballEntitled!==true||meta.fanDuelIncluded!==true||meta.quotaAvailable!==true)return {status:'entitlement_pending',providerRequests:0};
  const reserved=await storage.transaction(async tx=>{
    if(await tx.get(storeKey))return false;
    await tx.put(storeKey,{status:'reserved',providerRequests:1,attemptedAt:new Date(now).toISOString()});return true;
  });
  if(!reserved)return await storage.get(storeKey);
  const r={status:'request_failed',providerRequests:1,attemptedAt:new Date(now).toISOString(),q4MarketRequests:0};
  try{
    const response=await request(key.trim());r.httpStatus=response.status;
    if(response.status===200)Object.assign(r,inspectPregame(await response.json(),now));
    else r.status=[401,403].includes(response.status)?'access_denied':'provider_error';
  }catch(e){r.errorCategory=['TypeError','TimeoutError','AbortError','SyntaxError'].includes(e?.name)?e.name:'OtherError';}
  await storage.put(storeKey,r);return r;
}
export {inspectPregame,pregameProbe};
