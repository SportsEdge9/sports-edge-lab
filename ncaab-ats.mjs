// Read-only view of the published card. Never infer a tier from rounded numbers.
import { need } from './need.mjs?v=20261218b';
const valid = p => Number.isFinite(p) && p >= 0 && p <= 1;
const pct = p => valid(p) ? (100*p).toFixed(1)+'%' : '—';
export function atsView(g) {
  const ml = valid(g.home_win_prob) ? g.engine_pick === g.home ? g.home_win_prob :
    g.engine_pick === g.away ? 1-g.home_win_prob : null : null;
  const view = { winner: g.engine_pick, ml: pct(ml), pick: null, facts: [] };
  const [team, number] = (g.ats_pick || '').trim().split(/\s+/);
  const h = g.market_home_spread;
  const line = team === g.home ? h : team === g.away && Number.isFinite(h) ? -h : null;
  if (!Number.isFinite(line) || !number || (number === 'PK' ? 0 : Number(number)) !== line) return view;
  const p = g.ats_cover_prob, price = g.ats_price, n = need(price,{prob:p});
  const ev = n && valid(p) && Math.abs(line%1) === .5 ? p/n.even-1 : null;
  const edge = Number.isFinite(g.spread_edge) ? g.spread_edge.toFixed(1) : null;
  const quoted = g.ats_price_verified === true;
  const priceText = n ? (price>0?'+':'')+price+(quoted?'':' assumed') : '—';
  const tier = g.ats_tier || '—';
  const cal = g.ats_calibration_validated === true && valid(g.ats_calibrated_prob) ?
    pct(g.ats_calibrated_prob) : 'Pending';
  const raw = pct(g.ats_engine_prob), final = pct(p);
  const evText = ev === null ? '—' : (ev>0?'+':'')+(100*ev).toFixed(1)+'%';
  const required = n?.needText || '—';
  return {...view, pick:g.ats_pick, tier, raw, final, cal, edge, required, priceText, evText,
    facts:[['ATS side',g.ats_pick],['ATS tier',tier],['Raw ATS',raw],['Calibrated ATS',cal],
      ['Final ATS',final],['ATS NEED',required],['ATS edge',edge ? edge+' pts':'—'],
      ['ATS price',priceText],['ATS EV',evText]]};
}

// Separate from the official verdict. Never price an archived side at another handicap.
export function liveATS(g, feed, snapshot, now = Date.now()) {
  const result = (status, facts = [], chip = null) => ({status, facts, chip});
  if (!atsView(g).pick) return result('No card line');
  const tip = Date.parse(g.tipoff_utc);
  if (!Number.isFinite(tip) || now >= tip) return result('Pregame pricing closed');
  const q = snapshot?.quotes?.[g.game_id];
  if (snapshot?.schema !== 'SEL_NCAAB_PRICES_V1' || !q || q.book !== 'DraftKings' ||
      snapshot.date !== feed?.date || snapshot.card_utc !== feed?.generated_utc ||
      q.home_id !== String(g.home_team_id) || q.away_id !== String(g.away_team_id) ||
      Date.parse(q.tip) !== tip) return result('No matching price');
  const at = Date.parse(q.at), exported = Date.parse(snapshot.generated_utc);
  if (!(Date.parse(snapshot.card_utc) <= at && at <= exported && exported <= now))
    return result('Unverified time');
  const time = new Date(at).toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit',timeZone:'America/New_York'})+' ET';
  if (now-at >= 45*60000) return result('Stale · '+time);
  const home = g.ats_pick.startsWith(g.home+' ');
  const price = home ? q.home_price : q.away_price;
  const opposite = home ? q.away_price : q.home_price;
  const line = home ? q.home_line : q.away_line;
  if (![price,opposite].every(x=>Number.isInteger(x) && Math.abs(x)>=100) ||
      !Number.isFinite(line) || q.home_line !== -q.away_line) return result('Incomplete pair');
  const signed = x => (x>0?'+':'')+x;
  const chip = (home?g.home:g.away)+' '+signed(line)+' ('+signed(price)+')';
  const stamp = 'DraftKings · '+time;
  const facts = [['DK spread & price',chip]];
  if (q.home_line !== g.market_home_spread) return result('Line moved · '+stamp, facts, chip);
  const n=need(price), other=need(opposite);
  const fair=n.even/(n.even+other.even);
  facts.push(['DK no-vig',pct(fair)],['DK NEED',n.needText]);
  if (!valid(g.ats_engine_prob)) return result(stamp,facts,chip);
  const blend=.30*g.ats_engine_prob+.70*fair;
  const ev=blend/n.even-1;
  facts.push(['Live blend',pct(blend)],['Live EV',Math.abs(line%1)===.5 ?
    (ev>0?'+':'')+(ev*100).toFixed(1)+'%' : '—']);
  return result(stamp,facts,chip);
}

// Refresh the small same-origin file without reloading a card or changing its order.
export function watchPrices(render) {
  let snapshot=null, busy=false;
  const refresh=async()=>{
    if (busy || document.hidden) return;
    busy=true;
    try {
      const response=await fetch('./data/sel/ncaab/prices.json',{cache:'no-store',signal:AbortSignal.timeout(8000)});
      if (response.ok) snapshot=await response.json();
    } catch { /* Retain the last timestamped snapshot until it expires. */ }
    finally { busy=false; render(snapshot); }
  };
  refresh();
  setInterval(refresh, 5*60000);
  setInterval(()=>{ if (!document.hidden) render(snapshot); },30000);
  document.addEventListener('visibilitychange',()=>{ if (!document.hidden) {render(snapshot); refresh();} });
}
