import fs from 'node:fs';
import crypto from 'node:crypto';
import assert from 'node:assert/strict';
const path='phenom-watch/hosting-probe/public/nfl-phenom-watch.html';
const original=fs.readFileSync(path);
const gitBlob=b=>crypto.createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex');
assert.equal(gitBlob(original),'cf021becc3aa4e7a4c0d838fdd8a9df3369e3f55','Unexpected original viewer; abort');
const before=original.toString('utf8');
let c=before;
const once=(a,b)=>{assert.equal(c.split(a).length,2,'Unexpected anchor count: '+a.slice(0,70));c=c.replace(a,b)};
const helpers=`// NFL 081: read-only quotes from the saved NFL snapshot.
const q4Signed=x=>Number.isFinite(x)?(x>0?'+':'')+x:'—';
const q4Stamp=x=>Number.isSafeInteger(x)?new Date(x).toISOString():'unverified';
function q4Lines(q){
 if(!q)return 'Q4 MARKET PENDING';
 if(q.status!=='PROVISIONAL_CAPTURED')return 'Q4 ODDS UNAVAILABLE · '+String(q.status).replaceAll('_',' ');
 return 'PROVISIONAL · FANDUEL · '+(q.ML?'Q4 ML '+q4Signed(q.ML.favoritePrice):'Q4 ML UNAVAILABLE')+' · '+(q.ATS?'Q4 ATS '+q4Signed(q.ATS.favoriteLine)+' ('+q4Signed(q.ATS.favoritePrice)+')':'Q4 ATS UNAVAILABLE');
}
function q4Audit(q){
 if(!q)return 'Q4 MARKET PENDING';
 const stamps=[q.ML&&'ML quote '+q4Stamp(q.ML.updatedMs)+(q.ML.quoteBeforeObservedZero?' (before observed zero)':''),q.ATS&&'ATS quote '+q4Stamp(q.ATS.updatedMs)+(q.ATS.quoteBeforeObservedZero?' (before observed zero)':'')].filter(Boolean);
 return q4Lines(q)+' · observed Q3 zero '+q4Stamp(q.observedMs)+(stamps.length?' · '+stamps.join(' · '):'')+' · first snap unverified';
}
`;
once('function detail(g){',helpers+'function detail(g){');
once("wrapper.append(cardWrap);if(expanded.has(g.gameId))","wrapper.append(cardWrap);if(nfl&&sim<0&&(g.hasFrozen||g.q4Market)){const market=document.createElement('p');market.className='audit';market.textContent=q4Lines(g.q4Market);wrapper.append(market)}if(expanded.has(g.gameId))");
once("+' · first snap unverified · market pending':'Monitoring only — no frozen output'","+' · '+q4Audit(g.q4Market):'Monitoring only — no frozen output · '+q4Audit(g.q4Market)");
once("a?'-3.5 '+pct(atsProb(g)):'ATS PENDING'","a?'REF -3.5 '+pct(atsProb(g)):'ATS PENDING'");
once("+(g.hasFrozen?'FROZEN SHADOW · MARKET PENDING':'AWAITING BOUNDARY')","+(g.hasFrozen?'FROZEN SHADOW · '+(g.q4Market?.status==='PROVISIONAL_CAPTURED'?'PROVISIONAL MARKET':'MARKET PENDING'):'AWAITING BOUNDARY')");
once(":'Result pending');$('history').append(p)}",":'Result pending')+(g.q4Market?' · '+q4Audit(g.q4Market):'');$('history').append(p)}");
new Function(c.match(/<script\b[^>]*>([\s\S]*?)<\/script>/i)[1]);
const artwork=s=>s.slice(s.indexOf('window.PHENOM_ART='),s.indexOf('/* PHENOM WATCH — display only.'));
assert.ok(before.includes('window.PHENOM_ART=')&&before.includes('/* PHENOM WATCH — display only.'));
assert.equal(artwork(before),artwork(c),'Embedded artwork changed');
const urls=s=>[...s.matchAll(/fetch\([^)]*/g)].map(x=>x[0]);assert.deepEqual(urls(c),urls(before),'Fetch calls changed');
const f=new Function(helpers+'return {q4Lines,q4Audit}')();
const q={status:'PROVISIONAL_CAPTURED',observedMs:1796355000000,ML:{favoritePrice:-125,updatedMs:1796355000000},ATS:{favoriteLine:1.5,favoritePrice:-110,updatedMs:1796355000000}};
assert.ok(f.q4Lines(q).includes('Q4 ML -125'));assert.ok(f.q4Lines(q).includes('Q4 ATS +1.5 (-110)'));
assert.ok(f.q4Audit(q).includes('first snap unverified'));assert.ok(f.q4Lines(null).includes('PENDING'));
fs.writeFileSync(path,c);
console.log(JSON.stringify({syntax:'pass',artwork:'identical',fetchCalls:'unchanged',originalBlob:gitBlob(original),updatedBlob:gitBlob(Buffer.from(c))}));
