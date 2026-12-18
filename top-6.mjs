/* Today's Top 6: the first three picks on the owner's Hit List and the top 3 Prop Machine props in one panel, each labelled.
   Read-only. No number is recalculated.
   Hit List: the owner's picks from the research chat, in the owner's order, whatever the engine graded them (my-hit-list.mjs).
   Prop Machine: plus-EV official props, highest engine probability first (same as the homepage Prop Finder top 3). */
import {load, row as myRow} from './my-hit-list.mjs?v=20261217c';
import {KIND, need} from './need.mjs?v=20261217';

const LABEL = {sog:'Shots on goal',points:'Points',goals:'Goals',assists:'Assists',saves:'Saves',anytime_td:'Anytime TD',pass_yds:'Pass yards',
  pass_att:'Pass attempts',pass_comp:'Completions',rush_yds:'Rush yards',rush_att:'Rush attempts',rec_yds:'Receiving yards',receptions:'Receptions'};
const CARD = {pass_yds:'Pass Yds',pass_att:'Pass Att',pass_comp:'Completions',rush_yds:'Rush Yds',rush_att:'Rush Att',rec_yds:'Rec Yds'};  // wording on the card
const num = v => typeof v === 'number' && Number.isFinite(v);
const pct = v => num(v) ? (v * 100).toFixed(1) + '%' : '—';
const ev = v => num(v) ? (v > 0 ? '+' : '') + pct(v) : '—';
const odds = v => num(v) ? (v > 0 ? '+' : '') + v : '—';
const rx = s => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const today = () => new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());

/* verdict only when the note is for this exact player, market, side and line */
export function verdictFor(p, notes) {
  const market = [...new Set([LABEL[p.market], CARD[p.market]].filter(Boolean))].map(rx).join('|');
  if (!market) return null;
  const re = new RegExp('^(?:HIT LIST:\\s*)?' + rx(p.player) + '\\s*\\([A-Z]{2,3}\\)\\s+(?:' + market + ')\\s+' + p.side + '\\s+' + rx(p.line) + '(?![\\d.])[^:]*:\\s*(SUPPORT|CAUTION|AGAINST)\\b', 'i');
  for (const n of notes || []) { const m = String(n).match(re); if (m) return m[1].toUpperCase(); }
  return null;
}

export function topMachine(feeds, day) {
  return feeds.filter(f => f.feed?.date === day).flatMap(f => (f.feed.props || []).map(p => ({
    group:'PROP MACHINE', sport:f.sport, id:String(p.player_id ?? p.player), player:p.player, team:p.team, market:p.market, side:p.side, line:p.line, price:p.price, book:p.book,
    prob:p.model_prob, ev:p.ev, tier:p.tier, matchup:p.matchup || (f.feed.games || []).find(g => String(g.game_id) === String(p.game_id))?.matchup, verdict:verdictFor(p, f.notes)})))
    .filter(p => p.ev > 0).sort((a, b) => (b.prob || 0) - (a.prob || 0) || (b.ev || 0) - (a.ev || 0)).slice(0, 3);
}

const node = (tag, text, cls) => { const e = document.createElement(tag); if (text !== undefined) e.textContent = text; if (cls) e.className = cls; return e; };
const badge = (t, kind) => node('span', t, 'hl-badge' + (kind ? ' hl-badge-' + kind : ''));

function row(p, n, day) {
  const li = node('li', undefined, 'hl-item'), r = node('div', undefined, 'hl-row t6-row');
  const pic = node('span', undefined, 'hl-portrait'); pic.append(node('span', p.player.split(/\s+/).map(x => x[0]).slice(0, 2).join('')));
  if (p.sport === 'nhl' && /^\d{7}$/.test(p.id) && /^[A-Z]{2,3}$/.test(p.team || '')) {
    const y = Number(day.slice(0, 4)) - (Number(day.slice(5, 7)) < 7 ? 1 : 0), img = node('img');
    img.src = 'https://assets.nhle.com/mugs/nhl/' + y + (y + 1) + '/' + p.team + '/' + p.id + '.png'; img.alt = ''; img.loading = 'lazy';
    img.addEventListener('error', () => img.remove(), {once:true}); pic.append(img);
  }
  const info = node('span', undefined, 'hl-info'), tags = node('span', undefined, 'hl-badges');
  tags.append(badge(p.tier || '—', String(p.tier || '').toLowerCase()));
  tags.append(p.verdict ? badge('RESEARCH ' + p.verdict, /AGAINST/.test(p.verdict) ? 'against' : /SUPPORT/.test(p.verdict) ? 'support' : 'caution') : badge('NO RESEARCH YET'));
  const want = need(p.price, {prob:p.prob, prop:true}); if (want) tags.append(badge(want.label, KIND[want.state]));
  info.append(node('span', p.player + (p.team ? ' (' + p.team + ')' : ''), 'hl-player'),
    node('span', p.side.toUpperCase() + ' ' + p.line + ' ' + (LABEL[p.market] || p.market) + ' · ' + odds(p.price) + ' ' + ({fanduel:'FanDuel',draftkings:'DraftKings'}[p.book] || p.book || ''), 'hl-selection'),
    node('span', [p.matchup, 'Engine ' + pct(p.prob), 'EV ' + ev(p.ev)].filter(Boolean).join(' · '), 'hl-matchup'), tags);
  r.append(node('span', String(n), 'hl-number'), pic, info); li.append(r); return li;
}

export function render(root, six, day) {
  const box = root.querySelector('[data-top6-rows]'); box.replaceChildren();
  const part = (title, rows, first, empty, link, draw = row) => {
    const h = node('h3', undefined, 't6-group'), a = node('a', title); a.href = link; h.append(a); box.append(h);
    if (!rows.length) { box.append(node('p', empty, 'hl-empty')); return; }
    const ol = node('ol', undefined, 'hl-list'); rows.forEach((p, i) => ol.append(draw(p, first + i, day, false))); box.append(ol);
  };
  part('HIT LIST', six.list, 1, "Today's Hit List isn't posted yet.", './hit-list.html', myRow);
  part('PROP MACHINE', six.machine, six.list.length + 1, "Today's Prop Machine card isn't posted yet, or has no plus-EV props.", './sel-sport.html?sport=nhl#props');
  root.querySelector('[data-top6-status]').textContent = day + ' · ' + (six.list.length + six.machine.length) + ' of 6 posted';
}

async function json(path) { try { const r = await fetch(path + '?v=' + Date.now(), {cache:'no-store'}); return r.ok ? await r.json() : null; } catch { return null; } }

async function update(root) {
  const day = today();
  const [list, ...feeds] = await Promise.all([load(day), ...['nhl', 'nfl'].map(async sport => {
    const [feed, w] = await Promise.all([json('./data/sel/' + sport + '/latest.json'), json('./data/sel/' + sport + '/writeups/latest.json')]);
    return {sport, feed, notes:w?.date === day ? w.prop_notes || [] : []}; })]);
  if (!list.length && !feeds.some(f => f.feed)) { root.querySelector('[data-top6-status]').textContent = "Couldn't load today's picks. Refresh to try again."; return; }
  render(root, {machine:topMachine(feeds, day), list:list.slice(0, 3)}, day);
}

if (typeof document !== 'undefined') document.querySelectorAll('[data-top6]').forEach(root => {
  update(root); setInterval(() => { if (document.visibilityState !== 'hidden') update(root); }, 60000);
});
