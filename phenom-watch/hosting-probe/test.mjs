import assert from 'node:assert/strict';
import worker from './worker.mjs';
let count = 0;
const call = (path, method = 'GET') => worker.fetch(new Request('https://stage.invalid' + path, { method }));
const health = await call('/health');
assert.equal(health.status, 200); count++;
assert.deepEqual(await health.json(), {service:'phenom-watch-stage',release:'035',status:'hosting_probe',productionEnabled:false,providerRequestsEnabled:false}); count++;
assert.equal(health.headers.get('cache-control'), 'no-store'); count++;
assert.equal((await call('/health','HEAD')).status, 200); count++;
assert.equal(await (await call('/health','HEAD')).text(), ''); count++;
for (const path of ['/', '/watch/snapshot', '/watch/start', '/watch/stop', '/secrets', '/assets/approved.png']) { assert.equal((await call(path)).status,404); count++; }
for (const method of ['POST','PUT','PATCH','DELETE','OPTIONS']) { assert.equal((await call('/health',method)).status,405); count++; }
assert.equal((await call('/health','POST')).headers.get('allow'), 'GET, HEAD'); count++;
console.log(`${count} assertions passed; local Worker handler only, no Cloudflare deployment.`);
