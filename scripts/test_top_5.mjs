/* node --test scripts/test_top_5.mjs : Top 5 Line Predictions order and rows, on made-up cards */
import test from 'node:test'; import assert from 'node:assert/strict'; import vm from 'node:vm'; import { readFileSync } from 'node:fs';
import { rowOf } from '../top-5.mjs';
const ctx = vm.createContext({ fetch: async () => ({ ok: false }), document: { getElementById: () => null }, location: { search: '', hash: '' }, URLSearchParams, setTimeout, console, Intl, Date });
ctx.window = ctx; vm.runInContext(readFileSync(new URL('../sel-engine-feed.js', import.meta.url), 'utf8'), ctx); const E = ctx.SEL_ENGINE;
const soon = new Date(Date.now() + 86400000).toISOString();
const g = (id, away, home, engine, market, x = {}) => ({ game_id: id, away, home, matchup: away + ' @ ' + home, kickoff_utc: soon, engine_pick: engine < 0 ? home : away, home_win_prob: engine < 0 ? 0.7 : 0.2, engine_home_spread: engine, market_home_spread: market, ...x });
const d = (sport, games, plays = []) => ({ sport, feed: { date: '2026-12-17', games, plays }, writeupFor: () => null }), facts = r => Object.fromEntries(r.facts);
test('plays first, then biggest gaps, five rows, missing card is empty', () => {
  const games = [g(1, 'A', 'B', -3, -3.5), g(2, 'C', 'D', -9, -3), g(3, 'E', 'F', 4, 1), g(4, 'G', 'H', -1, -1), g(5, 'I', 'J', -2, -4), g(6, 'K', 'L', 2, 1)];
  const r = E.top5(d('ncaaf', games, [{ game_id: 4, market: 'spread', team: 'H', line: -1, price: -110, tier: 'LEAN', ev: .02 }, { game_id: 1, market: 'ml', team: 'A', price: 150, tier: 'WAGER', ev: .05, market_prob: .41 }]));
  assert.equal(r.map(x => x.g.game_id).join(), '1,4,2,3,5'); assert.equal(E.top5({ feed: null }).length, 0);
});
test('football row: ATS side, ML chance, margin, edge, PASS', () => {
  const card = d('nfl', [g(1, 'SF', 'LAC', 12.7, 12.5)]), r = rowOf(card, E.top5(card)[0], E), f = facts(r);
  assert.deepEqual([r.pick, r.also, r.big, r.unit, r.tag, r.tone], ['SF -12.5', 'SF ML 80.0%', '0.2', 'EDGE', 'PASS', 'pass']); assert.equal(f['Projected margin'], 'SF by 12.7');
  const dog = d('nfl', [g(1, 'A', 'B', -3, -6.5)]), q = rowOf(dog, E.top5(dog)[0], E);
  assert.equal(q.pick, 'A +6.5'); assert.equal(q.also, 'B ML 70.0%'); assert.equal(facts(q)['Projected margin'], 'B by 3.0');
  const none = d('nfl', [g(1, 'A', 'B', -3, null)]), n = rowOf(none, E.top5(none)[0], E); assert.deepEqual([n.pick, n.big, n.unit], ['LINE PENDING', '—', '']);
});
test('a moneyline play shows its price and the win % that price needs', () => {
  const c = d('ncaaf', [g(1, 'A', 'B', 1, 3, { stars: 2 })], [{ game_id: 1, market: 'ml', team: 'A', price: 150, book: 'draftkings', tier: 'WAGER', ev: .05, market_prob: .41 }]), r = rowOf(c, E.top5(c)[0], E);
  assert.deepEqual([r.pick, r.also, r.tag, r.tone], ['A ML +150', 'B +3.0', 'WAGER', 'wager']); assert.equal(facts(r)['Win % needed'], '43.0%'); assert.equal(facts(r).Price, '+150 DraftKings');
});
test('hockey row', () => {
  const h = { game_id: 9, away: 'SJS', home: 'VGK', matchup: 'SJS @ VGK', puck_drop_utc: soon, engine_pick: 'VGK', rating: 'Clear Favourite', stars: 1, ml_win_prob: { away: .4378, home: .5622 }, puckline: { away: { line: 1.5, cover_prob: .6507 }, home: { line: -1.5, cover_prob: .3493 } } };
  const a = d('nhl', [h]), r = rowOf(a, E.top5(a)[0], E); assert.deepEqual([r.pick, r.also, r.big, r.unit, r.tag], ['VGK ML 56.2%', 'SJS +1.5 65.1%', '56.2%', 'WIN', 'CLEAR FAVOURITE ★']);
  const b = d('nhl', [h], [{ game_id: 9, market: 'puckline', team: 'SJS', line: 1.5, price: -122, tier: 'LEAN', model_prob: .6507, ev: .07 }]), p = rowOf(b, E.top5(b)[0], E);
  assert.deepEqual([p.pick, p.big, p.unit, p.tone], ['SJS +1.5 puck line -122', '65.1%', 'COVER', 'lean']);
  const c = d('nhl', [h], [{ game_id: 9, market: 'puckline', team: 'SJS', line: 1.5, price: -122, tier: 'WAGER', model_prob: .6507, blended_prob: .62, ev: .07 }]); assert.equal(rowOf(c, E.top5(c)[0], E).big, '62.0%');   // the final %, not the engine's own
});
test('NCAA football shows the final %, with MATRIX\'s own beside it; other sports and old cards are unchanged', async () => {
  const load = async (sport, game) => { ctx.fetch = async p => ({ ok: p.includes('/' + sport + '/latest.json'), json: async () => ({ date: soon.slice(0, 10), games: [structuredClone(game)], plays: [] }) }); const r = await E.load(sport); ctx.fetch = async () => ({ ok: false }); return r; };
  const uconn = g(1, 'CONN', 'FAU', 7.7, 1.5, { home_win_prob: .312, final_home_win_prob: .4675 });
  const c = await load('ncaaf', uconn), x = (c.feed || c.stale).games[0]; assert.deepEqual([x.home_win_prob, x.matrix_home_win_prob], [.4675, .312]);
  const old = await load('ncaaf', g(1, 'A', 'B', -3, -4)); assert.equal((old.feed || old.stale).games[0].home_win_prob, .7);
  const nfl = (await load('nfl', uconn)).feed.games[0]; assert.deepEqual([nfl.home_win_prob, nfl.matrix_home_win_prob], [.4675, .312]);
});
