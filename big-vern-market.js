/* BIG VERN: independent display-only sportsbook reference. Never changes frozen forecasts. */
(function(root){
'use strict';
const base='https://site.api.espn.com/apis/site/v2/sports/football/nfl/scoreboard';
const canon=x=>({WSH:'WAS',JAC:'JAX',GNB:'GB',NOR:'NO',SFO:'SF',TAM:'TB',KAN:'KC',NWE:'NE'}[String(x||'').toUpperCase()]||String(x||'').toUpperCase());
const total=x=>x!==null&&x!==undefined&&String(x).trim()!==''&&Number.isFinite(Number(x))&&Number(x)>0&&Number(x)<150?Number(x):null;
const fmt=x=>total(x)===null?'Unavailable':Number(x).toFixed(1);
const time=t=>new Date(t).toLocaleString('en-US',{timeZone:'America/New_York',month:'short',day:'numeric',hour:'numeric',minute:'2-digit',timeZoneName:'short'});
function fromEvent(e,g,at){
 const c=e?.competitions?.[0],a=c?.competitors?.find(t=>t.homeAway==='away'),h=c?.competitors?.find(t=>t.homeAway==='home');
 if(String(e?.id)!==String(g.espn_id)||!Number.isFinite(Date.parse(g.kickoff))||Date.parse(e.date)!==Date.parse(g.kickoff)||canon(a?.team?.abbreviation)!==canon(g.away)||canon(h?.team?.abbreviation)!==canon(g.home)||e?.status?.type?.state!=='pre'||Date.parse(g.kickoff)<=Date.parse(at))return null;
 const q=(Array.isArray(c?.odds)?c.odds:[]).map(o=>({book:String(o.provider?.name||'').trim(),total:total(o.overUnder),at,source:base})).filter(o=>o.book&&o.total!==null);
 q.sort((a,b)=>Number(/fan\s*duel/i.test(b.book))-Number(/fan\s*duel/i.test(a.book)));
 return q[0]||null;
}
const cache=new Map();
async function scoreboard(date){
 const d=new Date(date);if(!Number.isFinite(+d))return [];
 const parts=Object.fromEntries(new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(d).map(p=>[p.type,p.value]));const key=parts.year+parts.month+parts.day;
 const existing=cache.get(key);if(existing&&Date.now()-existing.at<60000)return existing.promise;
 const promise=(async()=>{const c=new AbortController(),timer=setTimeout(()=>c.abort(),10000);try{const response=await fetch(base+'?dates='+encodeURIComponent(key)+'&limit=300',{cache:'no-store',signal:c.signal});if(!response.ok)throw Error('Scoreboard unavailable');const data=await response.json();return {events:Array.isArray(data.events)?data.events:[],at:new Date().toISOString()};}catch(_){return {events:[],at:new Date().toISOString()};}finally{clearTimeout(timer)}})();
 cache.set(key,{at:Date.now(),promise});return promise;
}
async function quote(g,manual){
 const kick=Date.parse(g.kickoff);if(!Number.isFinite(kick)||Date.now()>=kick)return null;
 const data=await scoreboard(g.kickoff);const e=data.events.find(e=>String(e.id)===String(g.espn_id));const q=fromEvent(e,g,data.at);
 if(q)return {...q,kind:'ESPN-reported pregame book quote'};
 if(manual&&total(manual.total)!==null&&manual.book&&Number.isFinite(Date.parse(manual.savedAt))&&Date.parse(manual.savedAt)<kick&&Date.parse(manual.savedAt)<=Date.now())return {total:total(manual.total),book:manual.book,at:manual.savedAt,kind:'Manual entry · not independently verified'};
 return null;
}
function description(q){return q?q.book+' · '+q.kind+' · '+time(q.at)+(q.source?' (retrieval time, not book update time)':''):'No named pregame sportsbook total available. Frozen benchmark remains separate.';}
root.BigVernMarket=Object.freeze({quote,fromEvent,format:fmt,description});
})(window);