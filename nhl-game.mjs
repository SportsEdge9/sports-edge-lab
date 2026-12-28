/* NHL Pregame Center: today's games, and one clear page per game. Every number is copied from the published feeds, never recalculated.
   Reads data/sel/nhl/<date>.json (game, odds, goalies, engine plays), prop-board/nhl.json (props) and writeups/ (the owner's research).
   A game with no feed file (before Dec 10, 2026, or a hand-made import) falls back to the older view in nhl-pregame.html. */
import {breakEven} from './need.mjs?v=20261228c';
import {attach, covers} from './prop-notes.mjs?v=20261228b';
import {ORDER, propRow, header} from './prop-board.mjs?v=20261228e';
import {NICK, NO_RESEARCH, banner, callPanel, doors, duel, fold, gameHero, groups, jump, listHero, match, nav, panel, research as story, vchip} from './pregame-ui.mjs?v=20261228c';

const num = v => typeof v === 'number' && Number.isFinite(v);
const pct = v => num(v) ? (v * 100).toFixed(1) + '%' : '—';
const odds = v => num(v) ? (v > 0 ? '+' : '') + v : '—';
const pays = o => o > 0 ? o / 100 : 100 / -o;
const BOOK = {draftkings:'DraftKings', fanduel:'FanDuel'};
const day = t => new Intl.DateTimeFormat('en-CA', {timeZone:'America/New_York', year:'numeric', month:'2-digit', day:'2-digit'}).format(new Date(t));
const clock = t => new Date(t).toLocaleString('en-US', {timeZone:'America/New_York', weekday:'short', month:'short', day:'numeric', hour:'numeric', minute:'2-digit'}) + ' ET';

/* best current price for a side: {odds, book, line, open} */
export function best(rows) {
  const r = (rows || []).filter(x => num(x.odds)).sort((a, b) => pays(b.odds) - pays(a.odds))[0];
  return r ? {odds:r.odds, book:BOOK[r.book] || r.book, line:r.line, open:r.open_odds, openLine:r.open_line} : null;
}

/* the two-row tables: moneyline and puck line. Implied = what the price needs, blended = the card's final % */
export function table(g, kind) {
  return ['away', 'home'].map(s => {
    const p = best(g.market?.[s + (kind === 'ml' ? '_ml' : '_pl')]), line = kind === 'ml' ? null : g.puckline?.[s]?.line ?? p?.line;
    const blended = kind === 'ml' ? g.ml_win_prob?.[s] : num(p?.line) && num(line) && p.line !== line ? null : g.puckline?.[s]?.cover_prob;
    return {team:g[s], line, price:p, implied:p ? breakEven(p.odds) : null, blended:num(blended) ? blended : null};
  });
}

/* what the engine says, once, in plain words */
export function call(g, plays) {
  const mine = (plays || []).filter(p => p.game_id === g.game_id && (p.tier === 'WAGER' || p.tier === 'LEAN')).sort((a, b) => (b.tier === 'WAGER') - (a.tier === 'WAGER') || b.ev - a.ev);
  const side = g.engine_pick, k = side === g.away ? 'away' : 'home', other = k === 'away' ? g.home : g.away, p = g.ml_win_prob?.[k];
  const view = !side ? '' : num(p) && p < .5 ? 'The engine leans ' + side + ', but the sportsbooks make ' + other + ' the favorite.' : 'The engine leans ' + side + (g.rating ? ' (' + g.rating.toLowerCase().replace('favourite', 'favorite') + ')' : '') + '.';
  if (!mine.length) return {tier:'PASS', title:'No bet from the engine', view};
  const m = mine[0], what = m.market === 'ml' ? 'to win' : (m.line > 0 ? '+' : '') + m.line;
  return {tier:m.tier, title:m.tier + ': ' + (m.team || side) + ' ' + what + ' ' + odds(m.price) + ' ' + (BOOK[m.book] || m.book || ''), view, more:mine.length - 1};
}

export function goalie(g, s) {
  const p = g.probable_goalies || {}, basis = p[s + '_basis'];
  return {team:g[s], name:p[s] || 'Not known', status:basis === 'books' ? 'Sportsbooks expect him' : basis === 'guess' ? 'Our guess: check him' : 'Not confirmed'};
}

/* research text -> [{label, text}], without the engine lines the page already shows */
export function parts(text) {
  const out = [];
  for (const raw of String(text || '').split('\n')) {
    const s = raw.trim(); if (!s) continue;
    const m = s.match(/^([A-Z][A-Z0-9 &'’/()-]{2,44}):\s*(.*)$/);
    if (m) out.push({label:m[1], text:m[2]}); else if (out.length) out.at(-1).text += (out.at(-1).text ? '\n' : '') + s; else out.push({label:'', text:s});
  }
  return out.filter(p => !/^(ENGINE|THE MATRIX)$/.test(p.label) && p.text);
}

/* the newest write-up that covers this game. Its file date can be a day off (saved after midnight), so go by the matchup and start time */
export function research(writeups, g) {
  const w = writeups.filter(x => x && covers(x, {matchup:g.matchup, start_utc:g.puck_drop_utc})).sort((a, b) => Date.parse(b.saved_utc) - Date.parse(a.saved_utc))[0];
  const n = w?.games.find(x => x.matchup === g.matchup); if (!n) return null;
  const all = parts(n.text), v = all.find(p => /^(FINAL )?VERDICT$|^THE FINAL VERDICT$/.test(p.label));
  return {verdict:n.verdict || null, why:v ? v.text.replace(/^(SUPPORT|CAUTION|AGAINST)\b[\s.:—–-]*/, '') : '', parts:all.filter(p => p !== v)};
}

export function gameProps(board, feed, g, writeups, lists) {
  const now = (board?.props || []).filter(p => String(p.game_id) === String(g.game_id)).map(p => ({...p, sport:'NHL'}));
  const old = now.length ? now : (feed.props || []).filter(p => String(p.game_id) === String(g.game_id) && p.market !== 'goals').map(p => ({...p, sport:'NHL', matchup:g.matchup, start_utc:g.puck_drop_utc,
    market_label:{sog:'Shots on Goal', points:'Points', assists:'Assists', saves:'Saves'}[p.market] || p.market, final_prob:p.model_prob, implied_prob:breakEven(p.price), opponent:p.team === g.home ? g.away : g.home}));
  return attach(old, {writeups, lists}).filter(p => p.ev > 0 || p.research).sort(ORDER.prob);
}

/* ---------------------------------------------------------------- page */
const el = (tag, text, cls) => { const e = document.createElement(tag); if (text !== undefined && text !== null) e.textContent = text; if (cls) e.className = cls; return e; };
const link = (text, href, cls) => { const a = el('a', text, cls); a.href = href; return a; };
const json = async path => { try { const r = await fetch(path + '?v=' + Date.now(), {cache:'no-store'}); return r.ok ? await r.json() : null; } catch { return null; } };
const logo = t => { const i = el('img'); i.src = 'https://assets.nhle.com/logos/nhl/svg/' + encodeURIComponent(t) + '_light.svg'; i.alt = ''; i.loading = 'lazy'; i.addEventListener('error', () => i.remove(), {once:true}); return i; };
const url = g => 'nhl-pregame.html?game=' + encodeURIComponent(g.game_id) + '&date=' + day(g.puck_drop_utc);

const BOOKART = {DraftKings:'draftkings', FanDuel:'fanduel'}, sign = v => odds(v).replace('-', '−'), lined = v => (v > 0 ? '+' : '−') + Math.abs(v);
const bookLogo = name => { if (!BOOKART[name]) return el('i', name || ''); const i = el('img', undefined, 'pg-book pg-' + BOOKART[name]); i.src = './assets/book-' + BOOKART[name] + '.webp'; i.alt = name; return i; };
/* where each side opened at the book with the best price now */
export function moves(g) { return ['away', 'home'].flatMap(s => { const p = best(g.market?.[s + '_ml']); return p && num(p.open) ? [{team:g[s], book:p.book, open:p.open, now:p.odds}] : []; }); }
/* one board: to win, puck line, line movement */
function oddsBoard(g) {
  const box = el('div', undefined, 'pg-board'), head = (...l) => { const r = el('tr', undefined, 'pg-heads'); l.forEach(x => { const c = el('th', x); c.scope = 'col'; r.append(c); }); return r; };
  const title = t => { const r = el('tr', undefined, 'pg-group'), c = el('th'); c.colSpan = 4; c.scope = 'colgroup'; c.append(el('span', t)); r.append(c); return r; }, row = (...c) => { const r = el('tr'); c.forEach((x, i) => { const d = el(i ? 'td' : 'th'); if (!i) d.scope = 'row'; d.append(x); r.append(d); }); return r; };
  const t = el('table'), top = el('thead'); top.append(head('Team', 'Best odds', 'Implied', 'Blended')); t.append(top);
  for (const [kind, name] of [['ml', 'To win'], ['pl', 'Puck line']]) {
    const b = el('tbody'); b.append(title(name));
    for (const r of table(g, kind)) { const o = el('span'); o.append(el('b', r.price ? sign(r.price.odds) : '—')); if (r.price) o.append(bookLogo(r.price.book)); b.append(row(r.team + (num(r.line) ? ' ' + lined(r.line) : ''), o, pct(r.implied), el('span', pct(r.blended), num(r.blended) && num(r.implied) ? r.blended > r.implied ? 'pg-over' : 'pg-under' : ''))); }
    t.append(b);
  }
  box.append(t); const m = moves(g);
  if (m.length) { const t2 = el('table', undefined, 'pg-moves'), b = el('tbody'); b.append(title('Line movement'), head('Team', 'Book', 'Open', 'Now'), ...m.map(x => row(x.team, bookLogo(x.book), sign(x.open), sign(x.now)))); t2.append(b); box.append(t2); }
  return box;
}

const when = t => new Date(t).toLocaleTimeString('en-US', {timeZone:'America/New_York', hour:'numeric', minute:'2-digit'}) + ' ET';
function gamePage(root, feed, g, board, writeups, lists, art) {
  const c = call(g, feed.plays), r = research(writeups, g), list = gameProps(board, feed, g, writeups, lists), h = g.ml_win_prob?.home, side = s => ({logo:logo(g[s]), name:NICK.nhl[g[s]] || g[s], sub:g[s]});
  const hero = gameHero('nhl', 'NHL Pregame', side('away'), side('home'), [clock(g.puck_drop_utc)], h, [g.away, g.home]), k = g.engine_pick === g.away ? 'away' : 'home', pl = num(g.puckline?.away?.cover_prob) && num(g.puckline?.home?.cover_prob) ? g.puckline.away.cover_prob > g.puckline.home.cover_prob ? 'away' : 'home' : null;
  const box = callPanel(c.tier, c.title, [g.engine_pick && ['To win', g.engine_pick, pct(g.ml_win_prob?.[k]) + ' blended, engine alone ' + pct(g.engine_win_prob?.[k])], pl && ['Likelier puck line', g[pl] + ' ' + (g.puckline[pl].line > 0 ? '+' : '') + g.puckline[pl].line, pct(g.puckline[pl].cover_prob) + ' blended'],
    r?.verdict && ['Your research', r.verdict, '', 'pg-full pg-v-' + r.verdict.toLowerCase()]], [c.view + (c.more ? ' It has ' + c.more + ' more play' + (c.more > 1 ? 's' : '') + ' in this game.' : '')].filter(Boolean));
  const odd = banner('odds-chance', 'Odds and chance to win', 'odds', 'pg-open', oddsBoard(g), fold('What these numbers mean', [el('p', "Implied is the win % the odds need. Blended is SEL's win %, green when it's higher. To win, blended is the sportsbooks' own fair number, because the engine didn't beat it in testing."),
    num(g.projected_total) && el('p', 'Projected total: ' + g.projected_total + ' goals' + (best(g.market?.total_over)?.line ? ' (line ' + best(g.market.total_over).line + ')' : '') + '. For information only.')].filter(Boolean)));
  const res = banner('bowmans-best', "Bowman's Best", 'research', '', ...(r ? story(r.verdict, r.why ? r.why.split('\n') : [], r.parts.map(p => [p.label, p.text.split('\n')])) : [NO_RESEARCH()])); res.setAttribute('aria-label', "Bowman's Best: your research");
  const pb = el('div', undefined, 'pb'), all = el('button', 'Show all ' + list.length, 'gx-btn'), draw = n => pb.replaceChildren(header(), ...list.slice(0, n).map(x => propRow(x, Date.now())));
  if (list.length) { draw(5); all.type = 'button'; all.hidden = list.length <= 5; all.addEventListener('click', () => { draw(list.length); all.hidden = true; }); }
  const pr = panel(art('ice'), 'props', ...(list.length ? [el('p', 'Props with a positive EV or your research, highest blended % first. Tap one for the explanation.', 'gx-note'), pb, all] : [el('p', 'No positive-EV props in this game.', 'gx-note')]), link('Search every prop ›', 'prop-finder.html?sport=NHL', 'gx-more')); pr.setAttribute('aria-label', 'Ice Prop Lab: props in this game');
  root.classList.add('pg');
  root.replaceChildren(nav(link('‹ NHL games', 'nhl-pregame.html'), link('Game Lab', 'game-lab.html'), link('Home', 'homepage-v14.html')), hero, jump([['call', 'CALL'], ['goalies', 'GOALIES'], ['odds', 'ODDS'], ['research', 'RESEARCH'], ['props', 'PROPS']]), box,
    banner('goalie-matchup', 'Goalie matchup', 'goalies', '', duel(['away', 'home'].map(s => ({...goalie(g, s), logo:logo(g[s])})))), odd, res, pr, doors([['game-lab.html', './assets/game-lab-logo.webp', 'Game Lab'], ['live-game-center.html?sport=NHL', './assets/live-game-center-button.webp', 'Live Game Center']]),
    el('p', 'Card run ' + clock(feed.generated_utc) + '. Prices are from that run, not live.', 'gx-foot'));
  document.title = g.matchup + ' | NHL Pregame | Sports Edge Lab';
}

function listPage(root, feed, today, started = [], past = false, papers = []) {
  const items = feed.games.map(g => {
    const c = call(g, feed.plays), begun = !past && Date.parse(g.puck_drop_utc) <= Date.now(), play = c.tier === 'WAGER' || c.tier === 'LEAN';
    return {at:g.puck_drop_utc, begun, play, node:match({href:url(g), away:g.away, home:g.home, logos:[logo(g.away), logo(g.home)], names:[NICK.nhl[g.away], NICK.nhl[g.home]], when:when(g.puck_drop_utc), line:moneyline(g), p:g.ml_win_prob?.home, tier:begun ? '' : c.tier,
      chips:[play ? [c.title, 'pg-c-play'] : ['Engine: ' + (g.engine_pick || '—') + ', no bet'], vchip(research(papers, g)?.verdict)]})};
  });
  // the latest card leaves out games that began before it ran; their report is still here
  for (const r of started) items.push({at:r.kickoff, begun:true, node:match({href:'nhl-pregame.html?game=' + encodeURIComponent(r.game_id), away:r.away, home:r.home, logos:[logo(r.away), logo(r.home)], names:[NICK.nhl[r.away], NICK.nhl[r.home]], when:when(r.kickoff), chips:[['Began before the latest card ran']]})});
  const old = el('label', 'Earlier games ', 'gx-date'), pick = el('input'); pick.type = 'date'; pick.max = today; pick.min = '2026-12-10'; pick.value = feed.date;
  pick.addEventListener('change', () => { if (pick.value) location.href = 'nhl-pregame.html?date=' + pick.value; }); old.append(pick);
  root.classList.add('pg');
  root.replaceChildren(nav(link('‹ Home', 'homepage-v14.html'), link('Game Lab', 'game-lab.html'), link('Full schedule', 'nhl-schedule.html')), ...listHero('nhl', 'NHL Pregame Center', feed.date === today ? "Today's games. Tap one to open it." : past ? 'Games from ' + feed.date + '.' : 'Latest card: ' + feed.date + ". Today's card isn't out yet."), ...groups(items), old);
}
/* the favorite's best price */
function moneyline(g) { const a = best(g.market?.away_ml), h = best(g.market?.home_ml); if (!a || !h) return ''; return breakEven(h.odds) >= breakEven(a.odds) ? g.home + ' ' + odds(h.odds) : g.away + ' ' + odds(a.odds); }

export async function boot(root, art) {
  const q = new URLSearchParams(location.search), id = q.get('game'), today = day(Date.now()), latest = await json('./data/sel/nhl/latest.json');
  const date = /^\d{4}-\d{2}-\d{2}$/.test(q.get('date') || '') ? q.get('date') : null;
  const feeds = [latest]; if (date && date !== latest?.date) feeds.unshift(await json('./data/sel/nhl/' + date + '.json'));
  if (!id) { const f = date ? feeds.find(x => x?.date === date) : latest; if (!f?.games) return false;
    const have = new Set(f.games.map(g => String(g.game_id))), all = (await json('./nhl-public-reports.json'))?.reports || [];
    listPage(root, f, today, all.filter(r => r.game_date === f.date && r.kickoff && !have.has(String(r.game_id))).sort((a, b) => Date.parse(a.kickoff) - Date.parse(b.kickoff)), !!date, (await Promise.all([f.date, day(Date.parse(f.date + 'T17:00:00Z') + 864e5)].map(x => json('./data/sel/nhl/writeups/' + x + '.json')))).filter(Boolean).map(w => ({...w, sport:w.sport || 'NHL'}))); return true; }
  let feed = feeds.find(f => f?.games?.some(g => String(g.game_id) === id));
  if (!feed) {                                   // a link without a date: the old schedule file knows when it was played
    const t = globalThis.SEL_NHL_PUBLIC && (await json('./nhl-public-reports.json'))?.reports?.find(r => String(r.game_id) === id)?.game_date;
    const f = t && await json('./data/sel/nhl/' + t + '.json'); if (f?.games?.some(g => String(g.game_id) === id)) feed = f;
  }
  const g = feed?.games.find(x => String(x.game_id) === id); if (!g) return false;
  const d = day(g.puck_drop_utc), next = day(Date.parse(g.puck_drop_utc) + 864e5);
  const [board, mine, ...writeups] = await Promise.all([json('./data/sel/prop-board/nhl.json'), json('./data/sel/research-props/nhl.json'), ...[...new Set([d, feed.date, next])].map(x => json('./data/sel/nhl/writeups/' + x + '.json'))]);
  gamePage(root, feed, g, board, writeups.map(w => w && {...w, sport:w.sport || 'NHL'}).filter(Boolean), [mine].filter(Boolean), art);
  const view = q.get('view'); if (view) document.getElementById(view === 'bowman' ? 'research' : 'props')?.scrollIntoView();
  return true;
}
