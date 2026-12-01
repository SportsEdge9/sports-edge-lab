// Approved artwork resizes only; no provider requests or engine changes.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
const root=new URL('./public/',import.meta.url);
const base=process.argv[2];
if(base&&new URL(base).protocol!=='https:')throw Error('HTTPS required');
const read=async name=>{if(!base)return readFile(new URL(name,root));const r=await fetch(new URL(name,base),{cache:'no-store',signal:AbortSignal.timeout(10000),redirect:'error'});assert.equal(r.status,200,name);return Buffer.from(await r.arrayBuffer())};
const html=(await read('phenom-watch.html')).toString();
assert(html.includes('rel="manifest" href="./phenom-watch.webmanifest"'));
assert(html.includes('rel="apple-touch-icon"'));
const m=JSON.parse((await read('phenom-watch.webmanifest')).toString());
assert.equal(m.start_url,'/phenom-watch.html');
assert.equal(m.display,'standalone');
const expected=[
 ['phenom-icon-192.png',192,'any','387e552b973e42dc788e13ae8e978d46294104e12f5d498c08e1923902a12644'],
 ['phenom-icon-512.png',512,'any','28aa762d05c0c673094ca8b4feba14efe5e6ff6e132a8c64e7dc4651be562e11'],
 ['phenom-icon-maskable-512.png',512,'maskable','2f6bf63aef9ff86c2ebf1a9cfe9f5c63db00fee0a70b08d206d0b776c339dffb']
];
for(const [name,size,purpose,digest] of expected){
 assert(m.icons.some(i=>i.src==='./'+name&&i.sizes===size+'x'+size&&i.purpose===purpose));
 const b=await read(name);assert.equal(b.subarray(0,8).toString('hex'),'89504e470d0a1a0a');assert.equal(b.readUInt32BE(16),size);assert.equal(b.readUInt32BE(20),size);assert.equal(createHash('sha256').update(b).digest('hex'),digest);console.log(name+' verified '+size+'x'+size);
}
console.log(base?'Live home-screen artwork acceptance passed':'Offline home-screen artwork acceptance passed');
