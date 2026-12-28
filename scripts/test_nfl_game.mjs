// node --test scripts/test_nfl_game.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, readdirSync} from 'node:fs';
import vm from 'node:vm';
const at = p => new URL('../' + p, import.meta.url), read = p => JSON.parse(readFileSync(at(p)));
const c = vm.createContext({Intl, Date, URLSearchParams, setTimeout, location:{hash:''}, document:{getElementById:() => null, createElement:() => ({style:{}, append(){}})}, fetch:async () => ({ok:false})});
c.window = c; vm.runInContext(readFileSync(at('sel-engine-feed.js'), 'utf8'), c); globalThis.SEL_ENGINE = c.SEL_ENGINE;
const {best, call, find, gameProps, market, moves, parts, qb, research, sniper, table} = await import('../nfl-game.mjs');

const G = (x = {}) => ({game_id:'2026_17_BAL_CIN', away:'BAL', home:'CIN', matchup:'BAL @ CIN', kickoff_utc:'2027-01-01T01:15:00Z', engine_pick:'CIN', home_win_prob:.768, final_home_win_prob:.7831,
  engine_home_spread:-9, market_home_spread:-7.5, engine_total:48.8, market_total:51.5, qb:'Jacoby Brissett @ Joe Burrow', qb_flags:[], ...x});
const sp = (book, line, odds) => ({book, line, odds}), LINES = {home_ml:[sp('draftkings', null, -445), sp('fanduel', null, -430)], away_ml:[sp('draftkings', null, 347)], home_sp:[sp('draftkings', -7.5, -105), sp('fanduel', -7, -115)], away_sp:[sp('draftkings', 7.5, -104), sp('fanduel', 7, 100)]};

test('odds: the most points first, then price. Engine points use that same line', () => {
  assert.deepEqual(best(LINES.home_sp), {odds:-115, book:'FanDuel', line:-7});
  const [a, h] = table(G(), LINES, 'spread'); assert.deepEqual([a.line, a.edge, h.line, h.edge, h.blended], [7.5, -1.5, -7, 2, null]);
  const [ma, mh] = table(G(), LINES, 'ml'); assert.deepEqual([mh.price.odds, mh.implied.toFixed(3), mh.blended, ma.blended.toFixed(4)], [-430, '0.811', .7831, '0.2169']);
  const [n] = table(G(), null, 'spread'); assert.deepEqual([n.price, n.implied, n.line, n.edge], [null, null, 7.5, -1.5]);
});
test('odds come from this card, or a SNIPER save from the same run, never older', () => {
  const b = d => ({run_at:d, market_lines:[{game_id:G().game_id, lines:{d}}]}), feed = {generated_utc:'2026-12-28T17:11:11+00:00', sniper_baselines:{monday:b('2026-12-28T17:11:11+00:00')}};
  assert.equal(market(feed, G()).saved, 'monday'); assert.equal(market({...feed, generated_utc:'2026-12-31T20:00:00+00:00'}, G()), null);
  assert.equal(market(feed, G({market:LINES})).saved, null); assert.equal(market({}, G()), null);
});
test('the engine call shows winner, spread side and class for every game, PASS included', () => {
  const p = call(G(), {plays:[]}); assert.deepEqual([p.ml, p.winProb, p.own, p.ats, p.line, p.margin, p.edge, p.tier, p.title], ['CIN', .7831, .768, 'CIN', -7.5, 9, 1.5, 'PASS', 'No bet from the engine']);
  const l = call(G(), {plays:[{game_id:G().game_id, tier:'LEAN', market:'spread', team:'BAL', line:8, price:-110, book:'fanduel', ev:.01}, {game_id:'x', tier:'WAGER', market:'ml'}]}); assert.deepEqual([l.title, l.ats], ['LEAN: BAL +8 -110 FanDuel', 'BAL']);
});
test('other pages can link by team codes, ESPN ones included', () => {
  const f = {games:[G(), G({game_id:'w', away:'WAS', home:'LA'})]}; assert.equal(find(f, 'BAL-CIN').away, 'BAL'); assert.equal(find(f, 'WSH-LAR').game_id, 'w'); assert.equal(find(f, 'CIN-BAL'), null);
});
test('quarterbacks carry only their own flags', () => {
  const g = G({qb_flags:['BAL QB downgrade (big)', 'Joe Burrow (CIN) questionable, wrist']});
  assert.deepEqual([qb(g, 'away').status, qb(g, 'home').status, qb(G(), 'home').status], ['QB downgrade (big)', 'questionable, wrist', 'Projected. Confirm before kickoff.']);
});
test('research: wrapped lines joined, lists kept, engine numbers and rules dropped', () => {
  const p = parts('Thursday, December 24 — 8:15 PM ET\n-----\nSEL ENGINE:\nMarket: HOU -7\nPERSONNEL INTELLIGENCE — PREVIOUSLY REPORTED:\n\nSaquon Barkley — OUT, neck\nWill Shipley — OUT\n\nGAME WITHIN THE GAME:\nPhiladelphia\'s depleted backfield could force\nTanner McKee into passing.\n\nSecond idea.');
  assert.deepEqual(p, [{label:'PERSONNEL INTELLIGENCE', text:['Saquon Barkley — OUT, neck', 'Will Shipley — OUT']}, {label:'GAME WITHIN THE GAME', text:["Philadelphia's depleted backfield could force Tanner McKee into passing.", 'Second idea.']}]);
});
test('research: newest real one, never an old meeting, never a retired pick', () => {
  const w = (saved_utc, text, verdict = null, matchup = 'BAL @ CIN') => ({saved_utc, games:[{matchup, verdict, text, verdict_basis:'SEL NFL-G1'}]});
  const good = w('2026-12-30T12:00:00Z', 'GAME FLOW: Close.\nVERDICT: CAUTION - Wrist.', 'CAUTION'), none = w('2026-12-31T12:00:00Z', 'No independent research completed.');
  const r = research([good, none], G()); assert.deepEqual([r.verdict, r.why, r.parts.length], ['CAUTION', 'Wrist.', 1]);
  assert.equal(research([none], G()), null); assert.equal(research([w('2026-10-01T12:00:00Z', 'GAME FLOW: Old.', 'SUPPORT')], G()), null);
  const old = research([w('2026-12-30T12:00:00Z', 'ATS direction: BAL\nVERDICT: SUPPORT\nGAME FLOW: Close.', 'SUPPORT')], G()); assert.equal(old.verdict, null); assert.ok(!JSON.stringify(old).includes('direction'));
});
test('every saved card opens, and matches the other NFL pages', () => {
  const boards = read('data/sel/prop-board/nfl.json'), files = readdirSync(at('data/sel/nfl/')).filter(x => x.endsWith('.json')), papers = readdirSync(at('data/sel/nfl/writeups/')).map(x => read('data/sel/nfl/writeups/' + x)); let n = 0, m = 0;
  for (const f of files) { const feed = read('data/sel/nfl/' + f);
    for (const g of feed.games) { const x = call(g, feed), L = market(feed, g)?.lines; assert.ok(x.title && ['WAGER', 'LEAN', 'PASS'].includes(x.tier)); for (const k of ['ml', 'spread']) table(g, L, k); sniper(feed, g); moves(feed, g); qb(g, 'away');
      if (research(papers, g)) m++; gameProps(boards, feed, g, papers).forEach(p => assert.ok(p.ev > 0 || p.research)); n++; } }
  assert.ok(n > 100 && m > 20, n + ' games, ' + m + ' with research');
});
