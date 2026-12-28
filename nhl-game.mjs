/* NHL Pregame Center: today's games, and one clear page per game. Every number is copied from the published feeds, never recalculated.
   Reads data/sel/nhl/<date>.json (game, odds, goalies, engine plays), prop-board/nhl.json (props) and writeups/ (the owner's research).
   A game with no feed file (before Dec 10, 2026, or a hand-made import) falls back to the older view in nhl-pregame.html. */
import {breakEven} from './need.mjs?v=20261228c';
import {attach, covers} from './prop-notes.mjs?v=20261228b';
import {ORDER, propRow, header} from './prop-board.mjs?v=20261228e';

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

function card(title, ...kids) { const s = el('section', undefined, 'gx-card'); if (title) s.append(el('h2', title)); s.append(...kids.filter(Boolean)); return s; }

function linesTable(g, kind) {
  const t = el('table', undefined, 'gx-table'), h = el('tr'); ['', 'Best odds', 'Implied', 'Blended'].forEach(x => { const c = el('th', x); c.scope = 'col'; h.append(c); });
  const body = el('tbody'); for (const r of table(g, kind)) {
    const tr = el('tr'), th = el('th', r.team + (num(r.line) ? ' ' + (r.line > 0 ? '+' : '') + r.line : '')); th.scope = 'row';
    const o = el('td'); o.append(el('b', r.price ? odds(r.price.odds) : '—'), el('i', r.price?.book || ''));
    const bl = el('td', pct(r.blended), num(r.blended) && num(r.implied) ? r.blended > r.implied ? 'gx-up' : 'gx-down' : '');
    tr.append(th, o, el('td', pct(r.implied)), bl); body.append(tr);
  }
  const head = el('thead'); head.append(h); t.append(el('caption', kind === 'ml' ? 'To win' : 'Puck line'), head, body); return t;
}

function moves(g) {
  const out = [];
  for (const s of ['away', 'home']) { const p = best(g.market?.[s + '_ml']); if (p && num(p.open) && p.open !== p.odds) out.push(g[s] + ' opened ' + odds(p.open) + ', now ' + odds(p.odds) + ' (' + p.book + ')'); }
  return out;
}

function gamePage(root, feed, g, board, writeups, lists, art) {
  const c = call(g, feed.plays), r = research(writeups, g), list = gameProps(board, feed, g, writeups, lists);
  const top = el('nav', undefined, 'gx-top'); top.append(link("‹ Today's NHL games", 'nhl-pregame.html'), link('Game Lab', 'game-lab.html'), link('Home', 'homepage-v14.html'));
  const hero = el('header', undefined, 'gx-hero'), teams = el('div', undefined, 'gx-teams');
  for (const s of ['away', 'home']) { const d = el('div'); d.append(logo(g[s]), el('strong', g[s])); teams.append(d); if (s === 'away') teams.append(el('span', '@')); }
  hero.append(el('h1', 'NHL Pregame'), teams, el('p', clock(g.puck_drop_utc)));
  const say = el('section', undefined, 'gx-call gx-' + c.tier.toLowerCase());
  say.append(el('strong', c.title), el('p', c.view + (c.more ? ' It has ' + c.more + ' more play' + (c.more > 1 ? 's' : '') + ' in this game.' : '')));
  if (r?.verdict) { const p = el('p'); p.append(el('span', 'Your research: ', ''), el('b', r.verdict, 'gx-v-' + r.verdict.toLowerCase())); say.append(p); }

  const g2 = el('div', undefined, 'gx-goalies'); for (const s of ['away', 'home']) { const x = goalie(g, s), d = el('div'); d.append(el('small', x.team), el('b', x.name), el('i', x.status)); g2.append(d); }
  const m = moves(g), odd = card('Odds and win chance', linesTable(g, 'ml'), linesTable(g, 'pl'),
    el('p', "Implied is the win % the odds need. Blended is SEL's win %, green when it's higher. To win, blended is the sportsbooks' own fair number, because the engine didn't beat it in testing.", 'gx-note'),
    m.length && el('p', 'Line movement: ' + m.join('; ') + '.'), num(g.projected_total) && el('p', 'Projected total: ' + g.projected_total + ' goals' + (best(g.market?.total_over)?.line ? ' (line ' + best(g.market.total_over).line + ')' : '') + '. For information only.', 'gx-note'));

  const res = card('', art('bowman')); res.id = 'research'; res.setAttribute('aria-label', "Bowman's Best: your research");
  if (r) { if (r.why) res.append(el('h3', 'Verdict: ' + r.verdict), el('p', r.why)); for (const p of r.parts) { if (p.label) res.append(el('h3', p.label.charAt(0) + p.label.slice(1).toLowerCase())); p.text.split('\n').forEach(t => res.append(el('p', t))); } }
  else res.append(el('p', 'No research posted for this game yet. It shows here after you post WEBSITE COPY.', 'gx-note'));

  const pr = card('', art('ice')); pr.id = 'props'; pr.setAttribute('aria-label', 'Ice Prop Lab: props in this game');
  if (list.length) {
    const box = el('div', undefined, 'pb'), all = el('button', 'Show all ' + list.length, 'gx-btn'), draw = n => box.replaceChildren(header(), ...list.slice(0, n).map(x => propRow(x, Date.now())));
    draw(5); all.type = 'button'; all.hidden = list.length <= 5; all.addEventListener('click', () => { draw(list.length); all.hidden = true; });
    pr.append(el('p', "Props with a positive EV or your research, highest blended % first. Tap one for the explanation.", 'gx-note'), box, all);
  } else pr.append(el('p', 'No positive-EV props in this game.', 'gx-note'));
  pr.append(link('Search every prop ›', 'prop-finder.html?sport=NHL'));
  root.replaceChildren(top, hero, say, card('Goalies', g2), odd, res, pr, el('p', 'Card run ' + clock(feed.generated_utc) + '. Prices are from that run, not live.', 'gx-foot'));
  document.title = g.matchup + ' | NHL Pregame | Sports Edge Lab';
}

function listPage(root, feed, today, started = [], past = false) {
  const top = el('nav', undefined, 'gx-top'); top.append(link('‹ Home', 'homepage-v14.html'), link('Game Lab', 'game-lab.html'), link('Full schedule', 'nhl-schedule.html'));
  const hero = el('header', undefined, 'gx-hero'); hero.append(el('h1', 'NHL Pregame Center'), el('p', feed.date === today ? "Today's games. Tap one to open it." : past ? 'Games from ' + feed.date + '.' : 'Latest card: ' + feed.date + ". Today's card isn't out yet."));
  const ul = el('ul', undefined, 'gx-list');
  for (const g of [...feed.games].sort((a, b) => Date.parse(a.puck_drop_utc) - Date.parse(b.puck_drop_utc))) {
    const c = call(g, feed.plays), li = el('li'), a = link('', url(g)), t = el('span', undefined, 'gx-pair'); t.append(logo(g.away), el('b', g.away), el('i', '@'), logo(g.home), el('b', g.home));
    const p = ['away', 'home'].map(s => g[s] + ' ' + pct(g.ml_win_prob?.[s])).join(' · ');
    a.append(t, el('span', c.tier, 'gx-tag gx-' + c.tier.toLowerCase()), el('span', clock(g.puck_drop_utc), 'gx-when'), el('span', 'Win chance: ' + p, 'gx-when')); li.append(a); ul.append(li);
  }
  for (const r of started) {                    // the latest card leaves out games that began before it ran; their report is still here
    const li = el('li'), a = link('', 'nhl-pregame.html?game=' + encodeURIComponent(r.game_id)), t = el('span', undefined, 'gx-pair'); t.append(logo(r.away), el('b', r.away), el('i', '@'), logo(r.home), el('b', r.home));
    a.append(t, el('span', 'STARTED', 'gx-tag'), el('span', clock(r.kickoff) + '. Began before the latest card ran.', 'gx-when')); li.append(a); ul.append(li);
  }
  const jump = el('label', 'Earlier games ', 'gx-date'), pick = el('input'); pick.type = 'date'; pick.max = today; pick.min = '2026-12-10'; pick.value = feed.date;
  pick.addEventListener('change', () => { if (pick.value) location.href = 'nhl-pregame.html?date=' + pick.value; }); jump.append(pick);
  root.replaceChildren(top, hero, ul, jump);
}

export async function boot(root, art) {
  const q = new URLSearchParams(location.search), id = q.get('game'), today = day(Date.now()), latest = await json('./data/sel/nhl/latest.json');
  const date = /^\d{4}-\d{2}-\d{2}$/.test(q.get('date') || '') ? q.get('date') : null;
  const feeds = [latest]; if (date && date !== latest?.date) feeds.unshift(await json('./data/sel/nhl/' + date + '.json'));
  if (!id) { const f = date ? feeds.find(x => x?.date === date) : latest; if (!f?.games) return false;
    const have = new Set(f.games.map(g => String(g.game_id))), all = (await json('./nhl-public-reports.json'))?.reports || [];
    listPage(root, f, today, all.filter(r => r.game_date === f.date && r.kickoff && !have.has(String(r.game_id))).sort((a, b) => Date.parse(a.kickoff) - Date.parse(b.kickoff)), !!date); return true; }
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
