/* The look of the three pregame centers (NFL, NCAA football, NHL): the same art, panels and order on each. Pages pass in finished text and numbers;
   nothing is worked out here. Styles: pregame.css, on top of nhl-game.css. */
export const el = (tag, text, cls) => { const e = document.createElement(tag); if (text !== undefined && text !== null) e.textContent = text; if (cls) e.className = cls; return e; };
export const link = (text, href, cls) => { const a = el('a', text, cls); a.href = href; return a; };
const ok = v => typeof v === 'number' && Number.isFinite(v), pc = v => (100 * v).toFixed(1) + '%', kids = l => l.flat().filter(Boolean);
const day = t => new Date(t).toLocaleDateString('en-US', {timeZone:'America/New_York', weekday:'long', month:'long', day:'numeric'});
const picture = (src, alt, cls) => { const i = el('img', undefined, cls); i.src = src; i.alt = alt; return i; };
export const NICK = {
  nfl:{ARI:'Cardinals', ATL:'Falcons', BAL:'Ravens', BUF:'Bills', CAR:'Panthers', CHI:'Bears', CIN:'Bengals', CLE:'Browns', DAL:'Cowboys', DEN:'Broncos', DET:'Lions', GB:'Packers', HOU:'Texans', IND:'Colts', JAX:'Jaguars', KC:'Chiefs', LA:'Rams', LAC:'Chargers', LV:'Raiders', MIA:'Dolphins', MIN:'Vikings', NE:'Patriots', NO:'Saints', NYG:'Giants', NYJ:'Jets', PHI:'Eagles', PIT:'Steelers', SEA:'Seahawks', SF:'49ers', TB:'Buccaneers', TEN:'Titans', WAS:'Commanders'},
  nhl:{ANA:'Ducks', BOS:'Bruins', BUF:'Sabres', CAR:'Hurricanes', CBJ:'Blue Jackets', CGY:'Flames', CHI:'Blackhawks', COL:'Avalanche', DAL:'Stars', DET:'Red Wings', EDM:'Oilers', FLA:'Panthers', LAK:'Kings', MIN:'Wild', MTL:'Canadiens', NJD:'Devils', NSH:'Predators', NYI:'Islanders', NYR:'Rangers', OTT:'Senators', PHI:'Flyers', PIT:'Penguins', SEA:'Kraken', SJS:'Sharks', STL:'Blues', TBL:'Lightning', TOR:'Maple Leafs', UTA:'Mammoth', VAN:'Canucks', VGK:'Golden Knights', WPG:'Jets', WSH:'Capitals'}};
const SPORT = {nfl:['NFL', 'nfl-game.html'], ncaaf:['NCAA FB', 'ncaa-game.html'], nhl:['NHL', 'nhl-pregame.html']};

export function nav(...links) { const n = el('nav', undefined, 'gx-top'); n.setAttribute('aria-label', 'Site navigation'); n.append(...links); return n; }
const blended = () => picture('./assets/blended.webp', 'Blended', 'pg-blended');
/* both sides' blended win chance as one bar */
export function bar(away, home, p) {
  if (!ok(p)) return null; const b = el('div', undefined, 'pg-bar'), t = el('div', undefined, 'pg-track'), a = el('i'), text = el('div', undefined, 'pg-pcts');
  a.style.width = Math.max(2, Math.min(98, 100 * (1 - p))) + '%'; t.append(a); t.setAttribute('aria-hidden', 'true');
  text.append(el('span', away + ' ' + pc(1 - p), p < .5 ? 'pg-fav' : ''), blended(), el('span', home + ' ' + pc(p), p >= .5 ? 'pg-fav' : '')); b.append(t, text); return b;
}

/* ---- the list of games ---- */
export function listHero(sport, title, sub, note) {
  const h = el('header', undefined, 'pg-hero'), tabs = el('nav', undefined, 'pg-tabs'), t = el('div', undefined, 'pg-title');
  h.append(picture('./assets/pregame-' + sport + '.webp', '', 'pg-art')); t.append(el('h1', title), el('p', sub)); if (note) t.append(el('p', note)); h.append(t);
  tabs.setAttribute('aria-label', 'Choose a sport'); for (const [k, [name, href]] of Object.entries(SPORT)) { const a = link(name, href); if (k === sport) a.setAttribute('aria-current', 'page'); tabs.append(a); }
  return [h, tabs];
}
/* g: {href, away, home, logos:[a, h], names:[a, h], when, line, p, tier, star, chips:[[text, cls]], note} */
export function match(g) {
  const li = el('li'), a = link('', g.href, 'pg-match' + (g.tier === 'WAGER' || g.tier === 'LEAN' ? ' pg-play' : '')), row = el('div', undefined, 'pg-row'), mid = el('div', undefined, 'pg-mid');
  const side = (logo, code, name) => { const d = el('div', undefined, 'pg-side'); d.append(logo, el('b', code)); if (name) d.append(el('small', name)); return d; };
  mid.append(el('strong', g.when), ...(g.line ? [el('span', g.line)] : [])); row.append(side(g.logos[0], g.away, g.names?.[0]), mid, side(g.logos[1], g.home, g.names?.[1])); a.append(row);
  const b = bar(g.away, g.home, g.p); if (b) a.append(b);
  const c = el('div', undefined, 'pg-chips'); for (const [t, cls] of g.chips.filter(Boolean)) c.append(el('span', t, 'pg-chip ' + (cls || ''))); if (c.childNodes.length) a.append(c); if (g.note) a.append(el('p', g.note, 'pg-warn'));
  li.append(a); return li;
}
/* engine plays first, then the rest by day, then games already under way. items: [{at, begun, play, node}] */
export function groups(items) {
  const out = [], add = (title, list) => { if (!list.length) return; const u = el('ul', undefined, 'pg-list'); u.append(...list.map(x => x.node)); out.push(el('h2', title, 'pg-day'), u); };
  const s = [...items].sort((a, b) => Date.parse(a.at) - Date.parse(b.at)), rest = s.filter(x => !x.begun && !x.play); add('Engine plays', s.filter(x => x.play && !x.begun));
  for (const d of new Set(rest.map(x => day(x.at)))) add(d, rest.filter(x => day(x.at) === d)); add('Already started', s.filter(x => x.begun)); return out;
}

/* ---- one game ---- */
/* t: {logo, name, sub} for each side */
export function gameHero(sport, title, away, home, lines, p, codes) {
  const h = el('header', undefined, 'pg-hero pg-game'), stage = el('div', undefined, 'pg-stage'), names = el('div', undefined, 'pg-names'), info = el('div', undefined, 'pg-title');
  stage.append(picture('./assets/pregame-' + sport + '.webp', '', 'pg-art')); away.logo.classList.add('pg-a'); home.logo.classList.add('pg-h'); stage.append(away.logo, home.logo);
  for (const t of [away, home]) { const d = el('div'); d.append(el('strong', t.name)); if (t.sub) d.append(el('small', t.sub)); names.append(d); }
  info.append(el('h1', title), ...kids(lines).map(x => el('p', x))); const b = bar(codes[0], codes[1], p); if (b) info.append(b); h.append(stage, names, info); return h;
}
export function jump(list) { const n = el('nav', undefined, 'pg-jump'); n.setAttribute('aria-label', 'Jump to a section'); n.append(...list.filter(Boolean).map(([id, t]) => link(t, '#' + id))); return n; }
export function panel(title, id, ...body) { const s = el('section', undefined, 'pg-panel'); if (id) s.id = id; if (title) s.append(typeof title === 'string' ? el('h2', title) : title); const b = el('div', undefined, 'pg-in'); b.append(...kids(body)); s.append(b); return s; }
/* a section under its own artwork: assets/<art>.webp, with the frame hanging from it. 'pg-open' leaves the frame off */
export function banner(art, name, id, cls, ...body) {
  const s = el('section', undefined, 'pg-banner ' + cls), h = el('h2'), b = el('div', undefined, 'pg-in'); s.id = id; s.setAttribute('aria-label', name); h.append(picture('./assets/' + art + '.webp', name)); b.append(...kids(body)); s.append(h, b); return s;
}
/* ---- the odds board: one table with gold group titles, then line movement ---- */
const BOOKART = {DraftKings:'draftkings', FanDuel:'fanduel'};
export const bookLogo = name => BOOKART[name] ? picture('./assets/book-' + BOOKART[name] + '.webp', name, 'pg-book pg-' + BOOKART[name]) : el('i', name || '');
export function price(odds, book) { const o = el('span'); o.append(el('b', odds || '—')); if (odds && book) o.append(bookLogo(book)); return o; }
/* green when the first number beats the second, red when it doesn't, plain when they read the same */
export const versus = (text, a, b) => { const d = ok(a) && ok(b) ? Math.round(1000 * a) - Math.round(1000 * b) : 0; return el('span', text, d > 0 ? 'pg-over' : d < 0 ? 'pg-under' : ''); };
/* heads: column names. groups: [[title, [[cell, ...], ...]]]. moves: [title, column names, rows] or null */
export function board(heads, groups, moves) {
  const box = el('div', undefined, 'pg-board'), head = l => { const r = el('tr', undefined, 'pg-heads'); l.forEach(x => { const art = x === 'Blended' || x === 'Implied', c = el('th', art ? '' : x); c.scope = 'col'; if (art) c.append(picture('./assets/' + x.toLowerCase() + '.webp', x, 'pg-blended')); r.append(c); }); return r; };
  const title = (t, n) => { const r = el('tr', undefined, 'pg-group'), c = el('th'); c.colSpan = n; c.scope = 'colgroup'; c.append(el('span', t)); r.append(c); return r; }, row = cells => { const r = el('tr'); cells.forEach((x, i) => { const d = el(i ? 'td' : 'th'); if (!i) d.scope = 'row'; d.append(x); r.append(d); }); return r; };
  const t = el('table'), top = el('thead'); top.append(head(heads)); t.append(top); for (const [name, rows] of groups) { const b = el('tbody'); b.append(title(name, heads.length), ...rows.map(row)); t.append(b); } box.append(t);
  if (moves) { const m = el('table', undefined, 'pg-moves' + (moves[1][1] === 'Book' ? ' pg-books' : '')), b = el('tbody'); b.append(title(moves[0], moves[1].length), head(moves[1]), ...moves[2].map(row)); m.append(b); box.append(m); }
  return box;
}
/* the football board. ml, spread: rows of {team, line, price, implied, blended, edge}. lines: [[when, home spread], ...]. who: whose points the spread column shows */
export function footballBoard(g, ml, spread, lines, who) {
  const t = v => ok(v) ? v === 0 ? 'PK' : (v > 0 ? '+' : '−') + Math.abs(v) : '—', pct = v => ok(v) ? pc(v) : '—', cost = x => price(x.price && t(x.price.odds), x.price?.book), points = v => { const d = el('span', undefined, 'pg-pts'); d.append(el('b', v === 0 ? '0' : t(v)), el('i', who + ' pts')); return d; };
  return board(['Team', 'Best odds', 'Implied', 'Blended'], [['To win', ml.map(x => [x.team, cost(x), pct(x.implied), versus(pct(x.blended), x.blended, x.implied)])], ['Spread', spread.map(x => [x.team + ' ' + t(x.line), cost(x), pct(x.implied), points(x.edge)])]],
    lines.length > 1 ? ['Line movement', ['Team', ...lines.map(x => x[0])], ['away', 'home'].map(s => [g[s], ...lines.map(([, v]) => t(s === 'home' ? v : v ? -v : v))])] : null);
}
/* tiles: [[label, value, note, cls]] */
export function callPanel(tier, title, tiles, notes) {
  const g = el('div', undefined, 'pg-tiles'); for (const [k, v, n, cls] of tiles.filter(Boolean)) { const d = el('div', undefined, 'pg-tile ' + (cls || '')); d.append(el('small', k), el('b', v)); if (n) d.append(el('span', n)); g.append(d); }
  const s = panel(title, 'call', g, notes.map(n => el('p', n, 'gx-note'))); s.classList.add('pg-call', 'pg-' + tier.toLowerCase()); return s;
}
/* two starters facing each other: [{logo, team, name, status, flag}] */
export function duel(two) { const d = el('div', undefined, 'pg-duel'); for (const x of two) { const c = el('div', undefined, x.flag ? 'pg-flag' : ''); c.append(x.logo, el('small', x.team), el('b', x.name), el('span', x.status)); d.append(c); } return d; }
export function fold(title, body, open, cls) { const d = el('details', undefined, 'pg-fold ' + (cls || '')); d.open = !!open; d.append(el('summary', title), ...body); return d; }
const tidy = s => (s.charAt(0) + s.slice(1).toLowerCase()).replace(/\bqb(s?)\b/gi, 'QB$1').replace(/^the /i, 'The ').replace(/\bboss's take\b/i, "Boss's Take");
/* research: the verdict and its reason in the open, each section folded. parts: [[label, [paragraphs]]] */
export function research(verdict, why, parts, foot) {
  const out = [], P = l => l.map(t => el('p', t)); if (verdict) { const b = el('p', undefined, 'pg-verdict'); b.append(el('span', 'Verdict on the engine'), el('b', verdict, 'gx-v-' + verdict.toLowerCase())); out.push(b); } out.push(...P(why));
  const list = parts.filter(([, t]) => t.length), folds = list.map(([k, t], i) => k ? fold(tidy(k), P(t), !why.length && i === 0) : P(t)).flat();
  if (folds.filter(x => x.tagName === 'DETAILS').length > 2) { const b = el('button', 'Open every section', 'pg-all'); b.type = 'button'; b.addEventListener('click', () => { const on = b.textContent.startsWith('Open'); folds.forEach(f => { if (f.tagName === 'DETAILS') f.open = on; }); b.textContent = on ? 'Close every section' : 'Open every section'; }); out.push(b); }
  out.push(...folds); if (foot) out.push(el('p', foot, 'gx-note')); return out;
}
/* where to go next: [[href, image or null, text]] */
export function doors(list) { const n = el('nav', undefined, 'pg-doors'); n.setAttribute('aria-label', 'More on this game'); for (const [href, src, text] of list.filter(Boolean)) { const a = link('', href); a.append(src ? picture(src, text) : el('b', text)); n.append(a); } return n; }
export const NO_RESEARCH = () => el('p', 'No research posted for this game yet. It shows here after you post WEBSITE COPY.', 'gx-note');
export const vchip = v => v ? ['Research: ' + v, 'pg-v-' + v.toLowerCase()] : null;
