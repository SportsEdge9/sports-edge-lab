/* Homepage ticker: live scores, then upcoming games with the line, then finals. Display only.
   Scores and lines come from ESPN; the engine cards fill in games ESPN can't give. No engine is run and no pick is made here. */
import { CODES, fromEspn, fromFeed, signed } from './market-movers.mjs?v=20261228f';
export const SPORTS = { nfl: ['NFL', 'football/nfl', ''], ncaaf: ['NCAA FB', 'football/college-football', '&groups=80'], nhl: ['NHL', 'hockey/nhl', ''], ncaab: ['NCAA BB', 'basketball/mens-college-basketball', '&groups=50'] };
const ET = 'America/New_York', day = t => new Intl.DateTimeFormat('en-CA', { timeZone: ET }).format(new Date(t));
const code = (s, c) => { c = String(c || '').toUpperCase(); return (CODES[s] || {})[c] || c; };

/* "BUF -142" (hockey) or "DET -4.5" (football, basketball); '' without a line */
export function line(g) {
  const n = g.now || {};
  if (g.sport === 'nhl') { if (!Number.isFinite(n.home_ml) || !Number.isFinite(n.away_ml)) return ''; const h = n.home_ml <= n.away_ml; return (h ? g.home : g.away) + ' ' + signed(h ? n.home_ml : n.away_ml); }
  return !Number.isFinite(n.sp) ? '' : n.sp === 0 ? "PICK'EM" : (n.sp < 0 ? g.home : g.away) + ' -' + Math.abs(n.sp);
}

/* one ESPN event -> a ticker game */
export function game(sport, e, now = Date.now()) {
  const c = e?.competitions?.[0], st = e?.status?.type || c?.status?.type || {}, side = s => c?.competitors?.find(t => t.homeAway === s), a = side('away'), h = side('home');
  if (!a?.team || !h?.team || !['pre', 'in', 'post'].includes(st.state)) return null;
  const pre = fromEspn(sport, e, now), base = { sport, id: String(e.id), away: code(sport, a.team.abbreviation), home: code(sport, h.team.abbreviation), kickoff: e.date, state: st.state, note: st.shortDetail || '' };
  if (st.state === 'post' && !st.completed) return { ...base, off: true };              // postponed or canceled: no score to show
  return st.state === 'pre' ? { ...base, line: pre ? line(pre) : '' } : { ...base, away_score: a.score, home_score: h.score };
}

/* each sport: today's games, or its next game day. College basketball only shows games the card has a play on, or the ticker would never end */
export function slate(sport, events, feed, now = Date.now()) {
  const out = new Map(), key = g => g.away + '@' + g.home + ':' + day(g.kickoff), cards = new Map();
  for (const g of feed?.games || []) { const at = g.kickoff_utc || g.puck_drop_utc; if (!at) continue; const k = g.away + '@' + g.home + ':' + day(at); cards.set(k, g); const r = fromFeed(sport, g, now); if (r) out.set(k, { ...r, state: 'pre', note: '', line: line(r) }); }
  for (const e of events || []) { const g = game(sport, e, now); if (!g) continue; const k = key(g), mine = cards.get(k); out.set(k, { ...g, line: g.line || out.get(k)?.line || '', id: mine ? String(mine.game_id) : g.id }); }
  let all = [...out.entries()].map(([k, g]) => ({ ...g, card: cards.has(k), play: ['WAGER', 'LEAN'].includes(cards.get(k)?.rating) }));
  if (sport === 'ncaab') all = all.filter(g => g.play);
  const today = day(now), on = all.filter(g => day(g.kickoff) === today || g.state === 'in'); if (on.length) return on;
  const next = all.filter(g => g.state === 'pre' && Date.parse(g.kickoff) > now).map(g => day(g.kickoff)).sort()[0]; return all.filter(g => day(g.kickoff) === next && g.state === 'pre');
}
const RANK = { in: 0, pre: 1, post: 2 };
export const order = list => list.filter(g => !g.off).sort((a, b) => RANK[a.state] - RANK[b.state] || Date.parse(a.kickoff) - Date.parse(b.kickoff) || (a.id < b.id ? -1 : 1));
export function start(g, now = Date.now()) { const d = new Date(g.kickoff), t = d.toLocaleTimeString('en-US', { timeZone: ET, hour: 'numeric', minute: '2-digit' }); return day(d) === day(now) ? t : d.toLocaleDateString('en-US', { timeZone: ET, weekday: 'short' }) + ' ' + t; }
export const href = g => { const id = encodeURIComponent(g.id), on = '&date=' + day(g.kickoff);
  if (g.sport === 'nfl') return './nfl-game.html?game=' + encodeURIComponent(g.card ? g.id : g.away + '-' + g.home) + on;
  if (g.sport === 'ncaaf') return g.card ? './ncaa-game.html?game=' + id + on : './nfl-schedule.html?sport=CFB&selgame=' + id + '#games';
  return g.sport === 'nhl' ? g.card ? './nhl-pregame.html?game=' + id + on : './nhl-schedule.html' : './ncaab-game.html?game=' + id; };

/* ---------- page ---------- */
const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
const json = async url => { const c = new AbortController(), t = setTimeout(() => c.abort(), 12000); try { const r = await fetch(url, { cache: 'no-store', signal: c.signal }); return r.ok ? await r.json() : null; } catch { return null; } finally { clearTimeout(t); } };
function item(g) {
  const a = el('a', 'tk-item tk-' + g.state); a.href = href(g); a.append(el('small', '', SPORTS[g.sport][0]));
  if (g.state === 'pre') a.append(el('b', '', g.away + ' @ ' + g.home), el('span', '', start(g)), ...(g.line ? [el('em', '', g.line)] : []));
  else a.append(el('i', '', g.state === 'in' ? 'LIVE' : 'FINAL'), el('b', '', `${g.away} ${g.away_score ?? ''}`), el('b', '', `${g.home} ${g.home_score ?? ''}`), ...(g.state === 'in' && g.note ? [el('span', '', g.note)] : []));
  return a;
}
export function boot(root) {
  const track = root.querySelector('.tk-track'), stop = root.querySelector('.tk-stop'); let last = '', busy = false;
  const pause = on => { root.classList.toggle('tk-paused', on); stop.textContent = on ? '▶' : '❚❚'; stop.setAttribute('aria-label', on ? 'Start the ticker' : 'Stop the ticker'); try { localStorage.setItem('sel_ticker_off', on ? '1' : ''); } catch { /* private mode */ } };
  stop.addEventListener('click', () => pause(!root.classList.contains('tk-paused'))); try { if (localStorage.getItem('sel_ticker_off')) pause(true); } catch { /* private mode */ }
  function draw(list) {
    const now = JSON.stringify(list.map(g => [g.id, g.state, g.away_score, g.home_score, g.note, g.line, start(g)])); if (now === last) return; last = now;
    root.hidden = !list.length; if (!list.length) return;
    const one = el('div', 'tk-set'); one.append(...list.map(item)); track.replaceChildren(one);
    const wide = one.offsetWidth || 1, times = Math.max(1, Math.ceil(root.clientWidth / wide)), copy = first => { const s = el('div', 'tk-set'); s.append(...list.map(item)); if (!first) { s.setAttribute('aria-hidden', 'true'); s.querySelectorAll('a').forEach(a => { a.tabIndex = -1; }); } return s; };
    track.replaceChildren(...Array.from({ length: 2 * times }, (_, i) => copy(i === 0))); track.style.animationDuration = Math.round(wide * times / 55) + 's';
  }
  async function refresh() {
    if (busy || document.hidden) return; busy = true;
    try {
      const got = await Promise.all(Object.keys(SPORTS).map(async s => {
        const [, path, extra] = SPORTS[s], base = 'https://site.api.espn.com/apis/site/v2/sports/' + path + '/scoreboard?limit=300' + extra, d = globalThis.SEL_ENGINE ? await SEL_ENGINE.load(s).catch(() => null) : null;
        /* football's own page covers the week; the dated one covers today when the week has rolled over */
        const pages = await Promise.all([base + '&dates=' + day(Date.now()).replace(/-/g, ''), ...(s === 'nfl' ? [base] : [])].map(json)), seen = new Map();
        pages.forEach(p => (p?.events || []).forEach(e => seen.set(String(e.id), e))); return slate(s, [...seen.values()], d?.feed);
      }));
      draw(order(got.flat()));
    } finally { busy = false; }
  }
  refresh(); setInterval(refresh, 60000); document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });
}
if (typeof document !== 'undefined' && document.getElementById) { const root = document.getElementById('sel-ticker'); if (root) boot(root); }
