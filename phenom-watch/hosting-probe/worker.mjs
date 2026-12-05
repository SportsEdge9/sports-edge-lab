import {pregameSlot} from '../runtime/ncaa-pregame-083.mjs';
// Public-safe staging diagnostics; only the scheduled private probe may call CFBD.
import { CfbdProbe, EXPIRES } from '../runtime/cfbd-probe.mjs';
import { liveWindow,pregameWindow } from '../runtime/nfl-monitor-window-082.mjs';
import { inWindow } from '../runtime/cfbd-observation.mjs';
export { CfbdProbe };
const worker = {
  async fetch(request, env = {}) {
    const headers = { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' };
    const respond = (status, body, extra = {}) => new Response(request.method === 'HEAD' ? null : JSON.stringify(body), { status, headers: { ...headers, ...extra } });
    if (request.method !== 'GET' && request.method !== 'HEAD') return respond(405, { error: 'method_not_allowed' }, { allow: 'GET, HEAD' });
    const path = new URL(request.url).pathname;
    // Preserve the approved embedded artwork; attach a small read-only live result renderer.
    if(path==='/ncaa-phenom-watch.html'){
      if(!env.ASSETS)return respond(503,{status:'assets_not_bound'});
      const headers=new Headers(request.headers);headers.delete('if-none-match');headers.delete('if-modified-since');
      const asset=await env.ASSETS.fetch(new Request(request,{headers}));
      if(!asset.ok||request.method==='HEAD')return asset;
      const h=new Headers(asset.headers);h.set('cache-control','no-store');h.delete('etag');h.delete('last-modified');h.delete('content-length');
      return new HTMLRewriter().on('head',{element(e){e.append('<script defer src="/ncaa-live-publication.js"></script>',{html:true});}}).transform(new Response(asset.body,{status:asset.status,headers:h}));
    }
    if(path==='/health/ncaa-pregame-ready'){
      if(!env.CFBD_PROBE)return respond(503,{status:'storage_not_bound'});
      try{const stub=env.CFBD_PROBE.get(env.CFBD_PROBE.idFromName('single-probe-040'));
        const [p,s]=await Promise.all([stub.fetch('https://internal/ncaa-pregame-083-status'),stub.fetch('https://internal/watch-snapshot')]);
        if(!p.ok||!s.ok)return respond(503,{status:'snapshot_unavailable'});
        const snapshot=await s.json();return respond(200,{...(await p.json()),connections:snapshot.connections,engines:snapshot.engines,q4OddsStatus:snapshot.q4OddsStatus,operations:snapshot.operations,livePublicationEnabled:snapshot.livePublicationEnabled===true,liveWatchReady:snapshot.operations?.liveWatchReady===true,productionEnabled:false,ready:false});
      }catch{return respond(503,{status:'storage_unavailable'});}
    }
    if(path==='/health/nfl-replay'){
      if(!env.CFBD_PROBE)return respond(503,{status:'storage_not_bound'});
      try{const stub=env.CFBD_PROBE.get(env.CFBD_PROBE.idFromName('nfl-watch-003'));const r=await stub.fetch('https://internal/nfl-replay-status');return respond(r.status,await r.json());}catch{return respond(503,{status:'storage_unavailable'});}
    }
    if (path === '/health/nfl-ready') {
      const credentialBound=typeof env.DATASPORTS_API_KEY==='string'&&env.DATASPORTS_API_KEY.trim().length>0;
      const flags={credentialBound,storageBound:Boolean(env.CFBD_PROBE),privateBinding:Boolean(env.PRIVATE_INFERENCE)};
      if(!env.CFBD_PROBE)return respond(503,{status:'storage_not_bound',...flags,ready:false});
      try{
        const stub=env.CFBD_PROBE.get(env.CFBD_PROBE.idFromName('nfl-watch-003'));
        const get=async p=>{const r=await stub.fetch('https://internal/'+p);return r.ok?await r.json():{status:'unavailable'};};
        const [provider,engine,snapshot,pregame]=await Promise.all([get('nfl-provider-status'),get('nfl-engine-status'),get('nfl-watch-snapshot'),get('nfl-pregame-status')]);
        return respond(200,{revision:'nfl-shadow-repair-082',...flags,providerStatus:snapshot.observation?.lastAttempt!=null?snapshot.observation?.providerStatus??'observation_status_unknown':provider.status,providerHttpStatus:snapshot.observation?.lastAttempt!=null?snapshot.observation?.httpStatus??null:provider.httpStatus??null,providerProbeStatus:provider.status,providerProbeHttpStatus:provider.httpStatus??null,lastObservationMs:snapshot.observation?.lastSuccess??null,lastAttemptMs:snapshot.observation?.lastAttempt??null,observationStale:snapshot.observation?.stale??true,liveGameCount:snapshot.observation?.liveGameCount??null,boardGameCount:snapshot.observation?.boardGameCount??null,rawBoardCount:snapshot.observation?.rawBoardCount??null,rawNflLeagueCount:snapshot.observation?.rawNflLeagueCount??null,lastObservationWindow:snapshot.observation?.lastObservationWindow??null,providerRequests:snapshot.observation?.providerRequests??0,quotaRemaining:snapshot.observation?.quotaRemaining??null,monitorWindow:snapshot.observation?.monitorWindow??null,engineStatus:engine.status,engineChecks:engine.checks??null,pregameStatus:pregame.status,pregameRecordCount:pregame.recordCount??0,observationStatus:snapshot.observation?.status??'unavailable',clockVerified:snapshot.observation?.clockSemanticsVerified===true,firstSnapVerified:false,ready:false,mode:'OBSERVATION_ONLY'});
      }catch{return respond(503,{status:'storage_unavailable',...flags,ready:false});}
    }
    if (path === '/nfl/watch/snapshot') {
      if(!env.CFBD_PROBE)return respond(503,{status:'storage_not_bound'});
      const stub=env.CFBD_PROBE.get(env.CFBD_PROBE.idFromName('nfl-watch-003'));
      try{const r=await stub.fetch('https://internal/nfl-watch-snapshot');if(!r.ok)return respond(503,{status:'snapshot_unavailable'});return respond(200,await r.json());}catch{return respond(503,{status:'snapshot_unavailable'});}
    }
    if (path === '/health/nfl-engine') {
      if(!env.CFBD_PROBE)return respond(503,{status:'storage_not_bound',productionEnabled:false});
      const stub=env.CFBD_PROBE.get(env.CFBD_PROBE.idFromName('nfl-watch-003'));
      try{const r=await stub.fetch('https://internal/nfl-engine-status');if(!r.ok)return respond(503,{status:'probe_unavailable'});return respond(200,await r.json());}catch{return respond(503,{status:'storage_unavailable'});}
    }
    if (path === '/health/nfl-provider') {
      const credentialBound=typeof env.DATASPORTS_API_KEY==='string'&&env.DATASPORTS_API_KEY.trim().length>0;
      if(!env.CFBD_PROBE)return respond(503,{status:'storage_not_bound',credentialBound});
      const stub=env.CFBD_PROBE.get(env.CFBD_PROBE.idFromName('nfl-watch-003'));
      try{const r=await stub.fetch('https://internal/nfl-provider-status');if(!r.ok)return respond(503,{status:'probe_unavailable',credentialBound});return respond(200,{...(await r.json()),credentialBound});}catch{return respond(503,{status:'storage_unavailable',credentialBound});}
    }
    if (path === '/health/oddspapi') return respond(200, { provider: 'OddsPapi', credentialBound: typeof env.ODDSPAPI_API_KEY === 'string' && env.ODDSPAPI_API_KEY.trim().length > 0, credentialValidated: false, liveAccessValidated: false, providerRequestsEnabled: false });
    if (path === '/health/the-odds-api') return respond(200, { provider: 'The Odds API', credentialBound: typeof env.THE_ODDS_API_KEY === 'string' && env.THE_ODDS_API_KEY.trim().length > 0, credentialValidated: false, liveAccessValidated: false, providerRequestsEnabled: false });
    if (path === '/health/cfbd') return respond(200, { provider: 'CollegeFootballData', credentialBound: typeof env.CFBD_API_KEY === 'string' && env.CFBD_API_KEY.trim().length > 0, credentialValidated: false, liveAccessValidated: false, providerRequestsEnabled: false });
    if (path === '/watch/snapshot') {
      if(!env.CFBD_PROBE)return respond(503,{status:'storage_not_bound'});
      const stub=env.CFBD_PROBE.get(env.CFBD_PROBE.idFromName('single-probe-040'));
      try {const r=await stub.fetch('https://internal/watch-snapshot');if(!r.ok)return respond(503,{status:'snapshot_unavailable'});return respond(200,await r.json());}catch{return respond(503,{status:'snapshot_unavailable'});}
    }
    if (path === '/health/engine-bridge') {
      if (!env.CFBD_PROBE) return respond(503,{status:'storage_not_bound'});
      const stub=env.CFBD_PROBE.get(env.CFBD_PROBE.idFromName('single-probe-040'));
      try {const r=await stub.fetch('https://internal/engine-bridge-status');if(!r.ok)return respond(503,{status:'bridge_status_unavailable'});return respond(200,await r.json());}catch{return respond(503,{status:'bridge_status_unavailable'});}
    }
    if (path === '/health/pregame') {
      if (!env.CFBD_PROBE) return respond(503,{status:'storage_not_bound'});
      const stub=env.CFBD_PROBE.get(env.CFBD_PROBE.idFromName('single-probe-040'));
      try {
        const r=await stub.fetch('https://internal/pregame-schema-status');
        if(r.status===404)return respond(503,{status:'internal_route_unavailable',internalHttpStatus:404,diagnosticRevision:'045a'});
        if(!r.ok)return respond(503,{status:'internal_response_error',internalHttpStatus:r.status,diagnosticRevision:'045a'});
        try {return respond(200,await r.json());}catch{return respond(503,{status:'internal_response_not_json',internalHttpStatus:r.status,diagnosticRevision:'045a'});}
      } catch(e) {return respond(503,{status:'storage_unavailable',errorCategory:['TypeError','TimeoutError','AbortError'].includes(e?.name)?e.name:'OtherError',diagnosticRevision:'045a'});}
    }
    if (path === '/health/odds-metadata') {
      if (!env.CFBD_PROBE) return respond(503,{status:'storage_not_bound'});
      const stub=env.CFBD_PROBE.get(env.CFBD_PROBE.idFromName('single-probe-040'));
      try {const r=await stub.fetch('https://internal/odds-metadata-status');return respond(r.status,await r.json());} catch {return respond(503,{status:'storage_unavailable'});}
    }
    if (path === '/health/cfbd-probe') {
      if (!env.CFBD_PROBE) return respond(503, {status:'storage_not_bound',providerRequests:0});
      const stub=env.CFBD_PROBE.get(env.CFBD_PROBE.idFromName('single-probe-040'));
      try {const r=await stub.fetch('https://internal/status');return respond(r.status,await r.json());} catch {return respond(503,{status:'storage_unavailable'});}
    }
    if (path === '/health/cfbd-observation') {
      if (!env.CFBD_PROBE) return respond(503,{status:'storage_not_bound'});
      const stub=env.CFBD_PROBE.get(env.CFBD_PROBE.idFromName('single-probe-040'));
      try {const r=await stub.fetch('https://internal/observation-status');return respond(r.status,await r.json());} catch {return respond(503,{status:'storage_unavailable'});}
    }
    if (path === '/health/cfbd-tier2') {
      if (!env.CFBD_PROBE) return respond(503,{status:'storage_not_bound'});
      const stub=env.CFBD_PROBE.get(env.CFBD_PROBE.idFromName('single-probe-040'));
      try {const r=await stub.fetch('https://internal/tier2-status');return respond(r.status,await r.json());} catch {return respond(503,{status:'storage_unavailable'});}
    }
    if (path !== '/health') return respond(404, { error: 'not_found' });
    return respond(200, { service: 'phenom-watch-stage', release: '061', status: 'staging_observation', productionEnabled: false, providerRequestsEnabled: false, scheduledObservationConfigured: true, automaticOddsEnabled: false });
  },
  async scheduled(_event,env) {
    const now=Date.now();
    if(!env.CFBD_PROBE)return;
    // Shared cron dispatch: preserve existing date/time gates and independent storage.
    if(_event?.cron==='*/15 * 1-3 12 *'||_event?.cron==='* * 4-7 12 *'||_event?.cron==='* * 4-6 12 *'){
      const d=new Date(now),day=d.getUTCDate(),hour=d.getUTCHours(),minute=d.getUTCMinutes();
      if(d.getUTCFullYear()!==2026||d.getUTCMonth()!==11)return;
      let cron=null;
      if(_event.cron==='*/15 * 1-3 12 *'){
        if(minute%15!==0)return;
        if(day===1&&hour>=6)cron='*/15 6-23 1 12 *';
        else if(day===2||day===3)cron='*/15 0-23 2-3 12 *';
      }else{
        if(pregameSlot(now)!==null){
          const ncaa=env.CFBD_PROBE.get(env.CFBD_PROBE.idFromName('single-probe-040'));
          await ncaa.fetch('https://internal/ncaa-pregame-083-run',{method:'POST'});return;
        }
        // Sunday continuation is isolated from the NCAA window.
        const pre=pregameWindow(now),live=liveWindow(now);
        if(pre?.id==='2026-12-06'&&(minute===30||minute===45)){
          const nfl=env.CFBD_PROBE.get(env.CFBD_PROBE.idFromName('nfl-watch-003'));
          await nfl.fetch('https://internal/nfl-pregame-capture',{method:'POST'});return;
        }
        if(live?.id==='2026-12-06'){
          if(typeof env.DATASPORTS_API_KEY==='string'&&env.DATASPORTS_API_KEY.trim()){
            const nfl=env.CFBD_PROBE.get(env.CFBD_PROBE.idFromName('nfl-watch-003'));
            await nfl.fetch('https://internal/nfl-observe',{method:'POST'});
          }return;
        }
        if(day===4&&hour===0&&(minute===30||minute===45))cron='30,45 0 4 12 *';
        else if(day===4&&hour>=1&&hour<=6)cron='* 1-6 4 12 *';
        else if(day===4&&hour>=22)cron='* 22-23 4 12 *';
        else if(day===5&&(hour<=5||hour>=16))cron='* 0-5,16-23 5 12 *';
        else if(day===6&&hour<=5)cron='* 0-5 6 12 *';
      }
      if(cron)await worker.scheduled({cron},env);
      return;
    }
    // Bounded pregame diagnostic retries, no new requests after one-shot reservation.
    if(_event?.cron==='*/15 0-23 2-3 12 *'){
      if(now<Date.parse('2026-12-02T00:00:00Z')||now>=Date.parse('2026-12-04T00:00:00Z'))return;
      // NCAA-only free event/credit metadata; one attempt per UTC day, no odds requests.
      try{const ncaa=env.CFBD_PROBE.get(env.CFBD_PROBE.idFromName('single-probe-040'));await ncaa.fetch('https://internal/ncaa-q4-preflight',{method:'POST'});}catch{}
      const nfl=env.CFBD_PROBE.get(env.CFBD_PROBE.idFromName('nfl-watch-003'));
      if(env.PRIVATE_INFERENCE){try{await nfl.fetch('https://internal/nfl-engine-probe',{method:'POST'});}catch{}}
      if(env.PRIVATE_INFERENCE){try{await nfl.fetch('https://internal/nfl-replay-run',{method:'POST'});}catch{}}
      if(typeof env.DATASPORTS_API_KEY==='string'&&env.DATASPORTS_API_KEY.trim()){try{await nfl.fetch('https://internal/nfl-provider-probe',{method:'POST'});}catch{}}
      return;
    }
    if(_event?.cron==='30,45 0 4 12 *'){
      if(now<Date.parse('2026-12-04T00:30:00Z')||now>=Date.parse('2026-12-04T01:00:00Z'))return;
      const stub=env.CFBD_PROBE.get(env.CFBD_PROBE.idFromName('nfl-watch-003'));
      try{await stub.fetch('https://internal/nfl-pregame-capture',{method:'POST'});}catch{}
      return;
    }
    // NFL first live shadow observation, one shared scoreboard call per eligible interval.
    if(_event?.cron==='* 1-6 4 12 *'){
      if(now<Date.parse('2026-12-04T01:15:00Z')||now>=Date.parse('2026-12-04T06:30:00Z'))return;
      if(typeof env.DATASPORTS_API_KEY!=='string'||!env.DATASPORTS_API_KEY.trim())return;
      const stub=env.CFBD_PROBE.get(env.CFBD_PROBE.idFromName('nfl-watch-003'));
      try{await stub.fetch('https://internal/nfl-observe',{method:'POST'});}catch{}
      return;
    }
    if(_event?.cron==='*/15 6-23 1 12 *'){
      if(now>=Date.parse('2026-12-02T00:00:00Z'))return;
      if(env.PRIVATE_INFERENCE){try{const nfl=env.CFBD_PROBE.get(env.CFBD_PROBE.idFromName('nfl-watch-003'));await nfl.fetch('https://internal/nfl-engine-probe',{method:'POST'});}catch{}}
      if(env.PRIVATE_INFERENCE){try{const nfl=env.CFBD_PROBE.get(env.CFBD_PROBE.idFromName('nfl-watch-003'));await nfl.fetch('https://internal/nfl-replay-run',{method:'POST'});}catch{}}
      if(typeof env.DATASPORTS_API_KEY==='string'&&env.DATASPORTS_API_KEY.trim()){
        try{const nfl=env.CFBD_PROBE.get(env.CFBD_PROBE.idFromName('nfl-watch-003'));await nfl.fetch('https://internal/nfl-provider-probe',{method:'POST'});}catch{}
      }
      if(env.PRIVATE_INFERENCE){const replay=env.CFBD_PROBE.get(env.CFBD_PROBE.idFromName('single-probe-040'));await replay.fetch('https://internal/engine-bridge-replay',{method:'POST'});}
      return;
    }
    if(!inWindow(now)&&now>=EXPIRES)return;
    const stub=env.CFBD_PROBE.get(env.CFBD_PROBE.idFromName('single-probe-040'));
    if(inWindow(now)){
      await stub.fetch('https://internal/observe',{method:'POST'});
    }else{
      if(env.PRIVATE_INFERENCE){try{await stub.fetch('https://internal/engine-bridge-replay',{method:'POST'});}catch{}}
      await stub.fetch('https://internal/probe',{method:'POST'});
      await stub.fetch('https://internal/odds-metadata-probe',{method:'POST'});
      await stub.fetch('https://internal/pregame-schema-probe',{method:'POST'});
    }
  }
};

export default worker;
