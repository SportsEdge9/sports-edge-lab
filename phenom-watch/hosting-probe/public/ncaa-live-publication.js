/* Read-only NCAA live publication. No provider calls or approval authority. */
(function(){
'use strict';
if(location.pathname!=='/ncaa-phenom-watch.html'||window.PHENOM_LOCAL_PREVIEW===true)return;
const anchor=document.getElementById('status');
if(!anchor)return;
const panel=document.createElement('section');panel.id='ncaa-live-publication';panel.setAttribute('aria-label','Live observed D4 evaluations');
Object.assign(panel.style,{margin:'10px 12px',padding:'12px',border:'1px solid #486c70',borderRadius:'8px',background:'#0e171a',color:'#e8f0f0',lineHeight:'1.5'});
anchor.after(panel);
const add=(parent,tag,value)=>{const x=document.createElement(tag);x.textContent=value;parent.append(x);return x;};
const n=v=>typeof v==='number'&&Number.isFinite(v)?String(v):'unavailable';
const signed=v=>typeof v==='number'&&Number.isFinite(v)?(v>0?'+':'')+v:'unavailable';
const pct=v=>typeof v==='number'&&Number.isFinite(v)&&v>=0&&v<=1?(100*v).toFixed(1)+'%':'unavailable';
const stamp=v=>Number.isSafeInteger(v)?new Date(v).toLocaleString('en-US',{timeZone:'America/New_York'} )+' ET':'time unavailable';
function render(v){
 panel.replaceChildren();const o=v.operations||{};
 const h=add(panel,'h2',v.livePublicationEnabled===true?'LIVE OBSERVED D4 WATCH':'D4 WATCH — LIVE INPUTS PENDING');Object.assign(h.style,{fontSize:'15px',margin:'0 0 6px',color:'#91e1d8'});
 add(panel,'div','Pregame: '+(o.pregameCaptured?'captured':String(o.latestPregameStatus||'pending').replaceAll('_',' '))+' • Scoreboard: '+(o.liveFeedFresh?'fresh':'not verified')+' • Q4 market retrieval: '+(v.automaticOddsEnabled?'enabled':'not available'));
 add(panel,'div','Strict first-snap certification remains unverified. Published records are observed-boundary evaluations, not certified picks.');
 const rows=Array.isArray(v.observedEvaluations)?v.observedEvaluations:[];
 add(panel,'div','Completed observed model/market captures: '+n(o.completeObservedEvaluations)+' • Snapshot '+stamp(v.generatedMs));
 if(!rows.length){add(panel,'p','No live D4 boundary evaluation has been captured for this slate.');return;}
 for(const r of rows){
  if(!r||!Number.isSafeInteger(r.observedMs)||r.certified!==false||r.firstSnapVerified!==false)continue;
  const card=document.createElement('article');Object.assign(card.style,{borderTop:'1px solid #36565b',marginTop:'9px',paddingTop:'9px'});panel.append(card);
  add(card,'strong',String(r.favorite||'Favorite')+' vs '+String(r.opponent||'Opponent')+' — '+stamp(r.observedMs));
  add(card,'div','Observed Q3 end: '+n(r.favoriteScore)+'–'+n(r.opponentScore)+' • Pregame spread '+signed(r.pregameSpread));
  add(card,'div',r.ML?'D4 ML: win '+pct(r.ML.win)+' / tie '+pct(r.ML.tie)+' / loss '+pct(r.ML.loss)+' ('+String(r.ML.status||'observed evaluation').replaceAll('_',' ')+')':'D4 ML: unavailable');
  add(card,'div',r.ATS?'D4 ATS: projected Q4 margin range '+n(r.ATS.minimum)+' to '+n(r.ATS.maximum)+' • '+n(r.ATS.modelCount)+' models • cover probability not established':'D4 ATS: unavailable');
  const q=r.market;
  add(card,'div',q?.ML?'FanDuel Q4 ML quote: '+signed(q.ML.favoritePrice)+(q.ML.quoteBeforeObservedZero?' (before observed zero)':''):'Q4 ML quote: unavailable');
  add(card,'div',q?.ATS?'FanDuel Q4 ATS quote: '+signed(q.ATS.favoriteLine)+' ('+signed(q.ATS.favoritePrice)+')'+(q.ATS.quoteBeforeObservedZero?' (before observed zero)':''):'Q4 ATS quote: unavailable');
  add(card,'div',r.complete?'Both model outputs and quotes captured; first snap unverified.':'Partial capture; missing inputs are not inferred.');
 }
}
let busy=false;
async function refresh(){
 if(busy||document.visibilityState==='hidden')return;busy=true;
 try{const r=await fetch('/watch/snapshot',{cache:'no-store',...(typeof AbortSignal.timeout==='function'?{signal:AbortSignal.timeout(10000)}:{})});if(!r.ok)throw Error('snapshot unavailable');const v=await r.json();if(v.schema!=='phenom-watch-status-v1'||v.operations?.revision!=='087')throw Error('release not verified');render(v);}
 catch{panel.replaceChildren();add(panel,'strong','D4 WATCH — snapshot unavailable');add(panel,'div','Live data is not verified; no stale values are presented as current.');}
 finally{busy=false;}
}
refresh();setInterval(refresh,30000);document.addEventListener('visibilitychange',refresh);
})();
