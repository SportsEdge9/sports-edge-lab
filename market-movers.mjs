/* Market Movers (homepage): the biggest pregame line moves, all sports.
   Display only. Lines are shown as the books posted them; no engine is run and no pick is made here.
   NOW  = the DraftKings line ESPN is showing (engine feed's line when ESPN has none).
   FROM = NFL: SNIPER's Monday baseline line (same book). Other sports: the book's opening line. */
export const CODES = { nfl: { WSH: 'WAS', LAR: 'LA', JAC: 'JAX' }, nhl: { TB: 'TBL', NJ: 'NJD', SJ: 'SJS', LA: 'LAK', UTAH: 'UTA', MON: 'MTL' } };
const code = (sport, c) => { c = String(c || '').toUpperCase(); return (CODES[sport] || {})[c] || c; };
const num = v => { if (v == null || v === '') return null; const s = String(v).trim().replace(/^[ou]/i, '');
  if (/^(pk|pick|even)$/i.test(s)) return /even/i.test(s) ? 100 : 0; const n = Number(s); return Number.isFinite(n) ? n : null; };
const isOdds = o => Number.isFinite(o) && Math.abs(o) >= 100;
const implied = o => (o > 0 ? 100 / (o + 100) : -o / (100 - o));
const cents = o => (o > 0 ? o - 100 : o + 100);          // -110 and +110 are 20 cents apart
const same = (a, b) => Math.abs(a - b) < 1e-9;
const day = t => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(new Date(t));
export const signed = n => (n === 0 ? 'PK' : (n > 0 ? '+' : '') + n);

/* one ESPN scoreboard event -> {id, away, home, kickoff, now:{sp,ml,total}, open:{...}}; pregame only */
export function fromEspn(sport, e, now = Date.now()) {
  const c = e?.competitions?.[0], state = e?.status?.type?.state || c?.status?.type?.state;
  const side = s => c?.competitors?.find(t => t.homeAway === s)?.team, a = side('away'), h = side('home');
  if (!a || !h || state !== 'pre' || !(Date.parse(e.date) > now)) return null;
  const books = [].concat(c.odds || e.odds || []).filter(Boolean);
  const o = books.find(b => /draft\s*kings/i.test(b.provider?.name || '')) || books[0];
  const at = w => ({ sp: num(o?.pointSpread?.home?.[w]?.line), home_ml: num(o?.moneyline?.home?.[w]?.odds), away_ml: num(o?.moneyline?.away?.[w]?.odds), total: num(o?.total?.over?.[w]?.line) });
  const cur = at('close'); if (cur.sp == null) cur.sp = num(o?.spread); if (cur.total == null) cur.total = num(o?.overUnder);
  return { sport, id: String(e.id), away: code(sport, a.abbreviation), home: code(sport, h.abbreviation), away_id: a.id, home_id: h.id, kickoff: e.date, book: o?.provider?.name || null, now: cur, open: at('open') };
}

/* SNIPER baseline (market_lines) -> the DraftKings line per game, else the first book listed */
export function sniperLines(feed) {
  const b = feed?.sniper_baselines?.monday || feed?.sniper_baselines?.tuesday, out = new Map(); if (!b) return out;
  const pick = l => (l || []).find(q => q.book === 'draftkings') || (l || [])[0];
  const card = new Map((b.fair || []).map(f => [f.game_id, f.spread_line]));
  for (const m of b.market_lines || []) {
    const [, , away, home] = String(m.game_id).split('_'), L = m.lines || {}, sp = pick(L.home_sp); if (!sp || !Number.isFinite(sp.line)) continue;
    out.set(away + '@' + home, { kickoff: m.kickoff, date: b.date, name: feed.sniper_baselines.monday ? 'Monday' : 'Tuesday', book: sp.book,
      card: card.get(m.game_id) ?? null, sp: sp.line, home_ml: pick(L.home_ml)?.odds ?? null, away_ml: pick(L.away_ml)?.odds ?? null, total: pick(L.total_over)?.line ?? null });
  }
  return out;
}

/* the feed's own games, used for any game ESPN has no line for */
export function fromFeed(sport, g, now = Date.now()) {
  const kickoff = g.kickoff_utc || g.puck_drop_utc; if (!(Date.parse(kickoff) > now)) return null;
  const dk = k => (g.market?.[k] || []).find(q => q.book === 'draftkings') || (g.market?.[k] || [])[0] || {};
  const r = { sport, feed: true, id: String(g.game_id), away: g.away, home: g.home, away_id: g.away_team_id, home_id: g.home_team_id, kickoff, book: null, now: {}, open: {} };
  if (sport === 'nhl') { const h = dk('home_ml'), a = dk('away_ml'), t = dk('total_over'); r.book = h.book || null;
    r.now = { sp: null, home_ml: h.odds ?? null, away_ml: a.odds ?? null, total: t.line ?? null }; r.open = { sp: null, home_ml: h.open_odds ?? null, away_ml: a.open_odds ?? null, total: t.open_line ?? null }; }
  else { r.now = { sp: g.market_home_spread ?? null, home_ml: g.market_home_ml ?? null, away_ml: g.market_away_ml ?? null, total: g.market_total ?? null }; r.open = {}; }
  return r;
}

/* the move on one game, or null when the line hasn't moved */
export function moveOf(g, base) {
  /* like for like: the engine card's line is only compared with Monday's engine-card line, never with one book's */
  if (base && g.feed) base = { ...base, sp: base.card, home_ml: null, away_ml: null, total: null };
  const from = base || g.open, cur = g.now, fromName = base ? base.name + ' line' : 'Opening line';
  const row = { ...g, from, fromName };
  if (g.sport === 'nhl') {
    if (![from.home_ml, from.away_ml, cur.home_ml, cur.away_ml].every(isOdds)) return null;
    const fav = q => (implied(q.home_ml) >= implied(q.away_ml) ? 'home' : 'away'), f0 = fav(from), f1 = fav(cur);
    const a = from[f1 + '_ml'], b = cur[f1 + '_ml'], size = Math.abs(cents(b) - cents(a)); if (!size) return null;
    const p = implied(b) - implied(a);
    return { ...row, kind: 'ml', size, flip: f0 !== f1, up: p > 0, weight: Math.abs(p), fromText: g[f1] + ' ' + signed(a), toText: g[f1] + ' ' + signed(b) };
  }
  if (!Number.isFinite(from.sp) || !Number.isFinite(cur.sp) || same(from.sp, cur.sp)) return null;
  const text = sp => (sp === 0 ? "PICK'EM" : (sp < 0 ? g.home : g.away) + ' -' + Math.abs(sp).toFixed(1));
  const flip = from.sp * cur.sp < 0, size = Math.round(Math.abs(cur.sp - from.sp) * 10) / 10;
  return { ...row, kind: 'pts', size, flip, up: flip || Math.abs(cur.sp) > Math.abs(from.sp), weight: size * (g.sport === 'ncaab' ? 0.025 : 0.03), fromText: text(from.sp), toText: text(cur.sp) };
}
export const tagOf = m => (m.flip || (m.kind === 'ml' ? m.weight >= 0.06 : m.size >= 3) ? 'ACTIVE MOVE' : (m.kind === 'ml' ? m.weight >= 0.025 : m.size >= 1) ? 'MARKET MOVE' : 'LINE MOVE');
export const sizeText = m => (m.kind === 'ml' ? [String(m.size), '¢'] : [m.size.toFixed(1), m.size > 1 ? 'PTS' : 'PT']);
export const rankMoves = list => list.filter(Boolean).sort((a, b) => b.weight - a.weight || Date.parse(a.kickoff) - Date.parse(b.kickoff) || (a.id < b.id ? -1 : 1));

/* all moves for one sport. ESPN wins for a game both sources have. */
export function sportMoves(sport, events, feed, now = Date.now()) {
  const games = new Map(), key = g => g.away + '@' + g.home + ':' + day(g.kickoff);
  for (const g of feed?.games || []) { const r = fromFeed(sport, g, now); if (r) games.set(key(r), r); }
  for (const e of events || []) {
    const r = fromEspn(sport, e, now); if (!r) continue;
    const mine = games.get(key(r)), has = sport === 'nhl' ? isOdds(r.now.home_ml) : Number.isFinite(r.now.sp);
    if (mine) r.id = mine.id;                                  // our game reports open by the feed's id
    if (has) games.set(key(r), r); else if (!mine) games.set(key(r), r);
  }
  const base = sport === 'nfl' ? sniperLines(feed) : new Map();
  return { games: games.size, moves: rankMoves([...games.values()].map(g => {
    const b = base.get(g.away + '@' + g.home); return moveOf(g, b && Math.abs(Date.parse(b.kickoff + 'Z') - Date.parse(g.kickoff)) < 4 * 86400000 ? b : null); })) };
}

/* ---------- page ---------- */
const SPORTS = { nfl: ['NFL', 'football/nfl'], nhl: ['NHL', 'hockey/nhl'], ncaaf: ['NCAAF', 'football/college-football'], ncaab: ['NCAAB', 'basketball/mens-college-basketball'] };
const TABS = [['all', 'ALL MOVERS'], ['nfl', 'NFL'], ['nhl', 'NHL'], ['ncaaf', 'NCAAF'], ['ncaab', 'NCAAB'], ['full', 'FULL REPORT']];
const svg = (d, extra = '') => '<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">' + d + extra + '</svg>';
const ICONS = {
  all: svg('<circle cx="16" cy="16" r="11"/><circle cx="16" cy="16" r="5.5"/><circle cx="16" cy="16" r="1.5" fill="currentColor"/><path d="M16 1v7M16 24v7M1 16h7M24 16h7"/>'),
  nfl: svg('<path d="M5 27C2 14 14 2 27 5c3 13-9 25-22 22z"/><path d="M11 21 21 11M12.5 16.5l3 3M15 14l3 3M17.5 11.5l3 3"/>'),
  nhl: svg('<ellipse cx="16" cy="11" rx="13" ry="5.5"/><path d="M3 11v10c0 3 6 5.5 13 5.5S29 24 29 21V11"/>'),
  ncaaf: svg('<path d="M4 18C4 9 10 4 17 4c7 0 11 5 11 11l-9 2 1 5-6 3H8c-2.5-1.5-4-4-4-7z"/><path d="M19 17l10 3v7h-5l-4-5M21 23h8"/><circle cx="13" cy="18" r="1.5"/>'),
  ncaab: svg('<circle cx="16" cy="16" r="13"/><path d="M3 16h26M16 3v26M7 6.5c5 5 5 14 0 19M25 6.5c-5 5-5 14 0 19"/>'),
  full: svg('<path d="M4 29h24"/><path d="M6 24v-4M11.5 24v-8M17 24V12M22.5 24V8M28 24V4" stroke-width="3.5" stroke-linecap="butt"/>'),
};
const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
const when = (t, o) => new Date(t).toLocaleString('en-US', { timeZone: 'America/New_York', ...o });
const linkFor = m => (m.sport === 'nfl' ? './nfl-schedule.html?sport=NFL&selgame=' + encodeURIComponent(m.away + '-' + m.home) + '#games'
  : m.sport === 'ncaaf' ? './nfl-schedule.html?sport=CFB&selgame=' + encodeURIComponent(m.id) + '#games'
  : m.sport === 'nhl' ? (m.inFeed ? './nhl-pregame.html?game=' + encodeURIComponent(m.id) : './nhl-schedule.html') : './sel-sport.html?sport=ncaab');

async function json(url) {
  const c = new AbortController(), t = setTimeout(() => c.abort(), 12000);
  try { const r = await fetch(url, { cache: 'no-store', signal: c.signal }); return r.ok ? await r.json() : null; } catch { return null; } finally { clearTimeout(t); }
}
async function events(sport, feed) {
  const root = 'https://site.api.espn.com/apis/site/v2/sports/' + SPORTS[sport][1] + '/scoreboard?limit=300', compact = d => d.replace(/-/g, ''), today = compact(day(Date.now()));
  let urls;
  if (sport === 'nfl') urls = [root];
  else if (sport === 'ncaaf') { const d = new Set([today, ...(feed?.games || []).map(g => g.kickoff_utc).filter(t => Date.parse(t) > Date.now()).map(t => compact(day(t)))]); urls = [root + '&groups=80', ...[...d].slice(0, 12).map(x => root + '&groups=80&dates=' + x)]; }
  else urls = [root + '&dates=' + today + (sport === 'ncaab' ? '&groups=50' : '')];
  const got = await Promise.all(urls.map(json)), seen = new Map();
  got.forEach(j => (j?.events || []).forEach(e => seen.set(String(e.id), e)));
  return { ok: got.some(Boolean), list: [...seen.values()] };
}

function boot(root) {
  const rows = root.querySelector('[data-mm-rows]'), status = root.querySelector('[data-mm-status]'), tabs = root.querySelector('[data-mm-tabs]');
  let tab = 'all', data = null, busy = false, open = new Set();
  for (const [id, label] of TABS) {
    const b = el('button', 'mm-tab'); b.type = 'button'; b.dataset.tab = id; b.innerHTML = ICONS[id]; b.append(el('span', '', label));
    b.onclick = () => { tab = id; draw(); }; tabs.append(b);
  }
  const logo = (m, s) => { const E = globalThis.SEL_ENGINE; return E ? E.teamLogo(m.sport, m[s], m[s + '_id']) : el('b', 'sel-logo-code', m[s]); };
  function detail(m, i) {
    const box = el('div', 'mm-detail'); box.id = 'mm-detail-' + i;
    const grid = el('div', 'mm-grid'), v = (a, b, f) => (a == null && b == null ? null : (a == null ? '—' : f(a)) + ' → ' + (b == null ? '—' : f(b)));
    const add = (k, t) => { if (!t) return; const c = el('div'); c.append(el('small', '', k), el('strong', '', t)); grid.append(c); };
    if (m.kind === 'pts') add('Spread (' + m.home + ')', v(m.from.sp, m.now.sp, signed));
    add(m.away + ' ML', v(m.from.away_ml, m.now.away_ml, signed)); add(m.home + ' ML', v(m.from.home_ml, m.now.home_ml, signed));
    add('Total', v(m.from.total, m.now.total, String));
    box.append(grid, el('p', '', when(m.kickoff, { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) + ' ET · ' + (m.from.date ? "SNIPER's " + m.fromName + ' (' + when(m.from.date + 'T12:00:00Z', { month: 'short', day: 'numeric' }) + ')' : m.fromName) + ' → now' + (m.book ? ' · ' + (/^draftkings$/i.test(m.book) ? 'DraftKings' : m.book) : '')));
    if (m.pick) box.append(el('p', '', 'SEL engine ML pick: ' + m.pick));
    if (m.note) box.append(el('p', 'mm-note', 'Research note, ' + when(m.noteDate + 'T12:00:00Z', { month: 'short', day: 'numeric' }) + ': ' + m.note));
    const a = el('a', 'mm-link', m.sport === 'ncaab' ? 'NCAAB CARD ›' : m.sport === 'nhl' && !m.inFeed ? 'NHL SCHEDULE ›' : 'GAME REPORT ›'); a.href = linkFor(m); box.append(a); return box;
  }
  function draw() {
    [...tabs.children].forEach(b => b.setAttribute('aria-pressed', String(b.dataset.tab === tab)));
    if (!data) return;
    const pool = rankMoves(Object.entries(data).filter(([s]) => SPORTS[tab] ? s === tab : true).flatMap(([, d]) => d.moves));
    const list = tab === 'full' ? pool : pool.slice(0, 10);
    rows.replaceChildren(...list.map((m, i) => {
      const key = m.sport + m.id, li = el('li', 'mm-item' + (i === 0 ? ' top' : '')), b = el('button', 'mm-row'), tag = tagOf(m), [n, u] = sizeText(m);
      b.type = 'button'; b.setAttribute('aria-expanded', String(open.has(key))); b.setAttribute('aria-controls', 'mm-detail-' + i);
      const logos = el('span', 'mm-logos'); logos.append(logo(m, 'away'), el('i', '', 'VS'), logo(m, 'home'));
      const game = el('span', 'mm-game'), line = el('span', 'mm-line'); line.append(el('span', '', m.fromText), el('span', 'mm-arrow', ' → '), el('b', '', m.toText));
      game.append(el('span', 'mm-match', m.away + ' @ ' + m.home), line);
      const pill = el('span', 'mm-pill ' + (m.up ? 'up' : 'down')); pill.append(el('i', 'mm-dir'), el('b', '', n), el('small', '', u));
      pill.setAttribute('aria-label', n + (u === '¢' ? ' cents' : ' points') + (m.flip ? ', favorite flipped' : m.up ? ', toward the favorite' : ', toward the underdog'));
      b.append(el('span', 'mm-rank', String(i + 1)), el('span', 'mm-league', SPORTS[m.sport][0]), logos, game, el('span', 'mm-tag' + (tag === 'ACTIVE MOVE' ? ' hot' : ''), tag), pill, el('span', 'mm-chev'));
      const d = detail(m, i); d.hidden = !open.has(key);
      b.onclick = () => { const on = !open.has(key); on ? open.add(key) : open.delete(key); d.hidden = !on; b.setAttribute('aria-expanded', String(on)); };
      li.append(b, d); return li;
    }));
    const part = Object.entries(data).filter(([s]) => SPORTS[tab] ? s === tab : true), down = part.filter(([, d]) => !d.live).map(([s]) => SPORTS[s][0]);
    const total = part.reduce((t, [, d]) => t + d.games, 0);
    status.textContent = (list.length ? '' : part.length === down.length ? 'Waiting on live lines. ' : total ? 'No line moves on the board right now. ' : 'No upcoming games with lines right now. ')
      + 'Updated ' + when(Date.now(), { hour: 'numeric', minute: '2-digit' }) + ' ET.' + (down.length ? ' Live lines unavailable for ' + down.join(', ') + '.' : '');
  }
  async function refresh() {
    if (busy) return; busy = true;
    try {
      const out = {};
      await Promise.all(Object.keys(SPORTS).map(async s => {
        const d = globalThis.SEL_ENGINE ? await SEL_ENGINE.load(s).catch(() => null) : null, ev = await events(s, d?.feed), r = sportMoves(s, ev.list, d?.feed);
        const ids = new Map((d?.feed?.games || []).map(g => [String(g.game_id), g])), notes = d?.writeups?.market_movers || [];
        r.moves.forEach(m => { const g = ids.get(m.id) || (s === 'nfl' ? (d?.feed?.games || []).find(x => x.away === m.away && x.home === m.home) : null); m.inFeed = !!g; m.pick = g?.engine_pick || null;
          const hit = notes.find(t => String(t).startsWith(m.away + ' @ ' + m.home + ':')); if (hit) { m.note = hit.slice(hit.indexOf(':') + 1).trim(); m.noteDate = d.writeups.date; } });
        out[s] = { ...r, live: ev.ok };
      }));
      data = out; draw();
    } finally { busy = false; }
  }
  draw(); refresh(); setInterval(() => { if (!document.hidden) refresh(); }, 120000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });
}
if (typeof document !== 'undefined') {
  const go = () => { const r = document.querySelector('[data-market-movers]'); if (r) boot(r); };
  document.readyState === 'loading' ? document.addEventListener('DOMContentLoaded', go) : go();
}
