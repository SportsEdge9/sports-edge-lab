'use strict';
/* Research feed transport only. No forecasts, ranking, or official admission changes. */
function mergeNFLPropHandoff(previousResearch,previousPrices,incoming,now=Date.now()){
 const R='SEL_PROP_MACHINE_RESEARCH_PUBLIC_V1',P='SEL_PROP_MACHINE_PRICE_RESEARCH_PUBLIC_V1';
 const stamp=x=>typeof x==='string'&&/T.*(?:Z|[+-]\d\d:\d\d)$/.test(x)&&Number.isFinite(Date.parse(x));
 const past=x=>stamp(x)&&Date.parse(x)<=now;
 const hash=x=>typeof x==='string'&&/^[a-f0-9]{64}$/i.test(x);
 const day=x=>new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(x));
 const dateOK=x=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(x);
 const team=x=>({JAC:'JAX',WSH:'WAS',LAR:'LA',TB:'TB'}[x]||x);
 const markets=new Set(['pass_yds','pass_att','pass_comp','pass_td','rush_yds','rush_att','rec_yds','receptions','anytime_td']);
 const nonempty=x=>typeof x==='string'&&!!x.trim();
 const r=incoming?.prop_research,p=incoming?.prop_price_research;
 if(incoming?.schema!=='SEL_NFL_REPORT_V1'||!Array.isArray(incoming.reports))throw Error('Expected native NFL report');
 if(!r&&!p)return null;
 if(r?.schema!==R||r.mode!=='UNPRICED_RESEARCH_ONLY'||p?.schema!==P||p.mode!=='RESEARCH_ONLY'||!dateOK(r.date)||r.date!==p.date)throw Error('Incomplete NFL prop handoff');
 const n=r.leagues?.NFL,w=p.leagues?.NFL,date=r.date;
 if(!Array.isArray(n?.rows)||!Array.isArray(w?.rows)||!/^SEL Prop Machine v1\.\d+$/.test(n.engine)||!past(n.generated_at)||!hash(n.source_sha256)||!past(w.frozen_at)||!hash(w.freeze_sha256))throw Error('Invalid NFL prop snapshot');
 const games=new Map();
 for(const g of incoming.reports){
  if(g?.sport!=='NFL'||g.game_date!==date||!stamp(g.kickoff)||day(g.kickoff)!==date||!past(g.as_of)||Date.parse(g.as_of)>=Date.parse(g.kickoff)||!g.game_id)continue;
  for(const id of [g.game_id,g.source_game_id].filter(Boolean)){
   const key=String(id),old=games.get(key);
   if(old&&String(old.game_id)!==String(g.game_id))throw Error('Ambiguous NFL game identity');
   if(!old||Date.parse(g.as_of)>Date.parse(old.as_of))games.set(key,g);
  }
 }
 const pk=a=>JSON.stringify([String(a[0]),String(a[4]),a[7]]);
 const qk=a=>JSON.stringify([String(a[0]),String(a[1]),a[2],a[3],a[4]]);
 const usable=new Map(), rejected={projections:0,prices:0};
 const allowed=(time,g)=>past(time)&&Date.parse(time)<=Date.parse(g.as_of)&&Date.parse(time)<Date.parse(g.kickoff);
 const projections=[];
 for(const a of n.rows){
  if(!Array.isArray(a)||a.length!==12){rejected.projections++;continue;}
  const g=games.get(String(a[0])),m=n.row_meta?.[pk(a)]||{},at=m.generated_at||n.generated_at,sha=m.source_sha256||n.source_sha256;
  const id=String(a[0]),parts=id.match(/^\d{4}_\d{1,2}_([A-Z]{2,3})_([A-Z]{2,3})$/),cross=String(g?.source_game_id||'').match(/^\d{4}_\d{1,2}_([A-Z]{2,3})_([A-Z]{2,3})$/);
  const sides=parts||cross;
  const identity=sides?team(a[1])===team(sides[1])&&team(a[2])===team(sides[2]):g&&team(a[1])===team(g.away)&&team(a[2])===team(g.home);
  if(!g||!identity||!allowed(at,g)||!hash(sha)||!stamp(a[3])||Date.parse(a[3])!==Date.parse(g.kickoff)||!/^00-\d{7}$/.test(String(a[4]))||!nonempty(a[5])||![team(a[1]),team(a[2])].includes(team(a[6]))||!markets.has(a[7])||![a[8],a[9],a[10]].every(Number.isFinite)||a[8]<0||a[9]<0||a[10]<0||a[10]>1){rejected.projections++;continue;}
  const key=pk(a);if(usable.has(key))continue;
  usable.set(key,{g,at,sha});projections.push(a);
 }
 const prices=[],seen=new Set();
 for(const a of w.rows){
  if(!Array.isArray(a)||a.length!==12){rejected.prices++;continue;}
  const key=qk(a),v=usable.get(JSON.stringify([String(a[0]),String(a[1]),a[2]])),m=w.row_meta?.[key]||{},at=m.frozen_at||w.frozen_at,sha=m.freeze_sha256||w.freeze_sha256,profit=a[6]>0?a[6]/100:100/-a[6];
  if(!v||!allowed(at,v.g)||!hash(sha)||!Number.isFinite(a[3])||a[3]<0||a[3]%1!==.5||!['over','under'].includes(a[4])||!nonempty(a[5])||!Number.isInteger(a[6])||Math.abs(a[6])<100||![a[7],a[8]].every(x=>Number.isFinite(x)&&x>=0&&x<=1)||![a[9],a[10]].every(Number.isFinite)||a[10]<0||Math.abs(a[8]*profit-(1-a[8])-a[9])>Math.max(.0003,.000051*(2+profit))||!['WAGER','LEAN','PASS','VALUE PLAY'].includes(a[11])||(m.observed_at&&(!past(m.observed_at)||Date.parse(m.observed_at)>Date.parse(at)))){rejected.prices++;continue;}
  if(!seen.has(key)){seen.add(key);prices.push(a);}
 }
 function merge(old,src,rows,schema,mode,key,isPrice){
  if(old?.schema!==schema||old.mode!==mode||!dateOK(old.date)||!old.leagues)throw Error('Existing public prop feed invalid');
  const o=old.leagues.NFL,od=o?.date||old.date;if(o&&date<od)return {feed:old,added:0,retained:0,olderEdition:true};
  const values=new Map(),meta={};
  function provenance(v,a){const m=v.row_meta?.[key(a)]||{};return isPrice?{...m,frozen_at:m.frozen_at||v.frozen_at,freeze_sha256:m.freeze_sha256||v.freeze_sha256}:{...m,generated_at:m.generated_at||v.generated_at,source_sha256:m.source_sha256||v.source_sha256};}
  if(o&&od===date)for(const a of o.rows||[]){values.set(key(a),a);meta[key(a)]=provenance(o,a);}
  let added=0,retained=0;for(const a of rows){const k=key(a);if(values.has(k)){retained++;continue;}values.set(k,a);meta[k]=provenance(src,a);added++;}
  if(!rows.length)return {feed:old,added,retained};
  const leagues=Object.fromEntries(Object.entries(old.leagues).map(([s,v])=>[s,{...v,date:v.date||old.date}]));
  leagues.NFL={...src,date,rows:[...values.values()],row_meta:meta};
  return {feed:{...old,date:date>old.date?date:old.date,leagues},added,retained};
 }
 const a=merge(previousResearch,n,projections,R,'UNPRICED_RESEARCH_ONLY',pk,false),b=merge(previousPrices,w,prices,P,'RESEARCH_ONLY',qk,true);
 const pricedMarkets=new Set(prices.map(x=>JSON.stringify([String(x[0]),String(x[1]),x[2]]))).size;
 return {research:a.feed,prices:b.feed,receipt:{projectionMarkets:projections.length,pricedLines:prices.length,pricedMarkets,unpricedMarkets:projections.length-pricedMarkets,positiveEV:prices.filter(x=>x[9]>0).length,negativeEV:prices.filter(x=>x[9]<0).length,projectionRowsAdded:a.added,priceRowsAdded:b.added,retainedPriceRows:b.retained,rejected,olderEdition:!!(a.olderEdition||b.olderEdition)}};
}
module.exports={mergeNFLPropHandoff};
if(require.main===module){const fs=require('node:fs'),path=require('node:path');const input=process.argv[2];if(!input)throw Error('Expected native NFL report path');const read=p=>JSON.parse(fs.readFileSync(p,'utf8')),rp=path.join(__dirname,'data','prop-machine-research.json'),pp=path.join(__dirname,'data','prop-machine-price-research.json');const result=mergeNFLPropHandoff(read(rp),read(pp),read(input));if(result){for(const [p,v] of [[rp,result.research],[pp,result.prices]]){const tmp=p+'.tmp';fs.writeFileSync(tmp,JSON.stringify(v,null,2)+'\n');fs.renameSync(tmp,p);}console.log(JSON.stringify(result.receipt));}else console.log(JSON.stringify({propMachine:'No embedded research handoff'}));}
