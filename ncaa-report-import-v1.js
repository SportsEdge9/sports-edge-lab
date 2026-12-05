/* NCAA V1 isolated report import */
(function(){
const KEY='sel_ncaa_report_ledger_v1', SCHEMA='SEL_NCAA_REPORT_V1';
const PHASES=['pre_market','scout','skinny','game_within_game','hybrid','market_check','final_review','results'];
const TITLES={matrix:'THE MATRIX',scout:'THE SCOUT',skinny:'THE SKINNY',game_within_game:'GAME WITHIN THE GAME',hybrid:'THE HYBRID',championship_effect:'CHAMPIONSHIP EFFECT — OBSERVATIONAL',component_002:'COMPONENT 002',chet:'CHET FINAL DETERMINATION',d1_phenom:'D1 PHENOM',d4_phenom:'D4 PHENOM'};
const nonempty=x=>typeof x==='string'&&x.trim().length>0;
const stampOK=x=>nonempty(x)&&/T.*(?:Z|[+-]\d\d:\d\d)$/.test(x)&&Number.isFinite(Date.parse(x));
const canonical=x=>Array.isArray(x)?x.map(canonical):x&&typeof x==='object'?Object.fromEntries(Object.keys(x).sort().map(k=>[k,canonical(x[k])])):x;
const same=(a,b)=>JSON.stringify(canonical(a))===JSON.stringify(canonical(b));
function load(){const raw=localStorage.getItem(KEY);if(!raw)return [];const a=JSON.parse(raw);if(!Array.isArray(a))throw Error('Invalid saved NCAA ledger; original retained.');return a;}
let publicReports=[];
function combined(){let local=[];try{local=load()}catch(e){}return [...publicReports,...local.filter(r=>!publicReports.some(p=>p.game_id===r.game_id&&p.game_date===r.game_date&&p.phase===r.phase))];}
function gameRows(g){try{return g?.sport==='CFB'?combined().filter(r=>r.game_id===String(g.id)&&r.game_date===dateET(g.date)&&norm(r.away)===norm(g.away.name)&&norm(r.home)===norm(g.home.name)).sort((a,b)=>Date.parse(b.as_of)-Date.parse(a.as_of)):[];}catch(e){return [];}}
function plan(raw,games,prior,now=Date.now()){
 if(raw?.schema!==SCHEMA||!Array.isArray(raw.reports)||raw.reports.length<1||raw.reports.length>200)throw Error('Expected SEL_NCAA_REPORT_V1, 1–200 reports.');
 const next=prior.slice(),added=[];
 for(const r of raw.reports){
  if(r?.sport!=='CFB'||!nonempty(r.away)||!nonempty(r.home)||!/^\d{4}-\d{2}-\d{2}$/.test(r.game_date||''))throw Error('CFB teams and ET date required.');
  const match=(t,n)=>[t.name,t.abbr].some(x=>x&&norm(x)===norm(n));
  const a=games.filter(g=>g.sport==='CFB'&&dateET(g.date)===r.game_date&&match(g.away,r.away)&&match(g.home,r.home)&&(!r.game_id||String(g.id)===String(r.game_id)));
  if(a.length!==1)throw Error('No unique NCAA schedule match: '+r.away+' at '+r.home+'. Load correct date.');
  const g=a[0];if(!PHASES.includes(r.phase)||!stampOK(r.as_of)||!nonempty(r.report))throw Error('Phase, zoned timestamp and full report required.');
  if(Date.parse(r.as_of)>now+300000||(r.phase!=='results'&&Date.parse(r.as_of)>=Date.parse(g.date)))throw Error('Invalid report timestamp.');
  if(r.kickoff&&(!stampOK(r.kickoff)||Date.parse(r.kickoff)!==Date.parse(g.date)))throw Error('Kickoff mismatch.');
  if(r.sections!=null&&(typeof r.sections!=='object'||Array.isArray(r.sections)||Object.entries(r.sections).some(([k,v])=>!Object.hasOwn(TITLES,k)||!nonempty(v))))throw Error('Invalid report section.');
  if(r.summary!=null&&(typeof r.summary!=='object'||Array.isArray(r.summary)))throw Error('Invalid summary.');
  if(r.phase==='final_review'&&(!/^[a-f0-9]{64}$/i.test(r.freeze_sha256||'')||r.embargo_released!==true||!['WAGER','LEAN','PASS'].includes(r.summary?.decision)))throw Error('Final review requires SHA-256 reference, released embargo and WAGER/LEAN/PASS.');
  const clean={...r,game_id:String(g.id),away:g.away.name,home:g.home.name,kickoff:g.date};
  const old=next.filter(x=>x.game_id===clean.game_id&&x.game_date===clean.game_date);
  if(old.some(x=>same(x,clean)))continue;
  if(old.some(x=>x.phase===clean.phase&&(x.as_of===clean.as_of||x.phase==='final_review'||(x.frozen===true&&clean.frozen===true))))throw Error('Existing frozen or conflicting record retained.');
  next.push(clean);added.push(clean);
 }
 return {next,added};
}
if(typeof globalThis.__SEL_NCAA_TEST__==='function'){globalThis.__SEL_NCAA_TEST__(plan);return;}
const el=document.createElement('details');el.id='selNCAAReportImport';el.className='panel gold sel-report-panel';
el.innerHTML='<summary>NCAA REPORT UPDATE / IMPORT <span>V1.0</span></summary><div class="sel-report-body"><p>Import previews remain local. Published NCAA final reports are shared with all visitors. Original frozen records are retained.</p><label>Choose report JSON <input id="selNCAAFile" type="file" accept=".json,application/json"></label><label>Or paste report JSON<textarea id="selNCAAPaste" rows="4"></textarea></label><div class="sel-report-actions"><button type="button" id="selNCAACheck">PREVIEW / VALIDATE</button><button type="button" id="selNCAASave" disabled>IMPORT REPORTS</button><button type="button" id="selNCAAExport">EXPORT SAVED REPORTS</button></div><p id="selNCAAMsg" role="status" aria-live="polite"></p></div>';
$('#view-games').insertBefore(el,$('#gameLeagues'));
const msg=$('#selNCAAMsg'),paste=$('#selNCAAPaste'),save=$('#selNCAASave');let pending=null;
function reset(){pending=null;save.disabled=true;}
paste.oninput=reset;
$('#selNCAAFile').onchange=async e=>{reset();try{const f=e.target.files[0];if(!f)return;if(f.size>4000000)throw Error('File exceeds 4 MB.');paste.value=await f.text();msg.textContent='File loaded. Preview / Validate.';}catch(e){msg.textContent=e.message;}};
$('#selNCAACheck').onclick=()=>{reset();try{if(demo)throw Error('Import disabled in demo mode.');const p=plan(JSON.parse(paste.value),state.games,load());pending=paste.value;save.disabled=!p.added.length;msg.textContent=p.added.length+' new report(s) ready: '+p.added.map(r=>r.away+' at '+r.home+' / '+r.phase).join('; ');}catch(e){msg.textContent='Rejected: '+e.message;}};
save.onclick=()=>{try{if(!pending||pending!==paste.value||demo)throw Error('Validate again.');const p=plan(JSON.parse(pending),state.games,load());localStorage.setItem(KEY,JSON.stringify(p.next));reset();msg.textContent='Saved '+p.added.length+' NCAA report(s). Open the matching game.';renderGameCenter();}catch(e){msg.textContent='Not saved: '+e.message;}};
$('#selNCAAExport').onclick=()=>{try{const u=URL.createObjectURL(new Blob([JSON.stringify({schema:SCHEMA,reports:load()},null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=u;a.download='SEL-NCAA-reports.json';a.click();setTimeout(()=>URL.revokeObjectURL(u),1000);}catch(e){msg.textContent=e.message;}};
const shortcut=document.createElement('button');shortcut.type='button';shortcut.className='neon-button gold sel-report-shortcut';shortcut.textContent='NCAA REPORT UPDATE / IMPORT';shortcut.onclick=()=>{navigate('games');el.open=true;el.scrollIntoView({block:'start',behavior:'smooth'});};$('#view-pregame').insertBefore(shortcut,$('#pregameContent'));
function node(tag,cls,t){const n=document.createElement(tag);if(cls)n.className=cls;if(t!==undefined)n.textContent=t;return n;}
function detail(title,body){const n=node('details','sel-native-section');const p=node('div','sel-native-full',body);p.style.whiteSpace='pre-wrap';n.append(node('summary','',title),p);return n;}
function render(g,target){
 if(!target)return;target.querySelectorAll('.sel-ncaa-report').forEach(n=>n.remove());
 const data=gameRows(g);if(!data.length)return;
 const latest=data.find(r=>r.phase==='final_review')||data.find(r=>r.phase!=='results')||data[0];
 const p=node('section','panel reference-details sel-native-report sel-ncaa-report');
 p.append(node('div','reference-detail-head','NCAA MATCHUP INTELLIGENCE · '+latest.phase.replaceAll('_',' ').toUpperCase()),node('p','sel-native-full',latest.away+' vs '+latest.home+' | '+latest.as_of));
 const s=latest.summary||{},grid=node('div','sel-native-grid');
 for(const [k,v] of [['MATRIX SCORE',s.matrix_score],['SCOUT SCORE',s.scout_score],['ATS DIRECTION',s.ats],['ML DIRECTION',s.ml],['FINAL DECISION',latest.phase==='final_review'?s.decision:'Pending final review']]){const c=node('div','sel-native-cell');c.append(node('small','',k),node('strong','',v==null?'—':String(v)));grid.append(c);}p.append(grid);
 for(const [k,title] of Object.entries(TITLES)){const r=data.find(r=>nonempty(r.sections?.[k]));if(r)p.append(detail(title,r.sections[k]));}
 for(const r of data)p.append(detail('FORECAST HISTORY · '+r.phase+' · '+r.as_of,r.report));
 if(latest.freeze_sha256)p.append(detail('SLATE FREEZE HASH — IMPORTED REFERENCE, NOT SITE-VERIFIED',latest.freeze_sha256));
 target.prepend(p);
}
const beforePre=renderPregame;renderPregame=function(){beforePre();shortcut.hidden=state.selected?.sport!=='CFB';render(state.selected,$('#pregameContent'));};
const beforeCard=gameCard;gameCard=function(g){const html=beforeCard(g),r=gameRows(g).find(x=>x.phase==='final_review');if(!r||g.state!=='pre')return html;return html.replace('<div class="tile-footer">','<div class="sel-native-schedule">'+HTML_ESC('NCAA FINAL · '+r.summary.decision)+'</div><div class="tile-footer">');};
const beforeGames=renderGameCenter;renderGameCenter=function(){beforeGames();el.hidden=!['CFB','ALL'].includes(state.sport);};
async function refreshPublic(){try{const res=await fetch('./ncaa-public-reports.json',{cache:'no-store'});if(!res.ok)throw Error('HTTP '+res.status);const p=await res.json();if(p.schema!==SCHEMA||!Array.isArray(p.reports))throw Error('Invalid public report feed');const rows=p.reports.filter(r=>r&&r.sport==='CFB'&&((r.phase==='final_review'&&r.embargo_released===true&&/^[a-f0-9]{64}$/i.test(r.freeze_sha256||'')&&['WAGER','LEAN','PASS'].includes(r.summary?.decision))||(r.phase==='market_check'&&r.public_preview===true&&r.frozen===false&&r.summary?.decision==='PENDING'))&&stampOK(r.kickoff)&&stampOK(r.as_of)&&Date.parse(r.as_of)<Date.parse(r.kickoff)&&Date.parse(r.as_of)<=Date.now()&&nonempty(r.report));if(same(rows,publicReports))return;publicReports=rows;renderGameCenter();if(state.selected?.sport==='CFB')renderPregame();}catch(e){console.warn('Public NCAA feed unavailable',e);}}
refreshPublic();setInterval(refreshPublic,60000);
})();
