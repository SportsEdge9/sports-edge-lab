/* Top 5 Line Predictions (homepage): one board, a tab per sport, same look as Market Movers.
   Display only. The order comes from SEL_ENGINE.top5 and every number from the engine's published card. */
import { atsView, liveATS, watchPrices } from './ncaab-ats.mjs?v=2';
import { ICONS } from './board-icons.mjs?v=20261217';
import { need } from './need.mjs?v=20261228c';
const SPORTS = [['nfl', 'NFL'], ['nhl', 'NHL'], ['ncaaf', 'NCAAF'], ['ncaab', 'NCAAB']];
const ok = Number.isFinite, pct = p => (ok(p) ? (p * 100).toFixed(1) + '%' : '—'), signed = n => (n === 0 ? 'PK' : (n > 0 ? '+' : '') + n);
const spread = n => (n === 0 ? 'PK' : (n > 0 ? '+' : '-') + Math.abs(n).toFixed(1));
const BOOK = { draftkings: 'DraftKings', fanduel: 'FanDuel' };

/* one board row: { pick (yellow), also (white), big, unit, tag, tone, facts[], notes[] } */
export function rowOf(d, { g, play }, E) {
  const hockey = !!g.ml_win_prob, tier = play?.tier, facts = [], notes = [], fact = (k, v) => { if (v != null && v !== '' && v !== '—') facts.push([k, v]); };
  const stars = '★'.repeat(g.stars || 0), out = { facts, notes };
  if (d.sport === 'ncaab') {
    const a = atsView(g), ml = play?.market === 'ml';
    const win = a.winner ? a.winner + ' ML ' + a.ml : 'ML pending';
    out.pick = ml ? play.team + ' ML ' + signed(play.price) : a.pick || 'LINE PENDING';
    out.also = ml && a.pick ? a.pick : win;
    out.big = a.edge ?? '—'; out.unit = a.edge ? 'EDGE' : '';
    out.tag = ml ? tier : a.tier || (g.low_data ? 'LOW DATA' : '—');
    out.tone = out.tag === 'WAGER' ? 'wager' : out.tag === 'LEAN' ? 'lean' : 'pass';
    facts.push(['Engine ML',win], ...a.facts.map(([key,v]) =>
      [key === 'ATS price' ? 'Card price' : key === 'ATS EV' ? 'Card EV' : key === 'ATS NEED' ? 'Card NEED' : key,v]));
    if (ok(g.proj_margin)) fact('Projected margin', g.proj_margin === 0 ? 'Even' :
      (g.proj_margin > 0 ? g.home : g.away) + ' by ' + Math.abs(g.proj_margin).toFixed(1));
    if (ml) fact('ML tier',tier);
    if (g.low_data) notes.push('LOW DATA');
    if (a.pick && a.cal === 'Pending') notes.push('Calibration pending validation.');
    const w = d.writeupFor?.(g.matchup);
    if (w?.verdict) notes.push('Research: ' + w.verdict);
    return out;
  }
  if (hockey) {
    const side = g.engine_pick === g.away ? 'away' : 'home', pl = g.puckline || {};
    const best = Object.keys(pl).sort((a, b) => (pl[b].cover_prob || 0) - (pl[a].cover_prob || 0))[0], ml = g.engine_pick + ' ML ' + pct(g.ml_win_prob[side]);
    out.pick = play ? E.playLabel(play) + ' ' + signed(play.price) : ml;
    out.also = play ? 'Engine winner ' + g.engine_pick + ' ' + pct(g.ml_win_prob[side]) : best ? g[best] + ' ' + spread(pl[best].line) + ' ' + pct(pl[best].cover_prob) : '';
    out.big = pct(play ? play.blended_prob ?? play.model_prob : g.ml_win_prob[side]); out.unit = play && play.market !== 'ml' ? 'COVER' : 'WIN'; if (out.big === '—') out.unit = '';
    for (const s of ['away', 'home']) fact(g[s] + ' win', pct(g.ml_win_prob[s]));
    for (const s of ['away', 'home']) if (pl[s]) fact(g[s] + ' ' + spread(pl[s].line), pct(pl[s].cover_prob));
    fact('Projected total', g.projected_total);
    const p = g.probable_goalies; if (p && (p.away || p.home)) notes.push('Goalies' + (p.confirmed ? '' : ' (unconfirmed)') + ': ' + (p.away || '?') + ' vs ' + (p.home || '?'));
    out.tag = tier || (g.rating ? g.rating.toUpperCase() : 'PICK') + (stars ? ' ' + stars : '');
  } else {
    const s = E.nflSelections(g, d.feed), side = s.ats && ok(s.line) ? s.ats + ' ' + spread(s.line) : null, win = s.ml ? s.ml + ' ML ' + pct(s.winProb) : '';
    const ml = play?.market === 'ml';
    out.pick = ml ? play.team + ' ML ' + signed(play.price) : side || (s.atsLabel === 'NO EDGE' ? 'NO EDGE' : 'LINE PENDING');
    out.also = ml && side ? side : win;
    out.big = ok(s.edge) ? Math.abs(s.edge).toFixed(1) : '—'; out.unit = ok(s.edge) ? 'EDGE' : '';
    fact('Engine ML pick', s.ml); fact('Win probability', pct(s.winProb)); fact('ATS pick', side);
    if (ok(s.margin)) fact('Projected margin', s.margin === 0 ? 'Even' : (s.margin > 0 ? s.ats : s.ats === g.home ? g.away : g.home) + ' by ' + Math.abs(s.margin).toFixed(1));
    if (ok(s.edge)) fact('Edge', s.edge.toFixed(1) + ' points');
    if (ok(g.engine_total)) fact('Total', g.engine_total + (ok(g.market_total) ? ' vs line ' + g.market_total : ''));
    if (g.bowl) notes.push(g.bowl); if (g.qb) notes.push([/^QB/.test(g.qb) ? g.qb : 'QBs: ' + g.qb, ...(g.qb_flags || [])].join(' · '));
    out.tag = tier || (d.sport === 'ncaaf' ? 'PICK' + (stars ? ' ' + stars : '') : s.classification);
  }
  if (play) {
    fact('Price', signed(play.price) + (play.book ? ' ' + (BOOK[play.book] || play.book) : '')); if (ok(play.ev)) fact('EV', (play.ev >= 0 ? '+' : '') + (play.ev * 100).toFixed(1) + '%');
    const n = need(play.price, { prob: play.blended_prob ?? play.market_prob }); if (n) fact('Implied win %', n.evenText);
  }
  const w = d.writeupFor?.(g.matchup); if (w?.verdict) notes.push('Research: ' + w.verdict);
  out.tone = tier === 'WAGER' ? 'wager' : tier === 'LEAN' || tier === 'EARLY' ? 'lean' : 'pass';
  return out;
}

const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
const link = (sport, g) => (sport === 'nfl' ? './nfl-schedule.html?sport=NFL&selgame=' + encodeURIComponent(g.away + '-' + g.home) + '#games'
  : sport === 'ncaaf' ? './nfl-schedule.html?sport=CFB&selgame=' + encodeURIComponent(g.game_id) + '#games'
  : sport === 'nhl' ? './nhl-pregame.html?game=' + encodeURIComponent(g.game_id) : './ncaab-game.html?game=' + encodeURIComponent(g.game_id));
const fmt = (t, o) => new Date(t).toLocaleString('en-US', { timeZone: 'America/New_York', ...o });

async function boot(root) {
  const E = globalThis.SEL_ENGINE, q = n => root.querySelector('[data-top5-' + n + ']'), rows = q('rows'), status = q('status'), tabs = q('tabs'), key = q('key');
  if (!E) { status.textContent = 'Engine cards could not be loaded.'; return; }
  let data = [], tab = null; const open = new Set();
  for (const [id, label] of SPORTS) { const b = el('button', 'mm-tab'); b.type = 'button'; b.dataset.tab = id; b.innerHTML = ICONS[id]; b.append(el('span', '', label)); b.onclick = () => { tab = id; draw(); }; tabs.append(b); }
  const full = el('a', 'mm-tab'); full.innerHTML = ICONS.card; full.append(el('span', '', 'FULL CARD')); full.href = './sel-sport.html?sport=nfl'; tabs.append(full);
  let prices=null, painters=[];
  function draw() {
    painters=[];
    const d = data.find(x => x.sport === tab), label = SPORTS.find(s => s[0] === tab)[1];
    tabs.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.tab === tab)));
    full.href = './sel-sport.html?sport=' + tab;
    key.textContent = tab === 'nhl' ? 'The box shows its chance to win or cover.' : 'Edge is how many points the engine is off the market line.';
    const list = d ? E.top5(d) : [];
    if (!list.length) {
      const last = (d?.feed || d?.stale)?.date; rows.replaceChildren(el('li', 'mm-empty', label + ' card not posted yet.' + (last ? ' Last card: ' + fmt(last + 'T12:00:00Z', { month: 'short', day: 'numeric' }) + '.' : '')));
      status.textContent = ''; return;
    }
    rows.replaceChildren(...list.map((x, i) => {
      const { g } = x, r = rowOf(d, x, E), id = tab + g.game_id, li = el('li', 'mm-item' + (i ? '' : ' top')), b = el('button', 'mm-row'); b.type = 'button';
      b.setAttribute('aria-expanded', String(open.has(id))); b.setAttribute('aria-controls', 'top5-detail-' + i);
      const logos = el('span', 'mm-logos'); logos.append(E.teamLogo(tab, g.away, g.away_team_id), el('i', '', 'VS'), E.teamLogo(tab, g.home, g.home_team_id));
      const game = el('span', 'mm-game'), line = el('span', 'mm-line'); line.append(el('b', '', r.pick)); if (r.also) line.append(el('span', 'mm-arrow', ' · '), el('span', '', r.also));
      game.append(el('span', 'mm-match', g.matchup), line);
      const pill = el('span', 'mm-pill ' + (r.tone === 'wager' ? 'up' : r.tone)); pill.append(el('b', '', r.big), el('small', '', r.unit));
      b.append(el('span', 'mm-rank', String(i + 1)), el('span', 'mm-league', label), logos, game, el('span', 'mm-tag ' + r.tone, r.tag), pill, el('span', 'mm-chev'));
      const box = el('div', 'mm-detail'), grid = el('div', 'mm-grid'), t = g.kickoff_utc || g.tipoff_utc || g.puck_drop_utc; box.id = 'top5-detail-' + i; box.hidden = !open.has(id);
      r.facts.forEach(([k, v]) => { const c = el('div'); c.append(el('small', '', k), el('strong', '', String(v))); grid.append(c); }); box.append(grid);
      if (t) box.append(el('p', '', fmt(t, { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) + ' ET')); r.notes.forEach(n => box.append(el('p', '', n)));
      if (tab === 'ncaab' && g.ats_pick) {
        const extra=el('div','mm-grid'), note=el('p');
        box.append(extra,note);
        const paint=()=>{
          const live=liveATS(g,d.feed,prices);
          note.textContent=live.status;
          extra.replaceChildren(...live.facts.map(([k,v])=>{
            const cell=el('div'); cell.append(el('small','',k),el('strong','',v)); return cell;
          }));
        };
        painters.push(paint); paint();
      }
      const a = el('a', 'mm-link', 'GAME REPORT ›'); a.href = link(tab, g); box.append(a);
      b.onclick = () => { const on = !open.has(id); on ? open.add(id) : open.delete(id); box.hidden = !on; b.setAttribute('aria-expanded', String(on)); };
      li.append(b, box); return li;
    }));
    status.textContent = label + ' card: ' + fmt(d.feed.date + 'T12:00:00Z', { weekday: 'short', month: 'short', day: 'numeric' }) + (d.feed.week ? ', week ' + d.feed.week : '') + '.';
  }
  data = await (E.homeData || Promise.all(SPORTS.map(([s]) => E.load(s))));
  tab = SPORTS.map(s => s[0]).find(s => data.find(d => d.sport === s)?.feed?.games?.length) || 'nfl'; draw();
  if (data.some(d=>d.sport==='ncaab' && d.feed)) watchPrices(p=>{ prices=p; painters.forEach(fn=>fn()); });
}
if (typeof document !== 'undefined') {
  const go = () => { const r = document.querySelector('[data-top5]'); if (r) boot(r).catch(() => { r.querySelector('[data-top5-status]').textContent = 'Engine cards could not be loaded.'; }); };
  document.readyState === 'loading' ? document.addEventListener('DOMContentLoaded', go) : go();
}
