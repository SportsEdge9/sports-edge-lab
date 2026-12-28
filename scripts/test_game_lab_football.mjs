// node --test scripts/test_game_lab_football.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
class Node { constructor(tag) { this.tag = tag; this.kids = []; this._t = ''; this.classList = {add() {}}; } set textContent(t) { this._t = String(t); } get textContent() { return this._t + this.kids.map(k => typeof k === 'string' ? k : k.textContent).join(' '); }
  append(...k) { this.kids.push(...k); } replaceChildren(...k) { this.kids = k; } setAttribute() {} addEventListener() {} remove() {}
  all(tag) { return this.kids.flatMap(k => typeof k === 'string' ? [] : [...(k.tag === tag ? [k] : []), ...k.all(tag)]); } }
globalThis.document = {createElement:t => new Node(t)};
const {by, pick, render, upcoming} = await import('../game-lab-football.mjs');

const four = (engine, books, numbers, combined) => ({engine, books, numbers, combined});
const G = (x = {}) => ({game_id:'g1', home:'PHI', away:'HOU', matchup:'HOU @ PHI', start_utc:'2026-12-29T01:15:00Z', evaluated_utc:'2026-12-28T22:00:00Z', verdict:'CAUTION', margin:four(-6.1, -9.2, -9.1, -9.2), total:four(41.7, 37.6, 37.8, 37.8), far:false, qb_checked:['PHI'],
  bets:[{bet:'PHI +8.5', odds:-110, need:.5238, combined:.55, gap:.026, look:true}, {bet:'HOU to win', odds:-334, need:.77, combined:.75, gap:-.019, look:false}],
  facts:[{kind:'QB', team:'PHI', name:'Tanner McKee', status:'CONFIRMED', points:['PHI', -.29], note:'card had Joe Milton III'}, {kind:'OUT', team:'PHI', name:'Saquon Barkley', status:'CONFIRMED', points:null, note:'no reliable effect found for this position'}], ...x});
const none = ['Moneyline', 'Spread', 'Total'].map(market => ({market, wins:0, losses:0, pushes:0, units:0}));
const D = (x = {}) => ({schema:'SEL_SITE_FOOTBALL_LAB_V1', date:'2026-12-28', engine:'NFL-G1', share:.05, look:.02, games:[G()], results:[], record:{games:0, error:[], line_followed:{yes:0, of:0}, best_sides:none, looks:none, verdicts:[]}, ...x});
const NOW = Date.parse('2026-12-28T23:00:00Z'), show = (d, key = 'nfl', now = NOW) => { const r = new Node('main'); render(r, d, key, now); return r; };

test('a margin names the winner', () => assert.deepEqual([by(3.2, G()), by(-9.2, G()), by(0, G()), by(null, G())], ['PHI by 3.2', 'HOU by 9.2', 'Even', '—']));
test('a game: four views, what changed, who has no QB named, the bets', () => {
  const t = show(D()).textContent;
  for (const x of ['NFL Game Lab', 'These are not picks', 'Your verdict: ', 'NFL-G1 5%', 'Sportsbooks 95%', 'Both together', 'HOU by 6.1', 'With your research', 'HOU by 9.2', 'Total 37.8', 'Starting QB: Tanner McKee (PHI, confirmed)', '-0.3 points for PHI Card had Joe Milton III', 'Moved nothing: no reliable effect', 'named in your research for HOU.', '+2.6', 'Nothing graded yet', 'before kickoff', '5% NFL-G1 and 95% sportsbooks']) assert.ok(t.includes(x), x);
  assert.ok(!t.includes('shown no edge') && !t.includes('puck drop') && !t.includes('S1-R'));
});
test('college: no total column, and a warning far from the line', () => {
  const r = show(D({engine:'MATRIX', share:.2, games:[G({total:null, far:true})]}), 'ncaaf'), t = r.textContent; assert.ok(t.includes('NCAA Football Game Lab') && t.includes('MATRIX is 10 or more points off') && !/Total \d/.test(t));
});
test('played games fold away, and never read as upcoming', () => {
  assert.equal(upcoming(D(), NOW).length, 1); const r = show(D(), 'nfl', NOW + 864e5); assert.ok(r.textContent.includes('Nothing yet.') && r.textContent.includes('Show 1 game already played')); assert.equal(r.all('details').length, 1);
});
test('before the first run', () => assert.ok(show(null, 'ncaaf').textContent.includes('NCAA write-up is sent')));
test('results carry the forecast', () => {
  const t = show(D({record:{...D().record, games:1, verdicts:[{verdict:'CAUTION', games:1, won:1, expected:.7}]}, results:[{date:'2026-12-28', matchup:'HOU @ PHI', score:'HOU 24, PHI 13', verdict:'CAUTION', margin:four(1, 1, 1, -9.2), total:four(1, 1, 1, 37.8), sides:[{bet:'PHI +8.5', odds:-110, outcome:'LOSS', look:true}]}]})).textContent;
  for (const x of ['1 researched game graded', 'forecast HOU by 9.2, total 37.8', "Your verdicts on NFL-G1's pick", 'LOSS']) assert.ok(t.includes(x), x);
});
test('the homepage button opens the lab with the next game', () => {
  const at = (h, date = '2026-12-28') => ({date, games:[{start_utc:new Date(NOW + h * 36e5).toISOString()}]});
  assert.equal(pick({nfl:null, ncaaf:at(20), nhl:at(2)}, NOW), 'nhl'); assert.equal(pick({nfl:null, ncaaf:at(20), nhl:at(-1)}, NOW), 'ncaaf');
  assert.equal(pick({nfl:at(-90, '2026-12-24'), ncaaf:at(-3), nhl:null}, NOW), 'ncaaf'); assert.equal(pick({nfl:null, ncaaf:null, nhl:null}, NOW), 'nfl');
});
test('the site links to it', () => { for (const [f, s] of [['homepage-v14.html', 'today'], ['rundown.html', 'nfl'], ['nfl-game.mjs', 'nfl'], ['ncaa-game.mjs', 'ncaaf']]) assert.ok(readFileSync(new URL('../' + f, import.meta.url), 'utf8').includes('game-lab.html?sport=' + s), f); });
