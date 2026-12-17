/* node --test scripts/test_market_movers.mjs : Market Movers math on made-up lines */
import test from 'node:test'; import assert from 'node:assert/strict';
import { moveOf, rankMoves, sizeText, sportMoves, tagOf } from '../market-movers.mjs';
const NOW = Date.parse('2026-12-17T13:00:00Z');
const ev = (a, h, sp, open, x = {}) => ({ id: a + h, date: '2026-12-20T18:00Z', status: { type: { state: 'pre' } }, competitions: [{ competitors: [{ homeAway: 'home', team: { id: '1', abbreviation: h } }, { homeAway: 'away', team: { id: '2', abbreviation: a } }],
  odds: [{ provider: { name: 'DraftKings' }, spread: Number(sp), pointSpread: { home: { open: { line: open }, close: { line: sp } } }, moneyline: { home: { open: { odds: '-142' }, close: { odds: '+484' } }, away: { open: { odds: '+120' }, close: { odds: '-670' } } }, total: { over: { open: { line: 'o47.5' }, close: { line: 'o50.5' } } } }] }], ...x });
const base = (id, line, book = 'draftkings') => ({ game_id: id, kickoff: '2026-12-20T18:00', lines: { home_sp: [{ book: 'fanduel', line: 99 }, { book, line }] } });
const feed = { games: [], sniper_baselines: { monday: { date: '2026-12-14', market_lines: [base('2026_15_JAX_HOU', 3), base('2026_15_SEA_PHI', 10), base('2026_15_SF_LAC', 12.5), base('2026_15_ATL_WAS', -6)] } } };
const row = m => [m.away + '@' + m.home, m.fromText, m.toText, sizeText(m).join(' '), m.up ? 'up' : 'down', tagOf(m)].join(' | ');
test('NFL runs from the SNIPER Monday line, not the old opener', () => {
  const r = sportMoves('nfl', [ev('JAX', 'HOU', '-3.5', '-3'), ev('SEA', 'PHI', '+11.5', '-1.5'), ev('SF', 'LAC', '+11.5', '-2.5'), ev('ATL', 'WSH', '-6', '-3.5')], feed, NOW);
  assert.deepEqual(r.moves.map(row), ['JAX@HOU | JAX -3.0 | HOU -3.5 | 6.5 PTS | up | ACTIVE MOVE', 'SEA@PHI | SEA -10.0 | SEA -11.5 | 1.5 PTS | up | MARKET MOVE', 'SF@LAC | SF -12.5 | SF -11.5 | 1.0 PT | down | MARKET MOVE']);
  assert.equal(r.moves[0].fromName, 'Monday line'); assert.equal(r.games, 4);
});
test('a baseline from another meeting is not used', () => {
  const f = structuredClone(feed); f.sniper_baselines.monday.market_lines[0].kickoff = '2026-11-01T18:00';
  assert.equal(sportMoves('nfl', [ev('JAX', 'HOU', '-3.5', '-3')], f, NOW).moves[0].fromText, 'HOU -3.0');
});
test("without ESPN, the engine card's line is compared with Monday's engine card, not one book", () => {
  const f = structuredClone(feed); f.sniper_baselines.monday.fair = [{ game_id: '2026_15_ATL_WAS', spread_line: -5.5 }, { game_id: '2026_15_SEA_PHI', spread_line: 10 }];
  f.games = [['ATL', 'WAS', -5.5], ['SEA', 'PHI', 11], ['SF', 'LAC', 11]].map(([away, home, market_home_spread]) => ({ game_id: away, away, home, market_home_spread, kickoff_utc: '2026-12-20T18:00:00Z' }));
  assert.deepEqual(sportMoves('nfl', [], f, NOW).moves.map(row), ['SEA@PHI | SEA -10.0 | SEA -11.0 | 1.0 PT | up | MARKET MOVE']);
});
test('started, finished and lineless games are left out', () => {
  assert.equal(sportMoves('nfl', [ev('JAX', 'HOU', '-3.5', '-3', { status: { type: { state: 'in' } } }), ev('SEA', 'PHI', '+9', '+1', { date: '2026-12-17T12:00Z' })], null, NOW).games, 0);
  const e = ev('A', 'B', '1', '2'); delete e.competitions[0].odds; assert.equal(sportMoves('ncaab', [e], null, NOW).moves.length, 0);
});
test("pick'em, college opener", () => {
  assert.equal(row(sportMoves('ncaaf', [ev('CIN', 'ALA', '-16.5', 'PK')], null, NOW).moves[0]), "CIN@ALA | PICK'EM | ALA -16.5 | 16.5 PTS | up | ACTIVE MOVE");
});
test('NHL uses moneyline cents, also across even money, and the feed backs ESPN up', () => {
  const q = (home_ml, away_ml) => ({ home_ml, away_ml, sp: null, total: null }), g = (o, n) => moveOf({ sport: 'nhl', id: '1', home: 'VGK', away: 'SJS', kickoff: '', open: o, now: n });
  assert.equal(row(g(q(-120, 100), q(-145, 122))), 'SJS@VGK | VGK -120 | VGK -145 | 25 ¢ | up | MARKET MOVE');
  const f = g(q(-110, -105), q(105, -125)); assert.equal(f.flip, true); assert.equal(row(f), 'SJS@VGK | SJS -105 | SJS -125 | 20 ¢ | up | ACTIVE MOVE');
  assert.equal(g(q(-120, 100), q(-120, 100)), null);
  const m = { home_ml: [{ book: 'draftkings', odds: -250, open_odds: -245 }], away_ml: [{ book: 'draftkings', odds: 205, open_odds: 200 }] };
  assert.equal(sizeText(sportMoves('nhl', [], { games: [{ game_id: 1, away: 'SJS', home: 'VGK', puck_drop_utc: '2026-12-18T03:00:00Z', market: m }] }, NOW).moves[0]).join(''), '5¢');
});
test('biggest first', () => assert.deepEqual(rankMoves([{ weight: 1, id: 'a', kickoff: '' }, null, { weight: 2, id: 'b', kickoff: '' }]).map(x => x.id), ['b', 'a']));
