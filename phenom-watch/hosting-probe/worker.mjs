// Public-safe staging diagnostics; only the scheduled private probe may call CFBD.
import { CfbdProbe } from '../runtime/cfbd-probe.mjs';
export { CfbdProbe };
export default {
  async fetch(request, env = {}) {
    const headers = { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' };
    const respond = (status, body, extra = {}) => new Response(request.method === 'HEAD' ? null : JSON.stringify(body), { status, headers: { ...headers, ...extra } });
    if (request.method !== 'GET' && request.method !== 'HEAD') return respond(405, { error: 'method_not_allowed' }, { allow: 'GET, HEAD' });
    const path = new URL(request.url).pathname;
    if (path === '/health/oddspapi') return respond(200, { provider: 'OddsPapi', credentialBound: typeof env.ODDSPAPI_API_KEY === 'string' && env.ODDSPAPI_API_KEY.trim().length > 0, credentialValidated: false, liveAccessValidated: false, providerRequestsEnabled: false });
    if (path === '/health/the-odds-api') return respond(200, { provider: 'The Odds API', credentialBound: typeof env.THE_ODDS_API_KEY === 'string' && env.THE_ODDS_API_KEY.trim().length > 0, credentialValidated: false, liveAccessValidated: false, providerRequestsEnabled: false });
    if (path === '/health/cfbd') return respond(200, { provider: 'CollegeFootballData', credentialBound: typeof env.CFBD_API_KEY === 'string' && env.CFBD_API_KEY.trim().length > 0, credentialValidated: false, liveAccessValidated: false, providerRequestsEnabled: false });
    if (path === '/health/cfbd-probe') {
      if (!env.CFBD_PROBE) return respond(503, {status:'storage_not_bound',providerRequests:0});
      const stub=env.CFBD_PROBE.get(env.CFBD_PROBE.idFromName('single-probe-040'));
      try {const r=await stub.fetch('https://internal/status');return respond(r.status,await r.json());} catch {return respond(503,{status:'storage_unavailable'});}
    }
    if (path !== '/health') return respond(404, { error: 'not_found' });
    return respond(200, { service: 'phenom-watch-stage', release: '035', status: 'hosting_probe', productionEnabled: false, providerRequestsEnabled: false });
  },
  async scheduled(_event,env) {
    if(!env.CFBD_PROBE)return;
    const stub=env.CFBD_PROBE.get(env.CFBD_PROBE.idFromName('single-probe-040'));
    await stub.fetch('https://internal/probe',{method:'POST'});
  }
};
