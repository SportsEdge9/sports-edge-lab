/* SEL NFL unified import V2 — additive browser research display. No public-feed or wager writes. */
(function(root){'use strict';
const KEY='sel_nfl_report_ledger_v1', SCHEMA='SEL_NFL_RESEARCH_DISPLAY_V2';
const num=Number.isFinite, blank=x=>typeof x==='string'&&x.trim().length>0, odds=x=>Number.isInteger(x)&&Math.abs(x)>=100, p=x=>num(x)&&x>=0&&x<=1, pct=x=>(100*x).toFixed(1)+'%', signed=x=>(x>0?'+':'')+x, payout=x=>x>0?x/100:100/-x, day=x=>new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(x));
const tiers=new Set(['WAGER','LEAN','VALUE PLAY REVIEW','VALUE PLAY','PASS','BLOCKED']);
function validateReport(r){const d=r.research_display;if(d==null)return;const bad=m=>{throw Error('Unified NFL research import: '+m);};
 if(r.sport!=='NFL'||r.phase!=='final_review'||d.schema!==SCHEMA||d.research_only!==true||d.official_cohort_eligible!==false||r.official_cohort_eligible!==false||r.publication_allowed!==false||d.lock_approved!==false||r.homepage?.picks?.length||r.frozen!==false||!Array.isArray(d.market_movers)||d.market_movers.length)bad('research-only boundary');
 if(!num(r.summary?.edge_points)||r.summary.edge_points<0||!num(r.summary?.away_score)||!num(r.summary?.home_score)||![d.line_rank,d.matchup_rank].every(x=>x==null||Number.isInteger(x)&&x>=1&&x<=5)||typeof d.dog_candidate!=='boolean')bad('rank or score');
 if(!Array.isArray(d.v2)||d.v2.length!==2||new Set(d.v2.map(x=>x.market)).size!==2)bad('ML/ATS pair');
 for(const m of d.v2){if(m.game_id!==r.source_game_id||!['ML','ATS'].includes(m.market)||!blank(m.selection)||!odds(m.american_price)||![m.win,m.push,m.loss].every(p)||Math.abs(m.win+m.push+m.loss-1)>1e-5||!num(m.ev)||Math.abs(m.win*payout(m.american_price)-m.loss-m.ev)>1e-5||!tiers.has(m.research_classification)||m.official_cohort_eligible!==false||m.official_tier!=='BLOCKED'||m.official_paper_units!==0)bad('invalid V2 research settlement');}
 if(!Array.isArray(d.props)||d.props.length>500)bad('prop list');
 for(const q of d.props){if(q.game_id!==r.source_game_id||!blank(q.player)||!blank(q.market)||!['over','under'].includes(q.side)||!num(q.line)||!odds(q.american_odds)||!p(q.model_probability)||!num(q.ev)||Math.abs(q.model_probability*payout(q.american_odds)-(1-q.model_probability)-q.ev)>1e-5||q.official_cohort_eligible!==false||!(/^https:\/\//i.test(q.source||q.price_source||''))||!(q.home_rank==null||Number.isInteger(q.home_rank)&&q.home_rank>=1&&q.home_rank<=3))bad('prop reference valuation');}
 if(!d.big_vern||![d.big_vern.book,d.big_vern.a_v41,d.big_vern.b_v41].every(x=>num(x)&&x>=0))bad('Big Vern totals');
}
// Existing forecast records may receive display-only metadata, never replacement scores or reports.
function enrich(old,entry,canon){if(old.research_display||!entry.research_display||old.frozen||entry.frozen||old.homepage!=null||old.summary?.edge_points!=null)return null;validateReport(entry);const strip=r=>{const x={...r,summary:{...r.summary}};delete x.imported_at;delete x.research_display;delete x.homepage;delete x.summary.edge_points;return x;};if(JSON.stringify(canon(strip(old)))!==JSON.stringify(canon(strip(entry))))return null;return {...old,summary:{...old.summary,edge_points:entry.summary.edge_points},homepage:entry.homepage,research_display:entry.research_display};}
// Direct intake: availability/eligibility checks never reject an otherwise readable report.
// Official publication and wager eligibility remain separate. Preserve supplied values and original freezes.
const canonical=x=>Array.isArray(x)?x.map(canonical):x&&typeof x==='object'?Object.fromEntries(Object.keys(x).sort().map(k=>[k,canonical(x[k])])):x;
const teamKey=x=>String(x??'').trim().toLowerCase().replace(/[^a-z0-9]/g,'');
const parseDay=x=>Number.isFinite(Date.parse(x))?day(Date.parse(x)):'';
const sameTime=(a,b)=>Number.isFinite(Date.parse(a))&&Number.isFinite(Date.parse(b))?Date.parse(a)===Date.parse(b):String(a??'')===String(b??'');
function directPlan(raw,games=[],prior=[]){
 const list=Array.isArray(raw)?raw:Array.isArray(raw?.reports)?raw.reports:Array.isArray(raw?.source?.reports)?raw.source.reports:[raw];
 const next=prior.slice(),added=[],duplicates=[],warnings=[],pending=[];
 for(const original of list){
  if(!original||typeof original!=='object'||Array.isArray(original)||original.sport!=='NFL'){pending.push(original);warnings.push('Non-NFL or unreadable entry retained separately');continue;}
  const r={...original},match=(t,n)=>[t?.name,t?.abbr].some(x=>teamKey(x)&&teamKey(x)===teamKey(n));
  const suppliedDay=r.game_date||parseDay(r.kickoff);
  const candidates=games.filter(g=>g?.sport==='NFL'&&parseDay(g.date)===suppliedDay&&match(g.away,r.away)&&match(g.home,r.home)&&(!r.game_id||String(g.id)===String(r.game_id)));
  const g=candidates.length===1?candidates[0]:null;
  if(!g)warnings.push((r.away||'?')+' @ '+(r.home||'?')+': schedule match pending; supplied identity retained');
  if(!g&&(!blank(String(r.game_id??''))||!blank(r.away)||!blank(r.home)||!/^\d{4}-\d{2}-\d{2}$/.test(suppliedDay||''))){pending.push(original);continue;}
  const entry={...r,game_id:String(g?.id??r.game_id),away:g?.away.name??r.away,home:g?.home.name??r.home,game_date:suppliedDay,import_preview:true};
  // Do not replace source kickoff when the supplied time conflicts.
  if(!entry.kickoff&&g)entry.kickoff=g.date;
  if(g&&entry.kickoff&&!sameTime(entry.kickoff,g.date))warnings.push(entry.game_id+': kickoff differs; original retained');
  if(!blank(entry.report))entry.report='';
  if(!Array.isArray(entry.engines)||entry.engines.some(e=>!e||typeof e!=='object')){entry.engines=Array.isArray(entry.engines)?entry.engines.filter(e=>e&&typeof e==='object'):[];entry.import_source=original;}
  if(entry.summary!=null&&(typeof entry.summary!=='object'||Array.isArray(entry.summary))){entry.import_source=original;delete entry.summary;}
  if(!Number.isFinite(Date.parse(entry.as_of)))warnings.push(entry.game_id+': timestamp unavailable; not a certified pregame forecast');
  if(entry.phase!=='results'&&Number.isFinite(Date.parse(entry.as_of))&&Number.isFinite(Date.parse(entry.kickoff))&&Date.parse(entry.as_of)>=Date.parse(entry.kickoff))warnings.push(entry.game_id+': post-kickoff timestamp; not a certified pregame forecast');
  delete entry.imported_at;
  const old=next.find(x=>x.game_id===entry.game_id&&x.phase===entry.phase&&sameTime(x.as_of,entry.as_of));
  const clean=x=>{const z={...x};delete z.imported_at;delete z.import_preview;return z;};
  if(old){
   if(JSON.stringify(canonical(clean(old)))===JSON.stringify(canonical(clean(entry)))){duplicates.push(entry);continue;}
   // A same-timestamp addition may add missing display metadata without replacing scores.
   let enriched=null;try{enriched=enrich(old,entry,canonical);}catch(_){}
   if(enriched){next[next.indexOf(old)]={...enriched,import_preview:true};added.push(enriched);continue;}
   pending.push(original);warnings.push(entry.game_id+': conflicting revision retained separately; original unchanged');continue;
  }
  if(entry.frozen===true&&next.some(x=>x.game_id===entry.game_id&&x.frozen===true&&((x.phase==='final_review')===(entry.phase==='final_review')))){pending.push(original);warnings.push(entry.game_id+': original freeze retained; alternate revision saved separately');continue;}
  entry.imported_at=new Date().toISOString();next.push(entry);added.push(entry);
 }
 return {next,added,duplicates,warnings,pending};
}
function retainPending(pending){if(!pending.length)return;const key=KEY+'_pending';let old=[];try{const x=JSON.parse(root.localStorage.getItem(key)||'[]');if(Array.isArray(x))old=x;}catch(_){}const seen=new Set(old.map(x=>JSON.stringify(canonical(x))));for(const r of pending){const k=JSON.stringify(canonical(r));if(!seen.has(k)){old.push(r);seen.add(k);}}root.localStorage.setItem(key,JSON.stringify(old));}
function installDirectIntake(){if(typeof root.selReportPlan!=='function')return;root.selReportPlan=function(raw,games,prior){const plan=directPlan(raw,games,prior);retainPending(plan.pending);root.setTimeout(()=>{const msg=root.document?.getElementById('selReportMessage');if(msg&&plan.warnings.length){msg.append(root.document.createTextNode(' '+plan.warnings.length+' note(s); '+plan.pending.length+' alternate/unmatched records retained separately. No full-slate rejection.'));msg.title=plan.warnings.join('\n');}},0);return plan;};}
let archivedRows=[], archiveDay='', archivePending=null;const archivePath=d=>'./nfl-archived-research-'+d.replace(/-/g,'')+'.json';
function archiveRows(feed,now=Date.now()){const d=feed?.source;if(feed?.schema!=='SEL_NFL_ARCHIVED_RESEARCH_V1'||feed.research_only!==true||feed.official_cohort_eligible!==false||d?.schema!=='SEL_NFL_REPORT_V1'||!Array.isArray(d.reports))throw Error('Invalid NFL research archive container');const seen=new Set();return d.reports.filter(r=>{if(!r||r.sport!=='NFL'||![r.game_id,r.away,r.home].every(blank)||!/^\d{4}-\d{2}-\d{2}$/.test(r.game_date||''))return false;const k=[r.game_id,r.phase,r.as_of].join('|');if(seen.has(k))return false;seen.add(k);return true;}).map(r=>({...r,import_preview:true,publication_allowed:false,official_cohort_eligible:false,engines:Array.isArray(r.engines)?r.engines.filter(e=>e&&typeof e==='object'):[],homepage:{...(r.homepage||{}),picks:[]}}));}
function mergeArchive(rows){const key=r=>[r.game_id,r.phase,Date.parse(r.as_of)].join('|'),seen=new Set(rows.map(key));return [...rows,...archivedRows.filter(r=>!seen.has(key(r))&&!rows.some(x=>x.game_id===r.game_id&&x.phase===r.phase&&x.frozen))];}
function ledger(){let a=[];try{const x=JSON.parse(root.localStorage.getItem(KEY)||'[]');if(Array.isArray(x))a=x;}catch(_){}return mergeArchive(a);}
async function loadArchive(now=Date.now()){const d=day(now);if(archiveDay!==d){archiveDay=d;archivedRows=[];archivePending=null;}if(archivePending)return archivePending;const pending=(async()=>{const r=await root.fetch(archivePath(d),{cache:'no-store'});if(!r.ok){if(r.status===404)return archivedRows;throw Error('NFL research archive HTTP '+r.status);}const a=archiveRows(await r.json(),now);const edition=a.filter(x=>x.game_date===d);if(archiveDay===d)archivedRows=edition;return edition;})();archivePending=pending;try{return await pending;}finally{if(archivePending===pending)archivePending=null;}}
// Display only usable fields; optional invalid/missing markets never hide the rest of the report.
function current(rows,now=Date.now()){const m=new Map();for(const r of rows){if(!r||r.sport!=='NFL'||!r.game_id||r.game_date!==day(now)||r.phase!=='final_review'||!r.research_display)continue;const d=r.research_display;if(typeof d!=='object'||Array.isArray(d))continue;const v2=(Array.isArray(d.v2)?d.v2:[]).filter(q=>q&&['ML','ATS'].includes(q.market)&&blank(q.selection)&&odds(q.american_price)&&num(q.win)&&num(q.ev)&&(q.market!=='ATS'||num(q.line)));const props=(Array.isArray(d.props)?d.props:[]).filter(q=>q&&blank(q.player)&&blank(q.market)&&blank(q.side)&&num(q.line)&&odds(q.american_odds)&&num(q.model_probability)&&num(q.ev));const b=d.big_vern&&[d.big_vern.book,d.big_vern.a_v41,d.big_vern.b_v41].every(num)?d.big_vern:null;const row={...r,summary:r.summary&&typeof r.summary==='object'?r.summary:{},research_display:{...d,v2,props,big_vern:b}};const old=m.get(r.game_id);if(!old||(Date.parse(r.as_of)||0)>(Date.parse(old.as_of)||0))m.set(r.game_id,row);}return [...m.values()];}
function view(rows,now=Date.now()){const a=current(rows,now);const prop=a.flatMap(r=>r.research_display.props.filter(q=>q.home_rank!=null).map(q=>({r,q}))).sort((a,b)=>a.q.home_rank-b.q.home_rank);return {rows:a,featured:a.find(r=>r.homepage?.featured===true),lines:a.filter(r=>r.research_display.line_rank!=null&&num(r.summary.edge_points)).sort((a,b)=>a.research_display.line_rank-b.research_display.line_rank),props:prop,paper:a.flatMap(r=>r.research_display.v2.map(m=>({r,m}))),dog:a.find(r=>r.research_display.dog_candidate),totals:a.filter(r=>r.research_display.big_vern).map(r=>({r,b:r.research_display.big_vern}))};}
const link=r=>'./nfl-schedule.html?sport=NFL&date='+encodeURIComponent(r.game_date)+'&game='+encodeURIComponent(r.game_id)+'#games';
function render(now=Date.now()){if(!root.document)return;const d=root.document, v=view(ledger(),now), get=id=>d.getElementById(id);if(!get('sel-prop-finder')&&!get('sel-paper-arcade'))return;
 const status=r=>now>=Date.parse(r.kickoff)?'ARCHIVED · ':'';
 const make=(tag,text,cls)=>{const e=d.createElement(tag);if(cls)e.className=cls;if(text!=null)e.textContent=text;return e;};
 const section=(parent,id,title,items,open=true)=>{let box=get(id);if(!parent||!items.length){box?.remove();return;}const fingerprint=JSON.stringify(items.map(x=>[x.r.game_id,x.label,x.detail,status(x.r)]));if(box?.dataset.fingerprint===fingerprint)return;const wasOpen=box?box.open:open;box?.remove();box=make('details',null,'sel-import-v2-research');box.id=id;box.open=wasOpen;box.dataset.fingerprint=fingerprint;box.style.cssText='margin:8px;padding:8px;border:1px solid #657e89;border-radius:6px;background:#101e2b;color:#e6eef4';box.append(make('summary',title));for(const it of items){const row=make('a',null,'sel-native-row');row.href=link(it.r);row.style.cssText='display:flex;flex-direction:column;gap:4px;padding:8px;margin:4px 0;border-bottom:1px solid #375365;color:inherit;text-decoration:none';row.append(make('strong',status(it.r)+it.label),make('small',it.detail));box.append(row);}parent.append(box);};
 section(get('sel-prop-finder'),'sel-import-v2-props','Imported PROP MACHINE references · research only',v.props.map(({r,q})=>({r,label:q.player+' · '+(q.market==='anytime_td'?'Anytime TD':q.side.toUpperCase()+' '+q.line+' '+q.market)+' · '+signed(q.american_odds),detail:pct(q.model_probability)+' model · '+pct(q.ev)+' estimated EV · reference price, availability unverified'})));
 section(get('sel-paper-arcade'),'sel-import-v2-paper','Imported Universal V2 · conditional research tiers · 0 official admissions',v.paper.map(({r,m})=>({r,label:m.selection+(m.market==='ATS'?' '+signed(m.line):' ML')+' · '+m.research_classification+' (research)',detail:signed(m.american_price)+' reference · '+pct(m.win)+' win · '+pct(m.ev)+' estimated EV · official BLOCKED'})),false);
 const f=v.featured;section(get('sel-feature-teams')?.parentElement?.parentElement,'sel-import-v2-feature','NFL featured matchup · archived research',f?[{r:f,label:f.away+' @ '+f.home,detail:'Projected '+(num(f.summary.away_score)?f.summary.away_score.toFixed(1):'—')+' – '+(num(f.summary.home_score)?f.summary.home_score.toFixed(1):'—')+' · '+f.summary.ats+' · no official wager'}]:[]);
 const dog=v.dog;const dm=dog?.research_display.v2.find(m=>m.market==='ML'&&m.american_price>0);section(get('sel-dog-of-day'),'sel-import-v2-dog','Imported underdog research · not a qualified Dog of the Day',dog&&dm?[{r:dog,label:dm.selection+' ML '+signed(dm.american_price),detail:pct(dm.ev)+' estimated EV · unverified research only'}]:[]);
 // Big Vern already has a protected public feed. Imported data is a fallback, not a replacement.
 const totals=get('sel-big-vern-rows');const nativeTotals=totals?.querySelector('a');section(get('sel-big-vern-home'),'sel-import-v2-vern','Imported BIG VERN · frozen research totals',nativeTotals?[]:v.totals.map(({r,b})=>({r,label:r.away+' @ '+r.home,detail:'A '+b.a_v41.toFixed(1)+' · B '+b.b_v41.toFixed(1)+' · book '+b.book.toFixed(1)})),false);
 // The NFL import owns its own visible five-line board; never re-rank it against other sports.
 const parent=get('sel-top-5')?.parentElement?.parentElement;
 let board=get('sel-import-v2-top');
 if(!parent||!v.lines.length){board?.remove();}else{
 const ranked=v.lines.slice(0,5);
 const fingerprint=JSON.stringify(ranked.map(r=>[r.game_id,r.research_display.line_rank,r.summary.ats,r.summary.edge_points,status(r)]));
 if(board?.dataset.fingerprint!==fingerprint){
 board?.remove();board=make('div',null,'sel-native-board');board.id='sel-import-v2-top';board.dataset.fingerprint=fingerprint;board.setAttribute('aria-label','NFL Top 5 Line Predictions');board.style.marginTop='10px';
 const heading=make('h3','NFL TOP 5 LINE PREDICTIONS');heading.style.cssText='margin:0;padding:10px;color:#ffe15d;background:#101e2b;font-size:15px;letter-spacing:.04em';board.append(heading);
 for(const r of ranked){
 const row=make('a',null,'sel-native-row');row.href=link(r);row.setAttribute('data-state','PASS');
 const logos=make('span','NFL','game-logos');
 const projection=make('span',r.summary.ats,'game-projection');const detail=make('small',r.summary.edge_points.toFixed(2)+' pts discrepancy');detail.style.display='block';projection.append(detail);
 row.append(make('span',r.research_display.line_rank+'.','game-rank'),logos,make('span',r.away+' vs '+r.home,'game-match'),projection,make('span',status(r)+'RESEARCH','game-tier'));
 row.title='Imported pregame numerical ranking · research only · not a qualified wager';board.append(row);}
 board.append(make('div','Original imported NFL ranking · started games remain visible as archived research.','sel-board-caption'));parent.append(board);
 }} 
}
root.SEL_NFL_UNIFIED_IMPORT=Object.freeze({validateReport,enrich,directPlan,retainPending,installDirectIntake,current,view,render,archiveRows,mergeArchive,loadArchive,ledger,archivePath,editionView:(now=Date.now())=>view(ledger(),now)});
if(root.document){const run=()=>{try{render()}catch(e){console.warn('SEL unified preview:',e)}};root.addEventListener('pageshow',run);root.addEventListener('storage',e=>{if(e.key===KEY)run()});root.document.addEventListener('DOMContentLoaded',()=>{installDirectIntake();run();root.setInterval(run,2000);loadArchive().then(()=>{run();if(typeof selReportRead==='function'&&typeof selReportFor==='function'){const originalRead=selReportRead,originalFor=selReportFor;selReportRead=function(){return mergeArchive(originalRead());};selReportFor=function(g){return originalFor(g).filter(r=>!archivedRows.includes(r)||Date.parse(r.kickoff)===Date.parse(g.date));};if(typeof renderGameCenter==='function')renderGameCenter();if(typeof state!=='undefined'&&state.selected?.sport==='NFL'){if(state.view==='pregame'&&typeof renderPregame==='function')renderPregame();else if(state.view==='nfl-live'&&typeof renderNFLLive==='function')renderNFLLive(state.selected);else if(state.view==='nfl-final'&&typeof renderNFLFinal==='function')renderNFLFinal(state.selected);}}}).catch(e=>console.warn('NFL archived research unavailable:',e));});}
})(typeof window==='undefined'?globalThis:window);
