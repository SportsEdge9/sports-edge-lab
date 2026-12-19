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
