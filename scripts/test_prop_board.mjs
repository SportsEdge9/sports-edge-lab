// node --test scripts/test_prop_board.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import {LIST_MAX, ORDER, best, filter, rows, topFive} from '../prop-board.mjs';

const NOW = Date.parse('2026-12-16T20:00:00Z'), LATER = '2026-12-17T00:30:00Z';
const p = (player, x = {}) => ({sport:'NHL', game_id:'1', player, team:'ANA', market:'sog', start_utc:LATER, tier:'PASS', book:'draftkings', final_prob:.5, ev:-.02, score:50, ...x});

test('sorting', () => {
  const list = [p('a', {final_prob:.8, ev:-.01, score:95}), p('b', {final_prob:.6, ev:.02, score:80}), p('c', {final_prob:.05, ev:.2, score:50}), p('u', {tier:'UNPRICED', final_prob:.9, ev:null, score:null})];
  const by = k => [...list].sort(ORDER[k]).map(r => r.player).join('');
  assert.equal(by('combined'), 'bcau');      // plus EV first, unpriced last
  assert.equal(by('prob'), 'uabc');
  assert.equal(by('ev'), 'cbau');
});

test('top five skips started and unpriced props', () => {
  const list = [p('live', {ev:.5, score:99, start_utc:'2026-12-16T19:00:00Z'}), p('u', {tier:'UNPRICED', ev:null}), ...'abcdef'.split('').map((n, i) => p(n, {ev:.01, score:90 - i}))];
  assert.equal(topFive(list, NOW).map(r => r.player).join(''), 'abcde');
});

test('filters combine, and search ignores accents', () => {
  const list = [p('A. Lafrenière', {team:'NYR', tier:'LEAN', book:'fanduel'}), p('B', {sport:'NFL', market:'rec_yds'}), p('C', {game_id:'2'})];
  const names = f => filter(list, f).map(r => r.player).join();
  assert.equal(names({player:'lafreniere'}), 'A. Lafrenière');
  assert.equal(names({sport:'NFL'}), 'B');
  assert.equal(names({game:'NHL|2'}), 'C');
  assert.equal(names({tier:'LEAN', book:'fanduel', market:'sog'}), 'A. Lafrenière');
  assert.equal(names({tier:'LEAN', book:'draftkings'}), '');
});

test('every prop is kept until its game is over', () => {
  const b = {sport:'NHL', props:[p('now'), p('live', {start_utc:'2026-12-16T18:00:00Z'}), p('done', {start_utc:'2026-12-16T10:00:00Z'})]};
  assert.equal(rows([b, null], NOW).map(r => r.player).join(), 'now,live');
  assert.equal(rows([{sport:'NFL', props:Array.from({length:5000}, () => p('x'))}], NOW).length, 5000);
});

test('the list is plus-EV only, most likely first, capped at 50', () => {
  const many = Array.from({length:80}, (_, i) => p('x' + i, {final_prob:i / 100, ev:.01}));
  const got = best([p('likely but minus EV', {final_prob:.95, ev:-.03}), p('u', {tier:'UNPRICED', final_prob:.99, ev:null}), ...many]);
  assert.equal(got.length, LIST_MAX); assert.equal(LIST_MAX, 50);
  assert.equal(got[0].player, 'x79'); assert.equal(got.at(-1).player, 'x30');
  assert.equal(best([p('a', {ev:.1}), p('n', {sport:'NFL', ev:.1})], 'NFL').map(r => r.player).join(), 'n');
});
