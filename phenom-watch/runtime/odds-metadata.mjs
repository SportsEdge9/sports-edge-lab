// Account/sport metadata only. Never persist raw account responses or keys.
function summarize(provider,body){
  if(provider==='oddspapi'){
    if(!body||!Array.isArray(body.subscriptions)||typeof body.current_subscription_id!=='string')return {status:'unrecognized_payload'};
    const s=body.subscriptions.find(x=>x?.subscription_id===body.current_subscription_id&&x.is_active===true);
    if(!s)return {status:'no_active_subscription'};
    return {status:'authenticated',americanFootballEntitled:Array.isArray(s.sport_ids)&&s.sport_ids.includes(14),fanDuelIncluded:Object.hasOwn(s.bookmakers||{},'fanduel'),fanDuelLiveEntitled:s.bookmakers?.fanduel?.has_live_odds===true,quotaAvailable:Number.isSafeInteger(s.request_count)&&Number.isSafeInteger(s.request_limit)&&s.request_count<s.request_limit};
  }
  if(!Array.isArray(body))return {status:'unrecognized_payload'};
  return {status:'authenticated',ncaafListed:body.some(x=>x?.key==='americanfootball_ncaaf'),ncaafActive:body.some(x=>x?.key==='americanfootball_ncaaf'&&x.active===true)};
}
async function metadataProbe(storage,provider,secret,request,now){
  if(!['oddspapi','the-odds-api'].includes(provider))throw Error('invalid provider');
  if(!Number.isSafeInteger(now)||now>=Date.parse('2026-12-03T05:00:00Z'))return {status:'expired',providerRequests:0};
  if(typeof secret!=='string'||!secret.trim())return {status:'credential_missing',providerRequests:0};
  const key='odds-metadata-044-'+provider;
  const reserved=await storage.transaction(async tx=>{
    if(await tx.get(key))return false;
    await tx.put(key,{status:'reserved',providerRequests:1,attemptedAt:new Date(now).toISOString()});return true;
  });
  if(!reserved)return await storage.get(key);
  const result={status:'request_failed',providerRequests:1,attemptedAt:new Date(now).toISOString(),marketRequests:0};
  try{
    const response=await request(secret.trim());
    result.httpStatus=response.status;
    if(response.status===200)Object.assign(result,summarize(provider,await response.json()));
    else result.status=[401,403].includes(response.status)?'access_denied':'provider_error';
  }catch(e){result.errorCategory=['TypeError','TimeoutError','AbortError','SyntaxError'].includes(e?.name)?e.name:'OtherError';}
  await storage.put(key,result);return result;
}
export {metadataProbe};
