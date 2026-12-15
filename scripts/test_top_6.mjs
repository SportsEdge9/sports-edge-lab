/* node scripts/test_top_6.mjs : selection, overlap and verdict rules of Today's Top 6 */
import assert from 'node:assert/strict'; import {readFileSync} from 'node:fs';
const url = s => 'data:text/javascript;base64,' + Buffer.from(s).toString('base64');
const at = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const hit = url(at('hit-list.mjs'));
const {topSix, verdictFor} = await import(url(at('top-6.mjs').replace(/'\.\/hit-list\.mjs[^']*'/, JSON.stringify(hit))));
const D = '2026-12-15', P = (id, prob, ev, x = {}) => ({player_id:id, player:'A. P' + id, team:'BUF', market:'points', side:'over', line:0.5, price:100, book:'fanduel', model_prob:prob, ev, tier:'LEAN', ...x});
const H = (id, ev, tier = 'LEAN') => ({status:'EVALUATED', tier, ev, player_id:id, team:'BUF', final_probability:.5, requested:{player:'Al P' + id, market:'points', side:'over', threshold:0.5, odds:100, sportsbook:'fanduel'}});
const feed = props => [{sport:'nhl', feed:{date:D, props, games:[]}, notes:[]}], ids = r => r.map(p => p.id).join();
let s = topSix(feed([P('1', .9, -.01), P('2', .6, .02), P('3', .7, .01), P('4', .5, .3), P('5', .4, .4)]), {date:D, results:[H('3', .5), H('6', .1), H('7', .2), H('8', .3), H('9', .9, 'PASS')]}, D);
assert.equal(ids(s.machine), '3,2,4');            // plus EV only, highest probability first
assert.equal(ids(s.list), '8,7,6');               // overlap moved out, PASS never shown
assert.equal(topSix(feed([P('2', .6, .02)]), {date:'2026-12-14', results:[H('6', .1)]}, D).list.length, 0);   // yesterday's list is not today's
assert.equal(topSix(feed([P('2', .6, .02)]), null, '2026-12-16').machine.length, 0);
const notes = ['Z. Benson (BUF) Assists OVER 0.5 +125 draftkings: SUPPORT. x', 'Z. Benson (BUF) Points OVER 0.5 -155 draftkings: CAUTION. y'];
const b = {player:'Z. Benson', market:'points', side:'over', line:0.5};
assert.equal(verdictFor(b, notes), 'CAUTION'); assert.equal(verdictFor({...b, side:'under'}, notes), null); assert.equal(verdictFor({...b, line:1.5}, notes), null);
console.log('top 6 tests passed');
