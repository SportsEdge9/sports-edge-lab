// node --test scripts/test_nhl_game.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, readdirSync} from 'node:fs';
import {best, call, gameProps, goalie, parts, research, table, moves} from '../nhl-game.mjs';

const g = (x = {}) => ({game_id:'1', away:'SJS', home:'WPG', matchup:'SJS @ WPG', puck_drop_utc:'2026-12-29T00:00:00Z', engine_pick:'SJS', rating:'Slight Edge', ml_win_prob:{away:.434, home:.566},
  puckline:{away:{line:1.5, cover_prob:.686}, home:{line:-1.5, cover_prob:.314}}, probable_goalies:{away:'A. A', home:'B. B', away_basis:'books', home_basis:'guess'},
  market:{away_ml:[{book:'draftkings', odds:118, open_odds:110}, {book:'fanduel', odds:122, open_odds:118}], home_ml:[{book:'draftkings', odds:-142}], away_pl:[{book:'fanduel', odds:-205, line:1.5}], home_pl:[{book:'fanduel', odds:170, line:-2.5}]}, ...x});

test('odds tables: best price, implied from that price, blended as published', () => {
  const [a, h] = table(g(), 'ml'); assert.deepEqual([a.price.odds, a.price.book, a.implied.toFixed(3), a.blended, h.implied.toFixed(3)], [122, 'FanDuel', '0.450', .434, '0.587']);
  const [pa, ph] = table(g(), 'pl'); assert.equal(pa.blended, .686); assert.equal(ph.blended, null);      // a chance for -1.5 is never shown beside a -2.5 price
  assert.equal(best([]), null); assert.equal(table(g({market:{}}), 'ml')[0].implied, null);
});
test('the engine is described once, in plain words', () => {
  const c = call(g(), []); assert.deepEqual([c.tier, c.title], ['PASS', 'No bet from the engine']); assert.match(c.view, /leans SJS, but the sportsbooks make WPG the favorite/);
  assert.equal(call(g({engine_pick:'WPG', rating:'Clear Favourite'}), []).view, 'The engine leans WPG (clear favorite).');
  const p = call(g(), [{game_id:'1', tier:'LEAN', market:'puckline', team:'SJS', line:1.5, price:-205, book:'fanduel', ev:.02}, {game_id:'2', tier:'WAGER', ev:1}]); assert.equal(p.title, 'LEAN: SJS +1.5 -205 FanDuel');
});
test('goalies say where the name came from', () => {
  assert.deepEqual([goalie(g(), 'away').status, goalie(g(), 'home').status, goalie(g({probable_goalies:{away:'X'}}), 'away').status], ['Sportsbooks expect him', 'Our guess: check him', 'Not confirmed']);
});
test('research: right game only, engine lines dropped, verdict lifted out', () => {
  const w = {saved_utc:'2026-12-28T22:00:00Z', games:[{matchup:'SJS @ WPG', verdict:'CAUTION', text:'ENGINE: x\nFIVE-ON-FIVE: Close.\nMore.\nVERDICT: CAUTION - Travel.'}]};
  const r = research([w], g()); assert.equal(r.why, 'Travel.'); assert.deepEqual(r.parts, [{label:'FIVE-ON-FIVE', text:'Close.\nMore.'}]);
  assert.equal(research([w], g({matchup:'SJS @ VAN'})), null); assert.equal(research([w], g({puck_drop_utc:'2027-02-01T00:00:00Z'})), null);
  assert.deepEqual(parts('just words'), [{label:'', text:'just words'}]);
});
test('every saved card opens without an error', () => {
  for (const f of readdirSync(new URL('../data/sel/nhl/', import.meta.url)).filter(x => x.endsWith('.json'))) {
    const feed = JSON.parse(readFileSync(new URL('../data/sel/nhl/' + f, import.meta.url)));
    for (const x of feed.games) { table(x, 'ml'); table(x, 'pl'); assert.ok(call(x, feed.plays).title); gameProps(null, feed, x, [], []).forEach(p => assert.ok(p.ev > 0)); }
  }
});
test('line movement: the opening price at the book with the best price now', () => {
  const r = (o, b, open) => [{odds:o, book:b, open_odds:open}]; assert.deepEqual(moves({away:'DET', home:'BUF', market:{away_ml:r(120, 'draftkings', 124), home_ml:r(-138, 'fanduel', null)}}), [{team:'DET', book:'DraftKings', open:124, now:120}]); assert.deepEqual(moves({away:'A', home:'B'}), []);
});
