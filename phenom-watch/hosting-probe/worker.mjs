// Public-safe staging diagnostics only; never returns secret values or calls providers.
export default {
  async fetch(request, env = {}) {
    const headers = { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' };
    const respond = (status, body, extra = {}) => new Response(request.method === 'HEAD' ? null : JSON.stringify(body), { status, headers: { ...headers, ...extra } });
    if (request.method !== 'GET' && request.method !== 'HEAD') return respond(405, { error: 'method_not_allowed' }, { allow: 'GET, HEAD' });
    const path = new URL(request.url).pathname;
    if (path === '/health/oddspapi') return respond(200, { provider: 'OddsPapi', credentialBound: typeof env.ODDSPAPI_API_KEY === 'string' && env.ODDSPAPI_API_KEY.trim().length > 0, credentialValidated: false, liveAccessValidated: false, providerRequestsEnabled: false });
    if (path === '/health/the-odds-api') return respond(200, { provider: 'The Odds API', credentialBound: typeof env.THE_ODDS_API_KEY === 'string' && env.THE_ODDS_API_KEY.trim().length > 0, credentialValidated: false, liveAccessValidated: false, providerRequestsEnabled: false });
    if (path === '/health/cfbd') return respond(200, { provider: 'CollegeFootballData', credentialBound: typeof env.CFBD_API_KEY === 'string' && env.CFBD_API_KEY.trim().length > 0, credentialValidated: false, liveAccessValidated: false, providerRequestsEnabled: false });
    if (path !== '/health') return respond(404, { error: 'not_found' });
    return respond(200, { service: 'phenom-watch-stage', release: '035', status: 'hosting_probe', productionEnabled: false, providerRequestsEnabled: false });
  }
};
