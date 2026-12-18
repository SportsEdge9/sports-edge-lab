/* node scripts/test_top_6.mjs : the owner's Hit List and the homepage's top 3 Prop Machine props */
import assert from 'node:assert/strict'; import {readFileSync} from 'node:fs';
import {lookUp, picks, selection, title} from '../my-hit-list.mjs';
const url = s => 'data:text/javascript;base64,' + Buffer.from(s).toString('base64'), at = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const inline = (s, f) => s.replace(new RegExp("'\\./" + f + "[^']*'"), () => JSON.stringify(url(f === 'need.mjs' ? at(f) : inline(at(f), 'need.mjs'))));
const {topMachine, verdictFor} = await import(url(inline(inline(at('top-6.mjs'), 'my-hit-list.mjs'), 'need.mjs')));
const D = '2026-12-15', P = (id, prob, ev) => ({player_id:id, player:'A. P' + id, team:'BUF', market:'points', side:'over', line:0.5, price:100, book:'fanduel', model_prob:prob, ev, tier:'LEAN'});
const feed = props => [{sport:'nhl', feed:{date:D, props, games:[]}, notes:[]}];
assert.equal(topMachine(feed([P('1', .9, -.01), P('2', .6, .02), P('3', .7, .01), P('4', .5, .3), P('5', .4, .4)]), D).map(p => p.id).join(), '3,2,4');   // plus EV only, highest probability first
assert.equal(topMachine(feed([P('2', .6, .02)]), '2026-12-16').length, 0);
const notes = ['Z. Benson (BUF) Assists OVER 0.5 +125 draftkings: SUPPORT. x', 'Z. Benson (BUF) Points OVER 0.5 -155 draftkings: CAUTION. y'], b = {player:'Z. Benson', market:'points', side:'over', line:0.5};
assert.equal(verdictFor(b, notes), 'CAUTION'); assert.equal(verdictFor({...b, side:'under'}, notes), null); assert.equal(verdictFor({...b, line:1.5}, notes), null);

// the owner's list: every pick, in rank order, never filtered
const w = (...prop_notes) => ({date:D, prop_notes}), show = l => l.map(p => title(p) + ' | ' + selection(p) + ' | ' + p.verdict);
assert.deepEqual(show(picks(w('HIT LIST: NYI @ COL Moneyline COL -260: CAUTION. Rank 2. Because.', 'SYNDICATE: not a pick', '**HIT LIST: M. Michkov (PHI) Shots on Goal UNDER 2.5 −196: CAUTION.** Rank 1. Why.',
  'HIT LIST: SJS @ VGK Puck line SJS +1.5 -122 DK: SUPPORT. Rank 3.', 'HIT LIST: a pick in my own words: AGAINST. Rank 4.', 'HIT LIST: A. Fox (NYR) SOG under 1.5 UNPRICED. Rank 5.'), D)), [
  'M. Michkov (PHI) | UNDER 2.5 Shots on goal · -196 | CAUTION', 'COL | Moneyline · -260 | CAUTION', 'SJS | Puck line +1.5 · -122 DraftKings | SUPPORT', 'a pick in my own words |  | AGAINST', 'A. Fox (NYR) | UNDER 1.5 Shots on goal | null']);
assert.equal(picks(w('HIT LIST: x: SUPPORT. Rank 1.'), '2026-12-16').length, 0);      // yesterday's list is not today's
assert.equal(picks(w('HIT LIST: None today.'), D).length, 0);
for (const [day, n] of [['2026-12-15', 3]]) assert.equal(picks(JSON.parse(at('data/sel/nhl/writeups/' + day + '.json')), day).length, n);
assert.deepEqual(show(picks(w('DD2 — Mikael Granlund O0.5 points, DraftKings -220. CAUTION. Original Hit List rank 2. x', 'DD1 — Matvei Michkov U2.5 shots, DraftKings -175. CAUTION. Original Hit List rank 1. x', 'DD3 — Someone Else U2.5 shots. CAUTION. Not on it.'), D)),
  ['Matvei Michkov | UNDER 2.5 Shots on goal · -175 DraftKings | CAUTION', 'Mikael Granlund | OVER 0.5 Points · -220 DraftKings | CAUTION']);

// engine numbers: exact selection only, flipped for the other side, none when two players share a name
const r = (x = {}) => ({player:'M. Michkov', player_id:'1', team:'PHI', market:'sog', side:'over', line:2.5, price:130, final_prob:.36, tier:'LEAN', second_opinion:{prob:.3}, ...x}), [m] = picks(w('HIT LIST: Matvei Michkov Shots UNDER 2.5 -196: CAUTION. Rank 1.'), D);
let got = lookUp(m, {board:{props:[r()]}}); assert.deepEqual([got.prob.toFixed(2), got.second.toFixed(2), got.tier], ['0.64', '0.70', null]);   // the LEAN was on the other side
assert.equal(lookUp(m, {board:{props:[r({line:3.5})]}}).prob, undefined);
assert.equal(lookUp(m, {board:{props:[r(), r({player_id:'2'})]}}).prob, undefined);
// an NFL play's final chance is the books' fair chance it was priced at; an NHL play's is the blended one
const [nfl] = picks(w('HIT LIST: MIN @ NE Moneyline NE -150: CAUTION. Rank 1.'), D, 'nfl'), play = {matchup:'MIN @ NE', market:'ml', team:'NE', price:-150, tier:'LEAN', model_prob:.7, market_prob:.62};
const card = x => ({games:[{away:'MIN', home:'NE', matchup:'MIN @ NE', home_win_prob:.7}], plays:[{...play, ...x}]});
assert.equal(lookUp(nfl, {card:card()}).final, .62); assert.equal(lookUp(nfl, {card:card({blended_prob:.66})}).final, .66);
console.log('top 6 and Hit List tests passed');
/* NCAA football: a moneyline on the Hit List shows the card's final %, not MATRIX's own */
{ const p = {kind:'game', market:'ml', sport:'ncaaf', away:'CONN', home:'FAU', team:'CONN'}, games = [{away:'CONN', home:'FAU', matchup:'CONN @ FAU', home_win_prob:.312, final_home_win_prob:.4675}];
  assert.equal(lookUp(p, {card:{games, plays:[]}}).prob.toFixed(4), '0.5325'); }
