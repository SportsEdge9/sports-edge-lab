/* NHL Game Lab: S1-R + sportsbooks + the owner's research package, tracking only.
   Data: data/sel/game-lab/nhl.json (imported from sel-daily). Everything is shown as sent; nothing is recalculated here. */
const FILE = './data/sel/game-lab/nhl.json', ET = 'America/New_York';
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const link = (text, href) => { const a = el('a', '', text); a.href = href; return a; };
export const pct = x => x == null ? '—' : (100 * x).toFixed(1) + '%';
export const price = o => o == null ? '—' : o > 0 ? '+' + o : String(o);
export const units = u => (u > 0 ? '+' : '') + Number(u).toFixed(2) + 'u';
export const wl = r => r.wins + r.losses + r.pushes ? `${r.wins}-${r.losses}${r.pushes ? '-' + r.pushes : ''}` : '—';
export const today = now => new Intl.DateTimeFormat('en-CA', {timeZone: ET}).format(now);
const time = s => new Date(s).toLocaleTimeString('en-US', {timeZone: ET, hour: 'numeric', minute: '2-digit'}) + ' ET';
const day = d => new Date(d + 'T12:00:00Z').toLocaleDateString('en-US', {weekday: 'long', month: 'long', day: 'numeric', timeZone: 'UTC'});
const short = d => new Date(d + 'T12:00:00Z').toLocaleDateString('en-US', {month: 'short', day: 'numeric', timeZone: 'UTC'});
const logo = c => { const i = el('img'); i.src = `https://assets.nhle.com/logos/nhl/svg/${encodeURIComponent(c)}_light.svg`; i.alt = ''; i.width = i.height = 46; i.loading = 'lazy'; i.onerror = () => i.remove(); return i; };
const KIND = {GOALIE: 'Goalie', OUT: 'Out', IN: 'Back in', UP: 'Bigger role', DOWN: 'Smaller role'}, STATUS = {CONFIRMED: 'confirmed', EXPECTED: 'likely', UNCONFIRMED: 'unconfirmed'};

function table(caption, heads, rows) {
  const t = el('table', 'gx-table'), c = el('caption', '', caption), h = el('thead'), hr = el('tr'), b = el('tbody');
  for (const x of heads) { const th = el('th', '', x); th.scope = 'col'; hr.append(th); }
  for (const {cells, cls} of rows) { const tr = el('tr', cls || ''); cells.forEach((x, i) => { const d = el(i ? 'td' : 'th', '', x); if (!i) d.scope = 'row'; tr.append(d); }); b.append(tr); }
  h.append(hr); t.append(c, h, b); return t;
}
function card(title) { const s = el('section', 'gx-card'); s.append(el('h2', '', title)); return s; }

function game(g) {
  const s = card(g.matchup), n = g.goals.numbers, c = g.goals.combined, row = el('div', 'gl-goals');
  const team = (code, now, was) => { const d = el('div'); d.append(logo(code), el('b', '', now.toFixed(2)), el('small', '', `${code}, was ${was.toFixed(2)}`)); return d; };
  row.append(team(g.away, c[1], n[1]), el('i', '', 'expected goals'), team(g.home, c[0], n[0]));
  s.append(el('p', 'gx-note', [time(g.start_utc), g.verdict && `your verdict: ${g.verdict}`, `run ${time(g.evaluated_utc)}`].filter(Boolean).join(' · ')), row);
  if (g.facts.length) {
    const u = el('ul', 'gl-facts');
    for (const f of g.facts) {
      const li = el('li', '', `${KIND[f.kind] || f.kind}: ${f.name} (${f.team}, ${STATUS[f.status] || f.status})`), m = f.goals && Math.abs(f.goals[1]) >= .005 ? `${f.goals[1] > 0 ? '+' : ''}${f.goals[1].toFixed(2)} goals for ${f.goals[0]}. ` : '';
      li.append(el('small', '', m + f.note.charAt(0).toUpperCase() + f.note.slice(1))); u.append(li);
    }
    s.append(el('h3', '', 'What your research changed'), u);
  } else s.append(el('p', 'gx-note', 'No goalie or lineup news in the package was clear enough to use, so the numbers stand as they were.'));
  s.append(table('Every bet, best price first', ['Bet', 'Price', 'Implied', 'Combined', 'Gap'], g.bets.map(b => ({cls: b.look ? 'gl-look' : '', cells: [b.bet, price(b.odds), pct(b.need), pct(b.combined), (b.gap > 0 ? '+' : '') + (100 * b.gap).toFixed(1)]}))));
  s.append(link('Full game report ›', `nhl-pregame.html?game=${encodeURIComponent(g.game_id)}`));
  return s;
}

function record(d) {
  const r = d.record, s = card('The record'), tiles = (title, list) => { const x = el('div', 'gl-rec'); for (const m of list) { const t = el('div'); t.append(el('small', '', m.market), el('b', '', wl(m)), el('small', '', m.wins + m.losses ? units(m.units) : 'none yet')); x.append(t); } s.append(el('h3', '', title), x); };
  if (!r.games) { s.append(el('p', '', 'Nothing graded yet. The first results show the morning after the first package is sent before puck drop.')); return s; }
  s.append(el('p', '', `${r.games} researched game${r.games === 1 ? '' : 's'} graded.${r.games < 100 ? ' Too few to judge. About 100 gives a first read.' : ''}`));
  tiles('Best-priced side in every game', r.best_sides); s.append(el('p', 'gx-note', '1 unit each at the saved price, whether you bet it or not.'));
  tiles('Only those marked gold', r.looks);
  const f = r.line_followed; s.append(el('h3', '', 'Did the line follow your research?'), el('p', '', f.of ? `Yes in ${f.yes} of ${f.of} (${Math.round(100 * f.yes / f.of)}%). Staying above half over many games means your research finds things early.` : 'No line moves to compare yet.'));
  s.append(el('h3', '', 'Which numbers were closest?'), table('Forecast error, lower is better', ['Market', 'Books', 'Before research', 'With research'], r.error.map(e => ({cells: [e.market, e.books.toFixed(4), e.numbers.toFixed(4), e.combined.toFixed(4)]}))));
  if (r.verdicts.length) s.append(el('h3', '', "Your verdicts on S1-R's pick"), table('Games won against what the books expected', ['Verdict', 'Won', 'Expected'], r.verdicts.map(v => ({cells: [v.verdict, `${v.won} of ${v.games}`, v.expected.toFixed(1)]}))));
  return s;
}

function results(list) {
  const s = card('Game by game'), u = el('ul', 'gl-res'), more = el('button', 'gx-btn', 'Show more'); more.type = 'button';
  let shown = 0;
  const add = () => {
    for (const g of list.slice(shown, shown + 15)) {
      const li = el('li'), k = el('ul');
      li.append(el('strong', '', `${g.matchup}: ${g.score}`), el('small', '', [short(g.date), g.verdict && `your verdict: ${g.verdict}`, g.goals && `forecast ${g.matchup.split(' @ ')[0]} ${g.goals[1].toFixed(2)}, ${g.matchup.split(' @ ')[1]} ${g.goals[0].toFixed(2)}`].filter(Boolean).join(' · ')));
      for (const b of g.sides) { const x = el('li'); x.append(el('span', '', `${b.bet}${b.look ? ' (gold)' : ''}`), el('span', '', price(b.odds)), el('span', `gl-${b.outcome}`, b.outcome)); k.append(x); }
      li.append(k); u.append(li);
    }
    shown += 15; more.hidden = shown >= list.length;
  };
  more.addEventListener('click', add); add(); s.append(el('p', 'gx-note', 'The best-priced side in each market.'), u, more);
  return s;
}

export function render(root, d, now = Date.now()) {
  const top = el('nav', 'gx-top'), hero = el('header', 'gx-hero'), fresh = d?.games?.length && d.date === today(now);
  top.setAttribute('aria-label', 'Site navigation'); top.append(link('Home', 'homepage-v14.html'), link('NHL Pregame', 'nhl-pregame.html'), link('The Run Down', 'rundown.html?sport=nhl'));
  hero.append(el('h1', '', 'NHL Game Lab'), el('p', '', 'S1-R, the sportsbooks and your research, combined.'), el('p', '', 'Tracking only. These are not picks.'));
  root.classList.add('gl'); root.replaceChildren(top, hero);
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

export async function start(root) {
  let d = null;
  try { const r = await fetch(`${FILE}?v=${Date.now()}`, {cache: 'no-store'}); if (r.ok) d = await r.json(); else if (r.status !== 404) throw 0; if (d && d.schema !== 'SEL_SITE_GAME_LAB_V1') d = null; }
  catch { root.replaceChildren(el('p', '', "The Game Lab couldn't load. Check your connection and refresh.")); return; }
  render(root, d);
}
