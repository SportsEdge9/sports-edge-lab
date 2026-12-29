// node --test scripts/test_prop_notes.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, readdirSync} from 'node:fs';
import {attach, covers, explain, notes} from '../prop-notes.mjs';
import {chart} from '../prop-board.mjs';

const r = (x = {}) => ({sport:'NHL', player:'M. Michkov', player_id:'1', team:'PHI', matchup:'PHI @ CHI', start_utc:'2026-12-28T00:30:00Z', market:'sog', side:'under', line:2.5, tier:'LEAN', final_prob:.70, implied_prob:.66, cautions:[], ...x});
const w = (prop_notes, x = {}) => ({sport:'NHL', date:'2026-12-27', saved_utc:'2026-12-27T22:00:00Z', games:[{matchup:'PHI @ CHI'}], prop_notes, ...x});
const HL = 'HIT LIST: M. Michkov (PHI) Shots on Goal UNDER 2.5 -196: CAUTION. Rank 1. Short reason.';

test('reads the current note formats', () => {
  assert.deepEqual(notes(w([HL])).map(n => [n.team, n.market, n.side, n.line, n.verdict, n.reason, n.hitList, n.rank]), [['PHI', 'sog', 'under', 2.5, 'CAUTION', 'Short reason.', true, 1]]);
  const [a] = notes(w(['S. Pinto (OTT) Shots on Goal OVER 2.5 +162: CAUTION. Official #1. FanDuel | proj 2 | engine 42% / mkt 38% | EV +10.6%. Projected second-line role.']));
  assert.equal(a.reason, 'Projected second-line role.');
  const nfl = notes({sport:'NFL', prop_notes:['1. Sam Darnold (SEA)', 'Pass TD UNDER 1.5 -138 fanduel', 'Engine: 61%', 'SUPPORT', 'Official classification: LEAN', '2. Josh Jacobs (GB)', 'Rush Att UNDER 16.5 -130 fanduel', 'AGAINST']});
  assert.deepEqual(nfl.map(n => [n.who, n.market, n.line, n.verdict, n.reason]), [['s|darnold', 'pass_td', 1.5, 'SUPPORT', ''], ['j|jacobs', 'rush_att', 16.5, 'AGAINST', '']]);
  assert.deepEqual(notes(w(['HIT LIST: None today.', 'NYI @ COL Moneyline COL -260: CAUTION.', 'Bourque Assists OVER 0.5 +245: CAUTION.', 'A. B (PHI) Points OVER 0.5: no view'])), []);
});

test('last night\'s write-up never lands on today\'s game, whatever its date says', () => {
  const late = w([HL], {date:'2026-12-28', saved_utc:'2026-12-28T05:00:49Z'});
  assert.equal(attach([r()], {writeups:[late]})[0].research.verdict, 'CAUTION');
  assert.equal(attach([r({matchup:'PHI @ SEA', start_utc:'2026-12-30T02:40:00Z'})], {writeups:[late]})[0].research, undefined);
  assert.equal(covers(late, r({start_utc:'2027-02-10T00:00:00Z'})), false);             // same teams later in the season
});

test('only the exact player, team, market and line match', () => {
  for (const x of [{player:'A. Michkov'}, {team:'CHI'}, {market:'points'}, {line:3.5}, {sport:'NFL'}]) assert.equal(attach([r(x)], {writeups:[w([HL])]})[0].research, undefined, JSON.stringify(x));
  const other = attach([r({side:'over'})], {writeups:[w([HL])]})[0].research; assert.equal(other.side, 'under');      // shown as research on the other side
});

test('reason tags come from today\'s list, and "mine" shows only researched props', () => {
  const lists = [{sport:'NHL', date:'2026-12-27', props:[{player_id:'1', market:'sog', side:'under', line:2.5, why:['ROLE', 'HIT', 'X'], hit:[7, 10]}]}];
  const got = attach([r(), r({player_id:'2', player:'Z. Other'})], {lists});
  assert.deepEqual([got[0].research.tags, got[0].research.hit, got[0].research.verdict], [['ROLE', 'HIT'], [7, 10], null]);
  assert.equal(chart(got, {show:'mine'}).length, 1);
  assert.equal(attach([r()], {lists:[{...lists[0], date:'2026-12-26'}]})[0].research, undefined);
});

test('the explanation restates the numbers and flags what works against the side', () => {
  const e = explain(r({hits:{l10:[10, 10], season:[27, 31]}, second_opinion:{verdict:'AGREES'}, role:{kind:'toi', recent:15.4, season:16, top_pp:true}, cautions:['engine 84% vs market 67%: check news/role']}));
  assert.match(e.why, /^He has stayed under this line in 10 of his last 10 and 27 of 31 this season\. Blended is 4\.0 points above what the odds need\. The second engine also/);
  assert.match(e.watch, /top power play, which works against an under; the engine is far above the sportsbooks/);
  assert.match(explain(r({side:'over', final_prob:.6})).why, /6\.0 points below what the odds need/);
  assert.match(explain(r({final_prob:.664})).why, /very thin/);
  assert.deepEqual(explain({side:'over', tier:'UNPRICED'}), {why:'', watch:''});
  assert.equal(explain(r({hits:{l10:[2, 2], season:[2, 2]}})).why.includes('last'), false);
});

test('every saved write-up can be read without an error', () => {
  for (const s of ['nhl', 'nfl']) for (const f of readdirSync(new URL('../data/sel/' + s + '/writeups/', import.meta.url))) for (const n of notes(JSON.parse(readFileSync(new URL('../data/sel/' + s + '/writeups/' + f, import.meta.url)))))
    assert.ok(n.who && n.verdict && Number.isFinite(n.line));
});

test('an NFL list is matched by game, so Thursday\'s list still shows on Sunday and never on another game', () => {
  const p = {sport:'NFL', game_id:'2026_17_NO_ATL', matchup:'NO @ ATL', start_utc:'2027-01-03T18:00:00Z', player:'Bijan Robinson', player_id:'00-1', team:'ATL', market:'rush_yds', side:'over', line:78.5};
  const lists = [{sport:'NFL', date:'2026-12-31', props:[{player_id:'00-1', game_id:'2026_17_NO_ATL', market:'rush_yds', side:'over', line:78.5, why:['ROLE', 'SCRIPT', 'WEATHER'], hit:null}]}];
  assert.deepEqual(attach([p], {lists})[0].research.tags, ['ROLE', 'SCRIPT', 'WEATHER']);
  assert.equal(attach([{...p, game_id:'2026_18_ATL_TB'}], {lists})[0].research, undefined);
  assert.equal(attach([{...p, sport:'NHL'}], {lists})[0].research, undefined);
});

test('the role check replaces the plain second opinion only when research changed it', () => {
  const so = {verdict:'AGREES', prob:.6}, say = role => explain({side:'under', tier:'PASS', second_opinion:{...so, role}});
  assert.match(say(null).why, /^The second engine also likes this side more/);
  const r = say({prob:.31, verdict:'DISAGREES', why:['Ladd McConkey out']});
  assert.match(r.watch, /with Ladd McConkey out, the second engine likes this side less/); assert.doesNotMatch(r.why, /second engine/);
  assert.match(say({out:true}).watch, /your research has him out/); assert.doesNotMatch(say({out:true}).why, /second engine/);
});
