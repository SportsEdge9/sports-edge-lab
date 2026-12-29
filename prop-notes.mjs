/* Words for the Prop Chart: a short explanation made from the published numbers, and the owner's own research.
   Two separate things, always labelled apart:
     explain(r)   only restates numbers already on the board. It knows nothing about tonight's news and never changes a number.
     attach(...)  the research: verdict and reason from PROP NOTES (WEBSITE COPY), and reason tags from the list pasted at /props/.
   Research is matched on player, team, market and line, and only for a game the write-up covers, so last night's notes never show on today's prop. */
const num = v => typeof v === 'number' && Number.isFinite(v);
const fold = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z ]+/g, ' ').trim();
const who = s => { const p = fold(s).split(/\s+/); return p.length > 1 ? p[0][0] + '|' + p.slice(1).join('') : p[0]; };       // "Matvei Michkov" = "M. Michkov"
const MARKETS = [['sog', 'shots on goal|shots|sog'], ['points', 'points?'], ['assists', 'assists?'], ['goals', 'goals?'], ['saves', 'saves?'], ['pass_yds', 'pass(?:ing)? (?:yds|yards)'],
  ['pass_att', 'pass(?:ing)? att(?:empts)?'], ['pass_comp', '(?:pass )?completions'], ['pass_td', 'pass(?:ing)? tds?'], ['rush_yds', 'rush(?:ing)? (?:yds|yards)'], ['rush_att', 'rush(?:ing)? att(?:empts)?'],
  ['rec_yds', 'rec(?:eiving)? (?:yds|yards)'], ['receptions', 'receptions']];
const PICK = new RegExp('^(?:(HIT LIST)\\s*:\\s*|SYNDICATE\\s*:\\s*|REJECTED\\s*:\\s*|\\[PROP\\]\\s*|\\d+[.)]\\s+)?([^:|]+?)\\s*\\(([A-Z]{2,3})\\)\\s+(' + MARKETS.map(m => m[1]).join('|')
  + ')\\s+(OVER|UNDER)\\s+(\\d+(?:\\.\\d+)?)(?![\\d.]*\\d)([^]*)$', 'i');
export const TAGS = {ROLE:'role or ice time', LINES:'line change', PP:'power play', MATCHUP:'matchup', GOALIE:'goalie', INJURY:'injury', FORM:'recent form', HIT:'hit rate', REST:'rest or travel', QB:'quarterback', WEATHER:'weather', SCRIPT:'game script', PRICE:'price or line movement'};
export const tagName = (t, sport) => t === 'ROLE' && sport === 'NFL' ? 'snaps, targets or carries' : TAGS[t];
const LONG = 420;

/* [{who, team, market, side, line, verdict, reason, hitList, rank}] from one write-up */
export function notes(writeup) {
  const lines = [];
  for (const raw of (writeup?.prop_notes || []).filter(x => typeof x === 'string')) {
    const s = raw.replace(/\*\*|__/g, '').trim();
    if (/^(?:\d+[.)]\s+)?[^:|]+\([A-Z]{2,3}\)$/.test(s)) lines.push({open:true, s});                 // NFL style: the name on its own line, details below
    else if (lines.at(-1)?.open && !PICK.test(s) && !/^=+$|^(?!(?:SUPPORT|CAUTION|AGAINST)$)[A-Z][A-Z ]{6,}$/.test(s)) lines.at(-1).s += ' ' + s;
    else lines.push({open:false, s});
  }
  return lines.flatMap(({s}) => {
    const m = s.match(PICK); if (!m) return [];
    const v = m[7].match(/\b(SUPPORT|CAUTION|AGAINST)\b/); if (!v) return [];
    const market = MARKETS.find(x => new RegExp('^(?:' + x[1] + ')$', 'i').test(m[4]))[0], after = m[7].slice(v.index + v[0].length);
    let reason = after.replace(/^[\s.:—–-]+/, '').replace(/^(?:Official #\d+\.\s*|(?:Hit List )?rank #?\s*\d+\.\s*|ALSO OFFICIAL\.\s*|(?:LEAN|WAGER|PASS)\.\s*)+/i, '')
      .replace(/^(?:(?:DraftKings|FanDuel)\s*\|\s*)?proj [^|]*\|[^|]*\|\s*EV [+-]?[\d.]+%\.?\s*/i, '').replace(/\s*Official classification:.*$/i, '').replace(/\s+/g, ' ').trim();
    if (reason.length > LONG) reason = reason.slice(0, reason.lastIndexOf(' ', LONG)).replace(/[,;:.]$/, '') + '…';
    return [{who:who(m[2]), team:m[3].toUpperCase(), market, side:m[5].toLowerCase(), line:Number(m[6]), verdict:v[1], reason, hitList:!!m[1], rank:Number(after.match(/\brank\s*#?\s*(\d+)/i)?.[1]) || null}];
  });
}

/* the write-up is for this prop's game: same matchup, saved no more than two days before it starts and not after the next day */
export function covers(writeup, r) {
  const at = Date.parse(writeup?.saved_utc), start = Date.parse(r.start_utc);
  if (!num(at) || !num(start) || start - at > 2 * 864e5 || at - start > 864e5) return false;
  return !!r.matchup && (writeup.games || []).some(g => g.matchup === r.matchup);
}

/* rows with .research = {verdict, reason, side, hitList, rank, tags, hit} where there is any */
export function attach(list, {writeups = [], lists = []} = {}) {
  const found = writeups.filter(w => w?.sport).map(w => ({w, all:notes(w)}));
  return list.map(r => {
    const mine = found.filter(({w}) => w.sport === r.sport && covers(w, r)).flatMap(({all}) => all.filter(n => n.who === who(r.player) && n.team === r.team && n.market === r.market && n.line === Number(r.line)));
    const best = mine.find(n => n.side === r.side && n.reason && !n.hitList) || mine.find(n => n.side === r.side) || mine[0], pick = mine.find(n => n.hitList);
    const day = num(Date.parse(r.start_utc)) ? new Intl.DateTimeFormat('en-CA', {timeZone:'America/New_York', year:'numeric', month:'2-digit', day:'2-digit'}).format(new Date(r.start_utc)) : null;
    const sent = lists.filter(l => l?.sport === r.sport).flatMap(l => (l.props || []).filter(p => p.game_id ? p.game_id === r.game_id : l.date === day))      // an NFL list names the game: it is often sent days ahead
      .filter(p => String(p.player_id) === String(r.player_id) && p.market === r.market && Number(p.line) === Number(r.line));
    const tag = sent.find(p => p.side === r.side) || sent[0];
    if (!best && !tag) return r;
    return {...r, research:{verdict:best?.verdict || null, reason:best?.reason || '', side:(best || tag).side, hitList:!!pick, rank:pick?.rank || null, tags:(tag?.why || []).filter(t => TAGS[t]), hit:tag?.hit || null}};
  });
}

/* {why, watch}: sentences made only from the numbers on the board */
export function explain(r) {
  const why = [], watch = [], h = r.hits, over = r.side === 'over', x = r.role, word = over ? 'gone over' : 'stayed under';
  const ten = h?.l10?.[1] >= 5 ? h.l10 : null, all = h?.season?.[1] >= 5 ? h.season : null;
  if (ten) why.push('He has ' + word + ' this line in ' + ten[0] + ' of his last ' + ten[1] + (all && all[1] > ten[1] ? ' and ' + all[0] + ' of ' + all[1] + ' this season' : '') + '.');
  const priced = r.tier !== 'UNPRICED' && num(r.final_prob) && num(r.implied_prob), gap = priced ? Math.round((r.final_prob - r.implied_prob) * 1000) / 10 : null;
  if (priced) why.push(gap > 0 ? 'Blended is ' + gap.toFixed(1) + ' points above what the odds need' + (gap < 1 ? ', which is very thin.' : '.')
    : gap < 0 ? 'Blended is ' + Math.abs(gap).toFixed(1) + ' points below what the odds need, so the price is too steep.' : 'Blended only matches what the odds need.');
  const role = r.second_opinion?.role, v = role && !role.out ? role.verdict : r.second_opinion?.verdict;        // with the research's role check when it changed something
  if (role?.out) watch.push('your research has him out');
  if (v === 'AGREES' && !role?.out) why.push(role ? 'With ' + role.why.join(', ') + ', the second engine likes this side more than the sportsbooks do.' : 'The second engine also likes this side more than the sportsbooks do.');
  if (v === 'DISAGREES' && !role?.out) watch.push(role ? 'with ' + role.why.join(', ') + ', the second engine likes this side less than the sportsbooks do' : 'the second engine likes this side less than the sportsbooks do');
  if (ten && all && all[1] >= ten[1] + 5) {
    const d = ten[0] / ten[1] - all[0] / all[1];
    if (d >= .2) watch.push('his last ' + ten[1] + ' are well above his season rate, so it may be a hot streak');
    if (d <= -.2) watch.push('his last ' + ten[1] + ' are well below his season rate');
  }
  if (x && num(x.recent) && num(x.season)) {
    const step = {toi:1, shots_faced:3, share:.04}[x.kind], move = x.recent - x.season, what = x.kind === 'toi' ? 'ice time' : x.kind === 'shots_faced' ? 'number of shots faced' : 'share of team ' + x.of;
    if (step && Math.abs(move) >= step) ((move > 0) === over ? why : watch).push((move > 0) === over ? 'His ' + what + ' is ' + (move > 0 ? 'up' : 'down') + ' lately, which helps.' : 'his ' + what + ' is ' + (move > 0 ? 'up' : 'down') + ' lately, which works against this side');
    if (x.top_pp === true) (over ? why : watch).push(over ? 'He is expected on the top power play.' : 'he is expected on the top power play, which works against an under');
  }
  if ((r.cautions || []).some(c => /check news\/role/.test(c))) watch.push('the engine is far above the sportsbooks, so check for news it may have missed');
  return {why:why.join(' '), watch:watch.length ? 'Watch: ' + watch.join('; ') + '.' : ''};
}
