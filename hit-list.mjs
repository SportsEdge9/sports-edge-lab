/* Read-only presentation of published targeted evaluations. No engine calculations. */
import {KIND, need} from './need.mjs?v=20261228c';
const DATA = './data/sel/targeted-props/nhl/latest.json';
const markets = {sog:'Shots on goal',points:'Points',assists:'Assists',goals:'Goals',saves:'Saves'};
const books = {fanduel:'FanDuel',draftkings:'DraftKings',betmgm:'BetMGM'};
const finite = value => typeof value === 'number' && Number.isFinite(value);
const pct = value => finite(value) ? (value * 100).toFixed(2) + '%' : '—';
const signedPct = value => finite(value) ? (value > 0 ? '+' : '') + pct(value) : '—';
const odds = value => finite(value) ? (value > 0 ? '+' : '') + value : '—';
const number = value => finite(value) ? value.toFixed(2) : '—';
const normalize = value => String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'');
const node = (tag,text,className) => { const el=document.createElement(tag); if(text!==undefined)el.textContent=text; if(className)el.className=className; return el; };
const stamp = path => path + (path.includes('?') ? '&' : '?') + 'v=' + Date.now() + '-' + Math.random().toString(36).slice(2);

async function read(path) {
  let last;
  for(let attempt=0;attempt<2;attempt++) {
    try { const r=await fetch(stamp(path),{cache:'no-store'}); if(!r.ok)throw Error('Feed unavailable'); return await r.json(); }
    catch(error) { last=error; }
  }
  throw last;
}

export function researchFor(result,writeup,date) {
  if(writeup?.date!==date || !Array.isArray(writeup.prop_notes))return null;
  const q=result.requested || {};
  for(const text of writeup.prop_notes) {
    if(typeof text!=='string')continue;
    const m=text.match(/^DD[A-Z0-9]*\s*[—–-]\s*(.+?)\s+([OU])(\d+(?:\.\d+)?)\s+(sog|shots on goal|points|assists|goals|saves)(?=\s|,|\.|$)/i);
    if(!m || normalize(m[1])!==normalize(q.player) || Number(m[3])!==q.threshold || (m[2].toUpperCase()==='O'?'over':'under')!==q.side)continue;
    const market=m[4].toLowerCase()==='shots on goal'?'sog':m[4].toLowerCase();
    if(market!==q.market)continue;
    const verdict=text.match(/\.\s+(STRONG SUPPORT|CONDITIONAL SUPPORT|SUPPORT|CAUTION|AGAINST|PASS|LEAN)\./);
    return {text,verdict:verdict?.[1] || null};
  }
  return null;
}

function photo(result,date) {
  const name=result.requested?.player || 'Player', box=node('span',undefined,'hl-portrait');
  const initial=node('span',name.split(/\s+/).map(x=>x[0]).slice(0,2).join(''));
  initial.setAttribute('aria-hidden','true'); box.append(initial);
  if(/^\d{7}$/.test(String(result.player_id)) && /^[A-Z]{2,3}$/.test(result.team || '') && /^\d{4}-\d{2}-\d{2}$/.test(date)) {
    const year=Number(date.slice(0,4))-(Number(date.slice(5,7))<7?1:0), img=node('img');
    img.src='https://assets.nhle.com/mugs/nhl/'+year+(year+1)+'/'+result.team+'/'+result.player_id+'.png';
    img.alt=name+' headshot'; img.loading='lazy'; img.decoding='async'; img.addEventListener('error',()=>img.remove(),{once:true}); box.append(img);
  }
  return box;
}

function badge(text,kind) { return node('span',text,'hl-badge hl-badge-'+kind); }
function metric(label,value,className='') { const box=node('span',undefined,'hl-summary-metric '+className); box.append(node('small',label),node('strong',value)); return box; }
function field(label,value) { const box=node('div',undefined,'hl-field'); box.append(node('dt',label),node('dd',value)); return box; }
function gameText(result,card,date) {
  const game=card?.date===date ? card.games?.find(g=>String(g.game_id)===String(result.game_id)) : null;
  const matchup=game?.away && game?.home ? game.away+' @ '+game.home : result.team || 'Matchup unavailable';
  const kickoff=result.commence_time;
  return matchup+(Number.isFinite(Date.parse(kickoff))?' · '+new Date(kickoff).toLocaleTimeString('en-US',{timeZone:'America/New_York',hour:'numeric',minute:'2-digit'})+' ET':'');
}

function entry(result,index,feed,card,writeup,ranked=false) {
  const q=result.requested || {}, name=q.player || 'Requested selection '+(index+1);
  const selection=(q.side || '').toUpperCase()+' '+(finite(q.threshold)?q.threshold:'—')+' '+(markets[q.market] || q.market || 'Market unavailable');
  const tier=typeof result.tier==='string'?result.tier:(result.status || 'UNAVAILABLE');
  const research=researchFor(result,writeup,feed.date);
  const li=node('li',undefined,'hl-item'), details=node('details'), summary=node('summary',undefined,'hl-row');
  const selectionNumber=Number.isInteger(result.selection_number)?result.selection_number:index+1;
  const displayNumber=ranked?index+1:selectionNumber;
  li.value=displayNumber; li.dataset.selectionNumber=String(selectionNumber);
  summary.setAttribute('aria-label',name+' '+selection+'; engine '+tier+'; expand evaluation');
  summary.append(node('span',String(displayNumber),'hl-number'),photo(result,feed.date));
  const info=node('span',undefined,'hl-info'), player=node('span',undefined,'hl-player');
  if(/^[A-Z]{2,3}$/.test(result.team || '')) {
    const logo=node('img',undefined,'hl-team-logo'); logo.src='https://assets.nhle.com/logos/nhl/svg/'+result.team+'_light.svg'; logo.alt=result.team+' logo'; logo.loading='lazy'; logo.addEventListener('error',()=>logo.remove(),{once:true}); player.append(logo);
  }
  player.append(node('span',name)); info.append(player,node('span',selection+' · '+odds(q.odds)+' '+(books[q.sportsbook] || q.sportsbook || ''),'hl-selection'),node('span',gameText(result,card,feed.date),'hl-matchup'));
  const tags=node('span',undefined,'hl-badges');
  tags.append(badge('ENGINE '+tier,tier.toLowerCase().replace(/[^a-z]/g,'')));
  if(result.status && result.status!=='EVALUATED')tags.append(badge(result.status,'rejected'));
  if(research?.verdict)tags.append(badge('RESEARCH '+research.verdict,/AGAINST/.test(research.verdict)?'against':/SUPPORT/.test(research.verdict)?'support':'caution'));
  const want=need(q.odds,{prob:result.final_probability}); if(want)tags.append(badge(want.label,KIND[want.state]));
  info.append(tags); summary.append(info);
  const metrics=node('span',undefined,'hl-summary-metrics');
  metrics.append(metric('Projection',number(result.projection)),metric('Blended',pct(result.final_probability)),metric('EV',signedPct(result.ev),finite(result.ev)?result.ev>=0?'hl-positive':'hl-negative':''),node('span','Expand evaluation','hl-toggle'));
  summary.append(metrics); details.append(summary);
  const analysis=node('div',undefined,'hl-analysis'); analysis.append(node('h3','Targeted engine evaluation'),node('p','Original request #'+selectionNumber+' · '+feed.date));
  const fields=node('dl',undefined,'hl-fields');
  for(const [label,value] of [
    ['Projection',number(result.projection)],['Raw probability',pct(result.raw_probability)],
    ['Calibration only',pct(result.calibration_only_probability)],['Calibrated probability',pct(result.calibrated_probability)],
    ['Market probability',pct(result.market_probability)],['Break-even probability',pct(result.break_even_probability)],
    ['Final probability',pct(result.final_probability)],['Push probability',pct(result.push_probability)],
    ['Fair American odds',odds(result.fair_odds)],['EV',signedPct(result.ev)],
    ['Engine tier',tier],['Submitted quote',odds(q.odds)+' '+(books[q.sportsbook] || q.sportsbook || 'Book unavailable')]
  ])fields.append(field(label,value));
  analysis.append(fields,node('p','Probabilities apply to the requested side. Calibrated probability includes the engine’s slate centering; final probability also includes its market blend. Fair odds and EV are supplied by the published evaluation.'));
  const cautions=Array.isArray(result.cautions)?result.cautions:[];
  if(cautions.length) { analysis.append(node('h3','Published cautions')); const list=node('ul',undefined,'hl-cautions'); cautions.forEach(c=>list.append(node('li',String(c)))); analysis.append(list); }
  if(result.error)analysis.append(node('p',typeof result.error==='string'?result.error:JSON.stringify(result.error)));
  if(research) { analysis.append(node('h3','Syndicate research'),node('p',research.text,'hl-research')); }
  else analysis.append(node('p','No matching Syndicate note is published for this exact selection.'));
  const report=node('a','Open the full NHL Syndicate Report'); report.href='./syndicate-report.html?sport=nhl'; analysis.append(report);
  details.append(analysis); li.append(details); return li;
}

export function qualifiedResults(results) {
  const tiers={WAGER:0,LEAN:1};
  return results.filter(r=>r.status==='EVALUATED' && Object.hasOwn(tiers,r.tier)).sort((a,b)=>tiers[a.tier]-tiers[b.tier] || (finite(b.ev)?b.ev:-Infinity)-(finite(a.ev)?a.ev:-Infinity) || (finite(b.final_probability)?b.final_probability:-Infinity)-(finite(a.final_probability)?a.final_probability:-Infinity) || a.selection_number-b.selection_number);
}

function viewRows(root,feed) {
  const limit=Number(root.dataset.hlLimit);
  return limit>0?qualifiedResults(feed.results).slice(0,limit):feed.results;
}

function statusFor(root,feed) {
  const status=root.querySelector('[data-hl-status]');
  const limit=Number(root.dataset.hlLimit), shown=viewRows(root,feed), evaluated=feed.results.filter(r=>r.status==='EVALUATED').length;
  status.replaceChildren(node('span',String(feed.date)+' · '+(limit>0?shown.length+' qualifying · '+feed.results.length+' evaluations':feed.results.length+' props · '+evaluated+' evaluated')),node('span',limit>0?'TOP '+limit:feed.results.length+' EVALUATIONS','hl-count'));
}

export function render(root,feed,card=null,writeup=null) {
  if(feed?.sport!=='NHL' || feed.official_daily_card!==false || !Array.isArray(feed.results))throw Error('Targeted feed unavailable');
  const rows=root.querySelector('[data-hl-rows]');
  statusFor(root,feed);
  const shown=viewRows(root,feed), ranked=Number(root.dataset.hlLimit)>0;
  rows.replaceChildren(...shown.map((r,i)=>entry(r,i,feed,card,writeup,ranked)));
  if(!shown.length)rows.append(node('li',ranked?'No WAGER or LEAN evaluations are currently published.':'No targeted evaluations have been published.','hl-empty'));
  root.dataset.runId=feed.run_id || '';
  fold(root,feed,rows);
}

/* an old run stays closed behind a button, so it can't be taken for today's props */
function fold(root,feed,rows) {
  const today=new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
  root.querySelector('[data-hl-old]')?.remove(); rows.hidden=false;
  if(feed.date===today || root.dataset.old==='open')return;
  const when=new Date(feed.date+'T12:00:00Z').toLocaleDateString('en-US',{timeZone:'UTC',month:'long',day:'numeric'}), b=node('button','No run today. Show the last one, from '+when,'hl-old');
  b.type='button'; b.dataset.hlOld=''; b.addEventListener('click',()=>{root.dataset.old='open';rows.hidden=false;b.remove();}); rows.hidden=true; rows.before(b);
}

async function start(root) {
  let previous='';
  async function update() {
    try {
      const values=await Promise.allSettled([read(DATA),read('./data/sel/nhl/latest.json'),read('./data/sel/nhl/writeups/latest.json')]);
      if(values[0].status!=='fulfilled')throw Error('Targeted feed unavailable');
      const feed=values[0].value, card=values[1].status==='fulfilled'?values[1].value:null, writeup=values[2].status==='fulfilled'?values[2].value:null;
      const signature=JSON.stringify([feed,card,writeup]);
      if(signature!==previous) { render(root,feed,card,writeup); previous=signature; }
      else statusFor(root,feed);
    } catch(error) {
      if(previous)root.querySelector('[data-hl-status]').textContent='Showing the last loaded evaluations · Latest refresh unavailable';
      else { root.querySelector('[data-hl-status]').textContent='Targeted evaluations unavailable. Try again shortly.'; root.querySelector('[data-hl-rows]').replaceChildren(); }
    }
  }
  await update();
  setInterval(()=>{if(document.visibilityState!=='hidden')update();},60000);
}

if(typeof document!=='undefined')document.querySelectorAll('[data-hit-list]').forEach(start);
