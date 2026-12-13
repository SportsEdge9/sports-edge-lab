import test from 'node:test';
import assert from 'node:assert/strict';
import { easternDate, ticketProfit, summarize, filterWagers, validateLedger, csvText } from '../boss-card.mjs';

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
