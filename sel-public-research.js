/* Public research display only; no changes to forecasts, wagers or browser ledgers. */
(function(root){
'use strict';
const time=x=>typeof x==='string'&&/T.*(?:Z|[+-]\d\d:\d\d)$/.test(x)&&Number.isFinite(Date.parse(x));
const hash=x=>/^[a-f0-9]{64}$/i.test(x||'');
const text=x=>typeof x==='string'&&x.trim();
const versions=new Set(['SEL Prop Machine v1.1','SEL Prop Machine v1.2','SEL Prop Machine v1.3']);
const day=x=>new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(x));
function nflReports(feed,now=Date.now()){
 if(feed?.schema!=='SEL_NFL_REPORT_V1'||!Array.isArray(feed.reports))throw Error('Invalid NFL report feed');
 return feed.reports.filter(r=>r&&r.sport==='NFL'&&r.synthetic===false&&r.identity_verified===true&&r.embargo_released===true&&['early_prep','pregame','deep_dive','market_check','props','final_review','results'].includes(r.phase)&&[r.game_id,r.away,r.home,r.report].every(text)&&hash(r.freeze_sha256)&&time(r.kickoff)&&time(r.as_of)&&day(r.kickoff)===r.game_date&&Date.parse(r.as_of)<=now&&(r.phase==='results'?Date.parse(r.as_of)>=Date.parse(r.kickoff):Date.parse(r.as_of)<Date.parse(r.kickoff))&&(!r.frozen||['early_prep','pregame','final_review'].includes(r.phase)));
}
function nflArchiveReports(feed,edition,now=Date.now()){
 const zoned=x=>typeof x==='string'&&/T.*(?:Z|[+-]\d\d:\d\d)$/.test(x)&&Number.isFinite(Date.parse(x));
 const nonempty=x=>typeof x==='string'&&x.trim();
 const et=x=>new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(x));
 if(feed?.schema!=='SEL_NFL_ARCHIVED_RESEARCH_V1'||feed.research_only!==true||feed.official_cohort_eligible!==false||feed.source?.schema!=='SEL_NFL_REPORT_V1'||feed.source.research_only!==true||!Array.isArray(feed.source.reports))return [];
 return feed.source.reports.filter(r=>r&&r.sport==='NFL'&&r.official_cohort_eligible===false&&r.publication_allowed===false&&r.frozen===false&&r.game_date===edition&&['early_prep','pregame','deep_dive','market_check','props','final_review'].includes(r.phase)&&[r.game_id,r.away,r.home,r.report].every(nonempty)&&/^\d+$/.test(String(r.game_id))&&zoned(r.kickoff)&&zoned(r.as_of)&&zoned(r.source_original_forecast_time)&&et(r.kickoff)===edition&&Date.parse(r.source_original_forecast_time)<=Date.parse(r.as_of)&&Date.parse(r.as_of)<Date.parse(r.kickoff)&&Date.parse(r.as_of)<=now).map(r=>({...r,research_only:true,official_cohort_eligible:false,archived_research_display:true}));
}
function propValid(p,now=Date.now()){
 if(!p||p.synthetic!==false||p.paper_only!==true||p.identity_verified!==true||p.price_verified!==true||!versions.has(p.engine)||!['NFL','NHL'].includes(p.sport)||!['WAGER','LEAN','VALUE PLAY','PASS'].includes(p.tier)||!['over','under'].includes(p.side)||!hash(p.freeze_sha256)||![p.player_id,p.player,p.team,p.game_id,p.away,p.home,p.market,p.selection,p.book].every(text)||!/^https:\/\//i.test(p.source||'')||![p.kickoff,p.frozen_at,p.quote_time].every(time)||!(Date.parse(p.quote_time)<=Date.parse(p.frozen_at)&&Date.parse(p.frozen_at)<=now&&Date.parse(p.frozen_at)<Date.parse(p.kickoff))||!Number.isFinite(p.line)||Math.abs(p.line%1)!==.5||!Number.isInteger(p.odds)||Math.abs(p.odds)<100||![p.model_p,p.final_p].every(x=>Number.isFinite(x)&&x>0&&x<1)||!Number.isFinite(p.projection)||!Number.isFinite(p.ev))return false;
 const ev=p.final_p*(p.odds>0?p.odds/100:100/-p.odds)-(1-p.final_p);
 return Math.abs(ev-p.ev)<=.001;
}
function mergeNFL(local,pub){
 const out=local.slice(),key=r=>r.game_id+'|'+r.phase+'|'+Date.parse(r.as_of),seen=new Set(local.map(key));
 for(const r of pub){if(seen.has(key(r))||r.frozen&&out.some(x=>x.game_id===r.game_id&&x.phase===r.phase&&x.frozen))continue;seen.add(key(r));out.push(r);}
 return out;
}
let propCache=null,cacheAt=0;
async function props(){
 if(propCache&&Date.now()-cacheAt<30000)return propCache;
 cacheAt=Date.now();propCache=fetch('./prop-machine-public.json',{cache:'no-store'}).then(async r=>{if(!r.ok)throw Error('Prop feed unavailable');const f=await r.json();if(f.schema!=='SEL_PROP_MACHINE_PUBLIC_V1'||!Array.isArray(f.picks))throw Error('Invalid prop feed');return f.picks.filter(p=>propValid(p));}).catch(e=>{propCache=null;throw e;});return propCache;
}
let researchCache=null;
const pmLabels={pass_yds:'Passing yards',pass_att:'Pass attempts',pass_comp:'Completions',pass_td:'Passing TD',rush_yds:'Rushing yards',rush_att:'Rush attempts',rec_yds:'Receiving yards',receptions:'Receptions',anytime_td:'Anytime TD',sog:'Shots on goal',goals:'Goals',assists:'Assists',points:'Points',saves:'Saves'};
function researchJoin(d,p,overlay){
 if(d?.schema!=='SEL_PROP_MACHINE_RESEARCH_PUBLIC_V1'||d.mode!=='UNPRICED_RESEARCH_ONLY'||!d.leagues||!/^\d{4}-\d{2}-\d{2}$/.test(d.date))throw Error('Invalid research feed');
 const result=[];
 for(const sport of ['NFL','NHL']){
  const v=d.leagues[sport];if(!v||!versions.has(v.engine)||!hash(v.source_sha256)||!time(v.generated_at)||!Array.isArray(v.rows))continue;
  const edition=v.date||d.date;
  const w=p?.schema==='SEL_PROP_MACHINE_PRICE_RESEARCH_PUBLIC_V1'&&p.mode==='RESEARCH_ONLY'&&((p.leagues?.[sport]?.date||p.date)===edition)?p.leagues?.[sport]:null;
  const prices=new Map();if(w&&hash(w.freeze_sha256)&&time(w.frozen_at)&&Array.isArray(w.rows))for(const a of w.rows){
   if(!Array.isArray(a)||a.length!==12||!['over','under'].includes(a[4])||!Number.isInteger(a[6])||Math.abs(a[6])<100||![a[3],a[7],a[8],a[9],a[10]].every(Number.isFinite)||![a[7],a[8]].every(x=>x>=0&&x<=1))continue;
   const profit=a[6]>0?a[6]/100:100/-a[6];if(Math.abs(a[8]*profit-(1-a[8])-a[9])>Math.max(.0003,.000051*(2+profit)))continue;
   const k=[String(a[0]),String(a[1]),a[2]].join('|'),mk=JSON.stringify([String(a[0]),String(a[1]),a[2],a[3],a[4]]),meta=w.row_meta?.[mk]||{},asOf=meta.frozen_at||w.frozen_at;
   if(!time(asOf)||!hash(meta.freeze_sha256||w.freeze_sha256)||Date.parse(asOf)>Date.now())continue;
   if(!prices.has(k))prices.set(k,new Map());prices.get(k).set(mk,{line:a[3],side:a[4],book:a[5],odds:a[6],modelP:a[7],blendedP:a[8],ev:a[9],projection:a[10],asOf,tier:a[11]});
  }
  for(const a of v.rows){
   if(!Array.isArray(a)||a.length!==12||![a[0],a[1],a[2],a[4],a[5],a[6],a[7]].every(text)||!time(a[3])||day(a[3])!==edition||![a[8],a[9],a[10]].every(Number.isFinite)||a[10]<0||a[10]>1)continue;
   const meta=v.row_meta?.[JSON.stringify([String(a[0]),String(a[4]),a[7]])]||{},generated=meta.generated_at||v.generated_at;
   if(!time(generated)||!hash(meta.source_sha256||v.source_sha256)||Date.parse(generated)>=Date.parse(a[3]))continue;
   const base={sport,id:a[0],away:a[1],home:a[2],kickoff:a[3],playerId:a[4],player:a[5],team:a[6],market:a[7],projection:a[8],reference:a[9],prob:a[10],generated};
   const matched=[...(prices.get([a[0],a[4],a[7]].join('|'))?.values()||[])].filter(q=>Date.parse(q.asOf)<Date.parse(a[3]));
   if(matched.length)for(const q of matched)result.push({...base,price:q});else result.push({...base,price:null});
  }
 }
 const current=d.nhl_v12_unpriced;
 const overlayRows=overlay?.schema==='SEL_NHL_PRICE_OVERLAY_V1'&&overlay.date===current?.date&&Array.isArray(overlay.rows)?overlay.rows:[];
 if(current?.date===day(Date.now())&&Array.isArray(current.rows)){
  const oldIds=new Map(result.filter(r=>r.sport==='NHL').map(r=>[r.player.toLowerCase(),r.playerId]));
  for(let i=result.length-1;i>=0;i--)if(result[i].sport==='NHL'&&day(result[i].kickoff)!==current.date)result.splice(i,1);
  const seen=new Set(result.filter(r=>r.sport==='NHL').map(r=>[r.away,r.home,r.player,r.market,r.reference].join('|')));
  for(const x of current.rows){
   if(!x||typeof x.game!=='string'||!text(x.player)||!text(x.team)||!text(x.market)||![x.line,x.projection,x.probability].every(Number.isFinite)||x.probability<.5||x.probability>1)continue;
   const [away,home]=x.game.split('–');if(!away||!home)continue;
   const key=[away,home,x.player,x.market,x.line].join('|');if(seen.has(key))continue;seen.add(key);
   result.push({sport:'NHL',id:'snapshot-'+current.date.replace(/-/g,'')+'-'+away+'-'+home,away,home,kickoff:current.date+'T00:00:00-05:00',playerId:oldIds.get(x.player.toLowerCase())||'',player:x.player,team:x.team,market:x.market,projection:x.projection,reference:x.line,prob:x.probability,price:(()=>{const q=overlayRows.find(q=>q.game===x.game&&q.player===x.player&&q.market===x.market&&q.line===x.line&&q.side==='over'&&Number.isInteger(q.odds)&&Math.abs(q.odds)>=100&&q.book);if(!q)return null;const profit=q.odds>0?q.odds/100:-100/q.odds;return {line:x.line,side:'over',book:q.book,odds:q.odds,modelP:x.probability,blendedP:x.probability,ev:x.probability*profit-(1-x.probability),breakEven:1/(1+profit),projection:x.projection,asOf:q.observed_at||'Public quote',tier:'RESEARCH'};})()});
  }
 }
 return result;
}
async function enrichResearch(rows){
 const get=async url=>{try{const r=await fetch(url,{cache:'no-store',signal:AbortSignal.timeout(4500)});return r.ok?await r.json():null}catch{return null}};
 const nhl=rows.filter(r=>r.sport==='NHL');if(!nhl.length)return rows;
 const dates=[...new Set(nhl.map(r=>day(r.kickoff)).filter(Boolean))];
 const teams=[...new Set(nhl.map(r=>r.team).filter(Boolean))];
 const [report,...data]=await Promise.all([get('./nhl-public-reports.json'),...dates.map(d=>get('https://api-web.nhle.com/v1/schedule/'+d)),...teams.map(t=>get('https://api-web.nhle.com/v1/roster/'+encodeURIComponent(t)+'/current'))]);
 const games=[...(report?.reports||[]).map(g=>({id:g.game_id,away:g.away,home:g.home,start:g.kickoff})),...data.slice(0,dates.length).flatMap(d=>(d?.gameWeek||[]).flatMap(w=>(w.games||[]).map(g=>({id:g.id,away:g.awayTeam?.abbrev,home:g.homeTeam?.abbrev,start:g.startTimeUTC}))))];
 const names=new Map();teams.forEach((t,i)=>{const roster=data[dates.length+i];for(const p of [...(roster?.forwards||[]),...(roster?.defensemen||[]),...(roster?.goalies||[])])names.set(t+'|'+(p.firstName?.default+' '+p.lastName?.default).toLowerCase(),String(p.id));});
 return rows.map(r=>{if(r.sport!=='NHL')return r;const g=games.find(g=>g.away===r.away&&g.home===r.home&&time(g.start)&&day(g.start)===day(r.kickoff));return {...r,kickoff:g?.start||(r.id.startsWith('snapshot-')?null:r.kickoff),playerId:names.get(r.team+'|'+r.player.toLowerCase())||r.playerId};});
}
async function research(){
 if(!researchCache)researchCache=Promise.all([fetch('./data/prop-machine-research.json',{cache:'no-store'}).then(r=>{if(!r.ok)throw Error('Research feed unavailable');return r.json()}),fetch('./data/prop-machine-price-research.json',{cache:'no-store'}).then(r=>r.ok?r.json():null).catch(()=>null),fetch('./data/nhl-prop-price-overlay.json',{cache:'no-store'}).then(r=>r.ok?r.json():null).catch(()=>null)]).then(([d,p,o])=>enrichResearch(researchJoin(d,p,o))).catch(e=>{researchCache=null;throw e;});return researchCache;
}
function canonTeam(s,sport){s=String(s||'').trim().toUpperCase();const aliases=sport==='NFL'?{WSH:'WAS',JAC:'JAX',LAR:'LA'}:{SJ:'SJS',LA:'LAK',NJ:'NJD',TB:'TBL',MON:'MTL',UTAH:'UTA',WAS:'WSH',VEG:'VGK'};return aliases[s]||s;}
function matchResearch(r,sport,id,kickoff,away,home){
 if(r.sport!==sport||Date.parse(r.kickoff)!==Date.parse(kickoff))return false;
 if(r.id===String(id)||sport==='NHL'&&('NHL-'+r.id).toLowerCase()===String(id).toLowerCase())return true;
 return !!away&&!!home&&canonTeam(r.away,sport)===canonTeam(away,sport)&&canonTeam(r.home,sport)===canonTeam(home,sport);
}
function renderResearchRows(target,rows){
 const make=(tag,t)=>{const n=document.createElement(tag);n.textContent=t;return n;};
 if(!rows.length){target.append(make('p','No matching research projections for this game or filter.'));return;}
 const table=make('table','');table.style.cssText='width:100%;border-collapse:collapse;font-size:13px;min-width:660px';
 const head=make('thead',''),tr=make('tr','');for(const h of ['Player / game','Market','Projection','Model ref. / P(over)','Research price snapshot','Status'])tr.append(make('th',h));head.append(tr);table.append(head);const body=make('tbody','');
 for(const r of rows.slice().sort((a,b)=>Date.parse(a.kickoff)-Date.parse(b.kickoff)||a.player.localeCompare(b.player)||a.market.localeCompare(b.market))){
  const tr=make('tr',''),q=r.price;
  for(const v of [r.player+' · '+r.away+' @ '+r.home,pmLabels[r.market]||r.market,r.projection.toFixed(2),r.reference+' / '+(r.prob*100).toFixed(1)+'%',q?q.side.toUpperCase()+' '+q.line+' · '+q.book+' '+(q.odds>0?'+':'')+q.odds+' · blended '+(q.blendedP*100).toFixed(1)+'% · est. EV '+(q.ev*100).toFixed(1)+'% · frozen '+q.asOf:'No verified price',q?'RESEARCH · personnel unverified':'UNPRICED · research only']){const td=make('td',v);td.style.cssText='padding:9px;border-bottom:1px solid #344f59;text-align:left;vertical-align:top;overflow-wrap:anywhere';tr.append(td);}body.append(tr);
 }
 table.append(body);const box=make('div','');box.style.cssText='overflow:auto;max-height:640px';box.append(table);target.append(box);
}
function renderProps(target,sport,id,kickoff,away,home){
 if(!target||!id||!time(kickoff))return;
 target.querySelectorAll('.sel-pm-game-props').forEach(n=>n.remove());
 const node=(tag,t)=>{const n=document.createElement(tag);n.textContent=t;return n;};
 const section=node('section','');section.className='panel sel-pm-game-props';section.style.cssText='padding:14px;margin:14px 0;border:1px solid #5e9fa4;border-radius:10px;background:#101e26;color:#e6eef4';
 const h=node('h2','PLAYER PROPS · POWERED BY PROP MACHINE'),status=node('p','Loading frozen paper-test props…');section.append(h,status);target.append(section);
 props().then(all=>{
  const rows=all.filter(p=>p.sport===sport&&String(p.game_id)===String(id)&&Date.parse(p.kickoff)===Date.parse(kickoff));
  const unique=new Map();for(const p of rows.sort((a,b)=>Date.parse(b.frozen_at)-Date.parse(a.frozen_at))){const k=p.player_id+'|'+p.market+'|'+p.line+'|'+p.side;if(!unique.has(k))unique.set(k,p);}
  status.textContent=unique.size?'Frozen research · paper only · prices are historical snapshots.':'No matching verified PROP MACHINE records published.';
  for(const p of unique.values()){const card=node('div','');card.style.cssText='padding:10px 0;border-top:1px solid #38545d';card.append(node('strong',p.player+' · '+p.selection+' · PAPER '+p.tier),node('p',p.book+' '+(p.odds>0?'+':'')+p.odds+' · Projection '+p.projection+' · '+(p.final_p*100).toFixed(1)+'% model · '+(p.ev*100).toFixed(1)+'% est. EV'),node('small',p.engine+' · quote '+p.quote_time+' · freeze '+p.frozen_at));section.append(card);}
 }).catch(()=>{status.textContent='Verified selection feed unavailable; no values substituted.';});
 research().then(all=>{if(!section.isConnected)return;const rows=all.filter(r=>matchResearch(r,sport,id,kickoff,away,home));const box=node('div','');box.append(node('h3','PROP MACHINE · Research projections'),node('p','Research only — current personnel and game context not independently verified. Reference lines are not book lines; real price snapshots are not live quotes.'));renderResearchRows(box,rows);section.append(box);}).catch(()=>{if(section.isConnected)section.append(node('p','Research projection feed unavailable.'));});
}

/* Read-only, per-game execution evidence. Never calculate or promote selections. */
const diveSections=[['game_flow','Game Flow'],['tactical_battle','Tactical Battle'],['why_the_pick','Why the Pick'],['upset_risk','Upset / Risk Factors'],['betting_implication','Betting Implication']];
function executionView(row){
 const e=row?.execution_evidence;
 if(!e||typeof e!=='object'||Array.isArray(e))return null;
 const stages=e.stages||{},gaps=e.gaps||{};
 const clean=v=>typeof v==='string'&&v.trim()?v.trim():null;
 const dives=['MADDEN_EFFECT_I','MADDEN_EFFECT_II'].map((key,i)=>{
  const s=stages[key]||{},sections=diveSections.map(([k,label])=>({label,value:clean(s.sections?.[k])}));
  const ok=s.status==='EXECUTED'&&!gaps[key]&&time(s.recorded_at)&&time(row.kickoff)&&Date.parse(s.recorded_at)<Date.parse(row.kickoff)&&sections.every(x=>x.value);
  return {key,title:'THE MADDEN EFFECT '+(i?'II — Second deep dive':'I — Independent scouting'),status:ok?'Recorded · not independently certified':'Incomplete',recorded_at:time(s.recorded_at)?s.recorded_at:null,sections,ml:clean(s.directions?.ML),ats:clean(s.directions?.ATS),ml_action:clean(s.actions?.ML),ats_action:clean(s.actions?.ATS),counterargument:clean(s.counterargument),gap:clean(gaps[key])};
 });
 if(dives.every(d=>d.status.startsWith('Recorded'))&&(Date.parse(dives[0].recorded_at)>=Date.parse(dives[1].recorded_at)||JSON.stringify(dives[0].sections)===JSON.stringify(dives[1].sections))){dives[1].status='Incomplete';dives[1].gap='Separate chronological second dive not established';}
 const a=e.sniper||{},original=a.original||{};
 const sniper={status:'Unavailable',reason:clean(a.reason)||clean(gaps.SNIPER),week:clean(a.week_start),leans:[],price_note:'Exact ticket prices require authenticated, publishable original capture evidence.'};
 if(a.status==='EARLY_WEEK_RESEARCH_ONLY'&&time(original.kickoff_utc)&&time(row.kickoff)&&Date.parse(original.kickoff_utc)===Date.parse(row.kickoff)){
  sniper.status='Early-week research only';
  for(const [engine,v] of Object.entries(original.leans||{})){
   if(!v||typeof v!=='object'||Array.isArray(v))continue;
   sniper.leans.push({engine,side:clean(v.side)||clean(v.selection)||'Unavailable',confidence:typeof v.confidence==='number'||typeof v.confidence==='string'?String(v.confidence):null,reason:clean(v.reason_code)});
  }
 }
 return {status:'Recorded evidence — not independent certification',dives,sniper,gaps:Object.keys(gaps)};
}
function renderExecution(target,row){
 if(!target)return;
 target.querySelectorAll('.sel-nfl-execution-evidence').forEach(n=>n.remove());
 const v=executionView(row);if(!v)return;
 const d=target.ownerDocument||root.document;
 const node=(tag,t)=>{const n=d.createElement(tag);if(t!==null&&t!==undefined)n.textContent=t;return n;};
 const box=node('section');box.className='sel-native-section sel-nfl-execution-evidence';box.style.cssText='margin:12px 0;color:inherit;overflow-wrap:anywhere';
 box.append(node('h3','NFL EXECUTION EVIDENCE'),node('p',v.status));
 for(const dive of v.dives){
  const det=node('details');det.className='sel-native-section';det.append(node('summary',dive.title+' · '+dive.status));
  if(dive.recorded_at)det.append(node('small','Recorded '+dive.recorded_at));
  if(dive.gap)det.append(node('p',dive.gap));
  for(const s of dive.sections){if(!s.value)continue;const child=node('details');child.className='sel-madden-detail';child.append(node('summary',s.label),node('p',s.value));det.append(child);}
  if(dive.ml||dive.ats)det.append(node('p','ML: '+(dive.ml||'Unavailable')+' · ATS: '+(dive.ats||'Unavailable')));
  if(dive.ml_action||dive.ats_action)det.append(node('p','ML review: '+(dive.ml_action||'Unavailable')+' · ATS review: '+(dive.ats_action||'Unavailable')));
  if(dive.counterargument)det.append(node('p','Counterargument: '+dive.counterargument));
  box.append(det);
 }
 const sn=node('details');sn.className='sel-native-section';sn.append(node('summary','SNIPER · '+v.sniper.status));
 if(v.sniper.week)sn.append(node('p','Week of '+v.sniper.week));
 if(v.sniper.reason)sn.append(node('p',v.sniper.reason));
 for(const l of v.sniper.leans)sn.append(node('p',l.engine+' · '+l.side+(l.confidence?' · confidence '+l.confidence:'')+(l.reason?' · '+l.reason:'')));
 sn.append(node('small',v.sniper.price_note));box.append(sn);
 if(v.gaps.length)box.append(node('p','Missing or incomplete: '+v.gaps.join(', ')));
 target.append(box);
}
root.SEL_PUBLIC_RESEARCH=Object.freeze({nflReports,nflArchiveReports,mergeNFL,propValid,props,renderProps,researchJoin,research,matchResearch,renderResearchRows,executionView,renderExecution});
})(window);
