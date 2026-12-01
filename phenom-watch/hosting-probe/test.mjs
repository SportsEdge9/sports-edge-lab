import assert from 'node:assert/strict';
import worker from './worker.mjs';
let count = 0;
const call = (path, method = 'GET', env = {}) => worker.fetch(new Request('https://stage.invalid' + path, { method }), env);
const health = await call('/health');
assert.equal(health.status, 200); count++;
assert.deepEqual(await health.json(), {service:'phenom-watch-stage',release:'035',status:'hosting_probe',productionEnabled:false,providerRequestsEnabled:false}); count++;
assert.equal(health.headers.get('cache-control'), 'no-store'); count++;
assert.equal((await call('/health','HEAD')).status, 200); count++;
assert.equal(await (await call('/health','HEAD')).text(), ''); count++;
for (const path of ['/', '/watch/snapshot', '/watch/start', '/watch/stop', '/secrets', '/assets/approved.png']) { assert.equal((await call(path)).status,404); count++; }
for (const method of ['POST','PUT','PATCH','DELETE','OPTIONS']) { assert.equal((await call('/health',method)).status,405); count++; }
assert.equal((await call('/health','POST')).headers.get('allow'), 'GET, HEAD'); count++;
const path = '/health/oddspapi';
for (const [env,bound] of [[{},false],[{ODDSPAPI_API_KEY:''},false],[{ODDSPAPI_API_KEY:'   '},false],[{ODDSPAPI_API_KEY:'synthetic-test-key'},true]]) {
  const res = await call(path,'GET',env); assert.equal(res.status,200); count++;
  const body = await res.text(); assert.equal(body.includes('synthetic-test-key'),false); count++;
  assert.deepEqual(JSON.parse(body),{provider:'OddsPapi',credentialBound:bound,credentialValidated:false,liveAccessValidated:false,providerRequestsEnabled:false}); count++;
}
assert.equal((await call(path,'POST')).status,405); count++;
assert.equal(await (await call(path,'HEAD')).text(),''); count++;
const alternate = '/health/the-odds-api';
for (const [env,bound] of [[{},false],[{ODDSPAPI_API_KEY:'synthetic-primary'},false],[{THE_ODDS_API_KEY:'  '},false],[{THE_ODDS_API_KEY:'synthetic-alternate'},true]]) {
  const res = await call(alternate,'GET',env); assert.equal(res.status,200); count++;
  const body = await res.text(); assert.equal(body.includes('synthetic-'),false); count++;
  assert.deepEqual(JSON.parse(body),{provider:'The Odds API',credentialBound:bound,credentialValidated:false,liveAccessValidated:false,providerRequestsEnabled:false}); count++;
}
assert.equal((await call(alternate,'POST')).status,405); count++;
assert.equal(await (await call(alternate,'HEAD')).text(),''); count++;
const cfbd = '/health/cfbd';
for (const [env,bound] of [[{},false],[{ODDSPAPI_API_KEY:'synthetic-primary',THE_ODDS_API_KEY:'synthetic-alternate'},false],[{CFBD_API_KEY:'  '},false],[{CFBD_API_KEY:'synthetic-cfbd'},true]]) {
  const res = await call(cfbd,'GET',env); assert.equal(res.status,200); count++;
  const body = await res.text(); assert.equal(body.includes('synthetic-'),false); count++;
  assert.deepEqual(JSON.parse(body),{provider:'CollegeFootballData',credentialBound:bound,credentialValidated:false,liveAccessValidated:false,providerRequestsEnabled:false}); count++;
}
assert.equal((await call(cfbd,'POST')).status,405); count++;
assert.equal(await (await call(cfbd,'HEAD')).text(),''); count++;
console.log(`${count} assertions passed; no external provider calls.`);

await import('../runtime/test-cfbd-observation.mjs');
