// node --test scripts/test_pregame_ui.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
class Node { constructor(tag) { this.tagName = tag.toUpperCase(); this.childNodes = []; this._t = ''; this.style = {}; this.on = {}; this.classList = {add() {}}; } set textContent(t) { this._t = String(t); } get textContent() { return this._t + this.childNodes.map(k => typeof k === 'string' ? k : k.textContent).join(' '); }
  append(...k) { this.childNodes.push(...k); } setAttribute() {} addEventListener(e, f) { this.on[e] = f; } all(t) { return this.childNodes.flatMap(k => typeof k === 'string' ? [] : [...(k.tagName === t ? [k] : []), ...k.all(t)]); } }
globalThis.document = {createElement:t => new Node(t)};
const {bar, groups, match, research} = await import('../pregame-ui.mjs');
test('the bar shows both sides, and nothing without a number', () => { assert.equal(bar('A', 'B', null), null); const b = bar('A', 'B', .753); assert.match(b.textContent, /A 24\.7%.*B 75\.3%/); assert.equal(b.all('I')[0].style.width, '24.7%'); });
test('plays come first, then days in order, then games under way; none twice', () => {
  const n = t => new Node(t), x = groups([{at:'2026-12-30T18:00Z', node:n('a')}, {at:'2026-12-29T18:00Z', node:n('b')}, {at:'2026-12-31T18:00Z', play:true, node:n('c')}, {at:'2026-12-28T18:00Z', begun:true, play:true, node:n('d')}]);
  assert.deepEqual(x.filter(k => k.tagName === 'H2').map(k => k.textContent), ['Engine plays', 'Tuesday, December 29', 'Wednesday, December 30', 'Already started']); assert.deepEqual(x.filter(k => k.tagName === 'UL').map(u => u.childNodes.map(c => c.tagName).join()), ['C', 'B', 'A', 'D']);
});
test('a match keeps its line, chips and warning', () => { const t = match({href:'x', away:'A', home:'B', logos:['', ''], when:'Sun 1:00 PM', line:'B -3', p:.6, tier:'LEAN', chips:[['LEAN: B -3', ''], null, false], note:'QB check'}).textContent; for (const s of ['Sun 1:00 PM', 'B -3', 'LEAN: B -3', 'QB check', '60.0%']) assert.ok(t.includes(s), s); });
test('research: verdict open, sections folded, one button opens all', () => {
  const r = research('CAUTION', ['Wait.'], [['QBS', ['x']], ["THE BOSS'S TAKE", ['y']], ['RISKS', ['z']], ['EMPTY', []]], 'Posted.'), f = r.filter(x => x.tagName === 'DETAILS'); assert.deepEqual(f.map(x => x.childNodes[0].textContent), ['QBs', "The Boss's Take", 'Risks']); assert.ok(f.every(x => !x.open));
  r.find(x => x.tagName === 'BUTTON').on.click(); assert.ok(f.every(x => x.open));
});
test('all three pages load the shared look', () => { for (const f of ['nfl-game.html', 'ncaa-game.html', 'nhl-pregame.html']) assert.ok(readFileSync(new URL('../' + f, import.meta.url), 'utf8').includes('pregame.css'), f); });
test('the football board: blended % to win, points for the spread, both sides of each saved line', async () => {
  const {footballBoard, versus} = await import('../pregame-ui.mjs'), x = (team, line, edge, blended) => ({team, line, edge, blended, implied:.5, price:{odds:-110, book:'FanDuel'}});
  const t = footballBoard({away:'A', home:'B'}, [x('A', null, null, .4), x('B', null, null, .6)], [x('A', 3, -1.5), x('B', -3, 1.5)], [['Monday', -3.5], ['Now', -3]], 'MATRIX').textContent; for (const s of ['60.0%', 'B −3', '+1.5 MATRIX pts', '+3.5', '−3.5', '−110']) assert.ok(t.includes(s), s);
  assert.equal(footballBoard({away:'A', home:'B'}, [], [], [], 'x').textContent.includes('Line movement'), false); assert.deepEqual([versus('', .55, .5), versus('', .45, .5), versus('', .3451, .3449)].map(e => e.className || ''), ['pg-over', 'pg-under', '']);
});
