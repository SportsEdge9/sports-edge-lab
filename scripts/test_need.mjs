// node --test scripts/test_need.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import {breakEven, need} from '../need.mjs';

test('break-even', () => {
  assert.deepEqual([100, -110, -150, -200, 150].map(o => (breakEven(o) * 100).toFixed(1)), ['50.0', '52.4', '60.0', '66.7', '40.0']);
  for (const bad of [null, undefined, NaN, 0, 50, '-110']) assert.equal(need(bad), null);
});
test('props need 55% or more, games only the price', () => {
  assert.equal(need(150, {prop:true}).needText, '55.0%'); assert.equal(need(150).needText, '43.0%'); assert.equal(need(-210, {prop:true}).needText, '70.7%');
});
test('state', () => {
  const s = (o, prob) => need(o, {prob, prop:true}).state;
  assert.deepEqual([s(-150, .63), s(-150, .629), s(-150, .6), s(-150, .5), s(150, .54)], ['clears', 'thin', 'short', 'short', 'thin']);
  assert.equal(need(-150).state, null); assert.equal(need(-150).label, 'NEED 63.0%');      // no final chance in the feed: no verdict
});
