/* The Hit List: the owner's own short list, picked in the research chat and posted with WEBSITE COPY.
   Shown as written and in the owner's order. Nothing here adds, drops or reorders a pick, whatever the engine graded it.
   Engine numbers beside a pick are looked up, never calculated. Display only: official picks and graded records are separate.
   Reads PROP NOTES lines such as
     HIT LIST: M. Michkov (PHI) Shots on Goal UNDER 2.5 -196: CAUTION. Rank 1. Reason.
     HIT LIST: NYI @ COL Moneyline COL -260: CAUTION. Rank 2. Reason.
   and the older "DD1 — Matvei Michkov U2.5 shots, DraftKings -175. CAUTION. Original Hit List rank 1. ..." notes. */
import {KIND, need} from './need.mjs?v=20261228c';
const MARKETS = [['sog', 'Shots on goal', 'shots on goal|shots|sog'], ['points', 'Points', 'points?'], ['assists', 'Assists', 'assists?'], ['goals', 'Goals', 'goals?'], ['saves', 'Saves', 'saves?'],
  ['pass_yds', 'Pass yards', 'pass(?:ing)? (?:yds|yards)'], ['pass_att', 'Pass attempts', 'pass(?:ing)? att(?:empts)?'], ['pass_comp', 'Completions', '(?:pass )?completions'], ['pass_td', 'Pass TD', 'pass(?:ing)? tds?'],
  ['rush_yds', 'Rush yards', 'rush(?:ing)? (?:yds|yards)'], ['rush_att', 'Rush attempts', 'rush(?:ing)? att(?:empts)?'], ['rec_yds', 'Receiving yards', 'rec(?:eiving)? (?:yds|yards)'], ['receptions', 'Receptions', 'receptions'], ['anytime_td', 'Anytime TD', 'anytime td']];
const ANY = MARKETS.map(m => m[2]).join('|'), BOOK = '(?:@\\s*)?(draftkings|fanduel|betmgm|caesars|bet365|thescore(?: bet)?|dk|fd|mgm)?';
const BOOKS = {dk:'DraftKings', draftkings:'DraftKings', fd:'FanDuel', fanduel:'FanDuel', mgm:'BetMGM', betmgm:'BetMGM', caesars:'Caesars', bet365:'bet365', thescore:'theScore', 'thescore bet':'theScore'};
const marketOf = t => MARKETS.find(m => new RegExp('^(?:' + m[2] + ')$', 'i').test(t));
const PROP = new RegExp('^(.+?)\\s*(?:\\(([A-Z]{2,3})\\))?\\s+(' + ANY + ')\\s+(over|under)\\s+(\\d+(?:\\.\\d+)?)(?:\\s+([+-]\\d{3,5}|unpriced))?\\s*' + BOOK + '$', 'i');
const GAME = new RegExp('^([A-Z]{2,4}) @ ([A-Z]{2,4})\\s+(moneyline|ml|puck ?line|spread|ats)\\s+([A-Z]{2,4})(?:\\s+([+-]\\d+(?:\\.\\d+)?))??(?:\\s+([+-]\\d{3,5}))?\\s*' + BOOK + '$', 'i');
const OLD = new RegExp('^DD\\w*\\s*[—–-]\\s*(.+?)\\s+([OU])(\\d+(?:\\.\\d+)?)\\s+(' + ANY + '),?\\s*' + BOOK + '\\s*([+-]\\d{3,5})?', 'i');
const VERDICT = /\b(SUPPORT|CAUTION|AGAINST)\b/;
const num = v => typeof v === 'number' && Number.isFinite(v);
const pct = v => num(v) ? (v * 100).toFixed(1) + '%' : null;
const odds = v => num(v) ? (v > 0 ? '+' : '') + v : '';
const fold = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z ]+/g, ' ').trim();
const who = s => { const p = fold(s).split(/\s+/); return p.length > 1 ? p[0][0] + '|' + p.slice(1).join('') : p[0]; };      // "Matvei Michkov" = "M. Michkov"
const clean = s => s.replace(/\*\*|__/g, '').replace(/^[\s•\-\d.)]+(?=HIT LIST|DD)/i, '').replace(/[−–](?=\d)/g, '-').trim();

/* every pick in a write-up, in the owner's order */
export function picks(writeup, day, sport = 'nhl') {
  if (writeup?.date !== day || !Array.isArray(writeup.prop_notes)) return [];
  const notes = writeup.prop_notes.filter(n => typeof n === 'string').map(clean), out = [];
  const add = (p, rest, text) => out.push({sport, rank:Number(text.match(/\brank\s*#?\s*(\d+)/i)?.[1]) || null, verdict:rest.match(VERDICT)?.[1] || null,
    reason:rest.replace(/^\s*(SUPPORT|CAUTION|AGAINST)\b[.:]?\s*/, '').replace(/\b(?:Original )?(?:Hit List )?Rank\s*#?\s*\d+\.?\s*/i, '').trim(), ...p});
  for (const n of notes) {
    const m = n.match(/^(?:THE\s+)?HIT LIST\s*#?\d*\s*:\s*(.+)$/i); if (!m) continue;
    const cut = m[1].search(/:\s*(?:SUPPORT|CAUTION|AGAINST)\b/), head = (cut < 0 ? m[1].split(/[.:,]?\s+(?=Rank\s*#?\d)/i)[0].replace(/\.$/, '') : m[1].slice(0, cut)).trim(), rest = cut < 0 ? m[1].slice(head.length).replace(/^[.:\s]+/, '') : m[1].slice(cut + 1);
    if (!/[a-z]/i.test(head) || /^(none|no picks?)\b/i.test(head)) continue;
    const g = head.match(GAME), p = !g && head.match(PROP);
    if (g) add({kind:'game', away:g[1].toUpperCase(), home:g[2].toUpperCase(), market:/^(ml|moneyline)$/i.test(g[3]) ? 'ml' : 'puckline', team:g[4].toUpperCase(), line:g[5] ? Number(g[5]) : null, price:g[6] ? Number(g[6]) : null, book:g[7]}, rest, n);
    else if (p) add({kind:'prop', player:p[1].trim(), team:p[2]?.toUpperCase() || null, market:marketOf(p[3])[0], side:p[4].toLowerCase(), line:Number(p[5]), price:/\d/.test(p[6] || '') ? Number(p[6]) : null, book:p[7]}, rest, n);
    else add({kind:'text', label:head}, rest, n);            // a pick written another way is still shown, just without engine numbers
  }
  if (!out.length) for (const n of notes) {
    if (!/hit list rank\s*#?\d/i.test(n)) continue;
    const m = n.match(OLD), rest = n.replace(/^.*?\.\s+(?=SUPPORT|CAUTION|AGAINST)/, '');
    if (m) add({kind:'prop', player:m[1].trim(), team:null, market:marketOf(m[4])[0], side:m[2].toUpperCase() === 'O' ? 'over' : 'under', line:Number(m[3]), price:m[6] ? Number(m[6]) : null, book:m[5]}, rest, n);
  }
  return out.every(p => p.rank) ? out.sort((a, b) => a.rank - b.rank) : out;
}

/* adds the engine's published numbers for exactly the same selection */
export function lookUp(p, {board, card} = {}) {
  if (p.kind === 'prop') {
    const found = (board?.props || []).filter(r => r.market === p.market && Number(r.line) === p.line && who(r.player) === who(p.player) && (!p.team || r.team === p.team));
    const r = found.length === 1 ? found[0] : null; if (!r) return p;          // two players with one name: show no number rather than a wrong one
    const same = r.side === p.side, flip = v => num(v) ? (same ? v : 1 - v) : null;
    return {...p, team:r.team, id:String(r.player_id || ''), matchup:r.matchup, start:r.start_utc, prob:flip(r.final_prob), second:flip(r.second_opinion?.prob),
      tier:same ? r.tier : null, at:same ? r.price : null, final:flip(r.final_prob)};
  }
  if (p.kind === 'game') {
    const g = (card?.games || []).find(x => x.away === p.away && x.home === p.home); if (!g) return {...p, matchup:p.away + ' @ ' + p.home};
    const side = p.team === p.home ? 'home' : p.team === p.away ? 'away' : null, pl = g.puckline?.[side];
    const play = (card.plays || []).find(x => x.matchup === g.matchup && x.market === p.market && x.team === p.team && (p.market === 'ml' || Number(x.line) === p.line));
    const hp = g.final_home_win_prob ?? g.home_win_prob;          // NCAA football: the card's final %, not MATRIX's own
    const prob = p.market === 'ml' ? g.ml_win_prob?.[side] ?? (num(hp) ? (side === 'home' ? hp : 1 - hp) : null) : pl && Number(pl.line) === p.line ? pl.cover_prob : null;
    return {...p, matchup:g.matchup, start:g.puck_drop_utc || g.kickoff_utc, prob:num(prob) ? prob : null, tier:play?.tier || (num(prob) ? 'PASS' : null), at:play?.price ?? null, final:play?.blended_prob ?? play?.market_prob};
  }
  return p;
}

export const title = p => p.kind === 'prop' ? p.player + (p.team ? ' (' + p.team + ')' : '') : p.kind === 'game' ? p.team : p.label;
export const selection = p => { const price = [odds(p.price), BOOKS[String(p.book || '').toLowerCase()]].filter(Boolean).join(' ');
  const what = p.kind === 'prop' ? p.side.toUpperCase() + ' ' + p.line + ' ' + MARKETS.find(m => m[0] === p.market)[1] : p.kind === 'game' ? (p.market === 'ml' ? 'Moneyline' : (p.sport === 'nhl' ? 'Puck line ' : 'Spread ') + odds(p.line)) : '';
  return [what, price].filter(Boolean).join(' · '); };

/* ---------------------------------------------------------------- page */
const node = (tag, text, cls) => { const e = document.createElement(tag); if (text) e.textContent = text; if (cls) e.className = cls; return e; };
const badge = (t, kind) => node('span', t, 'hl-badge' + (kind ? ' hl-badge-' + kind : ''));
const clock = iso => Number.isFinite(Date.parse(iso)) ? new Date(iso).toLocaleTimeString('en-US', {timeZone:'America/New_York', hour:'numeric', minute:'2-digit'}) + ' ET' : null;

export function row(p, n, day, showReason = true) {
  const li = node('li', null, 'hl-item'), r = node('div', null, 'hl-row t6-row'), pic = node('span', null, 'hl-portrait'), name = title(p);
  li.dataset.hitListPick = String(n); pic.append(node('span', name.replace(/\(.*/, '').split(/[\s.]+/).filter(Boolean).map(x => x[0]).slice(0, 2).join('')));
  const y = Number(day.slice(0, 4)) - (Number(day.slice(5, 7)) < 7 ? 1 : 0);
  const src = p.sport !== 'nhl' ? null : p.kind === 'game' ? 'https://assets.nhle.com/logos/nhl/svg/' + p.team + '_light.svg'
    : /^\d{7}$/.test(p.id || '') && /^[A-Z]{2,3}$/.test(p.team || '') ? 'https://assets.nhle.com/mugs/nhl/' + y + (y + 1) + '/' + p.team + '/' + p.id + '.png' : null;
  if (src) { const img = node('img'); img.src = src; img.alt = ''; img.loading = 'lazy'; img.addEventListener('error', () => img.remove(), {once:true}); pic.append(img); }
  const info = node('span', null, 'hl-info'), tags = node('span', null, 'hl-badges');
  if (p.verdict) tags.append(badge('RESEARCH ' + p.verdict, {SUPPORT:'support', AGAINST:'against', CAUTION:'caution'}[p.verdict]));
  if (p.tier) tags.append(badge('ENGINE ' + p.tier + (num(p.at) && p.at !== p.price ? ' AT ' + odds(p.at) : ''), p.tier.toLowerCase()));
  const price = num(p.price) ? p.price : p.at, want = need(price, {prob:p.final});      // your price first, then the card's
  if (want) tags.append(badge(want.label, KIND[want.state]));
  info.append(node('span', name, 'hl-player'), node('span', selection(p), 'hl-selection'),
    node('span', [p.matchup, clock(p.start), num(p.prob) ? (num(p.final) && p.final === p.prob ? 'Blended ' : 'Engine ') + pct(p.prob) : 'No engine number', num(p.second) ? 'New engine ' + pct(p.second) : null].filter(Boolean).join(' · '), 'hl-matchup'), tags);
  r.append(node('span', String(n), 'hl-number'), pic, info); li.append(r);
  if (showReason && p.reason) li.append(node('p', p.reason, 'hl-mine-reason'));
  return li;
}

async function json(path) { try { const r = await fetch(path + '?v=' + Date.now(), {cache:'no-store'}); return r.ok ? await r.json() : null; } catch { return null; } }
export const today = () => new Intl.DateTimeFormat('en-CA', {timeZone:'America/New_York', year:'numeric', month:'2-digit', day:'2-digit'}).format(new Date());

export async function load(day) {
  const lists = await Promise.all(['nhl', 'nfl'].map(async s => {
    const mine = picks(await json('./data/sel/' + s + '/writeups/latest.json'), day, s); if (!mine.length) return [];
    const [board, card] = await Promise.all([json('./data/sel/prop-board/' + s + '.json'), json('./data/sel/' + s + '/latest.json')]);
    const now = {board:s === 'nhl' && board?.date !== day ? null : board, card:s === 'nhl' && card?.date !== day ? null : card};
    return mine.map(p => lookUp(p, now)); }));
  return lists.flat();
}

async function start(root) {
  const rows = root.querySelector('[data-my-rows]'), status = root.querySelector('[data-my-status]'); let shown = null;
  async function update() {
    const day = today(), list = await load(day), now = JSON.stringify([day, list]); if (now === shown) return; shown = now;
    status.textContent = day + ' · ' + (list.length ? list.length + (list.length === 1 ? ' pick' : ' picks') : 'not posted yet');
    rows.replaceChildren(...(list.length ? list.map((p, i) => row(p, i + 1, day)) : [node('li', "Today's Hit List isn't posted yet. It shows here after you post WEBSITE COPY with your HIT LIST lines.", 'hl-empty')]));
  }
  await update(); setInterval(() => { if (document.visibilityState !== 'hidden') update(); }, 60000);
}
if (typeof document !== 'undefined') document.querySelectorAll('[data-my-hit-list]').forEach(start);
