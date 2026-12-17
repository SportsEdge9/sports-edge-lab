/* Prop Finder: the day's best props from the full engine board (data/sel/prop-board/<sport>.json).
   Listed: plus-EV props only, highest probability first, at most LIST_MAX. The rest of the board stays in the data file.
   Display only. Numbers are shown exactly as the engine published them; only filtering and ordering happen here.
   A listed prop is not an official pick. Official picks and grading come from the WAGER/LEAN feeds, which this file never reads.
   To add a sport, add its line to SPORTS once sel-daily publishes site/board/<sport>.json. */
import {need} from './need.mjs?v=20261217';
export const SPORTS = [['nhl', 'NHL'], ['nfl', 'NFL']];
export const PAGE_SIZE = 30, LIST_MAX = 50;
const TIERS = ['WAGER', 'LEAN', 'PASS', 'UNPRICED'];
const BOOKS = {draftkings:'DraftKings', fanduel:'FanDuel'}, SHORT = {draftkings:'DK', fanduel:'FD'};
const LISTED_AFTER_START = 6 * 3600e3;         // a prop stays listed until its game is over

const num = v => typeof v === 'number' && Number.isFinite(v);
export const pct = v => num(v) ? (v * 100).toFixed(1) + '%' : '—';
export const ev = v => num(v) ? (v > 0 ? '+' : '') + pct(v) : '—';
export const odds = v => num(v) ? (v > 0 ? '+' : '') + v : '—';
const book = b => BOOKS[b] || b || '';
const start = r => Date.parse(r.start_utc);
const started = (r, now) => num(start(r)) && start(r) <= now;
export const selection = r => r.market === 'anytime_td' ? (r.side === 'over' ? 'YES ' : 'NO ') + r.market_label
  : r.side.toUpperCase() + ' ' + r.line + ' ' + r.market_label;
const fold = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/* one flat list across sports, without games that finished */
export function rows(boards, now) {
  return boards.filter(Boolean).flatMap(b => b.props.map(p => ({...p, sport:b.sport})))
    .filter(r => !num(start(r)) || start(r) > now - LISTED_AFTER_START);
}

const desc = (a, b) => (num(b) ? b : -Infinity) - (num(a) ? a : -Infinity) || 0;
const name = (a, b) => a.player.localeCompare(b.player) || a.market.localeCompare(b.market);
const last = (a, b) => (a.tier === 'UNPRICED') - (b.tier === 'UNPRICED');
/* combined = plus-EV props first, then by score (the average of a prop's probability rank and EV rank in its sport, 0-100) */
export const ORDER = {
  combined: (a, b) => last(a, b) || (b.ev > 0) - (a.ev > 0) || desc(a.score, b.score) || desc(a.final_prob, b.final_prob) || name(a, b),
  prob: (a, b) => desc(a.final_prob, b.final_prob) || desc(a.ev, b.ev) || name(a, b),
  ev: (a, b) => last(a, b) || desc(a.ev, b.ev) || desc(a.final_prob, b.final_prob) || name(a, b),
};

export function filter(list, f) {
  const q = fold(f.player).trim();
  return list.filter(r => (!f.sport || r.sport === f.sport) && (!f.game || r.sport + '|' + r.game_id === f.game) && (!f.market || r.market === f.market)
    && (!f.book || r.book === f.book) && (!f.tier || r.tier === f.tier) && (!q || fold(r.player + ' ' + r.team).includes(q)));
}

/* what the page lists: plus-EV, most likely first, capped (per sport when one is chosen) */
export const best = (list, sport = '') => list.filter(r => r.ev > 0 && (!sport || r.sport === sport)).sort(ORDER.prob).slice(0, LIST_MAX);

export const topFive = (list, now) => list.filter(r => r.tier !== 'UNPRICED' && !started(r, now)).sort(ORDER.combined).slice(0, 5);

/* ---------------------------------------------------------------- page */
const el = (tag, text, cls) => { const e = document.createElement(tag); if (text !== undefined && text !== null) e.textContent = text; if (cls) e.className = cls; return e; };
const clock = iso => num(Date.parse(iso)) ? new Date(iso).toLocaleString('en-US', {timeZone:'America/New_York', weekday:'short', hour:'numeric', minute:'2-digit'}) + ' ET' : 'Time TBD';
let nflPhotos = null;

function portrait(r) {
  const box = el('span', undefined, 'pb-pic'); box.append(el('span', r.player.split(/[\s.]+/).filter(Boolean).map(x => x[0]).slice(0, 2).join('')));
  let url = null;
  if (r.sport === 'NHL' && /^\d{7}$/.test(r.player_id || '') && /^[A-Z]{2,3}$/.test(r.team || '')) {
    const d = new Date(num(start(r)) ? start(r) : Date.now()), y = d.getUTCFullYear() - (d.getUTCMonth() < 6 ? 1 : 0);
    url = 'https://assets.nhle.com/mugs/nhl/' + y + (y + 1) + '/' + r.team + '/' + r.player_id + '.png';
  } else if (r.sport === 'NFL') { const p = nflPhotos?.[r.player_id]; if (p && /^https:\/\//i.test(p.url || '')) url = p.url; }
  if (url) { const img = el('img'); img.src = url; img.alt = ''; img.loading = 'lazy'; img.addEventListener('error', () => img.remove(), {once:true}); box.append(img); }
  return box;
}

function cell(label, value, cls, sub) {
  const c = el('div', undefined, 'pb-cell' + (cls ? ' ' + cls : '')); c.setAttribute('role', 'cell');
  c.append(el('small', label), el('b', value)); if (sub) c.append(el('i', sub)); return c;
}

function propRow(r, now, rank) {
  const li = el('div', undefined, 'pb-row tier-' + r.tier.toLowerCase()); li.setAttribute('role', 'row');
  const who = el('div', undefined, 'pb-who'), txt = el('div', undefined, 'pb-txt'); who.setAttribute('role', 'cell');
  if (rank) who.append(el('span', '#' + rank, 'pb-rank'));
  const title = el('div', undefined, 'pb-name'); title.append(el('strong', r.player), el('span', (r.pos ? r.pos + ' · ' : '') + r.team + (r.opponent ? ' vs ' + r.opponent : ''), 'pb-team'));
  const line = el('div', undefined, 'pb-tags'); line.append(el('span', r.tier, 'pb-tier'));
  if (started(r, now)) line.append(el('span', 'STARTED', 'pb-flag'));
  line.append(el('span', r.sport + ' · ' + clock(r.start_utc), 'pb-when'));
  txt.append(title, el('div', selection(r), 'pb-sel'), line); who.append(portrait(r), txt);
  const other = Object.entries(r.other_prices || {}).map(([b, o]) => (SHORT[b] || b) + ' ' + odds(o)).join(', ');
  const s = r.second_opinion, n = r.tier === 'UNPRICED' ? null : need(r.price, {prob:r.final_prob, prop:true});
  li.append(who,
    cell('Projection', num(r.projection) ? String(r.projection) : '—'),
    cell('Probability', pct(r.final_prob), 'pb-prob', r.prob_basis === 'engine only' ? 'engine only' : ''),
    cell('EV', ev(r.ev), num(r.ev) ? (r.ev > 0 ? 'pb-up' : 'pb-down') : ''),
    cell('Odds', r.tier === 'UNPRICED' ? 'No price' : odds(r.price), '', r.tier === 'UNPRICED' ? '' : book(r.book) + (other ? ' (' + other + ')' : '')),
    cell('Need', n ? n.needText : '—', n?.state ? 'pb-need-' + n.state : '', n?.state ? n.state.toUpperCase() : ''), cell('Fair odds', odds(r.fair_odds)),
    cell('Min LEAN', odds(r.min_lean)), cell('Min WAGER', odds(r.min_wager)),
    cell('New engine', s ? pct(s.prob) : '—', s ? 'pb-op-' + s.verdict.toLowerCase() : '', s ? s.verdict.toLowerCase() : 'no number'));
  const notes = (r.cautions || []).filter(c => !/goalie not confirmed/.test(c));
  if (notes.length) li.append(el('p', 'Caution: ' + notes.join('; '), 'pb-notes'));
  return li;
}

const HEAD = ['Player / prop', 'Projection', 'Probability', 'EV', 'Odds', 'Need', 'Fair odds', 'Min LEAN', 'Min WAGER', 'New engine'];
function header() { const h = el('div', undefined, 'pb-row pb-head'); h.setAttribute('role', 'row'); HEAD.forEach(t => { const c = el('div', t); c.setAttribute('role', 'columnheader'); h.append(c); }); return h; }

function choose(select, first, entries) {
  const was = select.value; select.replaceChildren(new Option(first, ''), ...entries.map(([v, t]) => new Option(t, v)));
  select.value = entries.some(([v]) => v === was) ? was : '';
}

export function mount(root, getBoards, clockNow = Date.now) {
  const $ = k => root.querySelector('[data-pb="' + k + '"]');
  let list = [], boards = [], limit = PAGE_SIZE;
  const form = () => ({sport:$('sport').value, game:$('game').value, market:$('market').value, book:$('book').value, tier:$('tier').value, player:$('player').value});

  function options() {       // menus only offer what today's board has for the chosen sport
    const pool = best(list, $('sport').value), games = new Map(), markets = new Map();
    [...pool].sort((a, b) => start(a) - start(b)).forEach(r => { games.set(r.sport + '|' + r.game_id, (r.matchup || r.team) + ' · ' + clock(r.start_utc)); markets.set(r.market, r.market_label); });
    choose($('game'), 'All games', [...games]); choose($('market'), 'All markets', [...markets].sort((a, b) => a[1].localeCompare(b[1])));
    choose($('book'), 'All sportsbooks', [...new Set(pool.map(r => r.book).filter(Boolean))].sort().map(b => [b, book(b)]));
    choose($('tier'), 'All classes', TIERS.filter(t => pool.some(r => r.tier === t)).map(t => [t, t]));
  }

  function draw() {
    const now = clockNow(), f = form(), pool = best(list, f.sport), found = filter(pool, f).sort(ORDER[$('sort').value]);
    const top = topFive(pool, now), box = $('top');
    box.replaceChildren(...(top.length ? [header()] : []), ...top.map((r, i) => propRow(r, now, i + 1)));
    if (!top.length) box.append(el('p', list.length ? 'No positive-EV props left to start.' : 'No upcoming props right now. The board fills in when the next card runs.', 'pb-empty'));
    const body = $('rows'); body.replaceChildren(header(), ...found.slice(0, limit).map(r => propRow(r, now)));
    if (!found.length) body.append(el('p', "Nothing in today's top props matches these filters.", 'pb-empty'));
    const n = Math.min(limit, found.length), count = Object.fromEntries(TIERS.map(t => [t, found.filter(r => r.tier === t).length]));
    $('count').textContent = 'Showing ' + n + ' of ' + found.length + ' props' + (found.length < pool.length ? ' (of today\'s top ' + pool.length + ')' : '')
      + ' · ' + TIERS.filter(t => count[t]).map(t => count[t] + ' ' + t).join(' · ');
    $('more').hidden = n >= found.length; $('more').textContent = 'Show ' + (found.length - n) + ' more';
  }

  async function refresh() {
    const got = await getBoards(); if (!got.some(Boolean)) return false;
    boards = got.filter(Boolean); list = rows(boards, clockNow()); options(); draw();
    $('updated').textContent = boards.map(b => { const n = list.filter(r => r.sport === b.sport).length;
      return b.sport + ': ' + (n ? n + ' props checked, prices from ' + clock(b.generated_utc) : 'no upcoming props'); }).join(' · ');
    return true;
  }

  for (const k of ['game', 'market', 'book', 'tier', 'sort']) $(k).addEventListener('change', () => { limit = PAGE_SIZE; draw(); });
  $('sport').addEventListener('change', () => { limit = PAGE_SIZE; options(); draw(); });
  $('player').addEventListener('input', () => { limit = PAGE_SIZE; draw(); });
  $('more').addEventListener('click', () => { const at = limit; limit += PAGE_SIZE; draw(); const next = $('rows').children[at + 1]; if (next) { next.tabIndex = -1; next.focus({preventScroll:true}); } });
  $('reset').addEventListener('click', () => { for (const k of ['sport', 'game', 'market', 'book', 'tier', 'player']) $(k).value = ''; $('sort').value = 'prob'; limit = PAGE_SIZE; options(); draw(); });
  return {refresh};
}

async function json(path) { try { const r = await fetch(path + '?v=' + Date.now(), {cache:'no-store'}); return r.ok ? await r.json() : null; } catch { return null; } }

if (typeof document !== 'undefined' && document.querySelector('[data-prop-board]')) {
  const root = document.querySelector('[data-prop-board]'), old = document.getElementById('pf-archive');
  const get = () => Promise.all(SPORTS.map(async ([k]) => { const b = await json('./data/sel/prop-board/' + k + '.json'); return Array.isArray(b?.props) ? b : null; }));
  const q = new URLSearchParams(location.search), sport = root.querySelector('[data-pb="sport"]');
  SPORTS.forEach(([, label]) => sport.append(new Option(label, label)));
  if (SPORTS.some(([, l]) => l === q.get('sport'))) sport.value = q.get('sport');
  if (q.get('player')) root.querySelector('[data-pb="player"]').value = q.get('player');
  const view = mount(root, get);
  nflPhotos = (await json('./data/nfl-portrait-map.json'))?.players || null;
  if (await view.refresh()) { root.hidden = false; if (old) old.open = false; }
  else if (old) old.open = true;               // no board file: fall back to the earlier Prop Finder
  setInterval(() => { if (document.visibilityState !== 'hidden') view.refresh(); }, 300000);
}
