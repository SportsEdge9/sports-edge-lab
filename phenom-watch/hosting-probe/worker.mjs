// Public-safe hosting probe only. No provider, model, database, or secret access.
export default {
  async fetch(request) {
    const headers = { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' };
    const respond = (status, body, extra = {}) => new Response(request.method === 'HEAD' ? null : JSON.stringify(body), { status, headers: { ...headers, ...extra } });
    if (request.method !== 'GET' && request.method !== 'HEAD') return respond(405, { error: 'method_not_allowed' }, { allow: 'GET, HEAD' });
    if (new URL(request.url).pathname !== '/health') return respond(404, { error: 'not_found' });
    return respond(200, { service: 'phenom-watch-stage', release: '035', status: 'hosting_probe', productionEnabled: false, providerRequestsEnabled: false });
  }
};
