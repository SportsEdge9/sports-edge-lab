export const SPORTS = { nfl: 'NFL', ncaaf: 'NCAA Football', nhl: 'NHL', ncaab: 'NCAA Basketball', mlb: 'MLB', other: 'Other' };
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

export function validateLedger(doc) {
  if (doc?.schema !== 'SEL_BOSS_CARD_V1' || !Array.isArray(doc.wagers)) throw new Error('Invalid wager history');
  const ids = new Set();
  for (const w of doc.wagers) {
    if (!w || typeof w.id !== 'string' || !w.id || ids.has(w.id) || !SPORTS[w.sport] || !RESULTS.includes(w.result) ||
      typeof w.pick !== 'string' || !w.pick.trim() || !/^\d{4}-\d{2}-\d{2}$/.test(w.date) ||
      (w.odds != null && !validOdds(w.odds)) || (w.risk_units != null && !validStake(w.risk_units))) throw new Error('Invalid wager entry');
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
function ticket(w) {
  const row = element('article', `ticket ${w.result}`);
  const main = element('div');
  main.append(element('p', 'meta', `${SPORTS[w.sport]} · ${displayDate(w.date)}`), element('h3', '', w.pick));
  const odds = w.odds == null ? 'Odds unrecorded' : `${w.odds > 0 ? '+' : ''}${w.odds}`;
  main.append(element('p', 'details', [odds, w.risk_units == null ? 'Stake unrecorded' : `${units(w.risk_units)} risked`, w.book, w.matchup].filter(Boolean).join(' · ')));
  if (w.actual) main.append(element('p', 'actual', `Final: ${w.actual}`));
  if (w.notes) main.append(element('p', 'note', w.notes));
  const side = element('div', 'ticket-side');
  const profit = ticketProfit(w);
  side.append(element('span', 'badge', w.result), element('span', `return ${color(profit)}`, w.result === 'OPEN' ? 'Pending' : units(profit, true)));
  if (w.result !== 'OPEN') side.append(element('small', '', profit == null ? 'Details needed' : 'Net units'));
  if (Number.isInteger(w.issue_number) && w.issue_number > 0) {
    const link = element('a', '', 'Update ticket');
    link.href = `https://github.com/SportsEdge9/sports-edge-lab/issues/${w.issue_number}`;
    side.append(link);
  }
  row.append(main, side);
  return row;
}

export function csvText(wagers) {
  const columns = ['id', 'date', 'sport', 'pick', 'odds', 'risk_units', 'result', 'net_units', 'book', 'matchup', 'actual', 'notes'];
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
  const url = new URL(location.href);
  const state = { sport: SPORTS[url.searchParams.get('sport')] ? url.searchParams.get('sport') : 'all', period: 'all', date: '' };
  sportInput.value = state.sport;
  let doc, visible = [];
  function render() {
    visible = filterWagers(doc.wagers, state);
    const s = summarize(visible);
    exportButton.disabled = !visible.length;
    root.replaceChildren();
    const range = state.date ? displayDate(state.date) : { all: 'All dates', today: 'Today', week: 'Last 7 days' }[state.period];
    root.append(element('p', 'view-label', `${state.sport === 'all' ? 'All sports' : SPORTS[state.sport]} · ${range} · ${visible.length} ticket${visible.length === 1 ? '' : 's'}`));
    const stats = element('div', 'stats');
    stats.append(stat('RECORD', s.total ? `${s.wins}–${s.losses}` : '—', `${s.pushes} push${s.pushes === 1 ? '' : 'es'} · ${s.voids} void${s.voids === 1 ? '' : 's'}`),
      stat(s.incomplete ? 'NET UNITS · KNOWN' : 'NET UNITS', units(s.net, true), `ROI ${percent(s.roi)}`, color(s.net)),
      stat('HIT RATE', percent(s.hitRate), `${s.wins + s.losses} decided ticket${s.wins + s.losses === 1 ? '' : 's'}`),
      stat('OPEN RISK', units(s.openRisk), `${s.open} open ticket${s.open === 1 ? '' : 's'}${s.unknownOpenRisk ? ` · ${s.unknownOpenRisk} missing stake` : ''}`));
    root.append(stats);
    if (s.incomplete) root.append(element('p', 'partial', `${s.incomplete} settled ticket${s.incomplete === 1 ? ' needs' : 's need'} more price or stake details. The record includes every result; net units and ROI cover ${s.accounted} tickets with sufficient details.`));
    if (!doc.wagers.length) { root.append(empty('Your card starts here.', 'Add today’s wagers or enter completed bets using their original dates and results.')); return; }
    for (const [title, open] of [['OPEN TICKETS', true], ['SETTLED HISTORY', false]]) {
      const wagers = visible.filter(w => (w.result === 'OPEN') === open).sort((a, b) => (open ? a.date.localeCompare(b.date) : b.date.localeCompare(a.date)) || a.id.localeCompare(b.id));
      const heading = element('h2', 'section-heading', title); heading.append(element('span', '', wagers.length)); root.append(heading);
      const list = element('div', 'tickets');
      wagers.forEach(w => list.append(ticket(w)));
      root.append(wagers.length ? list : empty(open ? 'No open wagers in this view.' : 'No settled wagers in this view.', open ? 'Your active tickets will appear here.' : 'Use All dates or choose an earlier date to browse your history.'));
    }
  }
  document.querySelectorAll('[data-period]').forEach(button => button.addEventListener('click', () => {
    state.period = button.dataset.period; state.date = ''; dateInput.value = '';
    document.querySelectorAll('[data-period]').forEach(b => b.setAttribute('aria-pressed', String(b === button)));
    if (doc) render();
  }));
  sportInput.addEventListener('change', () => {
    state.sport = sportInput.value;
    if (state.sport === 'all') url.searchParams.delete('sport'); else url.searchParams.set('sport', state.sport);
    history.replaceState(null, '', url);
    if (doc) render();
  });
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
