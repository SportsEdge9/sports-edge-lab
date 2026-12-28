// node --test scripts/test_ticker.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const {game, href, line, order, slate, start} = await import('../ticker.mjs');
const NOW = Date.parse('2026-12-28T23:00:00Z');
const ev = (id, away, home, date, state, x = {}) => ({id, date, status:{type:{state, completed:state === 'post', shortDetail:x.note || ''}}, competitions:[{competitors:[{homeAway:'away', score:x.a, team:{abbreviation:away}}, {homeAway:'home', score:x.h, team:{abbreviation:home}}], odds:x.odds ? [x.odds] : []}]});
const feed = {games:[{game_id:'2026020620', away:'DET', home:'BUF', puck_drop_utc:'2026-12-29T00:00:00Z', market:{home_ml:[{book:'draftkings', odds:-142}], away_ml:[{book:'draftkings', odds:120}]}}]};

test('live, upcoming and final read right', () => {
  const g = game('nhl', ev('9', 'VGK', 'MIN', '2026-12-28T19:00:00Z', 'in', {a:'2', h:'3', note:'8:14 - 2nd'}), NOW); assert.deepEqual([g.away_score, g.home_score, g.note], ['2', '3', '8:14 - 2nd']);
  assert.equal(game('nfl', ev('9', 'LAR', 'WSH', '2026-12-29T01:15:00Z', 'pre', {odds:{provider:{name:'DraftKings'}, spread:-3.5}}), NOW).line, 'WAS -3.5');
  assert.equal(game('nfl', ev('9', 'A', 'B', '2026-12-28T19:00:00Z', 'pre'), NOW).line, ''); assert.equal(game('nhl', {}, NOW), null);
});
test('lines name the favorite', () => {
  assert.equal(line({sport:'nhl', home:'BUF', away:'DET', now:{home_ml:120, away_ml:-142}}), 'DET -142'); assert.equal(line({sport:'nfl', home:'B', away:'A', now:{sp:4.5}}), 'A -4.5'); assert.equal(line({sport:'nfl', home:'B', away:'A', now:{sp:0}}), "PICK'EM"); assert.equal(line({sport:'nfl', now:{}}), '');
});
test("the card's game id and line fill in for ESPN", () => {
  const [g] = slate('nhl', [ev('401', 'DET', 'BUF', '2026-12-29T00:00:00Z', 'pre')], feed, NOW); assert.deepEqual([g.id, g.line, g.card], ['2026020620', 'BUF -142', true]); assert.match(href(g), /nhl-pregame\.html\?game=2026020620&date=2026-12-28/);
  assert.equal(slate('nhl', [], feed, NOW).length, 1);
});
test("no games today: the next game day only, with its weekday", () => {
  const l = slate('nfl', [ev('1', 'A', 'B', '2027-01-01T01:15:00Z', 'pre'), ev('2', 'C', 'D', '2027-01-03T18:00:00Z', 'pre'), ev('3', 'E', 'F', '2026-12-27T18:00:00Z', 'post', {a:'1', h:'2'})], null, NOW); assert.deepEqual(l.map(g => g.id), ['1']); assert.equal(start(l[0], NOW), 'Thu 8:15 PM');
});
test('college basketball shows only games with a play', () => {
  const f = {games:[{game_id:'1', away:'A', home:'B', kickoff_utc:'2026-12-29T00:00:00Z', rating:'PASS'}, {game_id:'2', away:'C', home:'D', kickoff_utc:'2026-12-29T00:00:00Z', rating:'LEAN'}]}; assert.deepEqual(slate('ncaab', [], f, NOW).map(g => g.id), ['2']);
});
test('live first, finals last, postponed games left out', () => {
  const g = (id, state, kickoff, x) => ({id, state, kickoff, ...x}); assert.deepEqual(order([g('f', 'post', '2026-12-28T18:00Z'), g('b', 'pre', '2026-12-29T01:00Z'), g('a', 'pre', '2026-12-29T00:00Z'), g('l', 'in', '2026-12-28T22:00Z'), g('x', 'post', '2026-12-28T18:00Z', {off:true})]).map(x => x.id), ['l', 'a', 'b', 'f']);
});
test('it is on the homepage', () => { const h = readFileSync(new URL('../homepage-v14.html', import.meta.url), 'utf8'); assert.ok(h.includes('id="sel-ticker"') && h.includes('ticker.mjs')); });
