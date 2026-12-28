/* NCAA Football Pregame Center: the games on THE MATRIX's card, and one clear page per game. Same layout as nfl-game.html.
   Every number is copied from the published feeds, never recalculated. Reads data/sel/ncaaf/ (game, odds, plays, QB CHECK), sniper.json (early picks
   and Monday/Tuesday lines) and writeups/ (the owner's research; the long version is THE SYNDICATE REPORT). */
import {call, parts, sniper as saved, table as rows, ui} from './nfl-game.mjs?v=20261228c';
const {DAY, card, clock, day, el, json, link, linesTable, num, odds, pct, say, spread} = ui;

const url = g => 'ncaa-game.html?game=' + g.game_id + '&date=' + day(g.kickoff_utc), P = './data/sel/ncaaf/';
export const books = t => t.replace(/\bDK(?: \(ESPN\))?(?=$|\.)/, 'DraftKings').replace(/\bFD(?=$|\.)/, 'FanDuel');
export const report = g => 'syndicate-report.html?game=' + g.game_id + '&date=' + day(g.kickoff_utc);
export const find = (feed, id) => (feed?.games || []).find(g => String(g.game_id) === String(id)) || null;

/* odds: DK and FD when the card sends them, else the one moneyline pair it always has. The engine column is the card's own edge at its line */
export function table(g, kind) {
  const m = g.market || {home_ml:[{odds:g.market_home_ml, book:''}], away_ml:[{odds:g.market_away_ml, book:''}]};
  return rows(g, m, kind).map(r => ({...r, price:r.price && {...r.price, book:books(r.price.book)}}));
}

/* the QB each rating rests on, and who usually started when that was someone else */
export function qbs(g) {
  const [a, h] = String(g.qb || '').replace(/^QBs \([^)]*\):\s*/, '').split(' / '), flags = (g.qb_flags || []).join(' ');
  return [['away', a], ['home', h]].map(([s, name]) => {
    const usual = flags.match(new RegExp("led " + g[s].replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + "'s last game, but (.+?) led (\\d+) of (\\d+) this season"));
    return {team:g[s], name:name && name !== '?' ? name : 'Not known', flag:!!usual, status:usual ? 'Led the last game, but ' + usual[1] + ' led ' + usual[2] + ' of ' + usual[3] + '. Check who starts.' : 'Led the last game. Check that he starts.'};
  });
}

/* the card's flags in plain words */
export function notes(g) {
  const f = g.flags || [], own = num(g.home_win_prob) && num(g.final_home_win_prob) ? g.engine_pick === g.home ? g.home_win_prob - g.final_home_win_prob : g.final_home_win_prob - g.home_win_prob : null, out = [];
  if (f.includes('EDGE 7-10')) out.push("In MATRIX's proven range: 7 to 10 points off the line.");
  if (f.includes('CAUTION 10+')) out.push('Caution: MATRIX is 10 or more points off the line. That range has shown no edge.');
  if (f.includes('SHORT DOG')) out.push('MATRIX picks a small underdog to win outright.');
  if (g.bowl) out.push('Bowl game: MATRIX has trailed the market in bowls, so LEAN is the most it can be.');
  if (num(own) && own >= .05) out.push("MATRIX's own win % runs high here. Use blended.");
  return out;
}

/* SNIPER's file holds one week: early picks, and the line at each save */
const baselines = s => ({sniper_baselines:Object.fromEntries(Object.entries(s?.sniper_baselines || {}).map(([d, b]) => [d, {...b, games:(b.games || []).map(p => ({...p, model_lean_pts:p.gap}))}]))});
export const early = (s, g) => saved(baselines(s), g);
export function moves(s, g) {
  const out = ['monday', 'tuesday'].flatMap(d => { const x = s?.sniper_baselines?.[d]?.all_games?.find(y => y.game_id === g.game_id); return num(x?.market_home_margin) ? [say(d) + ' ' + g.home + ' ' + spread(-x.market_home_margin)] : []; });
  return out.length && num(g.market_home_spread) ? [...out, 'on this card ' + g.home + ' ' + spread(g.market_home_spread)].join(', ') + '.' : '';
}

/* the newest write-up on this game from the ten days before kickoff. Its own date is shown, since a bowl line can move a long way.
   A short update (only the market, say) keeps its verdict and date; the parts it left out come from the write-up before it, with that date */
export function research(writeups, g) {
  const at = Date.parse(g.kickoff_utc), all = writeups.filter(x => x?.games && Date.parse(x.date + 'T17:00:00Z') > at - 10 * DAY && Date.parse(x.date + 'T17:00:00Z') < at + DAY)
    .sort((a, b) => b.date.localeCompare(a.date) || Date.parse(b.saved_utc) - Date.parse(a.saved_utc)).map(x => ({date:x.date, n:x.games.find(y => y.matchup === g.matchup && y.text)})).filter(x => x.n);
  if (!all.length) return null;
  const {n, date} = all[0], s = {...n.sections}, held = n.verdict ? n : all.find(x => x.n.verdict)?.n; let from = null;
  if (Object.keys(s).length) for (const k of ['boss_take', 'inside_scoop', 'follow_money', 'final_verdict']) {
    if (s[k]?.text || (k === 'final_verdict' && n.verdict)) continue;       // an old reason must not explain a new verdict
    const old = all.slice(1).find(x => x.n.sections?.[k]?.text); if (old) { s[k] = old.n.sections[k]; from = !from || old.date < from ? old.date : from; }
  }
  const text = k => s[k]?.text ? parts(s[k].text).flatMap(p => p.label ? [p.label + ': ' + p.text.join(' ')] : p.text) : [];
  const why = text('final_verdict').map((t, i) => i ? t : t.replace(/^(?:VERDICT:\s*)?(?:SUPPORT|CAUTION|AGAINST)\b[\s.:—–-]*/i, '')).filter(Boolean);
  return {verdict:held?.verdict || null, why, take:text('boss_take'), scoop:text('inside_scoop'), money:text('follow_money'), rest:Object.keys(s).length ? [] : parts(n.text), date, from};
}

/* ---------------------------------------------------------------- page */
const S = () => globalThis.SEL_ENGINE;
const logo = (g, s) => { const n = S().teamLogo('ncaaf', g[s], g[s + '_team_id']); n.alt = ''; if (n.tagName !== 'IMG') return el('span'); n.onerror = () => n.remove(); return n; };
const title = (g, s) => (g[s + '_rank'] ? '#' + g[s + '_rank'] + ' ' : '') + (g[s + '_name'] || g[s]);

function gamePage(root, feed, g, sn, writeups) {
  const c = call(g, feed), r = research(writeups, g), picks = early(sn, g), move = moves(sn, g), over = Date.parse(g.kickoff_utc) <= Date.now();
  const top = el('nav', undefined, 'gx-top'); top.append(link('‹ NCAA games', 'ncaa-game.html'), link('Game Lab', 'game-lab.html?sport=ncaaf'), link('SNIPER', 'sniper.html'), link('Home', 'homepage-v14.html'));
  const hero = el('header', undefined, 'gx-hero'), teams = el('div', undefined, 'gx-teams gx-college');
  for (const s of ['away', 'home']) { const d = el('div'); d.append(logo(g, s), el('strong', title(g, s))); if (g[s + '_record']) d.append(el('small', g[s + '_record'])); teams.append(d); if (s === 'away') teams.append(el('span', '@')); }
  hero.append(el('h1', 'NCAA Football Pregame'), teams, el('p', clock(g.kickoff_utc) + (over ? '. Started.' : ''))); if (g.bowl) hero.append(el('p', g.bowl)); if (g.venue) hero.append(el('p', g.venue, 'gx-note'));

  const box = el('section', undefined, 'gx-call gx-' + c.tier.toLowerCase()), facts = el('dl', undefined, 'gx-facts');
  const fact = (k, v, note) => { const d = el('div'); d.append(el('dt', k), el('dd', v)); if (note) d.append(el('dd', note, 'gx-sub')); facts.append(d); };
  fact('To win', c.ml || '—', num(g.final_home_win_prob) ? (c.winProb < .5 ? 'Sportsbooks favor ' + (c.ml === g.home ? g.away : g.home) + '. ' : '') + pct(c.winProb) + ' blended, MATRIX alone ' + pct(c.own) : 'MATRIX alone ' + pct(c.own) + '. No blended % without a line');
  fact('Spread side', c.ats ? c.ats + ' ' + spread(c.line) : 'Not available', c.ats && num(c.margin) ? 'MATRIX has ' + c.ats + (c.margin > 0 ? ' winning by ' + c.margin : c.margin < 0 ? ' losing by ' + -c.margin : ' in a tie') + ': ' + spread(c.edge) + ' pts vs the line' : '');
  box.append(el('strong', books(c.title) + (g.stars ? ' ' + '★'.repeat(g.stars) : '')), facts);
  const more = (feed.plays || []).filter(p => p.game_id === g.game_id).map(p => p.tier + ': ' + p.team + ' ' + (p.market === 'ml' ? 'to win' : spread(p.line)) + ' ' + odds(p.price)); if (more.length > 1) box.append(el('p', 'Both plays: ' + more.join(', ') + '.'));
  for (const e of picks) box.append(el('p', 'SNIPER, ' + say(e.day) + ': ' + books(e.text) + (num(e.gap) ? '. MATRIX was ' + e.gap.toFixed(1) + ' pts off that line' : '') + '.'));
  for (const n of notes(g)) box.append(el('p', n, 'gx-note'));
  if (r?.verdict) { const p = el('p'); p.append(el('span', 'Your research: '), el('b', r.verdict, 'gx-v-' + r.verdict.toLowerCase())); box.append(p); }

  const g2 = el('div', undefined, 'gx-goalies'); for (const x of qbs(g)) { const d = el('div'); d.append(el('small', x.team), el('b', x.name), el('i', x.status, x.flag ? 'gx-warn' : '')); g2.append(d); }
  const qc = card('QB check', el('p', "MATRIX rates each team as it last played. It can't see an opt-out, injury or transfer. If either starter changed, don't trust its number.", 'gx-warnbox'), g2);
  const odd = card('Odds and win chance', linesTable(table(g, 'ml'), 'ml'), linesTable(table(g, 'spread'), 'spread'),
    !g.market && num(g.market_home_ml) && el('p', 'This card saved the spread without its price.', 'gx-note'),
    el('p', "Implied is the win % the odds need. Blended is the sportsbooks' own fair number. Engine is how many points MATRIX likes that side by at that line. It isn't a win chance.", 'gx-note'),
    move && el('p', 'Spread: ' + move), num(g.engine_total) && el('p', 'Projected total: ' + g.engine_total + ' points. For information only.', 'gx-note'));

  const res = card('Your research'), put = (h, list) => { if (list.length) { if (h) res.append(el('h3', h)); list.forEach(t => res.append(el('p', t))); } };
  if (r) {
    if (r.verdict) res.append(el('h3', 'Verdict: ' + r.verdict)); put('', r.why); put("The Boss's Take", r.take); put('The Inside Scoop', r.scoop); if (r.from || !(r.why.length + r.take.length + r.scoop.length)) put('Follow the Money', r.money); r.rest.forEach(p => put(p.label, p.text));
    const on = d => new Date(d + 'T17:00:00Z').toLocaleDateString('en-US', {timeZone:'America/New_York', month:'short', day:'numeric'});
    res.append(el('p', (r.from ? 'Verdict and update from ' + on(r.date) + ', the rest from ' + on(r.from) : 'Written ' + on(r.date)) + '. Check its line and price against the ones above.', 'gx-note'));
  } else res.append(el('p', 'No research posted for this game yet. It shows here after you post WEBSITE COPY.', 'gx-note'));
  const syn = link('', report(g), 'gx-syn'), img = el('img'); img.src = './assets/syndicate/syndicate-button-compact.webp'; img.alt = 'Open The Syndicate Report'; syn.append(img); res.append(syn);
  root.replaceChildren(top, hero, box, qc, odd, res, link('Injuries, weather and live stats ›', 'nfl-schedule.html?sport=CFB&selgame=' + g.game_id + '#games', 'gx-more'), el('p', 'Card run ' + clock(feed.generated_utc) + '. Prices are from that run, not live.', 'gx-foot'));
  document.title = g.matchup + ' | NCAA Football Pregame | Sports Edge Lab';
}

function listPage(root, feed, sn, begun, note, past) {
  const top = el('nav', undefined, 'gx-top'); top.append(link('‹ Home', 'homepage-v14.html'), link('Game Lab', 'game-lab.html?sport=ncaaf'), link('SNIPER', 'sniper.html'), link('Full schedule', 'nfl-schedule.html?sport=CFB#games'));
  const hero = el('header', undefined, 'gx-hero'); hero.append(el('h1', 'NCAA Football Pregame'), el('p', past ? 'Card from ' + feed.date + '.' : 'The card covers the next three days. Tap a game to open it.')); if (note) hero.append(el('p', note));
  const ul = el('ul', undefined, 'gx-list'), byTime = (a, b) => Date.parse(a[0].kickoff_utc) - Date.parse(b[0].kickoff_utc);
  for (const [g, f] of [...begun, ...feed.games.map(g => [g, feed])].sort(byTime)) {
    const c = call(g, f), li = el('li'), a = link('', url(g)), t = el('span', undefined, 'gx-pair'), on = Date.parse(g.kickoff_utc) <= Date.now(), h = g.final_home_win_prob; t.append(logo(g, 'away'), el('b', g.away), el('i', '@'), logo(g, 'home'), el('b', g.home));
    a.append(t, el('span', on ? 'STARTED' : c.tier + (g.stars ? ' ' + '★'.repeat(g.stars) : ''), 'gx-tag gx-' + (on ? 'pass' : c.tier.toLowerCase())), el('span', clock(g.kickoff_utc) + (num(g.market_home_spread) ? ' · ' + g.home + ' ' + spread(g.market_home_spread) : ''), 'gx-when'),
      el('span', (num(h) ? 'Blended: ' + g.away + ' ' + pct(1 - h) + ' · ' + g.home + ' ' + pct(h) : 'No line yet') + (early(sn, g).length ? ' · SNIPER pick' : ''), 'gx-when'));
    if (qbs(g).some(q => q.flag)) a.append(el('span', "QB check: the usual starter didn't lead the last game", 'gx-when gx-warn')); li.append(a); ul.append(li);
  }
  const seen = new Set(feed.games.map(g => g.game_id)), later = past ? [] : Object.entries(sn?.sniper_baselines || {}).flatMap(([d, b]) => (b.games || []).filter(p => !seen.has(p.game_id) && Date.parse(p.kickoff_utc) > Date.now()).map(p => [d, p]));
  const soon = later.length ? card('SNIPER picks later this week', ...later.map(([d, p]) => el('p', say(d) + ': ' + p.team + ' ' + spread(p.line) + ' ' + odds(p.price) + ', ' + p.matchup + ', ' + clock(p.kickoff_utc) + (p.caution ? '. ' + say(p.caution.split('; ')[0]) : '') + '.'))) : '';
  const jump = el('label', 'Earlier cards ', 'gx-date'), pick = el('input'); pick.type = 'date'; pick.max = day(Date.now()); pick.min = '2026-12-11'; pick.value = feed.date;
  pick.addEventListener('change', () => { if (pick.value) location.href = 'ncaa-game.html?date=' + pick.value; }); jump.append(pick);
  root.replaceChildren(...[top, hero, ul, soon, jump].filter(Boolean));
}

export async function boot(root) {
  const q = new URLSearchParams(location.search), id = q.get('game'), date = /^\d{4}-\d{2}-\d{2}$/.test(q.get('date') || '') ? q.get('date') : null, today = day(Date.now());
  const back = (from, n) => Array.from({length:n}, (_, i) => day(Date.parse(from + 'T17:00:00Z') - i * DAY)), files = days => Promise.all(days.map(d => json(P + d + '.json')));
  const [latest, sn] = await Promise.all([json(P + 'latest.json'), json(P + 'sniper.json')]); if (!latest?.games) return ui.fail(root, 'NCAA');
  /* a new card leaves out games that have started: they come from the last card that had them */
  const home = async note => { const seen = new Set(latest.games.map(g => g.game_id)), begun = [];
    for (const f of await files(back(today, 2))) for (const g of f?.games || []) if (!seen.has(g.game_id) && day(g.kickoff_utc) === today) { seen.add(g.game_id); begun.push([g, f]); }
    listPage(root, latest, sn, begun, note); };
  if (!id && !date) return home();
  if (!id) { const old = (await files(back(date, 7))).find(f => f?.games?.length); return old ? listPage(root, old, null, [], old.date === date ? '' : 'The last one on or before ' + date + '.', true) : home('No card saved for that week.'); }
  const feed = find(latest, id) ? latest : (await files(back(date || today, 8))).find(f => find(f, id)), g = find(feed, id);
  if (!g) return home("That game isn't on the card yet. MATRIX runs a game about three days before kickoff.");
  const days = back(day(Date.parse(g.kickoff_utc)), 11).filter(d => d <= today);
  gamePage(root, feed, g, sn, (await Promise.all(days.map(d => json(P + 'writeups/' + d + '.json')))).filter(Boolean));
}
