// node --test scripts/test_ncaa_game.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, readdirSync} from 'node:fs';
import vm from 'node:vm';
const at = p => new URL('../' + p, import.meta.url), read = p => JSON.parse(readFileSync(at(p)));
const c = vm.createContext({Intl, Date, URLSearchParams, setTimeout, location:{hash:''}, document:{getElementById:() => null, createElement:() => ({style:{}, append(){}})}, fetch:async () => ({ok:false})});
c.window = c; vm.runInContext(readFileSync(at('sel-engine-feed.js'), 'utf8'), c); globalThis.SEL_ENGINE = c.SEL_ENGINE;
const {call} = await import('../nfl-game.mjs'), {books, early, find, moves, notes, qbs, research, table} = await import('../ncaa-game.mjs');

const G = (x = {}) => ({game_id:7, away:'DUKE', home:'TA&M', matchup:'DUKE @ TA&M', kickoff_utc:'2026-12-28T22:00:00Z', bowl:'Holiday Bowl', engine_pick:'TA&M', home_win_prob:.84, final_home_win_prob:.75, engine_home_spread:-15.3, market_home_spread:-10,
  market_home_ml:-355, market_away_ml:280, qb:'QBs (led last game): Dan Mahan / Noah Fifita', flags:['BOWL'], stars:0,
  qb_flags:["QB CHECK: confirm both starters: DUKE Dan Mahan (Dan Mahan led DUKE's last game, but Walker Eget led 11 of 12 this season), TA&M Noah Fifita"], ...x});

test('QB check names both, and the usual starter when someone else led the last game', () => {
  const [a, h] = qbs(G()); assert.deepEqual([a.name, a.flag, a.status], ['Dan Mahan', true, 'Led the last game, but Walker Eget led 11 of 12. Check who starts.']); assert.deepEqual([h.name, h.flag], ['Noah Fifita', false]);
  const both = qbs(G({qb_flags:["QB CHECK: DUKE A (A led DUKE's last game, but B led 6 of 12 this season), TA&M C (C led TA&M's last game, but D led 8 of 12 this season)"]})); assert.match(both[0].status, /B led 6/); assert.match(both[1].status, /D led 8/);
  assert.equal(qbs(G({qb:'QBs (last start): ? / X', qb_flags:[]}))[0].name, 'Not known'); assert.equal(qbs(G({qb:null}))[1].name, 'Not known');
});
test('odds: both books when sent, the one pair otherwise, never a made-up spread price', () => {
  const [a, h] = table(G(), 'ml'); assert.deepEqual([a.price.odds, h.price.odds, h.blended], [280, -355, .75]); assert.deepEqual([table(G(), 'spread')[0].price, table(G(), 'spread')[0].line, table(G(), 'spread')[1].edge], [null, 10, 5.3]);
  const m = {home_sp:[{book:'DK (ESPN)', line:-10, odds:-112}, {book:'FD', line:-9.5, odds:-114}], away_sp:[], home_ml:[], away_ml:[]}; const s = table(G({market:m}), 'spread')[1]; assert.deepEqual([s.line, s.price.book, s.edge], [-9.5, 'FanDuel', 5.8]);
  assert.equal(table(G({market_home_ml:null, market_away_ml:null}), 'ml')[0].price, null);
});
test('book names are spelled out', () => assert.deepEqual(['LEAN: OKST +2.5 -105 FD', 'X -110 DK (ESPN)', 'DK', 'BetMGM'].map(books), ['LEAN: OKST +2.5 -105 FanDuel', 'X -110 DraftKings', 'DraftKings', 'BetMGM']));
test('flags are said in plain words', () => {
  assert.equal(notes(G()).length, 2); assert.match(notes(G({flags:['CAUTION 10+', 'BOWL']}))[0], /no edge/); assert.deepEqual(notes(G({flags:[], bowl:null, final_home_win_prob:.83})), []);
});
test('research: this game only, its own date, verdict word not repeated', () => {
  const w = (date, matchup = 'DUKE @ TA&M') => ({date, saved_utc:date + 'T20:00:00Z', games:[{matchup, verdict:'CAUTION', text:'x', sections:{final_verdict:{text:'CAUTION — TA&M -5.5\n\nWait on the QB.\n\n---'}, boss_take:{text:'Good team.'}}}]});
  const r = research([w('2026-12-28', 'A @ B'), w('2026-12-26'), w('2026-12-20')], G()); assert.deepEqual([r.date, r.verdict, r.why, r.take], ['2026-12-26', 'CAUTION', ['TA&M -5.5', 'Wait on the QB.'], ['Good team.']]);
  assert.equal(research([w('2026-11-20')], G()), null); assert.equal(research([], G()), null);
});
test('a short market update keeps its verdict and brings back the fuller write-up', () => {
  const full = {date:'2026-12-26', saved_utc:'2026-12-26T20:00:00Z', games:[{matchup:'DUKE @ TA&M', verdict:'CAUTION', text:'x', sections:{final_verdict:{text:'CAUTION. Old reason.'}, boss_take:{text:'Good team.'}, inside_scoop:{text:'QB news.'}}}]};
  const short = verdict => ({date:'2026-12-28', saved_utc:'2026-12-28T19:00:00Z', games:[{matchup:'DUKE @ TA&M', verdict, text:'x', sections:{follow_money:{text:'Line moved.'}}}]});
  const r = research([full, short('SUPPORT')], G()); assert.deepEqual([r.verdict, r.why, r.take, r.scoop, r.money, r.date, r.from], ['SUPPORT', [], ['Good team.'], ['QB news.'], ['Line moved.'], '2026-12-28', '2026-12-26']);
  const same = research([full, short(null)], G()); assert.deepEqual([same.verdict, same.why], ['CAUTION', ['Old reason.']]); assert.equal(research([full], G()).from, null);
});
test('SNIPER picks and saved lines', () => {
  const s = {sniper_baselines:{monday:{run_at:'2026-12-28T11:50:56Z', games:[{game_id:7, tier:'EARLY', team:'TA&M', line:-8, price:-110, book:'DK (ESPN)', gap:7.3}], all_games:[{game_id:7, market_home_margin:8}]}}};
  assert.deepEqual(early(s, G()).map(x => [x.day, x.text, x.gap]), [['monday', 'TA&M -8 -110 DK (ESPN)', 7.3]]); assert.equal(moves(s, G()), 'Monday TA&M -8, on this card TA&M -10.'); assert.equal(moves(null, G()), '');
});
test('every saved card opens, and its edge matches the card', () => {
  const papers = readdirSync(at('data/sel/ncaaf/writeups/')).map(x => read('data/sel/ncaaf/writeups/' + x)), sn = read('data/sel/ncaaf/sniper.json'); let n = 0, m = 0;
  for (const f of readdirSync(at('data/sel/ncaaf/')).filter(x => /^2026|^latest/.test(x))) { const feed = read('data/sel/ncaaf/' + f);
    for (const g of feed.games) { const x = call(g, feed); assert.ok(x.title && ['WAGER', 'LEAN', 'PASS'].includes(x.tier), f); table(g, 'ml'); table(g, 'spread'); notes(g); moves(sn, g); assert.equal(qbs(g).length, 2); assert.equal(find(feed, String(g.game_id)), g);
      if (g.edge != null && x.line === (x.ats === g.home ? g.market_home_spread : -g.market_home_spread)) assert.ok(Math.abs(Math.abs(x.edge) - g.edge) < .11, g.matchup + x.edge + g.edge); if (research(papers, g)) m++; n++; } }
  assert.ok(n > 60 && m > 20, n + ' games, ' + m + ' with research');
});
