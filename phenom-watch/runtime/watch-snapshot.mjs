// Shared sanitized observation status. Reads persisted records only; never queries providers or exposes private model data.
async function watchSnapshot(storage,now){
 const [cfbd,oddspapi,odds,pregame,bridge,observation,tier]=await Promise.all(['cfbd-probe-040','odds-metadata-044-oddspapi','odds-metadata-044-the-odds-api','pregame-schema-045','engine-bridge-052','cfbd-observation-041','cfbd-tier2-043'].map(k=>storage.get(k)));
 const auth=v=>v?.httpStatus===200&&v.status==='authenticated';
 const cfbdAuth=cfbd?.httpStatus===200&&['authenticated_no_live_games','live_payload_received'].includes(cfbd.status);
 const connected=[cfbdAuth,auth(oddspapi),auth(odds)].filter(Boolean).length;
 const count=n=>Number.isSafeInteger(n)&&n>=0?n:0;
 const bridgePass=bridge?.revision==='055'&&bridge?.status==='bridge_pass'&&bridge?.q4CaptureReplay===true;
 const last=Number.isSafeInteger(observation?.lastSuccess)?observation.lastSuccess:null;
 const radarFresh=last!==null&&last<=now&&now-last<=90000&&observation?.status==='observing';
 const radar=radarFresh&&Array.isArray(observation.radar)?observation.radar.slice(0,30).map(g=>({home:g.home,away:g.away,homeScore:g.homeScore,awayScore:g.awayScore,clockSeconds:g.clockSeconds,possession:g.possession,situation:g.situation,observedMs:g.observedMs,phase:'Q3',qualification:'PENDING_PREGAME_AND_BOUNDARY'})):[];
 return {schema:'phenom-watch-status-v1',generatedMs:now,mode:'OBSERVATION_ONLY',connections:{count:connected,cfbd:cfbdAuth,oddspapi:auth(oddspapi),theOddsApi:auth(odds)},pregame:{status:pregame?.status??'not_attempted',liveSpreadMappingVerified:false},engines:{status:bridge?.status??'not_attempted',revision:bridge?.revision??null,integratedReplayPassed:bridgePass,syntheticOnly:true},observation:{status:observation?.status??'not_started',lastSuccess:last,stale:last===null||last>now||now-last>300000,liveObservations:count(observation?.liveObservations),completeSituations:count(observation?.completeSituations),thirdQuarterObservations:count(observation?.thirdQuarterObservations),exactQ3EndObservations:count(observation?.exactQ3EndObservations),observedQ3ToQ4Transitions:count(observation?.observedQ3ToQ4Transitions),tier2Status:tier?.status??'not_attempted'},radar,radarFresh,radarCount:radarFresh?radar.length:null,rankings:[],qualifiedCount:null,approachingCount:null,automaticOddsEnabled:false,productionEnabled:false,approvalEnabled:false};
}
export {watchSnapshot};
