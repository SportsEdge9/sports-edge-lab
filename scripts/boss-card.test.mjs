import test from 'node:test';
import assert from 'node:assert/strict';
import { easternDate, ticketProfit, summarize, filterWagers, validateLedger, csvText, betType, cumulativeUnits, ticketTeams, safePlayerImage } from '../boss-card.mjs';

const wager = changes => ({ id: 'example', date: '2026-12-13', sport: 'nhl', pick: 'Example under 2.5 shots', odds: -200, risk_units: 2, result: 'WIN', ...changes });

test('profit uses actual risk and original American odds', () => {
  assert.equal(ticketProfit(wager()), 1);
  assert.equal(ticketProfit(wager({ odds: 150, risk_units: 0.5 })), 0.75);
  assert.equal(ticketProfit(wager({ odds: 100, risk_units: 1 })), 1);
  assert.equal(ticketProfit(wager({ result: 'LOSS' })), -2);
  for (const result of ['PUSH', 'VOID']) assert.equal(ticketProfit(wager({ result })), 0);
  assert.equal(ticketProfit(wager({ result: 'OPEN' })), null);
});

test('ROI is stake weighted, excludes void/open tickets, and hit rate excludes pushes', () => {
  const s = summarize([wager(), wager({ odds: 200, risk_units: 0.5 }), wager({ result: 'LOSS', risk_units: 0.5 }), wager({ result: 'PUSH', risk_units: 1 }), wager({ result: 'VOID', risk_units: 100 }), wager({ result: 'OPEN', risk_units: 4 })]);
  assert.equal(s.net, 1.5);
  assert.equal(s.roi, 1.5 / 4);
  assert.equal(s.hitRate, 2 / 3);
  assert.equal(s.openRisk, 4);
  assert.deepEqual([s.wins, s.losses, s.pushes, s.voids, s.open], [2, 1, 1, 1, 1]);
});

test('incomplete historical wagers count in record without invented returns', () => {
  const s = summarize([wager({ odds: null }), wager({ risk_units: null, result: 'LOSS' }), wager({ odds: null, risk_units: 0.5, result: 'LOSS' })]);
  assert.equal(s.wins, 1);
  assert.equal(s.losses, 2);
  assert.equal(s.net, -0.5);
  assert.equal(s.roi, -1);
  assert.equal(s.incomplete, 2);
  assert.equal(s.accounted, 1);
  assert.equal(summarize([wager({ odds: null })]).net, null);
  assert.equal(summarize([]).hitRate, null);
});

test('historical dates and sports remain accessible alongside future wagers', () => {
  const rows = [wager({ id: 'old', date: '2024-01-01' }), wager({ id: 'recent', date: '2026-12-07' }), wager({ id: 'outside', date: '2026-12-06' }), wager({ id: 'today', sport: 'nfl' }), wager({ id: 'future', date: '2026-12-18' })];
  assert.equal(filterWagers(rows).length, 5);
  assert.deepEqual(filterWagers(rows, { date: '2024-01-01' }).map(w => w.id), ['old']);
  assert.deepEqual(filterWagers(rows, { period: 'week' }, '2026-12-13').map(w => w.id), ['recent', 'today']);
  assert.deepEqual(filterWagers(rows, { period: 'today', sport: 'nfl' }, '2026-12-13').map(w => w.id), ['today']);
});

test('Eastern date is correct across UTC midnight and daylight saving time', () => {
  assert.equal(easternDate(new Date('2026-12-13T02:00:00Z')), '2026-12-12');
  assert.equal(easternDate(new Date('2026-12-13T05:00:00Z')), '2026-12-13');
  assert.equal(easternDate(new Date('2026-07-04T03:59:59Z')), '2026-07-03');
  assert.equal(easternDate(new Date('2026-07-04T04:00:00Z')), '2026-07-04');
});

test('malformed history and duplicate ids fail visibly instead of counting twice', () => {
  const ledger = wagers => ({ schema: 'SEL_BOSS_CARD_V1', wagers });
  assert.equal(validateLedger(ledger([wager()])).wagers.length, 1);
  for (const rows of [[wager(), wager()], [wager({ result: 'UNKNOWN' })], [wager({ odds: 0 })], [wager({ risk_units: -1 })]]) assert.throws(() => validateLedger(ledger(rows)));
  assert.throws(() => validateLedger({ wagers: [] }));
});

test('CSV preserves historical terms and quotes formula-like text safely', () => {
  const csv = csvText([wager({ pick: '=HYPERLINK("example")', notes: 'Line one\nLine two' })]);
  assert.ok(csv.includes('"\'=HYPERLINK(""example"")"'));
  assert.ok(csv.includes('"-200","2","WIN","1"'));
  assert.ok(csv.includes('"Line one\nLine two"'));
});

test('units chart carries earlier returns into the latest fifty accounted tickets', () => {
  const rows = Array.from({length:55}, (_,i) => wager({id:String(i).padStart(2,'0'),odds:100,risk_units:1}));
  rows.push(wager({id:'unknown',odds:null}), wager({id:'open',result:'OPEN'}), wager({id:'void',result:'VOID'}));
  const points=cumulativeUnits(rows);
  assert.equal(points.length,51);
  assert.equal(points[0].units,5);
  assert.equal(points.at(-1).units,55);
  assert.deepEqual(cumulativeUnits([wager({odds:null})]),[]);
});

test('a parlay is accounted once at the logged combined price, regardless of its legs', () => {
  const ticket=wager({odds:264,risk_units:1,legs:[{pick:'A',sport:'nfl',odds:-110},{pick:'B',sport:'nhl',odds:-125}]});
  assert.equal(betType(ticket),'parlay');
  assert.equal(summarize([ticket]).total,1);
  assert.equal(summarize([ticket]).net,2.64);
  assert.equal(cumulativeUnits([ticket]).at(-1).units,2.64);
  assert.equal(betType(wager({player:'Example Player'})),'prop');
  assert.equal(betType(wager({bet_type:'game'})),'game');
});

test('logos use explicit team metadata or an unambiguous coded matchup', () => {
  assert.deepEqual(ticketTeams(wager({matchup:'KC @ BUF',sport:'nfl'})),[{code:'KC',sport:'nfl'},{code:'BUF',sport:'nfl'}]);
  assert.deepEqual(ticketTeams(wager({teams:[{code:'ALA',sport:'ncaaf',id:'333'}]})),[{code:'ALA',sport:'ncaaf',id:'333'}]);
  assert.deepEqual(ticketTeams(wager({matchup:'An ambiguous name'})),[]);
});

test('player photos accept official HTTPS images and local artwork with safe fallbacks', () => {
  assert.ok(safePlayerImage('https://assets.nhle.com/mugs/nhl/example.png'));
  assert.ok(safePlayerImage('https://a.espncdn.com/i/headshots/nfl/players/full/1.png'));
  assert.ok(safePlayerImage('./assets/boss-card/player.png'));
  for(const url of ['javascript:alert(1)','https://assets.nhle.com.evil.example/image.png','https://user:password@a.espncdn.com/image.png','./assets/../../private.png']) assert.equal(safePlayerImage(url),false);
});

test('visual metadata is validated before rendering tickets', () => {
  const ledger=wagers=>({schema:'SEL_BOSS_CARD_V1',wagers});
  assert.throws(()=>validateLedger(ledger([wager({teams:[{code:'KC<script>',sport:'nfl'}]})])));
  assert.throws(()=>validateLedger(ledger([wager({player_image:'javascript:alert(1)'})])));
  assert.throws(()=>validateLedger(ledger([wager({legs:[{pick:'Bad',sport:'wrong'}]})])));
  assert.equal(validateLedger(ledger([wager({sport:'nba',bet_type:'prop',teams:[{code:'BOS',sport:'nba'}]})])).wagers.length,1);
});
