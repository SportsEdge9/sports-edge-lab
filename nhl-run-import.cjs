/* NHL direct import: merge native reports using the existing website contract. No model or wager promotion. */
'use strict';
const api=require('./nhl-public-report-v1.js');
function mergeUnpriced(previous, v){
 if(!v || !Array.isArray(v.rows)) throw Error('Expected NHL projection rows');
 const groups=new Map();
 for(const x of v.rows){if(!x.game||!x.player||!Number.isFinite(x.probability)||x.probability<.5||x.probability>1)continue; if(!groups.has(x.game))groups.set(x.game,[]);groups.get(x.game).push(x);}
 const rows=[...groups.values()].flatMap(a=>a.sort((a,b)=>b.probability-a.probability).slice(0,20));
 return {...previous,nhl_v12_unpriced:{...v,minimum_probability:.5,max_per_game:20,rows}};
}
function enrichIceProjections(report,research){
 const simple=research?.nhl_v12_unpriced;
 if(simple?.date===report.game_date && Array.isArray(simple.rows)){
  const rows=mergeUnpriced({},simple).nhl_v12_unpriced.rows.filter(x=>x.game.split('–').sort().join('|')===[report.away,report.home].sort().join('|'));
  if(rows.length){const old=report.sections.ice??{},groups=new Map();for(const x of rows){const key=x.team+'|'+x.player;if(!groups.has(key))groups.set(key,{playerName:x.player,team:x.team,status:'RESEARCH ONLY',markets:[]});groups.get(key).markets.push({market:({sog:'Shots on goal',goals:'Goals',assists:'Assists',points:'Points',saves:'Saves'})[x.market]??x.market,projection:x.projection,modelReferenceLine:x.line,modelOverProbability:x.probability,bookPrice:'Not available'});}return {...report,sections:{...report.sections,ice:{...old,projectionCount:rows.length,projectionSourceStatus:'Unpriced V1.2 research',projections:[...groups.values()]}}};}
 }
 const v=research?.leagues?.NHL;
 if(research?.schema!=='SEL_PROP_MACHINE_RESEARCH_PUBLIC_V1'||research.mode!=='UNPRICED_RESEARCH_ONLY'||research.date!==report.game_date||!Array.isArray(v?.rows)||!/^SEL Prop Machine v1\.\d+$/.test(v.engine)||!/^[a-f0-9]{64}$/i.test(v.source_sha256||''))return report;
 const groups=new Map(),seen=new Set(),marketLabels={sog:'Shots on goal',goals:'Goals',assists:'Assists',points:'Points',saves:'Saves'};
 for(const a of v.rows){
  if(!Array.isArray(a)||a.length!==12||String(a[0])!==report.game_id||a[1]!==report.away||a[2]!==report.home||![report.away,report.home].includes(a[6])||!/^\d{5,10}$/.test(String(a[4]))||typeof a[5]!=='string'||!a[5].trim()||!Object.hasOwn(marketLabels,a[7])||![a[8],a[9],a[10]].every(Number.isFinite)||a[8]<0||a[9]<0||a[10]<0||a[10]>1)continue;
  const key=String(a[4])+'|'+a[6],rowKey=key+'|'+a[7];if(seen.has(rowKey))continue;seen.add(rowKey);
  if(!groups.has(key))groups.set(key,{playerName:a[5],playerId:String(a[4]),team:a[6],status:'RESEARCH ONLY — current personnel not independently verified',markets:[]});
  groups.get(key).markets.push({market:marketLabels[a[7]],projection:a[8],modelReferenceLine:a[9],modelOverProbability:a[10],snapshotRole:a[11]??'UNKNOWN',bookPrice:'Not verified'});
 }
 if(!seen.size)return report;
 const old=report.sections.ice??{};
 if(Array.isArray(old.projections)&&old.projections.length&&Date.parse(old.projectionGeneratedAt||'')>Date.parse(v.generated_at))return report;
 const ice={...old,methodology:old.methodology??`${v.engine} · retained model projections. Model reference lines are not sportsbook lines.`,risk:old.risk??'Research only. Current personnel, live book prices and executable odds are not independently verified. No official selection inferred.',projectionCount:seen.size,projectionGeneratedAt:v.generated_at,projectionSourceSHA256:v.source_sha256,projectionSourceStatus:v.source_status??'Research snapshot',projections:[...groups.values()].sort((a,b)=>a.team.localeCompare(b.team)||a.playerName.localeCompare(b.playerName))};
 return {...report,sections:{...report.sections,ice}};
}
function mergeReports(previous,incoming,api,now=Date.now(),research=null){
  const base=api.parse(previous,now);
  if(incoming?.schema!=="SEL_NHL_REPORT_V1"||!Array.isArray(incoming.reports))throw Error("Expected SEL_NHL_REPORT_V1 report");
  const byId=new Map(base.map(r=>[r.game_id,r]));
  const canonical=x=>Array.isArray(x)?x.map(canonical):x&&typeof x==="object"?Object.fromEntries(Object.keys(x).sort().map(k=>[k,canonical(x[k])])):x;
  const same=(a,b)=>JSON.stringify(canonical(a))===JSON.stringify(canonical(b));
  const receipt={added:0,updated:0,unchanged:0,projectionGames:0,projectionRows:0,retained:[]};
  const seen=new Set();
  for(let r of incoming.reports){
    const id=r?.game_id;
    if(!api.reportOK(r,now)||seen.has(id)){receipt.retained.push({game_id:id??null,reason:"Invalid or duplicate incoming record"});continue;}
    seen.add(id);
    const prior=byId.get(id);
    r=enrichIceProjections(r,research??incoming.prop_research);
    if(prior?.sections?.ice?.projections?.length&&!r.sections.ice?.projections?.length){const {projections,projectionCount,projectionGeneratedAt,projectionSourceSHA256,projectionSourceStatus,methodology,risk}=prior.sections.ice;r={...r,sections:{...r.sections,ice:{methodology,risk,...r.sections.ice,projections,projectionCount,projectionGeneratedAt,projectionSourceSHA256,projectionSourceStatus}}};}
    if(prior&&same(prior,{...r,sections:{...r.sections,ice:prior.sections.ice}})&&Date.parse(r.as_of)===Date.parse(prior.as_of)&&!same(prior.sections.ice,r.sections.ice)&&r.sections.ice?.projections?.length){byId.set(id,r);receipt.updated++;continue;}
    if(!prior){byId.set(id,r);receipt.added++;continue;}
    if(same(prior,r)){receipt.unchanged++;continue;}
    if(prior.away!==r.away||prior.home!==r.home||Object.entries(prior.engines).some(([k,v])=>v.frozen&&!same(v.frozen,r.engines[k]?.frozen))){receipt.retained.push({game_id:id,reason:"Existing identity or frozen forecast protected"});continue;}
    if(Number.isFinite(Date.parse(r.as_of))&&Number.isFinite(Date.parse(prior.as_of))&&Date.parse(r.as_of)<Date.parse(prior.as_of)){receipt.retained.push({game_id:id,reason:"Existing newer or same-time report retained"});continue;}
    byId.set(id,r);receipt.updated++;
  }
  const feed={...previous,reports:[...byId.values()]};
  api.parse(feed,now);
  for(const id of seen){const ice=byId.get(id)?.sections?.ice;if(Array.isArray(ice?.projections)&&ice.projections.length){receipt.projectionGames++;receipt.projectionRows+=ice.projections.reduce((n,p)=>n+(Array.isArray(p.markets)?p.markets.length:0),0);}}
  return {feed,receipt};
}

function mergePropHandoff(previousResearch,previousPrices,incoming,now=Date.now()){
 const {mergePropResearch}=require('./nhl-prop-research-merge.cjs');
 const r=incoming.prop_research,p=incoming.prop_price_research;
 if(r?.nhl_v12_unpriced || incoming.nhl_v12_unpriced){const research=mergeUnpriced(previousResearch,r?.nhl_v12_unpriced??incoming.nhl_v12_unpriced);return {research,prices:previousPrices,receipt:{projectionMarkets:research.nhl_v12_unpriced.rows.length,unpricedMarkets:research.nhl_v12_unpriced.rows.length}};}
 if(!r&&!p)return null;
 if(!r||!p||r.date!==p.date)throw Error('Incomplete PROP MACHINE handoff');
 const games=new Map(incoming.reports.filter(x=>api.reportOK(x,now)).map(x=>[x.game_id,x]));
 const n=r.leagues?.NHL,w=p.leagues?.NHL;
 if(!Array.isArray(n?.rows)||!Array.isArray(w?.rows))throw Error('Missing NHL prop rows');
 const projections=n.rows.filter(a=>{const g=games.get(String(a[0]));return g&&a[1]===g.away&&a[2]===g.home&&Date.parse(a[3])===Date.parse(g.kickoff)&&Date.parse(n.generated_at)<=Date.parse(g.as_of)&&[g.home,g.away].includes(a[6]);});
 const matches=new Set(projections.map(a=>[String(a[0]),String(a[4]),a[7]].join('|')));
 const priced=w.rows.filter(a=>{const g=games.get(String(a[0])),k=JSON.stringify([String(a[0]),String(a[1]),a[2],a[3],a[4]]),m=w.row_meta?.[k]||{},frozen=m.frozen_at||w.frozen_at;return g&&matches.has([String(a[0]),String(a[1]),a[2]].join('|'))&&Date.parse(frozen)<=now&&Date.parse(frozen)<Date.parse(g.kickoff);});
 const proj=mergePropResearch(previousResearch,{...r,leagues:{NHL:{...n,rows:projections}}},'SEL_PROP_MACHINE_RESEARCH_PUBLIC_V1',now);
 const price=mergePropResearch(previousPrices,{...p,leagues:{NHL:{...w,rows:priced}}},'SEL_PROP_MACHINE_PRICE_RESEARCH_PUBLIC_V1',now);
 const receipt={projectionMarkets:projections.length,pricedLines:priced.length,pricedMarkets:new Set(priced.map(a=>[String(a[0]),String(a[1]),a[2]].join('|'))).size,projectionRowsAdded:proj.added,priceRowsAdded:price.added,retainedPriceRows:price.retained,rejected:n.rows.length-projections.length+w.rows.length-priced.length+proj.rejected+price.rejected};
 receipt.unpricedMarkets=receipt.projectionMarkets-receipt.pricedMarkets;
 return {research:proj.feed,prices:price.feed,receipt};
}

module.exports={mergeUnpriced,mergePropHandoff,enrichIceProjections,mergeReports:(previous,incoming,now,research)=>mergeReports(previous,incoming,api,now,research)};
if(require.main===module){
 const fs=require('node:fs'),path=require('node:path');
 const source=process.argv[2]||path.join(__dirname,'runtime','nhl','latest.json');
 const target=path.join(__dirname,'nhl-public-reports.json');
 const incoming=JSON.parse(fs.readFileSync(source,'utf8'));
 const researchPath=process.argv[3]||path.join(__dirname,'data','prop-machine-research.json');
 const research=incoming.prop_research??(fs.existsSync(researchPath)?JSON.parse(fs.readFileSync(researchPath,'utf8')):null);
 if(incoming.nhl_v12_unpriced||incoming.prop_research?.nhl_v12_unpriced){const propTarget=path.join(__dirname,'data','prop-machine-research.json');const feed=mergeUnpriced(JSON.parse(fs.readFileSync(propTarget,'utf8')),incoming.nhl_v12_unpriced??incoming.prop_research.nhl_v12_unpriced);fs.writeFileSync(propTarget+'.tmp',JSON.stringify(feed,null,2)+'\n');fs.renameSync(propTarget+'.tmp',propTarget);console.log(JSON.stringify({projectionMarkets:feed.nhl_v12_unpriced.rows.length}));if(!Array.isArray(incoming.reports)){const existing=JSON.parse(fs.readFileSync(target,'utf8'));existing.reports=existing.reports.map(r=>enrichIceProjections(r,feed));fs.writeFileSync(target+'.tmp',JSON.stringify(existing,null,2)+'\n');fs.renameSync(target+'.tmp',target);process.exit(0);}}
 const result=module.exports.mergeReports(JSON.parse(fs.readFileSync(target,'utf8')),incoming,Date.now(),research);
 if(result.receipt.added||result.receipt.updated){const tmp=target+'.tmp';fs.writeFileSync(tmp,JSON.stringify(result.feed,null,2)+'\n');fs.renameSync(tmp,target);}
 const pricedTarget=path.join(__dirname,'data','prop-machine-price-research.json');
 const propTarget=path.join(__dirname,'data','prop-machine-research.json');
 if(incoming.prop_research||incoming.prop_price_research){
  const p=mergePropHandoff(JSON.parse(fs.readFileSync(propTarget,'utf8')),JSON.parse(fs.readFileSync(pricedTarget,'utf8')),incoming);
  for(const [target,feed] of [[propTarget,p.research],[pricedTarget,p.prices]]){const tmp=target+'.tmp';fs.writeFileSync(tmp,JSON.stringify(feed,null,2)+'\n');fs.renameSync(tmp,target);}
  result.receipt.propMachine=p.receipt;
 }
 console.log(JSON.stringify(result.receipt));
}
