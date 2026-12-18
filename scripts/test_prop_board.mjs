// node --test scripts/test_prop_board.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import {LIST_MAX, ORDER, best, filter, rows, topFive, targeted} from '../prop-board.mjs';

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

test('targeted props: today only, parity passed, nothing dropped, numbers as published', () => {
  const r = (n, x = {}) => ({selection_number:n, status:'EVALUATED', tier:'PASS', player_id:'1', team:'BUF', final_probability:.6, ev:-.01, projection:2, fair_odds:-150, commence_time:LATER, cautions:[], requested:{player:'P' + n, market:'sog', side:'under', threshold:1.5, odds:-120, sportsbook:'betmgm'}, ...x});
  const feed = {date:'2026-12-17', parity:{status:'PASS'}, results:[r(1), r(2, {tier:'LEAN', ev:.05, final_probability:.48}), r(3, {status:'UNPRICED', tier:'MODEL', ev:null, final_probability:null, calibrated_probability:.7})]};
  const board = {date:'2026-12-17', props:[{player_id:'1', market:'sog', line:1.5, side:'over', second_opinion:{prob:.4, verdict:'AGREES'}}]};
  const got = targeted(feed, board, '2026-12-17');
  assert.equal(got.map(x => x.player).join(), 'P2,P1,P3');
  assert.deepEqual([got[0].tier, got[0].price, got[0].ev, got[0].second_opinion.prob, got[0].second_opinion.verdict], ['LEAN', -120, .05, .6, 'DISAGREES']);
  assert.deepEqual(got[0].cautions, []);      // a LEAN under 55% is a normal LEAN assert.deepEqual([got[2].tier, got[2].ev], ['UNPRICED', null]);
  assert.equal(targeted(feed, board, '2026-12-18').length, 0);
  assert.equal(targeted({...feed, parity:{status:'FAIL'}}, board, '2026-12-17').length, 0);
});
