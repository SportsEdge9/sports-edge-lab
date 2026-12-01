// Read-only deployment acceptance audit. No provider requests, credentials, or model changes.
async function inspectStage(base, get) {
  const paths=['/health','/phenom-watch.html','/phenom-header.png','/phenom-footer.png','/health/cfbd','/health/cfbd-probe','/health/cfbd-observation','/health/cfbd-tier2','/health/oddspapi','/health/the-odds-api','/watch/snapshot','/health/engine-bridge'];
  const values={};
  for(const path of paths){try{values[path]=await get(base+path);}catch{values[path]={ok:false,status:0};}}
  const good=p=>values[p]?.ok===true;
  const data=p=>values[p]?.json??{};
  const health=data('/health'), html=values['/phenom-watch.html']?.text??'';
  const page=good('/phenom-watch.html')&&html.includes('PHENOM WATCH')&&html.includes('phenom-header.png')&&html.includes('phenom-footer.png');
  const png=p=>good(p)&&values[p]?.png===true;
  const probe=data('/health/cfbd-probe'), obs=data('/health/cfbd-observation'), tier=data('/health/cfbd-tier2');
  const snapshot=data('/watch/snapshot'),bridge=data('/health/engine-bridge');
  return {revision061:health.release==='061'&&health.scheduledObservationConfigured===true,sharedSnapshot:good('/watch/snapshot')&&snapshot.schema==='phenom-watch-status-v1'&&Object.hasOwn(snapshot,'provisionalCandidateCount'),engineBridgeStatus:bridge.status??null,integratedReplayPassed:snapshot.engines?.integratedReplayPassed===true,provisionalAlertPage:page&&html.includes('PROVISIONAL ALERT')&&html.includes('Direct matchup proxy'),hosting:good('/health')&&health.service==='phenom-watch-stage',reportedRelease:health.release??null,observationPage:page,headerPng:png('/phenom-header.png'),footerPng:png('/phenom-footer.png'),cfbdSecretBound:data('/health/cfbd').credentialBound===true,cfbdAuthenticated:probe.httpStatus===200&&['authenticated_no_live_games','live_payload_received'].includes(probe.status),liveObservationCount:obs.liveObservations??0,completeSituationCount:obs.completeSituations??0,exactQ3EndCount:obs.exactQ3EndObservations??0,sourceEventFreshnessVerified:obs.sourceEventFreshnessVerified===true,firstQ4SnapVerified:obs.firstQ4SnapVerified===true,tier2PayloadVerified:tier.status==='authenticated_live_payload',pregameSecretBound:data('/health/oddspapi').credentialBound===true,quarterOddsSecretBound:data('/health/the-odds-api').credentialBound===true,productionEnabled:health.productionEnabled===true,automaticOddsEnabled:obs.automaticOddsEnabled===true,productionCertified:false,endpointStatus:Object.fromEntries(paths.map(p=>[p,values[p]?.status??0]))};
}

const base=(process.argv[2]||'https://phenom-watch-stage.jyburns9.workers.dev').replace(/\/$/,'');
if(new URL(base).protocol!=='https:')throw Error('HTTPS required');
const result=await inspectStage(base,async url=>{
 const r=await fetch(url,{redirect:'error',signal:AbortSignal.timeout(10000),cache:'no-store'});
 const ct=r.headers.get('content-type')||'';
 if(ct.includes('application/json'))return {ok:r.ok,status:r.status,json:await r.json()};
 if(url.endsWith('.png')){const b=new Uint8Array(await r.arrayBuffer());return {ok:r.ok,status:r.status,png:[137,80,78,71,13,10,26,10].every((v,i)=>b[i]===v)};}
 return {ok:r.ok,status:r.status,text:await r.text()};
});
console.log(JSON.stringify(result,null,2));
if(!(result.hosting&&result.revision061&&result.sharedSnapshot&&result.provisionalAlertPage&&result.observationPage&&result.headerPng&&result.footerPng))process.exitCode=1;
