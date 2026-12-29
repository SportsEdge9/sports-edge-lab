/* Prop Finder: the day's best props from the full engine board (data/sel/prop-board/<sport>.json).
   The searchable chart comes first. It opens on the best LIST_MAX (plus-EV, most likely first); "All props" or typing a name covers the whole board.
   Implied = the break-even win chance of the price. Blended = the engine's final chance. Hit rate and role come from sel-daily (sel/prop_context.py).
   Display only. Numbers are shown exactly as the engine published them; only filtering and ordering happen here.
   A listed prop is not an official pick. Official picks and grading come from the WAGER/LEAN feeds, which this file never reads.
   To add a sport, add its line to SPORTS once sel-daily publishes site/board/<sport>.json. */
import {breakEven} from './need.mjs?v=20261228c';
import {tagName, attach, explain} from './prop-notes.mjs?v=20261228d';
export const SPORTS = [['nhl', 'NHL'], ['nfl', 'NFL']];
export const PAGE_SIZE = 30, LIST_MAX = 50;
const TIERS = ['WAGER', 'LEAN', 'PASS', 'UNPRICED'];
const BOOKS = {draftkings:'DraftKings', fanduel:'FanDuel'}, SHORT = {draftkings:'DK', fanduel:'FD'};
const LABEL = {sog:'Shots on goal', points:'Points', assists:'Assists', goals:'Goals', saves:'Saves'}, TARGETED_FIRST = 10;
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
const tenGames = r => r.hits?.l10?.[1] >= 5 ? r.hits.l10[0] / r.hits.l10[1] : null;
const last = (a, b) => (a.tier === 'UNPRICED') - (b.tier === 'UNPRICED');
/* combined = plus-EV props first, then by score (the average of a prop's probability rank and EV rank in its sport, 0-100) */
export const ORDER = {
  combined: (a, b) => last(a, b) || (b.ev > 0) - (a.ev > 0) || desc(a.score, b.score) || desc(a.final_prob, b.final_prob) || name(a, b),
  prob: (a, b) => desc(a.final_prob, b.final_prob) || desc(a.ev, b.ev) || name(a, b),
  ev: (a, b) => last(a, b) || desc(a.ev, b.ev) || desc(a.final_prob, b.final_prob) || name(a, b),
  hit: (a, b) => desc(tenGames(a), tenGames(b)) || desc(a.final_prob, b.final_prob) || name(a, b),      // under 5 games goes last
};

export function filter(list, f) {
  const q = fold(f.player).trim();
  return list.filter(r => (!f.sport || r.sport === f.sport) && (!f.game || r.sport + '|' + r.game_id === f.game) && (!f.market || r.market === f.market)
    && (!f.book || r.book === f.book) && (!f.tier || r.tier === f.tier) && (!q || fold(r.player + ' ' + r.team).includes(q)));
}

/* what the page lists: plus-EV, most likely first, capped (per sport when one is chosen) */
export const best = (list, sport = '') => list.filter(r => r.ev > 0 && (!sport || r.sport === sport)).sort(ORDER.prob).slice(0, LIST_MAX);

/* what the chart searches: the best list, or every prop when asked for or when looking for a player */
export const chart = (list, f) => f.show === 'mine' ? list.filter(r => r.research && (!f.sport || r.sport === f.sport)) : f.show === 'all' || String(f.player || '').trim() ? list.filter(r => !f.sport || r.sport === f.sport) : best(list, f.sport);

export const topFive = (list, now) => list.filter(r => r.tier !== 'UNPRICED' && !started(r, now)).sort(ORDER.combined).slice(0, 5);

/* Today's targeted run (the props the owner sent through the engine), every selection, best EV first, unpriced last.
   Copied as published; the new engine's number is looked up on the board for the same player, market and line. */
export function targeted(feed, board, day) {
  if (feed?.date !== day || feed.parity?.status !== 'PASS' || !Array.isArray(feed.results)) return [];
  const seen = new Map((board?.date === day ? board.props : []).map(p => [[p.player_id, p.market, Number(p.line)].join('|'), p]));
  return feed.results.map(r => {
    const q = r.requested || {}, b = seen.get([r.player_id, q.market, q.threshold].join('|')), s = b?.second_opinion, same = b?.side === q.side;
    const priced = r.status === 'EVALUATED', held = priced && r.tier !== 'PASS' && q.market === 'goals';
    return {sport:'NHL', game_id:r.game_id, player:q.player || 'Selection ' + r.selection_number, player_id:r.player_id, team:r.team || '', pos:b?.pos, opponent:b?.opponent, start_utc:r.commence_time,
      market:q.market, market_label:LABEL[q.market] || q.market || '', side:q.side || '', line:q.threshold ?? '', projection:r.projection, price:q.odds, book:q.sportsbook,
      final_prob:priced ? r.final_probability : r.calibrated_probability, prob_basis:priced ? 'final' : 'engine only', ev:r.ev, fair_odds:r.fair_odds, tier:priced ? r.tier : 'UNPRICED', min_lean:null, min_wager:null,
      implied_prob:priced ? breakEven(q.odds) : null, market_prob:r.market_probability, role:b?.role, hits:b?.hits ? Object.fromEntries(Object.entries(b.hits).map(([k, v]) => [k, v && !same ? [v[1] - v[0], v[1]] : v])) : null,
      second_opinion:s ? {prob:same ? s.prob : 1 - s.prob, verdict:same ? s.verdict : {AGREES:'DISAGREES', DISAGREES:'AGREES'}[s.verdict] || s.verdict} : null,
      cautions:[...(held ? ['goal scorer, so the official card would not play it'] : []), ...(r.cautions || []).filter(c => !/^user-submitted quote/.test(c))]};
  }).sort(ORDER.ev);
}

/* ---------------------------------------------------------------- page */
const el = (tag, text, cls) => { const e = document.createElement(tag); if (text !== undefined && text !== null) e.textContent = text; if (cls) e.className = cls; return e; };
const clock = iso => num(Date.parse(iso)) ? new Date(iso).toLocaleString('en-US', {timeZone:'America/New_York', weekday:'short', hour:'numeric', minute:'2-digit'}) + ' ET' : 'Time TBD';
let nflPhotos = null;
export const loadPhotos = async () => { nflPhotos = (await json('./data/nfl-portrait-map.json'))?.players || null; };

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

const mins = m => { const t = Math.round(m * 60); return Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0'); };
export const rate = h => Array.isArray(h) && h[1] > 0 ? h[0] / h[1] : null;
export const games = h => Array.isArray(h) && h[1] > 0 ? h[0] + ' of ' + h[1] : '—';

/* the role as a big value and a small note. top_pp is the power play the points engine expects, not tonight's confirmed unit */
export function role(r) {
  const x = r.role; if (!x || !num(x.recent) || !num(x.season)) return null;
  const [step, show, unit] = {toi:[1, mins, 'ice time'], shots_faced:[3, v => v.toFixed(1), 'shots faced'], share:[.04, v => Math.round(v * 100) + '%', 'of ' + (x.of || 'team')]}[x.kind] || [];
  if (!step) return null;
  const move = x.recent - x.season, arrow = move >= step ? ' ▲' : move <= -step ? ' ▼' : '';
  const long = (x.top_pp ? 'Expected on the top power play. ' : x.top_pp === false ? 'Not expected on the top power play. ' : '')
    + (x.kind === 'toi' ? 'Ice time ' + show(x.recent) + ' a game' : x.kind === 'share' ? show(x.recent) + ' of team ' + x.of : show(x.recent) + ' shots faced a start')
    + ' over the last ' + x.recent_games + ', ' + show(x.season) + ' for the season';
  return x.top_pp ? {value:'PP1', note:show(x.recent) + arrow, long} : {value:show(x.recent) + arrow, note:unit, long};
}

function cell(label, value, cls, sub) {
  const c = el('span', undefined, 'pb-cell' + (cls ? ' ' + cls : ''));
  c.append(el('small', label), el('b', value)); if (sub) c.append(el('i', sub)); return c;
}
const implied = r => r.tier === 'UNPRICED' ? null : breakEven(r.price) ?? r.implied_prob ?? null;
const keyOf = r => [r.sport, r.game_id, r.player_id || r.player, r.market, r.side, r.line].join('|');
const opened = new Set();                  // stays open when the page refreshes itself

export function propRow(r, now, rank) {
  const box = el('details', undefined, 'pb-item tier-' + r.tier.toLowerCase()), top = el('summary', undefined, 'pb-row'), key = keyOf(r) + (rank ? '|top' : '');
  const who = el('span', undefined, 'pb-who'), txt = el('span', undefined, 'pb-txt');
  if (rank) who.append(el('span', '#' + rank, 'pb-rank'));
  const title = el('span', undefined, 'pb-name'); title.append(el('strong', r.player), el('span', r.team + (r.opponent ? ' vs ' + r.opponent : ''), 'pb-team'));
  const line = el('span', undefined, 'pb-tags'); line.append(el('span', selection(r), 'pb-sel'), el('span', r.tier, 'pb-tier'));
  const q = r.research;
  if (q) line.append(el('span', (q.verdict || 'RESEARCHED') + (q.side !== r.side ? ' ' + q.side.toUpperCase() : ''), 'pb-mine pb-' + (q.verdict || 'none').toLowerCase()));
  if (started(r, now)) line.append(el('span', 'STARTED', 'pb-flag'));
  txt.append(title, line); who.append(portrait(r), txt);
  const im = implied(r), bl = r.prob_basis === 'engine only' ? null : r.final_prob, h = r.hits, x = role(r), priced = r.tier !== 'UNPRICED';
  top.append(who,
    cell('Odds', priced ? odds(r.price) : 'None', '', priced ? SHORT[r.book] || book(r.book) : ''),
    cell('Implied', pct(im), '', 'odds need'),
    cell('Blended', pct(bl), num(bl) && num(im) ? (bl > im ? 'pb-up' : 'pb-down') : '', 'EV ' + ev(r.ev)),
    cell('Last 10', games(h?.l10), '', num(rate(h?.season)) ? 'season ' + Math.round(rate(h.season) * 100) + '%' : ''),
    cell('Role', x ? x.value : '—', x?.value === 'PP1' ? 'pb-pp' : '', x ? x.note : ''));
  const more = el('div', undefined, 'pb-more'), facts = el('dl'), s = r.second_opinion, e = explain(r);
  const part = (title, ...kids) => { const d = el('section', undefined, 'pb-part'); d.append(el('h3', title), ...kids.filter(Boolean)); more.append(d); };
  if (e.why || e.watch) part('What the numbers say', e.why && el('p', e.why), e.watch && el('p', e.watch, 'pb-watch'));
  part('Your research', ...(q ? [q.verdict && el('p', q.verdict + (q.side !== r.side ? ' on the ' + q.side.toUpperCase() : '') + (q.reason ? ': ' + q.reason : ''), 'pb-say pb-' + q.verdict.toLowerCase()),
    q.tags.length && el('p', 'Reasons: ' + q.tags.map(t => tagName(t, r.sport) + (t === 'HIT' && q.hit ? ' (' + q.hit[0] + ' of ' + q.hit[1] + ')' : '')).join(', ')),
    q.hitList && el('p', 'On your Hit List' + (q.rank ? ', number ' + q.rank : '') + '.'), !q.verdict && !q.tags.length && el('p', 'On your prop list, with no reasons given.')] : [el('p', 'No research yet.', 'pb-none')]));
  const other = Object.entries(r.other_prices || {}).map(([b, o]) => book(b) + ' ' + odds(o)).join(', ');
  const fact = (k, v) => { if (v) { const d = el('div'); d.append(el('dt', k), el('dd', v)); facts.append(d); } };
  fact('Hit rate', h ? [['last 5', h.l5], ['last 10', h.l10], ['season', h.season]].filter(q => q[1]).map(([k, v]) => games(v) + ' (' + k + ')').join(' · ') : '');
  fact('Role', x?.long); fact('Projection', num(r.projection) ? String(r.projection) : '');
  fact('Sportsbooks alone', num(r.market_prob) ? pct(r.market_prob) : ''); fact(priced ? '' : 'Engine alone', !priced && num(r.final_prob) ? pct(r.final_prob) : '');
  fact('Other price', other); fact('Fair odds', num(r.fair_odds) ? odds(r.fair_odds) : '');
  fact('Still a LEAN down to', num(r.min_lean) ? odds(r.min_lean) : ''); fact('Still a WAGER down to', num(r.min_wager) ? odds(r.min_wager) : '');
  fact('Second engine', s ? pct(s.prob) + ', ' + s.verdict.toLowerCase() : '');
  fact('After your role check', s?.role ? s.role.out ? 'Out, per your research' : pct(s.role.prob) + ', ' + s.role.verdict.toLowerCase() + ' (' + s.role.why.join(', ') + ')' : ''); fact('Game', r.sport + ' · ' + (r.matchup ? r.matchup + ' · ' : '') + clock(r.start_utc));
  more.append(facts);
  const notes = (r.cautions || []).filter(c => !/goalie not confirmed|^engine .*check news\/role/.test(c));
  if (notes.length) more.append(el('p', 'Caution: ' + notes.join('; '), 'pb-notes'));
  box.append(top, more); box.open = opened.has(key);
  box.addEventListener('toggle', () => { if (box.isConnected) opened[box.open ? 'add' : 'delete'](key); });
  return box;
}

const HEAD = ['Player / prop', 'Odds', 'Implied', 'Blended', 'Last 10', 'Role'];
export function header() { const h = el('div', undefined, 'pb-row pb-head'); h.setAttribute('aria-hidden', 'true'); HEAD.forEach(t => h.append(el('span', t))); return h; }

function choose(select, first, entries) {
  const was = select.value; select.replaceChildren(new Option(first, ''), ...entries.map(([v, t]) => new Option(t, v)));
  select.value = entries.some(([v]) => v === was) ? was : '';
}

export function mount(root, getBoards, clockNow = Date.now, getResearch = async () => ({})) {
  const $ = k => root.querySelector('[data-pb="' + k + '"]');
  let list = [], boards = [], limit = PAGE_SIZE;
  const form = () => ({sport:$('sport').value, game:$('game').value, market:$('market').value, book:$('book').value, tier:$('tier').value, show:$('show').value, player:$('player').value});

  function options() {       // menus only offer what today's board has for the chosen sport
    const pool = chart(list, form()), slate = new Map(), markets = new Map();
    [...pool].sort((a, b) => start(a) - start(b)).forEach(r => { slate.set(r.sport + '|' + r.game_id, (r.matchup || r.team) + ' · ' + clock(r.start_utc)); markets.set(r.market, r.market_label); });
    choose($('game'), 'All games', [...slate]); choose($('market'), 'All markets', [...markets].sort((a, b) => a[1].localeCompare(b[1])));
    choose($('book'), 'All sportsbooks', [...new Set(pool.map(r => r.book).filter(Boolean))].sort().map(b => [b, book(b)]));
    choose($('tier'), 'All classes', TIERS.filter(t => pool.some(r => r.tier === t)).map(t => [t, t]));
  }

  function draw() {
    const now = clockNow(), f = form(), pool = chart(list, f), found = filter(pool, f).sort(ORDER[$('sort').value]);
    const top = topFive(best(list, f.sport), now), box = $('top');
    box.replaceChildren(...(top.length ? [header()] : []), ...top.map((r, i) => propRow(r, now, i + 1)));
    if (!top.length) box.append(el('p', list.length ? 'No positive-EV props left to start.' : 'No upcoming props right now. The board fills in when the next card runs.', 'pb-empty'));
    const body = $('rows'); body.replaceChildren(header(), ...found.slice(0, limit).map(r => propRow(r, now)));
    if (!found.length) body.append(el('p', f.player.trim() ? 'No props for that name today.' : f.show === 'mine' ? 'No researched props on today\'s board yet. They show up after you paste a prop list or post WEBSITE COPY.' : 'No props match these filters.', 'pb-empty'));
    const n = Math.min(limit, found.length), count = Object.fromEntries(TIERS.map(t => [t, found.filter(r => r.tier === t).length]));
    $('count').textContent = 'Showing ' + n + ' of ' + found.length + ' props' + (found.length < pool.length ? ' (of ' + pool.length + ')' : '')
      + TIERS.filter(t => count[t]).map(t => ' · ' + count[t] + ' ' + t).join('');
    $('more').hidden = n >= found.length; $('more').textContent = 'Show ' + (found.length - n) + ' more';
  }

  async function refresh() {
    const [got, mine] = await Promise.all([getBoards(), getResearch()]); if (!got.some(Boolean)) return false;
    boards = got.filter(Boolean); list = attach(rows(boards, clockNow()), mine); options(); draw();
    $('updated').textContent = boards.map(b => { const n = list.filter(r => r.sport === b.sport).length;
      return b.sport + ': ' + (n ? n + ' props checked, prices from ' + clock(b.generated_utc) : 'no upcoming props'); }).join(' · ');
    return true;
  }

  for (const k of ['game', 'market', 'book', 'tier', 'sort']) $(k).addEventListener('change', () => { limit = PAGE_SIZE; draw(); });
  $('sport').addEventListener('change', () => { limit = PAGE_SIZE; options(); draw(); });
  $('show').addEventListener('change', () => { limit = PAGE_SIZE; options(); draw(); });
  $('player').addEventListener('input', () => { limit = PAGE_SIZE; options(); draw(); });
  $('more').addEventListener('click', () => { const at = limit; limit += PAGE_SIZE; draw(); const next = $('rows').children[at + 1]; next?.querySelector('summary')?.focus({preventScroll:true}); });
  $('reset').addEventListener('click', () => { for (const k of ['sport', 'game', 'market', 'book', 'tier', 'player']) $(k).value = ''; $('sort').value = 'prob'; $('show').value = 'best'; limit = PAGE_SIZE; options(); draw(); });
  return {refresh};
}

export function showTargeted(root, list, now) {
  const $ = k => root.querySelector('[data-pbt="' + k + '"]'), all = root.dataset.all === '1', n = all ? list.length : Math.min(TARGETED_FIRST, list.length);
  root.hidden = !list.length; if (!list.length) return;
  $('rows').replaceChildren(header(), ...list.slice(0, n).map(r => propRow(r, now)));
  $('count').textContent = list.length + ' props · ' + TIERS.map(t => [t, list.filter(r => r.tier === t).length]).filter(x => x[1]).map(x => x[1] + ' ' + x[0]).join(' · ');
  $('more').hidden = n >= list.length; $('more').textContent = 'Show all ' + list.length;
  $('more').onclick = () => { root.dataset.all = '1'; showTargeted(root, list, now); };
}
async function research() {         // each file is optional: without it a prop just says "No research yet"
  const [writeups, lists] = await Promise.all([Promise.all(SPORTS.map(([k]) => json('./data/sel/' + k + '/writeups/latest.json'))), Promise.all(SPORTS.map(([k]) => json('./data/sel/research-props/' + k + '.json')))]);
  return {writeups:writeups.filter(Boolean), lists:lists.filter(Boolean)};
}
async function refreshTargeted(root) {
  const day = new Intl.DateTimeFormat('en-CA', {timeZone:'America/New_York', year:'numeric', month:'2-digit', day:'2-digit'}).format(new Date());
  const [feed, board] = await Promise.all([json('./data/sel/targeted-props/nhl/latest.json'), json('./data/sel/prop-board/nhl.json')]);
  if (feed) showTargeted(root, targeted(feed, board, day), Date.now());      // a failed refresh keeps what is shown
}

async function json(path) { try { const r = await fetch(path + '?v=' + Date.now(), {cache:'no-store'}); return r.ok ? await r.json() : null; } catch { return null; } }

if (typeof document !== 'undefined' && document.querySelector('[data-prop-board]')) {
  const root = document.querySelector('[data-prop-board]'), old = document.getElementById('pf-archive');
  const get = () => Promise.all(SPORTS.map(async ([k]) => { const b = await json('./data/sel/prop-board/' + k + '.json'); return Array.isArray(b?.props) ? b : null; }));
  const q = new URLSearchParams(location.search), sport = root.querySelector('[data-pb="sport"]');
  SPORTS.forEach(([, label]) => sport.append(new Option(label, label)));
  if (SPORTS.some(([, l]) => l === q.get('sport'))) sport.value = q.get('sport');
  if (q.get('player')) root.querySelector('[data-pb="player"]').value = q.get('player');
  const view = mount(root, get, Date.now, research);
  await loadPhotos();
  if (await view.refresh()) { root.hidden = false; if (old) old.open = false; }
  else if (old) old.open = true;               // no board file: fall back to the earlier Prop Finder
  const mine = root.querySelector('[data-targeted]'); if (mine) refreshTargeted(mine);
  setInterval(() => { if (document.visibilityState !== 'hidden') { view.refresh(); if (mine) refreshTargeted(mine); } }, 300000);
}
