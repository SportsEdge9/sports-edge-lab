'use strict';
const fs=require('node:fs');
const api=require('./nhl-public-report-v1.js');
const [oldPath,newPath]=process.argv.slice(2);
if(!oldPath||!newPath)throw Error('Usage: node nhl-publish-merge.cjs existing.json incoming.json');
const read=p=>JSON.parse(fs.readFileSync(p,'utf8'));
const old=read(oldPath),incoming=read(newPath);
const prior=api.parse(old),next=api.parse(incoming);
const canonical=x=>Array.isArray(x)?x.map(canonical):x&&typeof x==='object'?Object.fromEntries(Object.keys(x).sort().map(k=>[k,canonical(x[k])])):x;
const same=(a,b)=>JSON.stringify(canonical(a))===JSON.stringify(canonical(b));
const rows=new Map(prior.map(r=>[r.game_id,r]));
for(const r of next){if(rows.has(r.game_id)){if(!same(rows.get(r.game_id),r))throw Error('Existing published final report is immutable: '+r.game_id);continue;}
if(r.summary.decision==='WAGER'&&!api.pick(r))throw Error('Incoming WAGER not eligible at current time: '+r.game_id);
if(Date.parse(r.kickoff)<=Date.now())throw Error('New pregame publication must precede start: '+r.game_id);
rows.set(r.game_id,r);}
process.stdout.write(JSON.stringify({schema:'SEL_NHL_REPORT_V1',reports:[...rows.values()]},null,2)+'\n');
