export const SPORTS = { nfl: 'NFL', ncaaf: 'NCAA Football', nhl: 'NHL', ncaab: 'NCAA Basketball', mlb: 'MLB', nba: 'NBA', other: 'Other' };
export const BET_TYPES = { game: 'GAME · ATS / ML', prop: 'PLAYER PROP', parlay: 'PARLAY', other: 'OTHER', unspecified: 'PERSONAL WAGER' };
const RESULTS = ['OPEN', 'WIN', 'LOSS', 'PUSH', 'VOID'];
const validStake = n => typeof n === 'number' && Number.isFinite(n) && n > 0;
const validOdds = n => Number.isInteger(n) && Math.abs(n) >= 100;
const units = (n, signed = false) => n == null ? '—' : `${signed && n > 0 ? '+' : ''}${(Math.abs(n) < 0.0000001 ? 0 : n).toFixed(2)}u`;
const percent = n => n == null ? '—' : `${(n * 100).toFixed(1)}%`;
const color = n => n > 0 ? 'positive' : n < 0 ? 'negative' : '';

export function easternDate(now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(now);
  const value = type => parts.find(p => p.type === type).value;
  return `${value('year')}-${value('month')}-${value('day')}`;
}

export function ticketProfit(wager) {
  if (wager.result === 'OPEN') return null;
  if (['PUSH', 'VOID'].includes(wager.result)) return 0;
  if (!validStake(wager.risk_units)) return null;
  if (wager.result === 'LOSS') return -wager.risk_units;
  if (wager.result !== 'WIN' || !validOdds(wager.odds)) return null;
  return wager.risk_units * (wager.odds > 0 ? wager.odds / 100 : 100 / Math.abs(wager.odds));
}

export function summarize(wagers) {
  const count = result => wagers.filter(w => w.result === result).length;
  const settled = wagers.filter(w => ['WIN', 'LOSS', 'PUSH'].includes(w.result));
  const accounted = settled.filter(w => validStake(w.risk_units) && ticketProfit(w) !== null);
  const risk = accounted.reduce((sum, w) => sum + w.risk_units, 0);
  const net = accounted.reduce((sum, w) => sum + ticketProfit(w), 0);
  const open = wagers.filter(w => w.result === 'OPEN');
  const wins = count('WIN'), losses = count('LOSS');
  return { total: wagers.length, wins, losses, pushes: count('PUSH'), voids: count('VOID'), open: open.length,
    net: accounted.length ? net : null, roi: risk ? net / risk : null, hitRate: wins + losses ? wins / (wins + losses) : null,
    openRisk: open.reduce((sum, w) => sum + (validStake(w.risk_units) ? w.risk_units : 0), 0),
    unknownOpenRisk: open.filter(w => !validStake(w.risk_units)).length,
    incomplete: settled.length - accounted.length, accounted: accounted.length };
}

export function filterWagers(wagers, { sport = 'all', period = 'all', date = '' } = {}, today = easternDate()) {
  const start = new Date(`${today}T12:00:00Z`);
  start.setUTCDate(start.getUTCDate() - 6);
  const weekStart = start.toISOString().slice(0, 10);
  return wagers.filter(w => (sport === 'all' || w.sport === sport) &&
    (date ? w.date === date : period === 'today' ? w.date === today : period === 'week' ? w.date >= weekStart && w.date <= today : true));
}

export function betType(wager) {
  if (wager.legs?.length) return 'parlay';
  if (Object.hasOwn(BET_TYPES, wager.bet_type) && wager.bet_type !== 'unspecified') return wager.bet_type;
  if (wager.player) return 'prop';
  return 'unspecified';
}

export function cumulativeUnits(wagers, limit = 50) {
  const accounted = wagers.filter(w => ['WIN', 'LOSS', 'PUSH'].includes(w.result) && validStake(w.risk_units) && ticketProfit(w) !== null)
    .slice().sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
  let total = 0;
  const points = [{ index: 0, units: 0, date: null }];
  accounted.forEach((w, i) => { total += ticketProfit(w); points.push({ index: i + 1, units: total, date: w.date }); });
  return accounted.length ? points.slice(-(limit + 1)) : [];
}

export function ticketTeams(wager) {
  if (Array.isArray(wager.teams) && wager.teams.length) return wager.teams.map(t => typeof t === 'string' ? { code: t.toUpperCase(), sport: wager.sport } : { ...t, sport: t.sport || wager.sport });
  const match = String(wager.matchup || '').match(/^\s*([A-Z0-9&-]{2,10})\s+(?:@|at|vs\.?)\s+([A-Z0-9&-]{2,10})\s*$/i);
  return match ? [match[1], match[2]].map(code => ({ code: code.toUpperCase(), sport: wager.sport })) : [];
}

export function safePlayerImage(url) {
  if (typeof url !== 'string' || !url) return false;
  if (/^\.\/assets\/[A-Za-z0-9_./-]+\.(?:png|webp|jpe?g)$/i.test(url) && !url.includes('..')) return true;
  try { const parsed = new URL(url); return parsed.protocol === 'https:' && !parsed.username && !parsed.password && !parsed.port && ['a.espncdn.com', 'assets.nhle.com'].includes(parsed.hostname); } catch { return false; }
}

export function validateLedger(doc) {
  if (doc?.schema !== 'SEL_BOSS_CARD_V1' || !Array.isArray(doc.wagers)) throw new Error('Invalid wager history');
  const ids = new Set();
  for (const w of doc.wagers) {
    if (!w || typeof w.id !== 'string' || !w.id || ids.has(w.id) || !Object.hasOwn(SPORTS, w.sport) || !RESULTS.includes(w.result) ||
      typeof w.pick !== 'string' || !w.pick.trim() || !/^\d{4}-\d{2}-\d{2}$/.test(w.date) ||
      (w.odds != null && !validOdds(w.odds)) || (w.risk_units != null && !validStake(w.risk_units))) throw new Error('Invalid wager entry');
    if (w.player_image && !safePlayerImage(w.player_image)) throw new Error('Invalid player image');
    if (w.bet_type && !Object.hasOwn(BET_TYPES, w.bet_type)) throw new Error('Invalid bet type');
    if (w.legs && (!Array.isArray(w.legs) || w.legs.length > 30 || w.legs.some(leg => !leg || typeof leg.pick !== 'string' || !leg.pick.trim() || !Object.hasOwn(SPORTS, leg.sport) || (leg.odds != null && !validOdds(leg.odds)) || (leg.result && !RESULTS.includes(leg.result))))) throw new Error('Invalid ticket legs');
    for (const source of [w, ...(w.legs || [])]) {
      if (source.teams != null && !Array.isArray(source.teams)) throw new Error('Invalid teams');
      for (const team of ticketTeams(source)) if (!/^[A-Z0-9&-]{1,10}$/.test(team.code) || !Object.hasOwn(SPORTS, team.sport) || (team.id != null && !/^\d{1,10}$/.test(String(team.id)))) throw new Error('Invalid team logo');
    }
    ids.add(w.id);
  }
  return doc;
}

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  return node;
}
function displayDate(date) {
  return new Date(`${date}T12:00:00Z`).toLocaleDateString('en-US', { timeZone: 'America/New_York', month: 'short', day: 'numeric', year: 'numeric' });
}
function empty(title, description) {
  const box = element('div', 'empty');
  box.append(element('strong', '', title), document.createTextNode(description));
  return box;
}
function stat(title, value, sub, tone = '') {
  const box = element('div', 'stat');
  box.append(element('h2', '', title), element('strong', tone, value), element('p', '', sub));
  return box;
}

function sportIcon(sport) {
  const box = element('span', `sport-icon ${['ncaaf', 'ncaab'].includes(sport) ? 'college' : ''}`);
  if (['ncaaf', 'ncaab'].includes(sport)) { box.textContent = 'NCAA'; return box; }
  const label = sport === 'other' ? 'SEL' : sport.toUpperCase();
  box.textContent = label;
  if (['nfl', 'nhl', 'mlb', 'nba'].includes(sport)) {
    const img = element('img'); img.alt = `${label} logo`; img.loading = 'lazy';
    img.src = `https://a.espncdn.com/i/teamlogos/leagues/500/${sport}.png`;
    img.onerror = () => box.replaceChildren(document.createTextNode(label)); box.replaceChildren(img);
  }
  return box;
}

function teamIcon(team) {
  const box = element('span', 'team-logo');
  if (globalThis.SEL_ENGINE) box.append(SEL_ENGINE.teamLogo(team.sport, team.code, team.id));
  else box.textContent = team.code;
  return box;
}

function portrait(w) {
  const initials = String(w.player || '').trim().split(/\s+/).map(v => v[0]).slice(0, 2).join('');
  const box = element('span', 'player-photo', initials);
  if (safePlayerImage(w.player_image)) {
    const img = element('img'); img.src = w.player_image; img.alt = `${w.player} portrait`; img.loading = 'lazy';
    img.onerror = () => box.replaceChildren(document.createTextNode(initials)); box.replaceChildren(img);
  }
  return box;
}

const oddsText = n => n == null ? '—' : `${n > 0 ? '+' : ''}${n}`;
const resultText = r => ({ WIN: '✓ WIN', LOSS: '✕ LOSS', PUSH: 'PUSH', VOID: 'VOID', OPEN: 'OPEN' })[r];
const shortSport = s => ({ ncaaf: 'NCAA FB', ncaab: 'NCAA BB', other: 'Other' })[s] || SPORTS[s];

function ticket(w) {
  const row = element('article', `ticket ${w.result}`);
  const head = element('header', 'ticket-head'), type = element('span', 'ticket-type');
  type.append(sportIcon(w.sport), document.createTextNode(w.legs?.length ? `${w.legs.length}-LEG ${BET_TYPES[betType(w)]}` : BET_TYPES[betType(w)]));
  head.append(type, element('span', 'badge', resultText(w.result)));
  const main = element('div', 'ticket-body');
  main.append(element('p', 'meta', [displayDate(w.date), shortSport(w.sport), w.book, w.matchup].filter(Boolean).join(' · ')));
  const teams = ticketTeams(w);
  if (w.player || teams.length) {
    const identity = element('div', 'ticket-identity'), info = element('div');
    if (w.player) { identity.append(portrait(w)); info.append(element('p', 'player-label', w.player)); }
    if (teams.length) { const line = element('div', 'team-line'); teams.forEach((team, index) => { if (index && teams.length === 2) line.append(element('span', 'versus', 'VS')); line.append(teamIcon(team)); }); info.append(line); }
    identity.append(info); main.append(identity);
  }
  main.append(element('h3', '', w.pick));
  if (w.legs?.length) {
    const legs = element('ol', 'leg-list');
    w.legs.forEach(leg => { const item = element('li'); item.append(sportIcon(leg.sport)); ticketTeams(leg).slice(0, 2).forEach(t => item.append(teamIcon(t))); item.append(element('span', 'leg-label', leg.pick), element('span', 'leg-price', oddsText(leg.odds))); if (leg.result && leg.result !== 'OPEN') item.append(element('span', `leg-price ${leg.result === 'WIN' ? 'positive' : leg.result === 'LOSS' ? 'negative' : ''}`, resultText(leg.result))); legs.append(item); });
    main.append(legs);
  }
  const profit = ticketProfit(w), potential = ticketProfit({ ...w, result: 'WIN' });
  const data = element('div', 'ticket-data');
  for (const [label, value, tone] of [['ODDS', oddsText(w.odds), ''], ['UNITS RISKED', units(w.risk_units), ''], [w.result === 'OPEN' ? 'POTENTIAL PROFIT' : 'NET UNITS', units(w.result === 'OPEN' ? potential : profit, true), color(w.result === 'OPEN' ? potential : profit)]]) { const cell = element('div'); cell.append(element('small', '', label), element('strong', tone, value)); data.append(cell); }
  main.append(data);
  if (w.actual) main.append(element('p', 'actual', `Final: ${w.actual}`));
  if (w.notes) main.append(element('p', 'note', w.notes));
  const foot = element('footer', 'ticket-footer'), barcode = element('span', 'barcode'); barcode.setAttribute('aria-hidden', 'true');
  foot.append(barcode, element('span', '', 'SPORTS EDGE LAB · BIG VERN'));
  if (Number.isInteger(w.issue_number) && w.issue_number > 0) {
    const link = element('a', '', 'Update ticket');
    link.href = `https://github.com/SportsEdge9/sports-edge-lab/issues/${w.issue_number}`;
    foot.append(link);
  }
  row.append(head, main, foot);
  return row;
}

function table(headers, rows) {
  const wrap = element('div', 'table-wrap'), t = element('table'), head = element('thead'), heading = element('tr'), body = element('tbody');
  headers.forEach(text => { const cell = element('th', '', text); cell.scope = 'col'; heading.append(cell); }); head.append(heading);
  rows.forEach(cells => { const row = element('tr'); cells.forEach(value => { const cell = element('td'); cell.append(value instanceof Node ? value : document.createTextNode(String(value))); row.append(cell); }); body.append(row); });
  t.append(head, body); wrap.append(t); return wrap;
}

function recordCells(wagers, label) {
  const s = summarize(wagers);
  return [label, `${s.wins}–${s.losses}–${s.pushes}`, percent(s.hitRate), element('strong', color(s.net), units(s.net, true)), element('span', color(s.roi), `${percent(s.roi)}${s.incomplete ? '*' : ''}`)];
}

function chart(wagers) {
  const points = cumulativeUnits(wagers);
  if (!points.length) return empty('Your units history', 'Settled tickets with recorded odds and stakes will draw this chart.');
  const svgNS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(svgNS, 'svg'); svg.classList.add('equity-chart'); svg.setAttribute('viewBox', '0 0 640 245'); svg.setAttribute('role', 'img');
  const add = (tag, attributes, text) => { const node = document.createElementNS(svgNS, tag); Object.entries(attributes).forEach(([key, value]) => node.setAttribute(key, value)); if (text != null) node.textContent = text; svg.append(node); return node; };
  const total = points.at(-1).units;
  add('title', {}, `Cumulative known net units: ${units(total, true)}`);
  const min = Math.min(0, ...points.map(p => p.units)), max = Math.max(0, ...points.map(p => p.units));
  const padding = Math.max((max - min) * 0.12, 0.25), low = min - padding, high = max + padding;
  const x = index => 57 + index / Math.max(1, points.length - 1) * 562, y = value => 206 - (value - low) / (high - low) * 177;
  for (let i = 0; i < 5; i++) { const value = low + (high - low) * i / 4; add('line', { x1: 57, x2: 619, y1: y(value), y2: y(value), stroke: '#354763', 'stroke-width': 1 }); add('text', { x: 49, y: y(value) + 4, fill: '#bccbe0', 'text-anchor': 'end', 'font-size': 10 }, `${value.toFixed(1)}u`); }
  add('line', { x1: 57, x2: 619, y1: y(0), y2: y(0), stroke: '#bcb17d', 'stroke-width': 1, 'stroke-dasharray': '4 4' });
  add('polyline', { points: points.map((p, i) => `${x(i)},${y(p.units)}`).join(' '), fill: 'none', stroke: total >= 0 ? '#a3ff78' : '#ff8c83', 'stroke-width': 3, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' });
  add('circle', { cx: x(points.length - 1), cy: y(total), r: 4.5, fill: total >= 0 ? '#a3ff78' : '#ff8c83' });
  add('text', { x: 619, y: 15, fill: total >= 0 ? '#a3ff78' : '#ff8c83', 'text-anchor': 'end', 'font-size': 16, 'font-weight': 850 }, units(total, true));
  add('text', { x: 57, y: 233, fill: '#aebed3', 'font-size': 10 }, points[0].date ? displayDate(points[0].date) : 'Start');
  add('text', { x: 619, y: 233, fill: '#aebed3', 'text-anchor': 'end', 'font-size': 10 }, displayDate(points.at(-1).date));
  const box = element('div'); box.append(svg, element('p', 'chart-note', 'Latest 50 accounted tickets · earlier known returns carry forward · original event dates')); return box;
}

function tracker(wagers) {
  const settled = wagers.filter(w => w.result !== 'OPEN'), section = element('section', 'tracker'); section.id = 'tracker';
  const heading = element('header', 'tracker-heading'), text = element('div');
  text.append(element('h2', '', 'HISTORICAL TRACKER'), element('p', '', `${settled.length} completed ticket${settled.length === 1 ? '' : 's'} · original dates and recorded prices`)); heading.append(text, element('span', 'tracker-seal', 'SEL')); section.append(heading);
  const grid = element('div', 'dashboard-grid');
  const panel = (title, content) => { const p = element('section', 'dashboard-panel'); p.append(element('h3', '', title), content); grid.append(p); };
  const sportRows = Object.keys(SPORTS).filter(s => settled.some(w => w.sport === s)).map(s => { const label = element('span', 'sport-cell'); label.append(sportIcon(s), document.createTextNode(shortSport(s))); return recordCells(settled.filter(w => w.sport === s), label); });
  panel('BY SPORT', sportRows.length ? table(['SPORT', 'W–L–P', 'WIN %', 'UNITS', 'ROI'], sportRows) : empty('Your sport records', 'Completed wagers will build your record here.'));
  panel('CUMULATIVE UNITS', chart(settled));
  const types = [...new Set(settled.map(betType))];
  const typeRows = types.map(type => recordCells(settled.filter(w => betType(w) === type), type === 'unspecified' ? 'Unclassified' : BET_TYPES[type]));
  panel('BET TYPE BREAKDOWN', typeRows.length ? table(['TYPE', 'W–L–P', 'WIN %', 'UNITS', 'ROI'], typeRows) : empty('Game wagers, props and parlays', 'Your completed tickets will be grouped by bet type.'));
  const exposure = summarize(wagers);
  const box = element('div'); box.append(stat('OPEN UNITS RISKED', units(exposure.openRisk), `${exposure.open} active tickets${exposure.unknownOpenRisk ? ` · ${exposure.unknownOpenRisk} missing stake` : ''}`));
  panel('ON THE BOARD', box);
  section.append(grid);
  const recent = settled.slice().sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id));
  const recentPanel = element('section', 'dashboard-panel recent-wrap'); recentPanel.append(element('h3', '', 'RECENT 10 WAGERS'));
  if (recent.length) recentPanel.append(table(['DATE', 'SPORT', 'WAGER', 'ODDS', 'RESULT', 'UNITS'], recent.slice(0, 10).map(w => [displayDate(w.date), shortSport(w.sport), element('span', 'recent-pick', w.pick), oddsText(w.odds), element('span', `recent-result ${w.result === 'WIN' ? 'positive' : w.result === 'LOSS' ? 'negative' : ''}`, resultText(w.result)), element('strong', color(ticketProfit(w)), units(ticketProfit(w), true))])));
  else recentPanel.append(empty('Your completed wagers', 'Backfill any past date to start your historical tracker.'));
  section.append(recentPanel);
  if (recent.length) { const details = element('details', 'settled-list'), summary = element('summary', '', `Browse all ${recent.length} settled tickets`), list = element('div', 'tickets'); recent.forEach(w => list.append(ticket(w))); details.append(summary, list); section.append(details); }
  return section;
}

export function csvText(wagers) {
  const columns = ['id', 'date', 'sport', 'bet_type', 'pick', 'odds', 'risk_units', 'result', 'net_units', 'book', 'matchup', 'actual', 'notes'];
  const cell = value => {
    let text = String(value ?? '');
    if (typeof value === 'string' && /^[=+@\-\t\r\n]/.test(text)) text = `'${text}`;
    return `"${text.replaceAll('"', '""')}"`;
  };
  return [columns, ...wagers.map(w => columns.map(k => k === 'net_units' ? ticketProfit(w) : w[k]))].map(row => row.map(cell).join(',')).join('\r\n');
}

async function boot() {
  const root = document.getElementById('content');
  const sportInput = document.getElementById('sport');
  const dateInput = document.getElementById('date');
  const exportButton = document.getElementById('export');
  const sportTabs = document.getElementById('sport-tabs');
  const url = new URL(location.href);
  const state = { sport: Object.hasOwn(SPORTS, url.searchParams.get('sport')) ? url.searchParams.get('sport') : 'all', period: 'all', date: '' };
  sportInput.value = state.sport;
  let doc, visible = [];
  function setSport(value) {
    state.sport = value; sportInput.value = value;
    if (value === 'all') url.searchParams.delete('sport'); else url.searchParams.set('sport', value);
    history.replaceState(null, '', url);
    sportTabs.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.sport === value)));
    if (doc) render();
  }
  for (const [key, name] of [['all', 'ALL'], ...Object.keys(SPORTS).map(s => [s, shortSport(s)])]) {
    const button = element('button'); button.type = 'button'; button.dataset.sport = key; button.setAttribute('aria-pressed', String(key === state.sport)); button.setAttribute('aria-label', key === 'all' ? 'All sports' : SPORTS[key]);
    if (key !== 'all') button.append(sportIcon(key)); button.append(document.createTextNode(name)); button.addEventListener('click', () => setSport(key)); sportTabs.append(button);
  }
  function render() {
    visible = filterWagers(doc.wagers, state);
    const s = summarize(visible);
    exportButton.disabled = !visible.length;
    root.replaceChildren();
    const range = state.date ? displayDate(state.date) : { all: 'All dates', today: 'Today', week: 'Last 7 days' }[state.period];
    root.append(element('p', 'view-label', `${state.sport === 'all' ? 'All sports' : SPORTS[state.sport]} · ${range} · ${visible.length} ticket${visible.length === 1 ? '' : 's'}`));
    const stats = element('div', 'stats');
    stats.append(stat('OVERALL RECORD', s.total ? `${s.wins}–${s.losses}–${s.pushes}` : '—', `Wins · Losses · Pushes / ${s.voids} void`),
      stat('WIN RATE', percent(s.hitRate), `${s.wins + s.losses} decided tickets`),
      stat(s.incomplete ? 'UNITS PROFIT · KNOWN' : 'UNITS PROFIT', units(s.net, true), `${s.accounted} accounted tickets`, color(s.net)),
      stat(s.incomplete ? 'ROI · KNOWN' : 'ROI', percent(s.roi), 'Net profit / settled units', color(s.roi)));
    root.append(stats);
    if (s.incomplete) root.append(element('p', 'partial', `${s.incomplete} settled ticket${s.incomplete === 1 ? ' needs' : 's need'} more price or stake details. The record includes every result; net units and ROI cover ${s.accounted} tickets with sufficient details.`));
    const open = visible.filter(w => w.result === 'OPEN').sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
    const heading = element('h2', 'section-heading', 'ON THE CARD'); heading.append(element('span', '', `${open.length} OPEN`)); root.append(heading);
    const list = element('div', 'tickets'); open.forEach(w => list.append(ticket(w)));
    root.append(open.length ? list : empty(!doc.wagers.length ? 'Your card starts here.' : 'No open wagers in this view.', 'Add a new ticket or backfill a completed wager using its original date.'));
    root.append(tracker(visible));
    if (s.incomplete) root.append(element('p', 'chart-note', '* Sport and bet-type ROI use recorded stakes with sufficient accounting details.'));
  }
  document.querySelectorAll('[data-period]').forEach(button => button.addEventListener('click', () => {
    state.period = button.dataset.period; state.date = ''; dateInput.value = '';
    document.querySelectorAll('[data-period]').forEach(b => b.setAttribute('aria-pressed', String(b === button)));
    if (doc) render();
  }));
  sportInput.addEventListener('change', () => setSport(sportInput.value));
  dateInput.addEventListener('change', () => {
    state.date = dateInput.value;
    document.querySelectorAll('[data-period]').forEach(b => b.setAttribute('aria-pressed', String(!state.date && b.dataset.period === state.period)));
    if (doc) render();
  });
  exportButton.addEventListener('click', () => {
    const blob = new Blob(['\ufeff', csvText(visible)], { type: 'text/csv;charset=utf-8' });
    const href = URL.createObjectURL(blob), a = element('a');
    a.href = href; a.download = `boss-card-${state.date || easternDate()}.csv`; a.click();
    setTimeout(() => URL.revokeObjectURL(href), 1000);
  });
  try {
    const response = await fetch(`./data/boss-card/wagers.json?v=${Date.now()}`, { cache: 'no-store' });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    doc = validateLedger(await response.json());
    if (doc.updated_utc) {
      const updated = new Date(doc.updated_utc);
      if (!Number.isNaN(updated.getTime())) document.getElementById('updated').textContent = `Updated ${updated.toLocaleString('en-US', { timeZone: 'America/New_York', month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' })} ET`;
    }
    render();
  } catch (error) {
    root.replaceChildren(element('p', 'error', 'Your wager history could not be loaded. Refresh the page to try again.'));
  }
}

if (typeof document !== 'undefined') boot();
