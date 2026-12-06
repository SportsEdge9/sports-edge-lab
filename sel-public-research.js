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
function renderProps(target,sport,id,kickoff){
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
 }).catch(()=>{status.textContent='PROP MACHINE feed unavailable; no values substituted.';});
}
root.SEL_PUBLIC_RESEARCH=Object.freeze({nflReports,mergeNFL,propValid,renderProps});
})(window);
