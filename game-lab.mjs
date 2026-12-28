/* NHL Game Lab: S1-R + sportsbooks + the owner's research package, tracking only. game-lab-football.mjs builds the NFL and NCAA pages from the same parts.
   Data: data/sel/game-lab/nhl.json (imported from sel-daily). Everything is shown as sent; nothing is recalculated here. */
const FILE = './data/sel/game-lab/nhl.json', ET = 'America/New_York';
export const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
export const link = (text, href) => { const a = el('a', '', text); a.href = href; return a; };
export const pct = x => x == null ? '—' : (100 * x).toFixed(1) + '%';
export const price = o => o == null ? '—' : o > 0 ? '+' + o : String(o);
export const units = u => (u > 0 ? '+' : '') + Number(u).toFixed(2) + 'u';
export const wl = r => r.wins + r.losses + r.pushes ? `${r.wins}-${r.losses}${r.pushes ? '-' + r.pushes : ''}` : '—';
export const today = now => new Intl.DateTimeFormat('en-CA', {timeZone: ET}).format(now);
export const time = s => new Date(s).toLocaleTimeString('en-US', {timeZone: ET, hour: 'numeric', minute: '2-digit'}) + ' ET';
export const when = s => new Date(s).toLocaleDateString('en-US', {timeZone: ET, weekday: 'short', month: 'short', day: 'numeric'}) + ', ' + time(s);
const day = d => new Date(d + 'T12:00:00Z').toLocaleDateString('en-US', {weekday: 'long', month: 'long', day: 'numeric', timeZone: 'UTC'});
export const short = d => new Date(d + 'T12:00:00Z').toLocaleDateString('en-US', {month: 'short', day: 'numeric', timeZone: 'UTC'});
const logo = c => { const i = el('img'); i.src = `https://assets.nhle.com/logos/nhl/svg/${encodeURIComponent(c)}_light.svg`; i.alt = ''; i.width = i.height = 46; i.loading = 'lazy'; i.onerror = () => i.remove(); return i; };
const KIND = {GOALIE: 'Goalie', OUT: 'Out', IN: 'Back in', UP: 'Bigger role', DOWN: 'Smaller role'}, STATUS = {CONFIRMED: 'confirmed', EXPECTED: 'likely', UNCONFIRMED: 'unconfirmed'};

export function table(caption, heads, rows) {
  const t = el('table', 'gx-table'), c = el('caption', '', caption), h = el('thead'), hr = el('tr'), b = el('tbody');
  for (const x of heads) { const th = el('th', '', x); th.scope = 'col'; hr.append(th); }
  for (const {cells, cls} of rows) { const tr = el('tr', cls || ''); cells.forEach((x, i) => { const d = el(i ? 'td' : 'th', '', x); if (!i) d.scope = 'row'; tr.append(d); }); b.append(tr); }
  h.append(hr); t.append(c, h, b); return t;
}
export function card(title) { const s = el('section', 'gx-card'); if (title) s.append(el('h2', '', title)); return s; }
/* facts read from the research. say(f) -> [label or null, what it moved] */
export function factList(facts, say, kinds) {
  const u = el('ul', 'gl-facts');
  for (const f of facts) { const [label, moved] = say(f), li = el('li', `gl-k-${f.kind}`), note = f.note.charAt(0).toUpperCase() + f.note.slice(1), real = /^[+-]/.test(moved);
    li.append(el('b', '', label || `${kinds[f.kind] || f.kind}: ${f.name} (${f.team}, ${STATUS[f.status] || f.status})`)); if (real) li.append(el('em', '', moved.trim().replace(/\.$/, ''))); li.append(el('small', '', real ? note : moved + (/: $/.test(moved) ? f.note : note))); u.append(li); }
  return u;
}
/* one game: matchup strip on top, the details below */
export function panel(g, logos, starts) {
  const s = el('section', 'gl-panel'), head = el('header'), h = el('h2', '', g.matchup), body = el('div', 'gl-body'), meta = el('p', 'gl-meta');
  head.append(logos[0], h, logos[1]); meta.append(el('span', '', starts)); if (g.verdict) { const v = el('span', `gl-stamp gl-${g.verdict.toLowerCase()}`, 'Your verdict: '); v.append(el('b', '', g.verdict)); meta.append(v); }
  body.append(meta); s.append(head, body); return [s, body];
}
/* a beaker filled to a share between 0 and 1 */
export function beaker(share) {
  const s = el('span', 'gl-beaker'), y = 54 - 40 * Math.max(0, Math.min(1, Number(share) || 0)); s.setAttribute('aria-hidden', 'true');
  s.innerHTML = `<svg viewBox="0 0 56 62"><path d="M20 6V24L6 50Q3 57 11 57H45Q53 57 50 50L36 24V6Z" fill="#fff"/><clipPath id="gl-b"><path d="M20 6V24L6 50Q3 57 11 57H45Q53 57 50 50L36 24V6Z"/></clipPath><rect x="0" y="${y.toFixed(1)}" width="56" height="60" fill="#b9f000" clip-path="url(#gl-b)"/><path d="M20 6V24L6 50Q3 57 11 57H45Q53 57 50 50L36 24V6Z" fill="none" stroke="#050b24" stroke-width="5" stroke-linejoin="round"/><path d="M15 6H41" stroke="#050b24" stroke-width="7" stroke-linecap="round"/></svg>`;
  return s;
}
export const betTable = bets => table('Every bet, best price first', ['Bet', 'Price', 'Implied', 'Combined', 'Gap'], bets.map(b => ({cls: b.look ? 'gl-look' : '', cells: [b.bet, price(b.odds), pct(b.need), pct(b.combined), (b.gap > 0 ? '+' : '') + (100 * b.gap).toFixed(1)]})));

export function foot(g, href) { const f = el('p', 'gl-foot'); f.append(link('Full game report ›', href), el('small', '', `Run ${time(g.evaluated_utc)}`)); return f; }
function game(g) {
  const [s, p] = panel(g, [logo(g.away), logo(g.home)], time(g.start_utc)), n = g.goals.numbers, c = g.goals.combined, row = el('div', 'gl-goals');
  const team = (code, now, was) => { const d = el('div'); d.append(el('small', '', code), el('b', '', now.toFixed(2)), el('small', '', `was ${was.toFixed(2)}`)); return d; };
  row.append(team(g.away, c[1], n[1]), el('i', '', 'expected goals'), team(g.home, c[0], n[0]));
  p.append(row);
  if (g.facts.length) {
    p.append(el('h3', '', 'What your research changed'), factList(g.facts, f => [null, f.goals && Math.abs(f.goals[1]) >= .005 ? `${f.goals[1] > 0 ? '+' : ''}${f.goals[1].toFixed(2)} goals for ${f.goals[0]}. ` : ''], KIND));
  } else p.append(el('p', 'gx-note', 'No goalie or lineup news in the package was clear enough to use, so the numbers stand as they were.'));
  p.append(betTable(g.bets), foot(g, `nhl-pregame.html?game=${encodeURIComponent(g.game_id)}`));
  return s;
}

export function record(d, engine = 'S1-R', begins = 'puck drop') {
  const r = d.record, s = card('The record'), prof = el('img', 'gl-prof'), tiles = (title, list) => { const x = el('div', 'gl-rec'); for (const m of list) { const t = el('div'); t.append(el('small', '', m.market), el('b', '', wl(m)), el('small', '', m.wins + m.losses ? units(m.units) : 'none yet')); x.append(t); } s.append(el('h3', '', title), x); };
  prof.src = './assets/game-lab-prof.webp'; prof.alt = ''; s.append(prof);
  if (!r.games) { s.append(el('p', '', `Nothing graded yet. The first results show the morning after the first package is sent before ${begins}.`)); return s; }
  s.append(el('p', '', `${r.games} researched game${r.games === 1 ? '' : 's'} graded.${r.games < 100 ? ' Too few to judge. About 100 gives a first read.' : ''}`));
  tiles('Best-priced side in every game', r.best_sides); s.append(el('p', 'gx-note', '1 unit each at the saved price, whether you bet it or not.'));
  tiles('Only those marked gold', r.looks);
  const f = r.line_followed; s.append(el('h3', '', 'Did the line follow your research?'), el('p', '', f.of ? `Yes in ${f.yes} of ${f.of} (${Math.round(100 * f.yes / f.of)}%). Staying above half over many games means your research finds things early.` : 'No line moves to compare yet.'));
  s.append(el('h3', '', 'Which numbers were closest?'), table('Forecast error, lower is better', ['Market', 'Books', 'Before research', 'With research'], r.error.map(e => ({cells: [e.market, e.books.toFixed(4), e.numbers.toFixed(4), e.combined.toFixed(4)]}))));
  if (r.verdicts.length) s.append(el('h3', '', `Your verdicts on ${engine}'s pick`), table('Games won against what the books expected', ['Verdict', 'Won', 'Expected'], r.verdicts.map(v => ({cells: [v.verdict, `${v.won} of ${v.games}`, v.expected.toFixed(1)]}))));
  return s;
}

const goals = g => g.goals && `forecast ${g.matchup.split(' @ ')[0]} ${g.goals[1].toFixed(2)}, ${g.matchup.split(' @ ')[1]} ${g.goals[0].toFixed(2)}`;
export function results(list, forecast = goals) {
  const s = card('Game by game'), u = el('ul', 'gl-res'), more = el('button', 'gx-btn', 'Show more'); more.type = 'button';
  let shown = 0;
  const add = () => {
    for (const g of list.slice(shown, shown + 15)) {
      const li = el('li'), k = el('ul');
      li.append(el('strong', '', `${g.matchup}: ${g.score}`), el('small', '', [short(g.date), g.verdict && `your verdict: ${g.verdict}`, forecast(g)].filter(Boolean).join(' · ')));
      for (const b of g.sides) { const x = el('li'); x.append(el('span', '', `${b.bet}${b.look ? ' (gold)' : ''}`), el('span', '', price(b.odds)), el('span', `gl-${b.outcome}`, b.outcome)); k.append(x); }
      li.append(k); u.append(li);
    }
    shown += 15; more.hidden = shown >= list.length;
  };
  more.addEventListener('click', add); add(); s.append(el('p', 'gx-note', 'The best-priced side in each market.'), u, more);
  return s;
}

/* menu, sport tabs and heading, the same on all three labs */
export function frame(root, key, title, line, [back, href]) {
  const top = el('nav', 'gx-top'), tabs = el('nav', 'gl-tabs'), hero = el('header', 'gx-hero');
  top.setAttribute('aria-label', 'Site navigation'); top.append(link('Home', 'homepage-v14.html'), link(back, href), link('The Run Down', `rundown.html?sport=${key}`));
  tabs.setAttribute('aria-label', 'Choose a lab');
  for (const [k, name] of [['nfl', 'NFL'], ['ncaaf', 'NCAA FB'], ['nhl', 'NHL']]) { const a = link(name, k === 'nhl' ? 'game-lab.html' : `game-lab.html?sport=${k}`); if (k === key) a.setAttribute('aria-current', 'page'); tabs.append(a); }
  const mark = el('img', 'gl-logo'); mark.src = './assets/game-lab-logo.webp'; mark.alt = ''; mark.width = 1000; mark.height = 470;
  hero.append(mark, el('h1', '', title), el('p', '', line), el('p', '', 'Tracking only. These are not picks.'));
  root.classList.add('gl'); root.replaceChildren(top, tabs, hero);
}

export function render(root, d, now = Date.now()) {
  const fresh = d?.games?.length && d.date === today(now);
  frame(root, 'nhl', 'NHL Game Lab', 'S1-R, the sportsbooks and your research, combined.', ['NHL Pregame', 'nhl-pregame.html']);
  if (!fresh) { const s = card("Tonight's games"); s.append(el('p', '', "Nothing yet today. Games show up here a few minutes after your NHL write-up is sent, if it's sent before puck drop.")); root.append(s); }
  if (!d) return;
  if (d.games.length) {
    root.append(el('p', 'gx-note', `${fresh ? 'Tonight' : 'Last researched slate'}: ${day(d.date)}. Implied is the break-even chance at the price. Combined is the numbers with your research in. Gap is Combined minus Implied. Gold means ${Math.round(100 * d.look)} points or more.`));
    if (fresh) for (const g of d.games) root.append(game(g));
    else { const x = el('details', 'gx-card'); x.append(el('summary', '', `Show ${d.games.length} games from ${short(d.date)}`)); for (const g of d.games) x.append(game(g)); root.append(x); }
  }
  root.append(record(d)); if (d.results.length) root.append(results(d.results));
  root.append(el('p', 'gx-foot', `The numbers are ${Math.round(100 * d.share)}% S1-R and ${Math.round(100 * (1 - d.share))}% sportsbooks, the mix that did best on past games. Only goalies and lineup news move them. Your verdicts are graded but don't move them yet. This record is separate from The Run Down and The Boss's Card.`));
}

/* null when there is no file yet; throws when it couldn't be reached */
export async function get(file, schema) { const r = await fetch(`${file}?v=${Date.now()}`, {cache: 'no-store'}); if (r.status === 404) return null; if (!r.ok) throw new Error(r.status); const d = await r.json(); return d?.schema === schema ? d : null; }
export async function start(root) { render(root, await get(FILE, 'SEL_SITE_GAME_LAB_V1')); }
