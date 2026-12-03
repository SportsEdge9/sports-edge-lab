import fs from 'node:fs';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
const p='index.html',before=fs.readFileSync(p,'utf8');
assert.equal(execFileSync('git',['hash-object',p],{encoding:'utf8'}).trim(),'87e6ed026fe9470315c3dae5456492ca9309549f');
assert.equal(execFileSync('git',['hash-object','phenom-watch/hosting-probe/public/phenom-icon-192.png'],{encoding:'utf8'}).trim(),'c7d523af658487629205aec86ef09be6b91a7604');
const url='https://phenom-watch-stage.jyburns9.workers.dev/ncaa-phenom-watch.html';
assert.equal(before.split(url).length,2,'Expected one staged homepage link');
// Locate the named embedded NCAA page, not every report with a NCAA navigation control.
const keys=[...before.matchAll(/"(?:SEL_FINAL_APP_TOP_FIVE(?:\\?\/))?ncaa-fb\.html"\s*:\s*("(?:[^"\\]|\\[\s\S])*")/g)];
console.log('Named NCAA page candidates:',keys.map(x=>({index:x.index,bytes:x[1].length})));
if(keys.length!==1){
 const safe=[...before.matchAll(/ncaa-fb\.html/g)].slice(0,18).map(m=>before.slice(Math.max(0,m.index-65),m.index+70).replace(/[A-Za-z0-9+/=]{50,}/g,'[asset]'));
 console.log(JSON.stringify({contexts:safe}));throw Error('Unique named NCAA embedded page not found; no changes made');
}
const m=keys[0],raw=m[1],decoded=JSON.parse(raw);
const anchors=['<a href="ncaa-fb.html" aria-current="page">NCAA FB</a>','<a href="ncaa-fb.html">NCAA FB</a>'];
const anchor=anchors.find(a=>decoded.split(a).length===2);
assert(anchor,'Unique NCAA navigation anchor missing');
assert(!decoded.includes(url));
const encode=s=>JSON.stringify(s).slice(1,-1).replace(/<\//g,'<\\/');
const homeLink=before.match(/<a href=\\"https:\/\/phenom-watch-stage\.jyburns9\.workers\.dev\/ncaa-phenom-watch\.html\\"[\s\S]{1,1000}?PHENOM WATCH<\\\/a>/);
assert(homeLink,'Staged home link missing');
const insertion=homeLink[0],link=JSON.parse('"'+insertion+'"');
const encodedAnchor=[encode(anchor),JSON.stringify(anchor).slice(1,-1)].find(a=>raw.split(a).length===2);
assert(encodedAnchor,'Unique encoded anchor missing');
const updated=raw.replace(encodedAnchor,encodedAnchor+insertion);
assert.equal(JSON.parse(updated),decoded.replace(anchor,anchor+link));
const start=m.index+m[0].indexOf(raw);
const after=before.slice(0,start)+updated+before.slice(start+raw.length);
assert.equal(after.slice(0,start)+after.slice(start,start+updated.length).replace(insertion,'')+after.slice(start+updated.length),before);
assert.equal(after.split(url).length,3);
fs.writeFileSync(p,after);
console.log(JSON.stringify({namedNcaaPageVerified:true,existingContentUnchanged:true,sameWatcherLink:true,stagedLinks:2,productionChanged:false}));
