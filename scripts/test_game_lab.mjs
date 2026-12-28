// node --test scripts/test_game_lab.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {pct, price, render, today, units, wl} from '../game-lab.mjs';

// just enough of a page to read the text back
class Node { constructor(tag) { this.tag = tag; this.kids = []; this._t = ''; this.classList = {add() {}}; } set textContent(t) { this._t = String(t); } get textContent() { return this._t + this.kids.map(k => typeof k === 'string' ? k : k.textContent).join(' '); }
  append(...k) { this.kids.push(...k); } replaceChildren(...k) { this.kids = k; } setAttribute() {} addEventListener() {} remove() {}
  all(tag) { return this.kids.flatMap(k => typeof k === 'string' ? [] : [...(k.tag === tag ? [k] : []), ...k.all(tag)]); } }
globalThis.document = {createElement: t => new Node(t)};

const bet = (o = {}) => ({market: 'ml', bet: 'WSH ML', odds: -155, need: .608, combined: .613, gap: .005, look: false, ...o});
const G = {game_id: '1', home: 'WSH', away: 'EDM', matchup: 'EDM @ WSH', start_utc: '2026-12-29T00:00:00Z', evaluated_utc: '2026-12-28T21:00:00Z', verdict: 'SUPPORT', goals: {numbers: [3.3, 2.81], combined: [3.35, 2.63]},
  facts: [{kind: 'OUT', team: 'EDM', name: 'C. McDavid', status: 'CONFIRMED', goals: ['EDM', -.2], note: 'newer than the card'}], bets: [bet({look: true, gap: .031}), bet({bet: 'EDM ML', odds: 130})]};
const none = ['Moneyline', 'Puck line', 'Total'].map(market => ({market, wins: 0, losses: 0, pushes: 0, units: 0}));
const D = {schema: 'SEL_SITE_GAME_LAB_V1', date: '2026-12-28', share: .15, look: .02, games: [G], results: [], record: {games: 0, error: [], line_followed: {yes: 0, of: 0}, best_sides: none, looks: none, verdicts: []}};
const NOW = Date.parse('2026-12-28T22:00:00Z'), show = (d, now = NOW) => { const r = new Node('main'); render(r, d, now); return r; };

test('numbers read plainly', () => {
  assert.deepEqual([pct(.6081), pct(null), price(130), price(-155), units(1.5), units(-2)], ['60.8%', '—', '+130', '-155', '+1.50u', '-2.00u']);
  assert.deepEqual([wl({wins: 3, losses: 2, pushes: 0}), wl({wins: 3, losses: 2, pushes: 1}), wl(none[0])], ['3-2', '3-2-1', '—']);
  assert.equal(today(Date.parse('2026-12-29T04:30:00Z')), '2026-12-28');       // 11:30 pm ET is still the 28th
});
test('tonight: game, research, bets and an empty record', () => {
  const t = show(D).textContent;
  for (const x of ['These are not picks', 'EDM @ WSH', 'your verdict: SUPPORT', 'Out: C. McDavid (EDM, confirmed)', '-0.20 goals for EDM', '+3.1', 'Nothing graded yet', '15% S1-R and 85% sportsbooks']) assert.ok(t.includes(x), x);
  assert.ok(!t.includes('Nothing yet today'));
});
test('an old slate is never shown as tonight', () => {
  const r = show(D, NOW + 864e5), t = r.textContent; assert.ok(t.includes('Nothing yet today') && t.includes('Last researched slate') && t.includes('Show 1 games from Dec 28')); assert.equal(r.all('details').length, 1);
});
test('before the first run the page still explains itself', () => { const t = show(null).textContent; assert.ok(t.includes('NHL Game Lab') && t.includes('Nothing yet today')); });
test('a graded record and results', () => {
  const rec = {games: 2, error: [{market: 'Moneyline', games: 2, books: .67, numbers: .671, combined: .66}], line_followed: {yes: 1, of: 2}, best_sides: [{market: 'Moneyline', wins: 1, losses: 1, pushes: 0, units: .2}, ...none.slice(1)], looks: none, verdicts: [{verdict: 'SUPPORT', games: 2, won: 1, expected: 1.2}]};
  const t = show({...D, record: rec, results: [{date: '2026-12-28', game_id: '1', matchup: 'EDM @ WSH', score: 'EDM 2, WSH 4', verdict: 'SUPPORT', goals: [3.35, 2.63], sides: [{market: 'ml', bet: 'WSH ML', odds: -155, need: .6, combined: .61, outcome: 'WIN', look: false}]}]}).textContent;
  for (const x of ['2 researched games graded', '1-1', '+0.20u', 'Yes in 1 of 2 (50%)', '0.6600', '1 of 2', 'EDM @ WSH: EDM 2, WSH 4', 'forecast EDM 2.63, WSH 3.35', 'WIN']) assert.ok(t.includes(x), x);
});
test('the site links to it', () => { for (const f of ['homepage-v14.html', 'rundown.html', 'nhl-game.mjs']) assert.ok(readFileSync(new URL('../' + f, import.meta.url), 'utf8').includes('game-lab.html'), f); });
