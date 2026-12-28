/* NFL Pregame Center: this week's games, and one clear page per game. Every number is copied from the published feeds, never recalculated.
   Reads data/sel/nfl/ (game, odds, engine plays, SNIPER baselines), prop-board/nfl.json (props) and writeups/ (the owner's research).
   Engine selections and the research policy come from sel-engine-feed.js (nflSelections, nflResearchNote), the same ones every other NFL page uses. */
import {breakEven} from './need.mjs?v=20261228c';
import {attach} from './prop-notes.mjs?v=20261228b';
import {ORDER, propRow, header, loadPhotos} from './prop-board.mjs?v=20261228e';
import {NICK, NO_RESEARCH, banner, board as oddsBoard, callPanel, doors, duel, fold, gameHero, groups, jump, listHero, match, nav, price, research as story, vchip, versus} from './pregame-ui.mjs?v=20261228e';

const SEL = () => globalThis.SEL_ENGINE, DAY = 864e5;
const num = v => typeof v === 'number' && Number.isFinite(v);
const pct = v => num(v) ? (v * 100).toFixed(1) + '%' : '—';
const odds = v => num(v) ? (v > 0 ? '+' : '') + v : '—';
const spread = v => num(v) ? v === 0 ? 'PK' : (v > 0 ? '+' : '') + v : '—';
const pays = o => o > 0 ? o / 100 : 100 / -o;
const BOOK = {draftkings:'DraftKings', fanduel:'FanDuel'};
const day = t => new Intl.DateTimeFormat('en-CA', {timeZone:'America/New_York', year:'numeric', month:'2-digit', day:'2-digit'}).format(new Date(t));
const clock = t => new Date(t).toLocaleString('en-US', {timeZone:'America/New_York', weekday:'short', month:'short', day:'numeric', hour:'numeric', minute:'2-digit'}) + ' ET';
const ALIAS = {WSH:'WAS', LAR:'LA', JAC:'JAX'}, code = t => ALIAS[t] || t;

/* the game asked for: the card's own id, or AWAY-HOME from another page */
export const find = (feed, id) => { const [a, h] = String(id).toUpperCase().split('-');
  return (feed?.games || []).find(g => g.game_id === id || (h && g.away === code(a) && g.home === code(h))) || null; };

/* DK and FD odds for a game: this card's, else the ones SNIPER saved in the same run. Older odds are never shown: beside today's blended %
   they would look like value that isn't there */
export function market(feed, g) {
  if (g.market) return {lines:g.market, at:feed.generated_utc, saved:null};
  for (const d of ['tuesday', 'monday']) {
    const b = feed.sniper_baselines?.[d], m = b?.market_lines?.find(x => x.game_id === g.game_id);
    if (m?.lines && Math.abs(Date.parse(b.run_at) - Date.parse(feed.generated_utc)) < 2 * 36e5) return {lines:m.lines, at:b.run_at, saved:d};
  }
  return null;
}

/* best number for a side: the most points first, then the best price */
export function best(rows) {
  const r = (rows || []).filter(x => num(x.odds)).sort((a, b) => (num(b.line) ? b.line : 0) - (num(a.line) ? a.line : 0) || pays(b.odds) - pays(a.odds))[0];
  return r ? {odds:r.odds, book:BOOK[r.book] || r.book, line:r.line} : null;
}

/* two rows each. To win: blended = the card's final %. Spread: how many points the engine likes that side by, at that line */
export function table(g, lines, kind) {
  return ['away', 'home'].map(s => {
    const p = best(lines?.[s + (kind === 'ml' ? '_ml' : '_sp')]), h = g.final_home_win_prob;
    const posted = num(g.market_home_spread) ? s === 'home' ? g.market_home_spread : -g.market_home_spread : null, line = kind === 'ml' ? null : p?.line ?? posted;
    const margin = num(g.engine_home_spread) ? s === 'home' ? -g.engine_home_spread : g.engine_home_spread : null;
    return {team:g[s], line, price:p, implied:p ? breakEven(p.odds) : null, blended:kind === 'ml' && num(h) ? s === 'home' ? h : 1 - h : null,
      edge:kind !== 'ml' && num(margin) && num(line) ? Math.round((margin + line) * 10) / 10 : null};
  });
}

/* the engine's calls for every game, PASS included. nflSelections wants the final % where the feed keeps the engine's own */
export function call(g, feed) {
  const p = SEL().nflSelections({...g, home_win_prob:g.final_home_win_prob ?? g.home_win_prob}, feed), own = num(g.home_win_prob) ? g.engine_pick === g.home ? g.home_win_prob : 1 - g.home_win_prob : null;
  const m = (feed.plays || []).filter(x => x.game_id === g.game_id && ['WAGER', 'LEAN'].includes(x.tier) && ['ml', 'spread'].includes(x.market)).sort((a, b) => (b.tier === 'WAGER') - (a.tier === 'WAGER') || (b.ev || 0) - (a.ev || 0))[0];
  return {...p, own, tier:p.classification, title:m ? m.tier + ': ' + m.team + ' ' + (m.market === 'ml' ? 'to win' : spread(m.line)) + ' ' + odds(m.price) + ' ' + (BOOK[m.book] || m.book || '')
    : p.classification === 'PASS' ? 'No bet from the engine' : 'Engine call unavailable'};
}

export function sniper(feed, g) {
  return ['monday', 'tuesday'].flatMap(d => { const b = feed.sniper_baselines?.[d];
    return (b?.games || []).filter(p => p.game_id === g.game_id && p.tier === 'EARLY').map(p => ({day:d, at:b.run_at, text:p.team + ' ' + spread(p.line) + ' ' + odds(p.price) + ' ' + (BOOK[p.book] || p.book || ''), gap:p.model_lean_pts, qb:p.qb})); });
}

/* the home spread each time SNIPER saved it, then now: [[Monday, -7.5], [Now, -7.5]] */
export function lines(feed, g) {
  const out = ['monday', 'tuesday'].flatMap(d => { const v = feed.sniper_baselines?.[d]?.fair?.find(x => x.game_id === g.game_id)?.spread_line; return num(v) ? [[d[0].toUpperCase() + d.slice(1), v]] : []; });
  return out.length && num(g.market_home_spread) ? [...out, ['Now', g.market_home_spread]] : [];
}
export const moves = (feed, g) => { const l = lines(feed, g); return l.length ? l.map(([k, v]) => (k === 'Now' ? 'now' : k) + ' ' + g.home + ' ' + spread(v)).join(', ') + '.' : ''; };

export function qb(g, s) {
  const [a, h] = String(g.qb || '').split(' @ '), name = (s === 'away' ? a : h) || '';
  const flags = (g.qb_flags || []).filter(f => (name && f.includes(name)) || f.includes('(' + g[s] + ')') || f.startsWith(g[s] + ' '));
  return {team:g[s], name:name && name !== 'nan' ? name : 'Not known', status:flags.map(f => f.replace(name + ' ', '').replace('(' + g[s] + ') ', '').replace(/^[A-Z]{2,3} QB /, 'QB ')).join('; ') || 'Projected. Confirm before kickoff.', flag:flags.length > 0};
}

/* research text -> [{label, text:[paragraphs]}]. Joins lines ChatGPT wrapped by hand, and drops the engine numbers the page already shows */
const SKIP = /^(?:SEL )?ENGINE$|^OFFICIAL PROP VERDICTS$/, HEAD = /^([A-Z][A-Z0-9 &'’/()—–-]{2,60}):\s*(.*)$/;
export function parts(text) {
  const out = []; let gap = true;
  for (const raw of String(text || '').split('\n')) {
    const s = raw.trim(); if (!s || /^[-=_*]{3,}$/.test(s)) { gap = true; continue; }
    if (!out.length && /^\w+day,.*\bET$/.test(s)) continue;                     // the kickoff line
    const m = s.match(HEAD);
    if (m) { out.push({label:m[1].replace(/\s*[—–-]\s*PREVIOUSLY REPORTED$/, ''), text:m[2] ? [m[2]] : []}); gap = !m[2]; continue; }
    if (!out.length) out.push({label:'', text:[]});
    const t = out.at(-1).text, last = t.at(-1);
    if (!gap && last && (/^[a-z]/.test(s) || (last.length >= 34 && !/[.!?:]$/.test(last) && !last.includes(' — ')))) t[t.length - 1] = last + ' ' + s; else t.push(s);
    gap = false;
  }
  return out.filter(p => p.text.length && !SKIP.test(p.label));
}

/* the newest write-up with real research on this game, saved in the week before kickoff. A two-meetings-a-year matchup never shows the old one */
export function research(writeups, g) {
  const at = Date.parse(g.kickoff_utc), mine = writeups.filter(w => w && Date.parse(w.saved_utc) > at - 8 * DAY && Date.parse(w.saved_utc) < at + DAY)
    .sort((a, b) => Date.parse(b.saved_utc) - Date.parse(a.saved_utc));
  for (const w of mine) {
    const raw = w.games?.find(x => x.matchup === g.matchup), n = raw && SEL().nflResearchNote(raw); if (!n) continue;
    const all = parts(n.text), v = all.filter(p => /^(?:GAME RESEARCH |PRELIMINARY |RESEARCH |FINAL )?VERDICT$/.test(p.label)), rest = all.filter(p => !v.includes(p));
    if (!n.verdict && !rest.some(p => p.text.some(t => !/^No independent research completed/i.test(t)))) continue;
    const why = v.flatMap(p => p.text).join(' ').replace(/^(SUPPORT|CAUTION|AGAINST)\b[\s.:—–-]*/, '');
    return {verdict:n.verdict, why:n.verdict ? why : '', parts:rest, saved:w.saved_utc};
  }
  return null;
}

export function gameProps(board, feed, g, writeups) {
  const now = (board?.props || []).filter(p => p.game_id === g.game_id).map(p => ({...p, sport:'NFL'}));
  const LABEL = {pass_yds:'Pass Yds', pass_att:'Pass Att', pass_comp:'Completions', pass_td:'Pass TD', rush_yds:'Rush Yds', rush_att:'Rush Att', rec_yds:'Rec Yds', receptions:'Receptions'};
  const old = now.length ? now : (feed.props || []).filter(p => p.game_id === g.game_id && LABEL[p.market]).map(p => ({...p, sport:'NFL', matchup:g.matchup, start_utc:g.kickoff_utc,
    market_label:LABEL[p.market], final_prob:p.model_prob, implied_prob:breakEven(p.price), opponent:p.team === g.home ? g.away : g.home}));
  return attach(old, {writeups, lists:[]}).filter(p => p.ev > 0 || p.research).sort(ORDER.prob);
}

/* ---------------------------------------------------------------- page */
const el = (tag, text, cls) => { const e = document.createElement(tag); if (text !== undefined && text !== null) e.textContent = text; if (cls) e.className = cls; return e; };
const link = (text, href, cls) => { const a = el('a', text, cls); a.href = href; return a; };
const json = async path => { try { const r = await fetch(path + '?v=' + Date.now(), {cache:'no-store'}); return r.ok ? await r.json() : null; } catch { return null; } };
const logo = t => { const i = el('img'); i.src = SEL().logoUrl('nfl', t); i.alt = ''; i.loading = 'lazy'; i.addEventListener('error', () => i.remove(), {once:true}); return i; };
const url = g => 'nfl-game.html?game=' + encodeURIComponent(g.game_id) + '&date=' + day(g.kickoff_utc);
const center = g => 'nfl-schedule.html?sport=NFL&selgame=' + encodeURIComponent(g.away + '-' + g.home) + '#games';
const card = (title, ...kids) => { const s = el('section', undefined, 'gx-card'); if (title) s.append(el('h2', title)); s.append(...kids.filter(Boolean)); return s; };
const say = s => s ? s[0].toUpperCase() + s.slice(1) : s;
const when = t => new Date(t).toLocaleString('en-US', {timeZone:'America/New_York', weekday:'short', hour:'numeric', minute:'2-digit'}).replace(',', '');

function linesTable(rows, kind, mark) {
  const t = el('table', undefined, 'gx-table'), h = el('tr'), ml = kind === 'ml'; ['', 'Best odds', 'Implied', ml ? 'Blended' : 'Engine'].forEach(x => { const c = el('th', x); c.scope = 'col'; h.append(c); });
  const body = el('tbody');
  for (const r of rows) {
    const tr = el('tr'), th = el('th', r.team + (ml ? '' : ' ' + spread(r.line))), o = el('td'); th.scope = 'row'; if (mark) th.prepend(mark(r.team));
    o.append(el('b', r.price ? odds(r.price.odds) : '—'), el('i', r.price?.book || ''));
    const last = ml ? el('td', pct(r.blended), num(r.blended) && num(r.implied) ? r.blended > r.implied ? 'gx-up' : 'gx-down' : '') : el('td', num(r.edge) ? (r.edge > 0 ? '+' : '') + r.edge + ' pts' : '—');
    tr.append(th, o, el('td', pct(r.implied)), last); body.append(tr);
  }
  const head = el('thead'); head.append(h); t.append(el('caption', ml ? 'To win' : 'Spread'), head, body); return t;
}

function gamePage(root, feed, g, board, writeups) {
  const c = call(g, feed), r = research(writeups, g), list = gameProps(board, feed, g, writeups), m = market(feed, g), early = sniper(feed, g), side = s => ({logo:logo(g[s]), name:NICK.nfl[g[s]] || g[s], sub:g[s]});
  const hero = gameHero('nfl', 'NFL Pregame', side('away'), side('home'), [clock(g.kickoff_utc), g.dome ? 'Indoors' : num(g.wind_mph) ? 'Wind ' + Math.round(g.wind_mph) + ' mph at kickoff' : 'No wind forecast yet'], g.final_home_win_prob, [g.away, g.home]);

  const box = callPanel(c.tier, c.title, [
    ['To win', c.ml || '—', (c.winProb < .5 ? 'Sportsbooks favor ' + (c.ml === g.home ? g.away : g.home) + '. ' : '') + pct(c.winProb) + ' blended' + (num(c.own) ? ', engine alone ' + pct(c.own) : '')],
    ['Spread side', c.ats ? c.ats + ' ' + spread(c.line) : c.atsLabel === 'NO EDGE' ? 'No edge' : 'Unavailable', c.ats && num(c.margin) ? 'Engine has ' + c.ats + (c.margin > 0 ? ' winning by ' + c.margin : c.margin < 0 ? ' losing by ' + -c.margin : ' in a tie') + ': ' + spread(c.edge) + ' pts vs the line' : ''],
    r?.verdict && ['Your research', r.verdict, '', 'pg-full pg-v-' + r.verdict.toLowerCase()],
    ...early.map(e => ['SNIPER, ' + say(e.day), e.text, (num(e.gap) ? 'The engine was ' + e.gap.toFixed(1) + ' pts off that line.' : '') + (e.qb && g.qb && e.qb !== g.qb ? ' The projected QBs have changed since.' : ''), 'pg-full'])], []);

  const minus = t => String(t).replace('-', '−'), rows = kind => table(g, m?.lines, kind).map(x => [x.team + (kind === 'ml' ? '' : ' ' + minus(spread(x.line))), price(x.price && minus(odds(x.price.odds)), x.price?.book), pct(x.implied), kind === 'ml' ? versus(pct(x.blended), x.blended, x.implied) : points(x.edge)]);
  const points = v => { const d = el('span', undefined, 'pg-pts'); d.append(el('b', num(v) ? minus((v > 0 ? '+' : '') + v) : '—'), el('i', 'engine pts')); return d; }, l = lines(feed, g);
  const odd = banner('odds-chance', 'Odds and chance to win', 'odds', 'pg-open', oddsBoard(['Team', 'Best odds', 'Implied', 'Blended'], [['To win', rows('ml')], ['Spread', rows('spread')]],
    l.length ? ['Line movement', ['Team', ...l.map(x => x[0])], ['away', 'home'].map(s => [g[s], ...l.map(([, v]) => minus(spread(s === 'home' ? v : v ? -v : v)))])] : null), !m && el('p', 'No DraftKings and FanDuel odds were saved with this card.', 'gx-note'),
    fold('What these numbers mean', [el('p', "Implied is the win % the odds need. Blended is the sportsbooks' own fair number. Engine pts is how many points the engine likes that side by at that line. It isn't a win chance."),
      num(g.engine_total) && el('p', 'Projected total: ' + g.engine_total + ' points' + (num(g.market_total) ? ' (line ' + g.market_total + ')' : '') + '. For information only.')].filter(Boolean)));
  const res = banner('madden-effect', 'The Madden Effect: your research', 'research', '', ...(r ? story(r.verdict, r.why ? [r.why] : [], r.parts.map(p => [p.label, p.text]), 'Posted ' + clock(r.saved) + '.') : [NO_RESEARCH()]));

  const pr = banner('prop-finder-logo', 'Prop Finder: props in this game', 'props', '', ...propList(list, Date.parse(g.kickoff_utc) - Date.now() > DAY ? "No props yet. They're priced on game day." : 'No positive-EV props in this game.'), link('Search every prop ›', 'prop-finder.html?sport=NFL', 'gx-more'));
  root.classList.add('pg');
  root.replaceChildren(nav(link('‹ NFL games', 'nfl-game.html'), link('Game Lab', 'game-lab.html?sport=nfl'), link('SNIPER', 'sniper.html'), link('Home', 'homepage-v14.html')), hero,
    jump([['call', 'CALL'], ['qbs', 'QBS'], ['odds', 'ODDS'], ['research', 'RESEARCH'], ['props', 'PROPS']]), box,
    banner('qb-matchup', 'QB matchup', 'qbs', '', duel(['away', 'home'].map(s => { const x = qb(g, s); return {...x, logo:logo(g[s]), status:say(x.status)}; }))), odd, res, pr,
    doors([['game-lab.html?sport=nfl', './assets/game-lab-logo.webp', 'Game Lab'], [center(g), null, 'Injuries, weather and live stats ›']]), el('p', 'Card run ' + clock(feed.generated_utc) + '. Prices are from that run, not live.', 'gx-foot'));
  document.title = g.matchup + ' | NFL Pregame | Sports Edge Lab';
}
/* the first five props, and a button for the rest */
export function propList(list, none) {
  if (!list.length) return [el('p', none, 'gx-note')];
  const pb = el('div', undefined, 'pb'), all = el('button', 'Show all ' + list.length, 'gx-btn'), draw = n => pb.replaceChildren(header(), ...list.slice(0, n).map(x => propRow(x, Date.now())));
  draw(5); all.type = 'button'; all.hidden = list.length <= 5; all.addEventListener('click', () => { draw(list.length); all.hidden = true; });
  return [el('p', 'Props with a positive EV or your research, highest blended % first. Tap one for the explanation.', 'gx-note'), pb, all];
}

function listPage(root, feed, note, papers = []) {
  const past = feed.games.every(g => Date.parse(g.kickoff_utc) <= Date.now()), items = feed.games.map(g => {
    const c = call(g, feed), begun = !past && Date.parse(g.kickoff_utc) <= Date.now(), snipe = sniper(feed, g).length > 0, play = c.tier === 'WAGER' || c.tier === 'LEAN';
    return {at:g.kickoff_utc, begun, play, node:match({href:url(g), away:g.away, home:g.home, logos:[logo(g.away), logo(g.home)], names:[NICK.nfl[g.away], NICK.nfl[g.home]], when:when(g.kickoff_utc), line:num(g.market_home_spread) ? g.home + ' ' + spread(g.market_home_spread) : '', p:g.final_home_win_prob, tier:begun ? '' : c.tier,
      chips:[play ? [c.title, 'pg-c-play'] : ['Engine: ' + (c.ats ? c.ats + ' ' + spread(c.line) : c.ml || '—') + ', no bet'], snipe && ['SNIPER pick', 'pg-c-snipe'], vchip(research(papers, g)?.verdict)]})};
  });
  const pick = el('input'), old = el('label', 'Earlier cards ', 'gx-date'); pick.type = 'date'; pick.max = day(Date.now()); pick.min = '2026-12-10'; pick.value = feed.date;
  pick.addEventListener('change', () => { if (pick.value) location.href = 'nfl-game.html?date=' + pick.value; }); old.append(pick);
  root.classList.add('pg');
  root.replaceChildren(nav(link('‹ Home', 'homepage-v14.html'), link('Game Lab', 'game-lab.html?sport=nfl'), link('SNIPER', 'sniper.html'), link('Full schedule', 'nfl-schedule.html?sport=NFL#games')), ...listHero('nfl', 'NFL Pregame Center', 'Week ' + feed.week + '. Tap a game to open it.', note), ...groups(items), old);
}

export async function boot(root) {
  const q = new URLSearchParams(location.search), id = q.get('game'), date = /^\d{4}-\d{2}-\d{2}$/.test(q.get('date') || '') ? q.get('date') : null, P = './data/sel/nfl/';
  const back = (from, n) => Array.from({length:n}, (_, i) => day(Date.parse(from + 'T17:00:00Z') - i * DAY));
  const papers = async () => (await Promise.all(back(day(Date.now()), 8).map(d => json(P + 'writeups/' + d + '.json')))).filter(Boolean);
  const [latest, tonight] = await Promise.all([json(P + 'latest.json'), json(P + 'current-week.json')]);
  if (!id) {
    if (!date) { if (!latest?.games) return fail(root); listPage(root, SEL().addTonight(latest, tonight), '', await papers()); return; }
    const old = (await Promise.all(back(date, 7).map(d => json(P + d + '.json')))).find(f => f?.games?.length);        // football cards aren't daily: the last one on or before that day
    listPage(root, old || latest, !old ? 'No card saved for that week.' : old.date === date ? '' : 'Last card before ' + date + ': ' + old.date + '.'); return;
  }
  let feed = [latest, tonight].find(f => find(f, id) && (!date || Math.abs(Date.parse(find(f, id).kickoff_utc) - Date.parse(date + 'T17:00:00Z')) < 2 * DAY));
  if (!feed && date) feed = (await Promise.all(back(date, 8).map(d => json(P + d + '.json')))).find(f => find(f, id));
  const g = find(feed, id); if (!g) { if (!latest?.games) return fail(root); listPage(root, SEL().addTonight(latest, tonight), "That game isn't on a saved card. Here is this week.", await papers()); return; }
  const from = day(Date.parse(g.kickoff_utc) + DAY), days = back(from, 9).filter(d => d <= day(Date.now() + DAY));
  const [board, , ...writeups] = await Promise.all([json('./data/sel/prop-board/nfl.json'), loadPhotos(), ...days.map(d => json(P + 'writeups/' + d + '.json'))]);
  gamePage(root, feed, g, board, writeups.filter(Boolean).map(w => ({...w, sport:'NFL'})));
  if (['research', 'props'].includes(q.get('view'))) document.getElementById(q.get('view'))?.scrollIntoView();
}
export function fail(root, name = 'NFL') {
  const p = el('p', 'The ' + name + ' card could not be loaded. Check your connection and try again.'), b = el('button', 'Try again', 'gx-btn'); b.type = 'button'; b.addEventListener('click', () => location.reload());
  root.classList.add('pg'); root.replaceChildren(link('‹ Home', 'homepage-v14.html'), card(name + ' Pregame', p, b));
}
/* shared with ncaa-game.mjs */
export const ui = {DAY, card, clock, day, el, fail, json, link, linesTable, num, odds, pct, say, spread, when};
