import fs from 'node:fs';
import crypto from 'node:crypto';
import assert from 'node:assert/strict';
const path='phenom-watch/hosting-probe/public/ncaa-phenom-watch.html';
const original=fs.readFileSync(path);
const gitBlob=b=>crypto.createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex');
assert.equal(gitBlob(original),'cc56c214388f011113bdca5722382458ba601328','Unexpected original blob; do not modify');
const before=original.toString('utf8');
let c=before;
const once=(a,b)=>{assert.equal(c.split(a).length,2,'Anchor must appear exactly once: '+a.slice(0,70));c=c.replace(a,b)};
const helpers=`// Batch 074: shared display-only Q4 quotes. Never request sportsbook data here.
function q4For(g,v=last){return !nfl&&sim<0&&Array.isArray(v?.q4Odds)?v.q4Odds.find(q=>String(q.gameId)===String(g.gameId))||null:null}
const q4Signed=x=>Number.isFinite(x)?(x>0?'+'+x:String(x)):'—';
function q4Lines(q){
 if(!q)return ['MARKET PENDING'];
 if(q.status!=='PROVISIONAL_CAPTURED')return ['Q4 ODDS UNAVAILABLE',String(q.status||'UNVERIFIED').replaceAll('_',' ')];
 const lines=['PROVISIONAL · FANDUEL'];
 if(q.ML)lines.push('Q4 ML '+q4Signed(q.ML.favoritePrice));else lines.push('Q4 ML UNAVAILABLE');
 if(q.ATS)lines.push('Q4 ATS '+q4Signed(q.ATS.favoriteLine)+' ('+q4Signed(q.ATS.favoritePrice)+')');else lines.push('Q4 ATS UNAVAILABLE');
 return lines;
}
function q4Audit(q){
 if(!q)return 'market pending';
 const stamp=x=>Number.isSafeInteger(x)?new Date(x).toISOString():'unverified';
 const times=[q.ML&&'ML quote '+stamp(q.ML.updatedMs)+(q.ML.quoteBeforeObservedZero?' (before observed zero)':''),q.ATS&&'ATS quote '+stamp(q.ATS.updatedMs)+(q.ATS.quoteBeforeObservedZero?' (before observed zero)':'')].filter(Boolean);
 return q4Lines(q).join(' · ')+' · observed Q3 0:00 '+stamp(q.observedMs)+(times.length?' · '+times.join(' · '):'')+' · provisional, first snap unverified; frozen once, no retry';
}
`;
once("function detail(g){",helpers+"function detail(g){");
once("mask(s,46,724,169,58,'MARKET PENDING',11,'#ffe495');","const q=q4For(g);const lines=q4Lines(q);mask(s,46,724,169,58,'',11,'#ffe495');lines.forEach((line,i)=>mask(s,49,729+i*15,163,14,line,i===0?8:10,'#ffe495'));");
once("+' · first snap unverified · market pending':'Monitoring only — no frozen output'","+' · first snap unverified · '+q4Audit(q4For(g)):'Monitoring only — no frozen output · '+q4Audit(q4For(g))");
once("root.append(wrapper)}\nfunction footer","const q=q4For(g);if(q&&!expanded.has(g.gameId)){const brief=document.createElement('p');brief.className='audit';brief.textContent=q4Lines(q).join(' · ')+' · '+q.favorite;wrapper.append(brief)}root.append(wrapper)}\nfunction footer");
once(" if(alerts&&audio&&audio.state==='running')for"," if(!nfl&&sim<0&&Array.isArray(v?.q4Odds)){for(const q of v.q4Odds.filter(q=>!active.some(g=>String(g.gameId)===String(q.gameId)))){const p=document.createElement('p');p.className='audit';p.textContent=String(q.favorite||'Game')+' · '+q4Audit(q);$('history').append(p)}}\n if(alerts&&audio&&audio.state==='running')for");
new Function(c.match(/<script\b[^>]*>([\s\S]*?)<\/script>/i)[1]);
const artwork=s=>s.slice(s.indexOf('window.PHENOM_ART='),s.indexOf('/* PHENOM WATCH — display only.'));
assert.equal(artwork(before),artwork(c),'Embedded artwork changed');
const urls=s=>[...s.matchAll(/fetch\([^)]*/g)].map(x=>x[0]);assert.deepEqual(urls(c),urls(before),'Fetch calls changed');
const test=new Function('last','sim','nfl',helpers+'return {q4For,q4Lines,q4Audit};');
const quote={gameId:'101',favorite:'Alpha',status:'PROVISIONAL_CAPTURED',observedMs:1796232658294,ML:{favoritePrice:-125,updatedMs:1796232658294},ATS:{favoriteLine:1.5,favoritePrice:-110,updatedMs:1796232658294}};
const f=test({q4Odds:[quote]},-1,false);
const checks=[f.q4For({gameId:101})===quote,f.q4For({gameId:'102'})===null,f.q4Lines(quote).includes('Q4 ML -125'),f.q4Lines(quote).includes('Q4 ATS +1.5 (-110)'),f.q4Lines({...quote,ATS:null}).includes('Q4 ATS UNAVAILABLE'),f.q4Lines({status:'WINDOW_MISSED'}).includes('WINDOW MISSED'),f.q4Audit(quote).includes('first snap unverified'),test({q4Odds:[quote]},0,false).q4For({gameId:'101'})===null,test({q4Odds:[quote]},-1,true).q4For({gameId:'101'})===null];
assert.ok(checks.every(Boolean));
const result=Buffer.from(c,'utf8');fs.writeFileSync(path,result);
console.log(JSON.stringify({checks:checks.length,syntax:'pass',artwork:'identical',fetchCalls:'unchanged',originalBlob:gitBlob(original),updatedBlob:gitBlob(result),bytes:result.length}));
