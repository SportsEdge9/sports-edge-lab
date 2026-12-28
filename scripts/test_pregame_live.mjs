// node --test scripts/test_pregame_live.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
const {atKickoff, findEvent, injured, liveScore, pickPlace, teamStats} = await import('../pregame-live.mjs');
const NOW = Date.parse('2026-12-28T22:00:00Z'), hurt = (name, status, type, returnDate, pos = 'RB') => ({status, athlete:{displayName:name, position:{abbreviation:pos}}, details:{type, returnDate}});
test('injuries: worst first, right team, past return dates and empty reasons dropped', () => {
  const s = {injuries:[{team:{abbreviation:'WSH'}, injuries:[hurt('Jahmyr Gibbs', 'Questionable', 'Ankle', '2026-12-20'), hurt('Devin Cochran', 'Out', 'Undisclosed', '2027-02-15', 'OT')]}]}, l = injured('nfl', s, 'WAS', [], NOW);
  assert.deepEqual(l.map(x => [x.name, x.status, x.what, x.back]), [['Devin Cochran', 'Out', '', 'Feb 15'], ['Jahmyr Gibbs', 'Questionable', 'Ankle', '']]); assert.deepEqual(injured('nfl', s, 'DET'), []); assert.deepEqual(injured('nfl', null, 'DET'), []);
});
test("the owner's research comes first and is never listed twice", () => {
  const s = {injuries:[{team:{abbreviation:'PHI'}, injuries:[hurt('Saquon Barkley', 'Out', 'Hip'), hurt('A.J. Brown', 'Questionable', 'Knee')]}]}, f = [{kind:'OUT', team:'PHI', name:'Saquon Barkley', status:'CONFIRMED'}, {kind:'QB', team:'PHI', name:'X', status:'CONFIRMED'}, {kind:'OUT', team:'HOU', name:'Y', status:'CONFIRMED'}];
  assert.deepEqual(injured('nfl', s, 'PHI', f, NOW).map(x => [x.name, !!x.mine]), [['Saquon Barkley', true], ['A.J. Brown', false]]);
});
test('the forecast is for kickoff, in the right state', () => {
  assert.equal(pickPlace([{name:'Orlando', admin1:'Oklahoma'}, {name:'Orlando', admin1:'Florida'}], 'FL').admin1, 'Florida'); assert.equal(pickPlace([{admin1:'Texas'}], 'FL'), null);
  const t = Date.parse('2026-12-29T22:30:00Z') / 1000, f = {hourly:{time:[t - 5400, t - 1800, t + 1800], temperature_2m:[60, 61, 58], wind_speed_10m:[5, 6, 7], weather_code:[0, 3, 61], precipitation_probability:[0, 10, 80]}}; assert.deepEqual([atKickoff(f, '2026-12-29T22:30:00Z').temp, atKickoff(f, '2026-12-29T22:30:00Z').sky], [61, 'Cloudy']); assert.equal(atKickoff(f, '2027-01-29T22:30:00Z'), null); assert.equal(atKickoff(null, '2027-01-29T22:30:00Z'), null);
});
test('stats line up by name, and only a started game has a score', () => {
  const st = l => l.map(([name, label, displayValue]) => ({name, label, displayValue})), sum = state => ({boxscore:{teams:[{team:{abbreviation:'TB'}, statistics:st([['shots', 'Shots', '29'], ['hits', 'Hits', '19'], ['odd', 'Odd', '1']])}, {team:{abbreviation:'CAR'}, statistics:st([['hits', 'Hits', '22'], ['shots', 'Shots', '31']])}]}, header:{competitions:[{status:{type:{state, shortDetail:'8:14 - 3rd'}}, competitors:[{team:{abbreviation:'TB'}, score:'2'}, {team:{abbreviation:'CAR'}, score:'3'}]}]}});
  assert.deepEqual(teamStats('nhl', sum('in'), 'TBL', 'CAR'), [['Shots', '29', '31'], ['Hits', '19', '22']]); assert.deepEqual(liveScore('nhl', sum('in'), 'TBL', 'CAR'), {state:'in', away:'2', home:'3', text:'8:14 - 3rd'}); assert.equal(liveScore('nhl', sum('pre'), 'TBL', 'CAR'), null); assert.deepEqual(teamStats('nhl', null, 'A', 'B'), []);
});
test("a game is found by both teams, whatever ESPN calls them", () => { const e = {id:'9', competitions:[{competitors:[{homeAway:'home', team:{abbreviation:'WSH'}}, {homeAway:'away', team:{abbreviation:'LAR'}}]}]}; assert.equal(findEvent('nfl', {events:[e]}, 'LA', 'WAS').id, '9'); assert.equal(findEvent('nfl', {events:[e]}, 'WAS', 'LA'), null); });
test("the score can come from the scoreboard's entry too", () => { const e = {status:{type:{state:'post', shortDetail:'Final'}}, competitions:[{competitors:[{team:{abbreviation:'ARMY'}, score:'17'}, {team:{abbreviation:'VT'}, score:'31'}]}]}; assert.deepEqual(liveScore('ncaaf', e, 'ARMY', 'VT'), {state:'post', away:'17', home:'31', text:'Final'}); assert.equal(liveScore('ncaaf', null, 'A', 'B'), null); });
