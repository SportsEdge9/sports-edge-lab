/* Football Game Lab (NFL and NCAA football): engine + sportsbooks + the owner's research package, tracking only.
   Data: data/sel/game-lab/nfl.json and ncaaf.json (imported from sel-daily). Everything is shown as sent; nothing is recalculated here. */
import {beaker, betTable, card, el, factList, foot, frame, get, panel, record, results, today, when} from './game-lab.mjs?v=20261228d';
export const SPORTS = {
  nfl: {name:'NFL', engine:'NFL-G1', page:'nfl-game.html', back:'NFL Pregame'},
  ncaaf: {name:'NCAA Football', engine:'MATRIX', page:'ncaa-game.html', back:'NCAA Pregame'},
};
const KIND = {QB:'Starting QB', OUT:'Out', IN:'Back in', WIND:'Wind'};
/* margins are home minus away */
export const by = (m, g) => m == null ? '—' : Math.abs(m) < .05 ? 'Even' : `${m > 0 ? g.home : g.away} by ${Math.abs(m).toFixed(1)}`;
export const upcoming = (d, now) => (d?.games || []).filter(g => Date.parse(g.start_utc) > now - 5 * 36e5);

function game(g, S, ids, share) {
  const t = g.total;
  const logo = side => { try { const n = globalThis.SEL_ENGINE?.teamLogo(S === SPORTS.nfl ? 'nfl' : 'ncaaf', g[side], ids[g.game_id]?.[side]); if (n?.tagName === 'IMG') { n.alt = ''; n.onerror = () => n.remove(); return n; } } catch { /* the codes are enough */ } return ''; };
  const [box, s] = panel(g, [logo('away'), logo('home')], when(g.start_utc)), total = k => t ? `Total ${t[k] == null ? '—' : t[k].toFixed(1)}` : '';
  /* the mix: how full each beaker is = its share of the numbers */
  const mix = el('div', 'gl-mix'), out = el('div', 'gl-out');
  for (const [label, k, fill, sub] of [[S.engine, 'engine', share, `${Math.round(100 * share)}%`], ['Sportsbooks', 'books', 1 - share, `${Math.round(100 * (1 - share))}%`], ['Both', 'numbers', 1, 'together']]) { const d = el('div'); d.append(beaker(fill), el('small', '', label), el('small', '', sub), el('b', '', by(g.margin[k], g))); if (t) d.append(el('small', '', total(k))); mix.append(d); }
  out.append(el('small', '', 'With your research'), el('b', '', by(g.margin.combined, g))); if (t) out.append(el('span', '', total('combined')));
  s.append(mix, out);
  if (g.far) s.append(el('p', 'gx-warnbox', `${S.engine} is 10 or more points off the line. That has shown no edge on past games, so nothing here is marked gold.`));
  const unnamed = [g.away, g.home].filter(x => !(g.qb_checked || []).includes(x));
  if (g.facts.length) s.append(el('h3', '', 'What your research changed'), factList(g.facts, f => {
    const m = f.points && Math.abs(f.points[1]) >= .05 ? (f.kind === 'WIND' ? `${f.points[1] > 0 ? '+' : ''}${f.points[1].toFixed(1)} points on the total. ` : `${f.points[1] > 0 ? '+' : ''}${f.points[1].toFixed(1)} points for ${f.points[0]}. `) : f.points ? 'Moved it less than 0.1 points. ' : 'Moved nothing: ';
    return [f.kind === 'WIND' ? `Wind: ${f.name}` : null, m];
  }, KIND)); else s.append(el('p', 'gx-note', 'No quarterback or lineup news in the package was clear enough to use, so the numbers stand as they were.'));
  if (unnamed.length) s.append(el('p', 'gx-note', `No starting QB named in your research for ${unnamed.join(' or ')}.`));
  s.append(betTable(g.bets), foot(g, `${S.page}?game=${encodeURIComponent(g.game_id)}&date=${today(new Date(g.start_utc))}`));
  return box;
}

export function render(root, d, key, now = Date.now(), ids = {}) {
  const S = SPORTS[key], soon = upcoming(d, now), old = (d?.games || []).filter(g => !soon.includes(g));
  frame(root, key, `${S.name} Game Lab`, `${S.engine}, the sportsbooks and your research, combined.`, [S.back, S.page]);
  if (!soon.length) { const s = card('Upcoming games'); s.append(el('p', '', `Nothing yet. Games show up here a few minutes after your ${S.name === 'NFL' ? 'NFL' : 'NCAA'} write-up is sent, if it's sent before kickoff.`)); root.append(s); }
  if (!d) return;
  if (d.games.length) root.append(el('p', 'gx-note', `Implied is the break-even chance at the price. Combined is the chance with your research in. Gap is Combined minus Implied. Gold means ${Math.round(100 * d.look)} points or more.`));
  for (const g of soon) root.append(game(g, S, ids, d.share));
  if (old.length) { const x = el('details', 'gx-card'); x.append(el('summary', '', `Show ${old.length} game${old.length === 1 ? '' : 's'} already played`)); for (const g of old) x.append(game(g, S, ids, d.share)); root.append(x); }
  root.append(record(d, S.engine, 'kickoff'));
  if (d.results.length) root.append(results(d.results, g => g.margin && `forecast ${by(g.margin.combined, {away:g.matchup.split(' @ ')[0], home:g.matchup.split(' @ ')[1]})}${g.total ? `, total ${g.total.combined.toFixed(1)}` : ''}`));
  root.append(el('p', 'gx-foot', `The numbers are ${Math.round(100 * d.share)}% ${S.engine} and ${Math.round(100 * (1 - d.share))}% sportsbooks, the mix that did best on past games. The gain over the books alone was small and isn't proven. Starting QBs move them most${key === 'nfl' ? '; most other news is already in the line' : '. Other injuries are listed but not counted, since there is no free data to size them'}. Your verdicts are graded but don't move them yet. This record is separate from The Run Down and The Boss's Card.`));
}

/* the homepage button: the lab whose next game starts soonest, so it never lands on an empty tab while another has games */
export function pick(feeds, now = Date.now()) {
  const next = key => Math.min(...(feeds[key]?.games || []).map(g => Date.parse(g.start_utc)).filter(t => t > now)), keys = ['nfl', 'ncaaf', 'nhl'];
  const best = keys.reduce((a, b) => next(b) < next(a) ? b : a); if (Number.isFinite(next(best))) return best;
  return keys.reduce((a, b) => (feeds[b]?.date || '') > (feeds[a]?.date || '') ? b : a);
}
export async function current() {
  const one = (key, schema) => get(`./data/sel/game-lab/${key}.json`, schema).catch(() => null), F = 'SEL_SITE_FOOTBALL_LAB_V1';
  const [nfl, ncaaf, nhl] = await Promise.all([one('nfl', F), one('ncaaf', F), one('nhl', 'SEL_SITE_GAME_LAB_V1')]); return pick({nfl, ncaaf, nhl});
}

export async function start(root, key) {
  const [d, latest] = await Promise.all([get(`./data/sel/game-lab/${key}.json`, 'SEL_SITE_FOOTBALL_LAB_V1'), fetch(`./data/sel/${key}/latest.json?v=${Date.now()}`, {cache:'no-store'}).then(r => r.ok ? r.json() : null).catch(() => null)]);
  render(root, d, key, Date.now(), Object.fromEntries((latest?.games || []).map(g => [g.game_id, {home:g.home_team_id, away:g.away_team_id}])));
}
