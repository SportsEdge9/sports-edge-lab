/* NHL direct import: merge native reports using the existing website contract. No model or wager promotion. */
'use strict';
const api=require('./nhl-public-report-v1.js');
function mergeReports(previous,incoming,api,now=Date.now()){
  const base=api.parse(previous,now);
  if(incoming?.schema!=="SEL_NHL_REPORT_V1"||!Array.isArray(incoming.reports))throw Error("Expected SEL_NHL_REPORT_V1 report");
  const byId=new Map(base.map(r=>[r.game_id,r]));
  const canonical=x=>Array.isArray(x)?x.map(canonical):x&&typeof x==="object"?Object.fromEntries(Object.keys(x).sort().map(k=>[k,canonical(x[k])])):x;
  const same=(a,b)=>JSON.stringify(canonical(a))===JSON.stringify(canonical(b));
  const receipt={added:0,updated:0,unchanged:0,retained:[]};
  const seen=new Set();
  for(const r of incoming.reports){
    const id=r?.game_id;
    if(!api.reportOK(r,now)||seen.has(id)){receipt.retained.push({game_id:id??null,reason:"Invalid or duplicate incoming record"});continue;}
    seen.add(id);
    const prior=byId.get(id);
    if(!prior){byId.set(id,r);receipt.added++;continue;}
    if(same(prior,r)){receipt.unchanged++;continue;}
    if(prior.away!==r.away||prior.home!==r.home||Date.parse(prior.kickoff)!==Date.parse(r.kickoff)||prior.freeze_sha256!==r.freeze_sha256||Object.entries(prior.engines).some(([k,v])=>v.frozen&&!same(v.frozen,r.engines[k]?.frozen))){receipt.retained.push({game_id:id,reason:"Existing identity or frozen forecast protected"});continue;}
    if(Date.parse(r.as_of)<=Date.parse(prior.as_of)){receipt.retained.push({game_id:id,reason:"Existing newer or same-time report retained"});continue;}
    byId.set(id,r);receipt.updated++;
  }
  const feed={...previous,reports:[...byId.values()]};
  api.parse(feed,now);
  return {feed,receipt};
}
module.exports={mergeReports:(previous,incoming,now)=>mergeReports(previous,incoming,api,now)};
if(require.main===module){
 const fs=require('node:fs'),path=require('node:path');
 const source=process.argv[2]||path.join(__dirname,'runtime','nhl','latest.json');
 const target=path.join(__dirname,'nhl-public-reports.json');
 const result=module.exports.mergeReports(JSON.parse(fs.readFileSync(target,'utf8')),JSON.parse(fs.readFileSync(source,'utf8')));
 if(result.receipt.added||result.receipt.updated){const tmp=target+'.tmp';fs.writeFileSync(tmp,JSON.stringify(result.feed,null,2)+'\n');fs.renameSync(tmp,target);}
 console.log(JSON.stringify(result.receipt));
}
