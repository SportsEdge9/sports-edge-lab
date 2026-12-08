/* SEL NHL public reporting contract V1. */
(function(){const api=(function core(){
 const stamp=x=>typeof x==='string'&&/T.*(?:Z|[+-]\d\d:\d\d)$/.test(x)&&Number.isFinite(Date.parse(x));
 const day=x=>new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(x));
 const obj=x=>x&&typeof x==='object'&&!Array.isArray(x);
 const str=x=>typeof x==='string'&&x.trim().length>0;
 const canonical=x=>Array.isArray(x)?x.map(canonical):obj(x)?Object.fromEntries(Object.keys(x).sort().map(k=>[k,canonical(x[k])])):x;
 const same=(a,b)=>JSON.stringify(canonical(a))===JSON.stringify(canonical(b));
 const prob=x=>Number.isFinite(x)&&x>=0&&x<=1;
 const be=o=>o>0?100/(o+100):(-o)/(-o+100);
 const validOdds=o=>Number.isInteger(o)&&Math.abs(o)>=100;
 const ev=(p,o)=>p*(o>0?o/100:100/-o)-(1-p);
 const teams=new Set('ANA BOS BUF CAR CBJ CGY CHI COL DAL DET EDM FLA LAK MIN MTL NJD NSH NYI NYR OTT PHI PIT SEA SJS STL TBL TOR UTA VAN VGK WPG WSH'.split(' '));
 const engineKeys=['chet3','master','hybrid','nhl001','nhl002','nhl003'];
 const sectionKeys=['rink','lineup','market','bowman','ice','cross','chet','audit'];
 function reportOK(r,now=Date.now()){
  if(!obj(r)||r.sport!=='NHL'||r.phase!=='final_review'||r.embargo_released!==true||r.synthetic!==false||!((r.identity_verified===true&&/^\d{10}$/.test(r.game_id||''))||r.game_id===`snapshot-${String(r.game_date).replace(/-/g,'')}-${r.away}-${r.home}`)||!teams.has(r.away)||!teams.has(r.home)||r.away===r.home||!stamp(r.kickoff)||!stamp(r.as_of)||day(r.kickoff)!==r.game_date||Date.parse(r.as_of)>=Date.parse(r.kickoff)||Date.parse(r.as_of)>now||!/^[a-f0-9]{64}$/i.test(r.freeze_sha256||'')||!str(r.report)||!obj(r.engines)||!obj(r.sections)||!obj(r.summary)||!['WAGER','LEAN','PASS'].includes(r.summary.decision)||!sectionKeys.every(k=>Object.hasOwn(r.sections,k))||!Object.keys(r.engines).every(k=>engineKeys.includes(k))||!Object.keys(r.sections).every(k=>sectionKeys.includes(k)))return false;
  for(const [k,e] of Object.entries(r.engines)){if(!obj(e))return false;const f=e.frozen;if(f!=null&&(!obj(f)||!stamp(f.asOf)||Date.parse(f.asOf)>Date.parse(r.as_of)||['awayScore','homeScore'].some(n=>f[n]!=null&&(!Number.isFinite(f[n])||f[n]<0))||(f.awayWinProbability!=null&&!prob(f.awayWinProbability))))return false;}
  const f=r.engines.chet3?.frozen,q=r.summary;
  if(q.away_score!=null||q.home_score!=null){if(!f||!Number.isFinite(f.awayScore)||!Number.isFinite(f.homeScore)||q.away_score!==f.awayScore||q.home_score!==f.homeScore)return false;}
  return true;
 }
 function pick(r,now=Date.now()){
  if(!reportOK(r,now)||r.identity_verified!==true||!/^\d{10}$/.test(r.game_id||'')||r.summary.decision!=='WAGER'||r.wager_gate_passed!==true||r.paper_only!==false||Date.parse(r.kickoff)<=now)return null;
  const p=r.homepage?.pick;if(!obj(p)||p.decision!=='WAGER'||!['ML','PL'].includes(p.market)||!teams.has(p.team)||![r.away,r.home].includes(p.team)||!str(p.selection)||!validOdds(p.odds)||p.book!=='FanDuel'||p.executable!==true||!str(p.source)||!/^https:\/\//i.test(p.source)||!stamp(p.quoted_at)||day(p.quoted_at)!==day(now)||Date.parse(p.quoted_at)>Date.parse(r.as_of)||!prob(p.probability)||!['calibrated','uncalibrated'].includes(p.probability_status)||p.model_agreement!==true||!Number.isFinite(p.units)||p.units<=0||(p.market==='PL'&&!Number.isFinite(p.line))||ev(p.probability,p.odds)<=0)return null;
  return {...p,tier:'WAGER',prob:p.probability,ev:ev(p.probability,p.odds),edge:p.probability-be(p.odds),confidence:'WAGER · '+(p.probability*100).toFixed(1)+'% '+p.probability_status,lock:r.homepage?.lock===true};
 }
 function parse(feed,now=Date.now()){if(feed?.schema!=='SEL_NHL_REPORT_V1'||!Array.isArray(feed.reports))throw Error('Invalid NHL public feed schema');const ids=new Set();return feed.reports.map(r=>{if(!reportOK(r,now)||ids.has(r.game_id))throw Error('Invalid or duplicate NHL report');ids.add(r.game_id);return r;});}
 function merge(old,rows){
 const next=JSON.parse(JSON.stringify(old));const conflicts=[];
 for(const r of rows){const id=r.game_id,g=next.games[id],prior=next.reports[id];if(g&&(g.away!==r.away||g.home!==r.home||Date.parse(g.time)!==Date.parse(r.kickoff))){conflicts.push(id);continue;}
 const frozen={...(prior?.frozen||{})};let conflict=false;for(const [k,e] of Object.entries(r.engines)){if(e.frozen){if(frozen[k]&&!same(frozen[k],e.frozen)){conflict=true;break;}frozen[k]=e.frozen;}}if(conflict){conflicts.push(id);continue;}
 const snap={asOf:r.as_of,engines:r.engines,sections:{...r.sections,chet:{...((obj(r.sections.chet))?r.sections.chet:{detail:r.sections.chet}),decision:r.summary.decision,paperOnly:r.paper_only,fullReport:r.report,freezeSHA256:r.freeze_sha256}}};
 const hist=[...(prior?.history||[])];if(!hist.some(x=>same(x,snap)))hist.push(snap);hist.sort((a,b)=>Date.parse(a.asOf)-Date.parse(b.asOf));next.games[id]=g||{id,time:r.kickoff,away:r.away,home:r.home,state:'SCHEDULED',awayScore:null,homeScore:null};next.reports[id]={frozen,history:hist,publicFinal:r};}
 return {next,conflicts};
 }
 return {reportOK,pick,parse,merge,be,ev,day};
})();if(typeof module==='object'&&module.exports)module.exports=api;else window.SEL_NHL_PUBLIC=api;})();
