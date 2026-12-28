/* SEL engine feed: shows the engines' results (data/sel/<sport>/latest.json) and the ChatGPT
   write-ups (data/sel/<sport>/writeups/latest.json) on the site.
   Numbers are displayed exactly as the engines produced them; nothing is recalculated.
   One module for every sport: NHL and NFL now; NCAA football, NBA, MLB and NCAA basketball plug in
   by publishing the same kind of feed. Restyle freely; keep the data paths and element ids used below. */
(function () {
  'use strict';
  const SPORTS = {
    nhl: { label: 'NHL', spread: 'Puck line', daily: true },
    nfl: { label: 'NFL', spread: 'Spread', daily: false },
    ncaaf: { label: 'NCAA Football', spread: 'Spread', daily: false },
    nba: { label: 'NBA', spread: 'Spread', daily: true },
    mlb: { label: 'MLB', spread: 'Run line', daily: true },
    ncaab: { label: 'NCAA Basketball', spread: 'Spread', daily: true },
  };
  const pageOf = s => './sel-sport.html?sport=' + s;
  const nflCenter = m => './nfl-game.html?game=' + encodeURIComponent(m.replace(' @ ', '-'));
  const MARKETS = { sog: 'Shots on goal', points: 'Points', goals: 'Goals', assists: 'Assists', saves: 'Saves',
    ml: 'ML', puckline: 'Puck line', spread: 'Spread', total: 'Total', anytime_td: 'Anytime TD', pass_yds: 'Pass yards',
    pass_att: 'Pass attempts', pass_comp: 'Completions', rush_yds: 'Rush yards', rush_att: 'Rush attempts',
    rec_yds: 'Receiving yards', receptions: 'Receptions' };
  const DAY = 86400000;
  const ymd = d => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
  const pct = p => (p == null ? '—' : (p * 100).toFixed(1) + '%');
  const odds = o => (o == null ? '—' : (o > 0 ? '+' + o : String(o)));
  const evs = e => (e == null ? '—' : (e >= 0 ? '+' : '') + (e * 100).toFixed(1) + '%');
  const sgn = x => (x == null ? '—' : (x > 0 ? '+' : '') + x);
  const time = u => { try { return new Date(u).toLocaleString('en-US', { timeZone: 'America/New_York', weekday: 'short', hour: 'numeric', minute: '2-digit' }) + ' ET'; } catch (e) { return ''; } };
  const stars = n => '★'.repeat(n || 0);
  const esc = t => String(t ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const start = g => g.puck_drop_utc || g.kickoff_utc;

  async function getJSON(path) {
    try { const r = await fetch(path + '?v=' + Date.now(), { cache: 'no-store' }); return r.ok ? await r.json() : null; } catch (e) { return null; }
  }

  /* Daily sports show today's card only. Weekly sports (football) show the latest run while the week's games
     are still upcoming. Write-ups attach when they are for the same slate. */
  /* win % each price needs (need.mjs, the site's one rule); without it the pages show everything else as before */
  let NEED = null;
  const needReady = (async () => { try { NEED = await import('./need.mjs?v=20261228c'); } catch (e) { NEED = null; } })();
  function needTag(p, prob, cls) {
    const n = NEED && NEED.need(p.price, { prob }); if (!n) return '';
    const t = el('span', cls || 'sel-need', n.label); t.style.cssText = 'display:block;font-weight:900;color:' + (NEED.SHOWN[n.state] || '#d6e2ef'); return t;
  }

  /* NFL and NCAA football: the win % shown is the card's final % (the books' fair %). The engine's own % stays beside it as matrix_home_win_prob. */
  function finalChance(feed) {
    (feed?.games || []).forEach(g => { if (g.final_home_win_prob != null && g.matrix_home_win_prob == null) { g.engine_own = feed.sport === 'NFL' ? "engine's" : "MATRIX's"; g.matrix_home_win_prob = g.home_win_prob; g.home_win_prob = g.final_home_win_prob; } });
    return feed;
  }
  const pickSide = (g, home) => g.engine_pick === g.home ? home : 1 - home;
  const winText = g => g.matrix_home_win_prob == null ? 'win ' + g.home + ' ' + pct(g.home_win_prob)
    : pct(pickSide(g, g.home_win_prob)) + " to win (" + (g.engine_own || "MATRIX's") + ' own ' + pct(pickSide(g, g.matrix_home_win_prob)) + ')';

  /* NFL Mondays: the main card is already next week's. Tonight's game is copied in, exactly as published, until it's over.
     Its old EARLY picks are left out: SNIPER shows one week at a time. */
  function addTonight(feed, tonight) {
    if (!tonight || !(tonight.season < feed.season || (tonight.season === feed.season && tonight.week < feed.week))) return feed;
    const have = new Set(feed.games.map(g => g.game_id)), live = (tonight.games || []).filter(g => !have.has(g.game_id) && Date.parse(start(g)) > Date.now() - 4 * 3600000);
    const ids = new Set(live.map(g => g.game_id)), mine = rows => (rows || []).filter(r => ids.has(r.game_id));
    feed.games = [...live, ...feed.games];
    for (const k of ['plays', 'props', 'totals_audit']) feed[k] = [...mine(tonight[k]), ...(feed[k] || [])];
    return feed;
  }

  async function load(sport) {
    const cfg = SPORTS[sport] || SPORTS.nhl;
    const [feed, writeups] = await Promise.all([getJSON('./data/sel/' + sport + '/latest.json'), getJSON('./data/sel/' + sport + '/writeups/latest.json'), logosReady, needReady]);
    if (sport === 'ncaaf' || sport === 'nfl') finalChance(feed);
    (feed?.games || []).forEach(g => { const m = LOGO_IDS[sport] = LOGO_IDS[sport] || {};
      if (g.home_team_id) m[g.home] = g.home_team_id; if (g.away_team_id) m[g.away] = g.away_team_id; });
    if (sport === 'nfl' && feed) addTonight(feed, finalChance(await getJSON('./data/sel/nfl/current-week.json')));
    const now = Date.now(), today = ymd(new Date());
    let fresh = null;
    if (feed) {
      if (sport === 'nfl') fresh = feed; // Always use the published NFL card; dates never block research.
      else if (cfg.daily) fresh = feed.date === today ? feed : null;
      else fresh = (feed.games || []).some(g => Date.parse(start(g)) > now - 4 * 3600000) && Date.parse(feed.date) > now - 7 * DAY ? feed : null;
    }
    let notes = null;
    if (writeups && fresh) notes = sport === 'nfl' ? writeups : cfg.daily ? (writeups.date === fresh.date ? writeups : null) : (Date.parse(writeups.date) >= Date.parse(fresh.date) - 6 * DAY ? writeups : null);
    const byMatch = {};
    (notes?.games || []).forEach(g => { byMatch[g.matchup] = sport === 'nfl' ? nflResearchNote(g) : g; });
    return { sport, cfg, feed: fresh, stale: feed && !fresh ? feed : null, writeups: notes, writeupFor: m => byMatch[m] || null };
  }

  function playLabel(p) {
    if (p.market === 'ml') return p.team + ' ML';
    if (p.market === 'total') return (p.side === 'over' ? 'Over ' : 'Under ') + p.line;
    return p.team + ' ' + sgn(p.line) + (p.market === 'puckline' ? ' puck line' : '');
  }
  const propLabel = p => p.player + ' ' + (p.side === 'over' ? 'Over' : 'Under') + ' ' + p.line + ' ' + (MARKETS[p.market] || p.market);
  const tierRank = t => ({ WAGER: 0, LEAN: 1, EARLY: 2 }[t] ?? 3);
  const sortPlays = a => (a || []).slice().sort((x, y) => tierRank(x.tier) - tierRank(y.tier) || (y.ev || 0) - (x.ev || 0));
  /* the write-up note for one prop: same player and same line (players can have several props) */
  const noteFor = (notes, p) => { const n = (notes || []).filter(x => x.toLowerCase().includes(String(p.player).toLowerCase()));
    return n.find(x => new RegExp('(^|[^0-9.])' + String(p.line).replace('.', '\\.') + '([^0-9]|$)').test(x)) || (n.length === 1 ? n[0] : null); };
  const gameAnchor = m => 'game-' + m.replace(' @ ', '-');

  /* NFL-G1 is the only game-selection authority. These are display conversions of the
     published home spread and market line, never a forecast or qualification model.
     EARLY is a separate SNIPER baseline and cannot replace the current card's direction. */
  function nflSelections(g, feed) {
    const plays = (feed?.plays || []).filter(p => p.game_id === g.game_id && ['ml', 'spread'].includes(p.market));
    const spread = sortPlays(plays.filter(p => p.market === 'spread'))[0];
    const hasLines = Number.isFinite(g.engine_home_spread) && Number.isFinite(g.market_home_spread);
    const gap = hasLines ? Math.round((g.market_home_spread - g.engine_home_spread) * 10) / 10 : null;
    const team = spread?.team || (gap > 0 ? g.home : gap < 0 ? g.away : null);
    const line = spread ? spread.line : team ? (team === g.home ? g.market_home_spread : -g.market_home_spread) : null;
    const margin = team && Number.isFinite(g.engine_home_spread) ? (team === g.home ? -g.engine_home_spread : g.engine_home_spread) : null;
    const edge = margin != null && Number.isFinite(line) ? Math.round((margin + line) * 10) / 10 : null;
    const winProb = g.engine_pick === g.home ? g.home_win_prob : g.engine_pick === g.away && g.home_win_prob != null ? Math.round((1 - g.home_win_prob) * 10000) / 10000 : null;
    const qualified = sortPlays(plays.filter(p => ['WAGER', 'LEAN'].includes(p.tier)))[0];
    return { ml: g.engine_pick || null, winProb, ats: team, line, margin, edge,
      atsLabel: team && Number.isFinite(line) ? nflCity(team) + ' ' + (line === 0 ? 'PK' : sgn(line)) : hasLines && gap === 0 ? 'NO EDGE' : 'UNAVAILABLE',
      classification: qualified ? qualified.tier : Array.isArray(feed?.plays) ? 'PASS' : 'UNAVAILABLE' };
  }
  const NFL_CITIES = { ARI: 'ARIZONA', ATL: 'ATLANTA', BAL: 'BALTIMORE', BUF: 'BUFFALO', CAR: 'CAROLINA', CHI: 'CHICAGO', CIN: 'CINCINNATI', CLE: 'CLEVELAND', DAL: 'DALLAS', DEN: 'DENVER', DET: 'DETROIT', GB: 'GREEN BAY', HOU: 'HOUSTON', IND: 'INDIANAPOLIS', JAX: 'JACKSONVILLE', JAC: 'JACKSONVILLE', KC: 'KANSAS CITY', LV: 'LAS VEGAS', LAC: 'LA CHARGERS', LA: 'LA RAMS', LAR: 'LA RAMS', MIA: 'MIAMI', MIN: 'MINNESOTA', NE: 'NEW ENGLAND', NO: 'NEW ORLEANS', NYG: 'NY GIANTS', NYJ: 'NY JETS', PHI: 'PHILADELPHIA', PIT: 'PITTSBURGH', SF: 'SAN FRANCISCO', SEA: 'SEATTLE', TB: 'TAMPA BAY', TEN: 'TENNESSEE', WAS: 'WASHINGTON', WSH: 'WASHINGTON' };
  const nflCity = code => NFL_CITIES[code] || code || 'UNAVAILABLE';
  const NFL_RETIRED_PICK = /^(?:(?:SEL\s+ENGINE|ENGINE|SYNDICATE|CHET(?:\s+FINAL)?|SCOUT)\s*[-—:]?\s*)?(?:(?:ATS|ML|MONEYLINE|SPREAD)\s*(?:DIRECTION|PICK|SELECTION|LEAN)?|PREFERRED\s+(?:RESEARCH\s+)?NUMBER|(?:OFFICIAL\s+)?(?:WAGER\s+CLASSIFICATION|GAME\s+PICK)|ENGINE\s+EV)\s*[:—|]/i;
  const nflResearchText = text => String(text || '').split('\n').filter(l => !NFL_RETIRED_PICK.test(l.replace(/^[\s#>*•-]+/, '').trim())).join('\n').trim();
  function nflResearchNote(g) {
    const text = nflResearchText(g.text), removed = text !== String(g.text || '').trim();
    const trusted = !removed && g.verdict_basis === 'SEL NFL-G1';
    return { ...g, text: trusted ? text : text.split('\n').filter(l => !/^(?:(?:RESEARCH|SYNDICATE)\s+)?VERDICT\s*[:—|]/i.test(l.trim())).join('\n').trim(),
      verdict: trusted && ['SUPPORT', 'CAUTION', 'AGAINST'].includes(g.verdict) ? g.verdict : null };
  }
  function nflPickBlock(g, feed) {
    const p = nflSelections(g, feed), box = el('div', 'sel-nfl-picks');
    box.style.cssText = 'display:grid;gap:10px;margin:10px 0;padding:12px;border:1px solid #577780;border-radius:8px;overflow-wrap:anywhere';
    const field = (label, value, detail) => { const row = el('div'); const h = el('div', 'sel-nfl-label', label); h.style.cssText = 'font-size:11px;font-weight:800;color:#bfcdd2';
      const pick = el('div', 'sel-pick', value); pick.style.cssText = 'font-size:20px;font-weight:900;color:#ffdb69'; row.append(h, pick); if (detail) row.append(el('p', 'sel-note', detail)); box.append(row); };
    field('SEL ENGINE — ML PICK', nflCity(p.ml), 'Win probability: ' + pct(p.winProb) + (g.matrix_home_win_prob == null ? '' : " (engine's own " + pct(pickSide(g, g.matrix_home_win_prob)) + ')'));
    field('SEL ENGINE — ATS PICK', p.atsLabel, 'Projected margin: ' + (p.margin ?? '—') + ' | Edge: ' + sgn(p.edge) + ' points');
    field('Wager classification', p.classification);
    return box;
  }
  function nflSummary(g, feed) {
    const p = nflSelections(g, feed);
    return 'SEL ENGINE — ML PICK: ' + nflCity(p.ml) + ' ' + pct(p.winProb) + ' · ATS PICK: ' + p.atsLabel + ' · ' + p.classification;
  }

  /* one-line engine summary of a game, for boards */
  function gameLine(g) {
    if (g.ml_win_prob) { const s = g.engine_pick === g.away ? 'away' : 'home'; return g.engine_pick + ' ML ' + pct(g.ml_win_prob[s]); }
    if (g.engine_home_spread != null) return 'Engine ' + g.home + ' ' + sgn(g.engine_home_spread) + ' vs market ' + sgn(g.market_home_spread);
    return 'Pick ' + (g.engine_pick || '—');
  }
  function gameStrength(g) {
    if (g.ml_win_prob) return (g.stars || 0) * 10 + Math.max(g.ml_win_prob.away || 0, g.ml_win_prob.home || 0);
    if (g.engine_home_spread != null && g.market_home_spread != null) return Math.abs(g.engine_home_spread - g.market_home_spread);
    return 0;
  }

  /* ---------- team logos ----------
     One place for every logo on the site. team-logos.json (site root) overrides any team:
       { "ncaaf": { "NAVY": "./assets/logos/ncaaf/navy.png" }, "nhl": {...}, "nfl": {...} }
     Anything not listed falls back to the league's public logo (NHL.com / ESPN). If an image fails,
     the team code shows instead. ChatGPT may edit team-logos.json and add files under assets/logos/. */
  const LOGO_IDS = {};   // sport -> team code -> ESPN team id (filled from the feeds, needed for college logos)
  let LOGOS = null;
  const logosReady = getJSON('./team-logos.json').then(j => { LOGOS = j || {}; });
  const NFL_ALIAS = { WAS: 'wsh', LA: 'lar', JAC: 'jax', OAK: 'lv', SD: 'lac' };
  const NHL_ALIAS = { UTAH: 'UTA', MON: 'MTL', NJ: 'NJD', SJ: 'SJS', TB: 'TBL', LA: 'LAK' };
  function logoUrl(sport, code, id) {
    code = String(code || '').toUpperCase();
    const o = LOGOS && LOGOS[sport] && LOGOS[sport][code];
    if (o) return o;
    if (sport === 'nhl') return 'https://assets.nhle.com/logos/nhl/svg/' + (NHL_ALIAS[code] || code) + '_light.svg';
    if (sport === 'nfl') return 'https://a.espncdn.com/i/teamlogos/nfl/500/' + (NFL_ALIAS[code] || code.toLowerCase()) + '.png';
    const tid = id || (LOGO_IDS[sport] || {})[code];
    if (tid && (sport === 'ncaaf' || sport === 'ncaab')) return 'https://a.espncdn.com/i/teamlogos/ncaa/500/' + tid + '.png';
    if (sport === 'nba' || sport === 'mlb') return 'https://a.espncdn.com/i/teamlogos/' + sport + '/500/' + code.toLowerCase() + '.png';
    return null;
  }
  function teamLogo(sport, code, id) {
    const url = logoUrl(sport, code, id);
    if (!url) return el('b', 'sel-logo-code', code);
    const img = el('img', 'sel-team-logo'); img.alt = code + ' logo'; img.loading = 'lazy';
    img.onerror = () => img.replaceWith(el('b', 'sel-logo-code', code)); img.src = url; return img;
  }

  /* ---------- homepage ---------- */
  function matchupLogos(match, sport) {
    const box = el('span', 'game-logos');
    const teams = String(match || '').trim().split(/\s+(?:@|vs\.?|at)\s+/i);
    if (teams.length !== 2) return box;
    for (const team of teams) {
      const code = team.trim().toUpperCase();
      if (!/^[A-Z][A-Z&\-]{1,5}$/.test(code)) continue;
      box.append(teamLogo(sport, code));
    }
    return box;
  }
  /* Top 5 Line Predictions order: the card's plays first (tier, then EV), then the strongest remaining games.
     Returns [{ g, play }]; top-5.mjs draws them. */
  function top5(d) {
    if (!d.feed) return [];
    const used = new Set(), rows = [], byId = new Map(d.feed.games.map(g => [String(g.game_id), g]));
    for (const p of sortPlays([...(d.feed.plays || []), ...(d.sport === 'nfl' ? [] : d.feed.early || [])])) {
      const g = byId.get(String(p.game_id)); if (!g || used.has(g)) continue; used.add(g); rows.push({ g, play: p });
    }
    let upcoming = d.feed.games.filter(g => !start(g) || Date.parse(start(g)) > Date.now() - 4 * 3600000);
    if (d.sport === 'nfl' && !upcoming.length) upcoming = d.feed.games;
    for (const g of upcoming.slice().sort((a, b) => gameStrength(b) - gameStrength(a))) if (!used.has(g)) { used.add(g); rows.push({ g, play: null }); }
    return rows.slice(0, 5);
  }

  function homeProps(all) {
    const rowsBox = document.getElementById('sel-prop-finder-rows');
    const items = [];
    all.forEach(d => (d.feed?.props || []).forEach(p => items.push({ d, p })));
    if (!rowsBox || !items.length) return;
    const box = el('div'); box.id = 'sel-engine-props';
    const head = el('p', 'sel-board-note', 'PROP MACHINE · ' + all.filter(d => d.feed?.props?.length).map(d => d.cfg.label).join(' · ')); head.style.color = '#ffd34c';
    box.append(head);
    /* homepage top 3: plus-EV props only, highest engine probability first (EV breaks ties) */
    for (let i = items.length - 1; i >= 0; i--) if (!(items[i].p.ev > 0)) items.splice(i, 1);
    items.sort((x, y) => (y.p.model_prob || 0) - (x.p.model_prob || 0) || (y.p.ev || 0) - (x.p.ev || 0));
    items.slice(0, 3).forEach(({ d, p }, i) => {
      const a = el('a', 'pf-row'); a.href = pageOf(d.sport) + '#props';
      const note = noteFor(d.writeups?.prop_notes, p);
      const name = el('span', 'pf-name');
      const pl = el('span', 'pf-player', p.player + ' (' + p.team + ') · ' + d.cfg.label), sel = el('span', 'pf-selection', propLabel(p) + ' ' + odds(p.price));
      pl.style.cssText = 'display:block;color:#f4f7fb;font-size:15px;font-weight:850'; sel.style.cssText = 'display:block;color:#ffdb69;font-size:13px;font-weight:800;margin-top:3px';
      name.append(pl, sel, el('span', 'pf-detail', 'Proj ' + p.projection + ' · Engine ' + pct(p.model_prob) + ' vs market ' + pct(p.market_prob) + ' · EV ' + evs(p.ev) + (note ? ' · ' + note : '')), needTag(p, p.model_prob, 'pf-need'));
      a.append(el('span', 'pf-rank', String(i + 1)), name, el('span', 'pf-tier', p.tier));
      box.append(a);
    });
    rowsBox.before(box);
  }

  /* the featured artwork has "SEL FINAL ENGINE PICK" and "ML LEAN" drawn into it. These two labels sit on top and say what is true for today's game */
  const plays0 = (d, g) => (sortPlays((d.feed.plays || []).filter(p => p.game_id === g.game_id && ['WAGER', 'LEAN'].includes(p.tier)))[0] || {}).tier || 'PASS';
  function banner(teams, tier) {
    const card = teams.closest('.sel-fg'); if (!card) return;
    let b = card.querySelector('.sel-fg-call'), m = card.querySelector('.sel-fg-mlt');
    if (!b) { b = el('span', 'sel-fg-call'); m = el('span', 'sel-fg-mlt', 'TO WIN'); card.append(b, m); }
    b.replaceChildren(el('b', '', tier === 'PASS' || tier === 'UNAVAILABLE' ? 'ENGINE SIDE' : 'ENGINE ' + tier), ...(tier === 'PASS' ? [el('b', '', 'NO BET')] : []));
  }

  /* featured NHL game: the top play's game, otherwise the engine's strongest pick */
  const logo = t => teamLogo('nhl', t);
  function featureNHL(d) {
    const e = document.getElementById('sel-feature-nhl-teams');
    if (!e || !d.feed) return;
    const top = sortPlays(d.feed.plays)[0];
    const g = (top && d.feed.games.find(x => x.game_id === top.game_id)) || d.feed.games.slice().sort((a, b) => gameStrength(b) - gameStrength(a))[0];
    if (!g) return;
    const club = (t, side) => { const c = el('div', 'feature-club sel-eng ' + side); c.append(logo(t), el('span', '', t)); return c; };
    e.replaceChildren(club(g.away, 'away'), el('strong', 'feature-vs', 'VS'), club(g.home, 'home'));
    e.classList.add('has-match'); e.removeAttribute('aria-disabled'); e.href = './nhl-pregame.html?game=' + encodeURIComponent(g.game_id);
    const side = g.engine_pick === g.away ? 'away' : 'home';
    const pl = g.puckline || {}, ps = Object.keys(pl).sort((a, b) => (pl[b].cover_prob || 0) - (pl[a].cover_prob || 0))[0];
    const set = (id, t) => { const n = document.getElementById(id); if (n) { n.textContent = t; n.removeAttribute('aria-disabled'); } };
    set('sel-feature-nhl-score', 'Total ' + (g.projected_total ?? '—'));
    banner(e, plays0(d, g));
    set('sel-feature-nhl-ats', ps ? (ps === 'away' ? g.away : g.home) + ' ' + sgn(pl[ps].line) + ' · ' + pct(pl[ps].cover_prob) : 'Line pending');
    set('sel-feature-nhl-ml', g.engine_pick + ' · ' + pct(g.ml_win_prob[side]));
    const plays = d.feed.plays.filter(p => p.game_id === g.game_id);
    const tp = sortPlays(plays)[0];
    set('sel-feature-nhl-tier', tp ? tp.tier + ': ' + playLabel(tp) + ' ' + odds(tp.price) : (g.rating || 'PICK'));
    const act = document.getElementById('sel-feature-nhl-action'); if (act) { act.textContent = 'GAME REPORT ›'; act.href = './nhl-pregame.html?game=' + encodeURIComponent(g.game_id); act.removeAttribute('aria-disabled'); }
  }


  /* featured NFL game (homepage football feature): the top play's game, otherwise the biggest engine-vs-market gap */
  const NFL_LOGO = { WAS: 'wsh', LA: 'lar' };
  const nflLogo = t => teamLogo('nfl', t);
  function featureNFL(d) {
    const e = document.getElementById('sel-feature-teams');
    if (!e) return;
    if (!d?.feed) {
      for (const [id, text] of [['sel-feature-ats', 'Not available'], ['sel-feature-ml', 'Not available']]) {
        const n = document.getElementById(id); if (n) n.textContent = text;
      }
      return;
    }
    const now = Date.now(), future = d.feed.games.filter(g => Date.parse(g.kickoff_utc) > now - 4 * 3600000), up = future.length ? future : d.feed.games;
    if (!up.length) return;
    const top = sortPlays(d.feed.plays || []).find(p => up.some(g => g.game_id === p.game_id));
    const g = (top && up.find(x => x.game_id === top.game_id)) || up.slice().sort((a, b) => gameStrength(b) - gameStrength(a))[0];
    const club = (t, side) => { const c = el('div', 'feature-club sel-eng ' + side); c.append(nflLogo(t), el('span', '', t)); return c; };
    e.replaceChildren(club(g.away, 'away'), el('strong', 'feature-vs', 'VS'), club(g.home, 'home'));
    e.classList.add('has-match'); e.removeAttribute('aria-disabled'); e.href = nflCenter(g.matchup);
    const set = (id, t) => { const n = document.getElementById(id); if (n) { n.textContent = t; n.removeAttribute('aria-disabled'); } };
    set('sel-feature-score', 'Total ' + (g.engine_total ?? '—'));
    const picks = nflSelections(g, d.feed);
    banner(e, picks.classification);
    set('sel-feature-ats', picks.atsLabel);
    const pw = g.engine_pick === g.home ? g.home_win_prob : (g.home_win_prob != null ? 1 - g.home_win_prob : null);
    set('sel-feature-ml', nflCity(picks.ml) + ' · ' + pct(pw));
    const w = d.writeupFor(g.matchup);
    set('sel-feature-tier', top && top.game_id === g.game_id ? top.tier + ': ' + playLabel(top) : (w && w.verdict ? 'RESEARCH ' + w.verdict : 'ENGINE PICK'));
    const act = document.getElementById('sel-feature-action'); if (act) { act.textContent = 'GAME REPORT ›'; act.href = nflCenter(g.matchup); act.removeAttribute('aria-disabled'); }
  }
  /* featured NCAA football game (homepage CFB feature): the top play's game, else most stars, else biggest gap */
  const cfbLogo = (id, t) => teamLogo('ncaaf', t, id);
  const cfbCenter = g => './ncaa-game.html?game=' + encodeURIComponent(g.game_id) + '&date=' + ymd(new Date(g.kickoff_utc));
  function featureCFB(d) {
    const e = document.getElementById('sel-feature-cfb-teams');
    if (!e || !d || !d.feed) return;
    const now = Date.now(), up = d.feed.games.filter(g => Date.parse(g.kickoff_utc) > now - 4 * 3600000);
    if (!up.length) return;
    const top = sortPlays(d.feed.plays || []).find(p => up.some(g => g.game_id === p.game_id));
    const g = (top && up.find(x => x.game_id === top.game_id)) ||
      up.slice().sort((a, b) => (b.stars || 0) - (a.stars || 0) || gameStrength(b) - gameStrength(a))[0];
    const club = (t, id, side) => { const c = el('div', 'feature-club sel-eng ' + side); c.append(cfbLogo(id, t), el('span', '', t)); return c; };
    e.replaceChildren(club(g.away, g.away_team_id, 'away'), el('strong', 'feature-vs', 'VS'), club(g.home, g.home_team_id, 'home'));
    e.classList.add('has-match'); e.removeAttribute('aria-disabled'); e.href = cfbCenter(g);
    const set = (id, t) => { const n = document.getElementById(id); if (n) { n.textContent = t; n.removeAttribute('aria-disabled'); } };
    set('sel-feature-cfb-score', 'Total ' + (g.engine_total ?? '—'));
    banner(e, plays0(d, g));
    set('sel-feature-cfb-ats', 'MATRIX ' + g.home + ' ' + sgn(g.engine_home_spread) + ' · mkt ' + sgn(g.market_home_spread));
    const pw = g.engine_pick === g.home ? g.home_win_prob : (g.home_win_prob != null ? 1 - g.home_win_prob : null);
    set('sel-feature-cfb-ml', g.engine_pick + ' · ' + pct(pw) + (g.stars ? ' · ' + stars(g.stars) : ''));
    const w = d.writeupFor(g.matchup);
    set('sel-feature-cfb-tier', top && top.game_id === g.game_id ? top.tier + ': ' + playLabel(top) : (w && w.verdict ? 'RESEARCH ' + w.verdict : (g.rating || 'MATRIX PICK')));
    const act = document.getElementById('sel-feature-cfb-action'); if (act) { act.textContent = 'GAME REPORT ›'; act.href = cfbCenter(g); act.removeAttribute('aria-disabled'); }
  }
  /* NCAA basketball featured game: the artwork stays as supplied; today's game covers its sample matchup and numbers */
  function featureNCAAB(d) {
    const card = document.getElementById('sel-fg-ncaab');
    if (!card || !d || !d.feed) return;
    const now = Date.now(), up = d.feed.games.filter(g => !g.low_data && Date.parse(start(g)) > now - 3 * 3600000);
    if (!up.length) return;
    const top = sortPlays(d.feed.plays || []).find(p => up.some(g => g.game_id === p.game_id));
    const g = (top && up.find(x => x.game_id === top.game_id)) ||
      up.slice().sort((a, b) => (b.stars || 0) - (a.stars || 0) || gameStrength(b) - gameStrength(a))[0];
    for (const side of ['away', 'home']) {
      const box = card.querySelector('.sel-fgb-team.' + side), code = g[side];
      if (box) box.replaceChildren(teamLogo('ncaab', code, g[side + '_team_id']), el('b', '', code));
    }
    const row = document.getElementById('sel-feature-ncaab-line');
    const pw = g.engine_pick === g.home ? g.home_win_prob : (g.home_win_prob != null ? 1 - g.home_win_prob : null);
    const call = top && top.game_id === g.game_id ? top.tier + ': ' + playLabel(top) + ' · ' + pct(top.blended_prob ?? top.model_prob)
      : 'ML lean: ' + g.engine_pick + ' · ' + pct(pw);
    if (row) row.replaceChildren('Engine ' + g.home + ' ' + sgn(g.engine_home_spread), el('b', '', '|'), 'mkt ' + sgn(g.market_home_spread), el('b', '', '|'), call);
    const href = './ncaab-game.html?game=' + encodeURIComponent(g.game_id), w = d.writeupFor(g.matchup);   /* NCAAB Game Center */
    const rep = document.getElementById('sel-feature-ncaab-action'), res = document.getElementById('sel-feature-ncaab-research');
    if (rep) { rep.href = href; rep.setAttribute('aria-label', 'Game report: ' + g.matchup); }
    if (res) { res.href = href; res.setAttribute('aria-label', 'Research write-up: ' + g.matchup + (w && w.verdict ? ' (' + w.verdict + ')' : ' (not posted yet)')); }
    const cap = document.getElementById('sel-fg-ncaab-caption');
    if (cap) cap.textContent = 'Featured NCAA Basketball game · ' + (g.away_name || g.away) + ' at ' + (g.home_name || g.home) + ' · ' +
      new Date(start(g)).toLocaleTimeString('en-US', { timeZone: 'America/New_York', hour: 'numeric', minute: '2-digit' }) + ' ET' + (w && w.verdict ? ' · research ' + w.verdict : '');
    card.classList.add('sel-fgb-live');
    card.setAttribute('aria-label', 'Featured NCAA Basketball Game: ' + g.matchup);
  }
  async function home(sports) {
    const all = await (window.SEL_ENGINE.homeData = Promise.all((sports || ['nhl', 'nfl', 'ncaaf', 'ncaab']).map(load)));
    homeProps(all);
    /* The older homepage script redraws these spots as its own files load. Re-apply ours only when one of
       them has actually been overwritten (no loop on our own changes). */
    const nhl = all.find(d => d.sport === 'nhl');
    const ids = ['sel-feature-nhl-teams', 'sel-feature-teams', 'sel-feature-cfb-teams'];
    const watch = ids.map(id => document.getElementById(id)).filter(Boolean);
    const obs = new MutationObserver(() => { if (overwritten()) apply(); });
    let mine = {};
    function overwritten() {
      const t = document.getElementById('sel-feature-nhl-teams');
      const ft = document.getElementById('sel-feature-teams'), fc = document.getElementById('sel-feature-cfb-teams');
      return (mine.cfbFeature && fc && !fc.querySelector('.sel-eng')) || (mine.nflFeature && ft && !ft.querySelector('.sel-eng')) || (mine.feature && t && !t.querySelector('.sel-eng'));
    }
    function apply() {
      obs.disconnect();
      try {
        if (nhl) featureNHL(nhl);
        const nfl = all.find(d => d.sport === 'nfl'); if (nfl) featureNFL(nfl);
        const cfb = all.find(d => d.sport === 'ncaaf'); if (cfb) featureCFB(cfb);
        const bb = all.find(d => d.sport === 'ncaab'); if (bb) featureNCAAB(bb);
        const t = document.getElementById('sel-feature-nhl-teams');
        const ft = document.getElementById('sel-feature-teams'), fc = document.getElementById('sel-feature-cfb-teams');
        mine = { cfbFeature: !!(fc && fc.querySelector('.sel-eng')), nflFeature: !!(ft && ft.querySelector('.sel-eng')), feature: !!(t && t.querySelector('.sel-eng')) };
      } finally { watch.forEach(n => obs.observe(n, { childList: true, characterData: true, subtree: true, attributes: true, attributeFilter: ['style'] })); }
    }
    apply();
  }

  /* Prop Finder page: every Prop Machine play for today, all sports */
  async function propsPage(root, sports) {
    const all = await Promise.all((sports || ['nhl', 'nfl']).map(load));
    root.replaceChildren();
    all.forEach(d => {
      if (!d.feed || !(d.feed.props || []).length) return;
      root.append(el('h2', 'sel-section', d.cfg.label + ' · PROP MACHINE · ' + d.feed.date));
      const notes = d.writeups?.prop_notes || [];
      const t = el('div', 'sel-list');
      sortPlays(d.feed.props).forEach(p => { const r = el('div', 'sel-row tier-' + p.tier.toLowerCase());
        const note = noteFor(notes, p);
        r.append(el('strong', '', propLabel(p) + ' ' + odds(p.price) + (p.book ? ' (' + p.book + ')' : '')),
          el('span', '', p.team + ' · proj ' + p.projection + ' · engine ' + pct(p.model_prob) + ' / market ' + pct(p.market_prob) + ' · EV ' + evs(p.ev) + ' · fair ' + odds(p.fair_odds)), needTag(p, p.model_prob),
          el('em', 'sel-tier', p.tier));
        if (p.cautions && p.cautions.length) r.append(el('span', 'sel-muted', 'Cautions: ' + p.cautions.join('; ')));
        if (note) r.append(el('span', 'sel-note', 'Research: ' + note));
        t.append(r); });
      root.append(t);
    });
    if (!root.children.length) root.append(el('p', 'sel-note', "Today's Prop Machine plays post after 2:00 pm ET."));
  }

  /* NFL EARLY (SNIPER): the engine's cover % tested no better than a coin flip, so these show the point gap and the past
     record instead of a % or EV (sel-daily research/nfl_cover_percent). The caution is the current QB status. */
  const EARLY_RECORD = 'Past record of 4+ point gaps against the Tuesday line: covered 55.5% (227 games, 2021-26). Break-even at -110 is 52.4%. Not proven yet.';
  const earlyGap = p => (p.gap != null ? 'engine ' + p.gap + ' points off this line' : 'engine 4+ points off the line when picked');
  const playTail = p => (p.tier === 'EARLY' ? ' · ' + earlyGap(p) + (p.caution ? ' · CAUTION: ' + p.caution : '') : p.ev != null ? ' · EV ' + evs(p.ev) : '');

  /* ---------- full sport page ---------- */
  function playRow(p) {
    const r = el('div', 'sel-row tier-' + p.tier.toLowerCase());
    if (p.tier === 'EARLY') {
      r.append(el('strong', '', playLabel(p) + ' ' + odds(p.price) + (p.book ? ' (' + p.book + ')' : '')), el('span', '', p.matchup + ' · ' + earlyGap(p)), el('em', 'sel-tier', p.tier));
      if (p.caution) { const c = el('span', '', 'CAUTION: ' + p.caution); c.style.cssText = 'color:#ffd76a;font-weight:800'; r.append(c); }
      r.append(el('span', 'sel-muted', EARLY_RECORD));
      return r;
    }
    r.append(el('strong', '', playLabel(p) + ' ' + odds(p.price) + (p.book ? ' (' + p.book + ')' : '')),
      el('span', '', p.matchup + ' · engine ' + pct(p.model_prob) + (p.market_prob != null ? ' / market ' + pct(p.market_prob) : '') + (p.ev != null ? ' · EV ' + evs(p.ev) : '') + (p.fair_odds != null ? ' · fair ' + odds(p.fair_odds) : '')), needTag(p, p.blended_prob ?? p.market_prob)   /* NFL-G1 prices games at the books' fair chance, published as market_prob */,
      el('em', 'sel-tier', p.tier));
    if (p.reason) r.append(el('span', 'sel-muted', p.reason));
    return r;
  }

  function gameCard(d, g) {
    const c = el('section', 'sel-game'); c.id = gameAnchor(g.matchup);
    const lg = (c, id) => { const n = teamLogo(d.sport, c, id); if (n.tagName === 'IMG') n.style.cssText = 'width:24px;height:24px;object-fit:contain;vertical-align:middle;margin-right:4px'; return n; };
    const h = el('h3', ''); h.append(lg(g.away, g.away_team_id), lg(g.home, g.home_team_id), ' ' + g.matchup + ' · ' + time(start(g)));
    c.append(h);
    if (d.sport === 'nfl') {
      c.append(nflPickBlock(g, d.feed));
      const extra = [g.qb, (g.qb_flags || []).join(', '), g.dome ? 'dome' : g.wind_mph != null ? 'wind ' + g.wind_mph + ' mph' : ''].filter(Boolean).join(' · ');
      if (extra) c.append(el('p', 'sel-muted', extra));
    } else if (g.ml_win_prob) {   // hockey-style
      c.append(el('p', 'sel-pick', 'Engine pick: ' + (g.engine_pick || '—') + ' · ' + (g.rating || '') + ' ' + stars(g.stars) + (g.projected_total != null ? ' · total ' + g.projected_total : '')));
      const pl = Object.entries(g.puckline || {}).map(([s, x]) => (s === 'away' ? g.away : g.home) + ' ' + sgn(x.line) + ' ' + pct(x.cover_prob)).join(' / ');
      c.append(el('p', '', 'Win: ' + g.away + ' ' + pct(g.ml_win_prob.away) + ' / ' + g.home + ' ' + pct(g.ml_win_prob.home) +
        (g.engine_win_prob && g.engine_win_prob.away != null ? " (engine's own " + pct(g.engine_win_prob.away) + ' / ' + pct(g.engine_win_prob.home) + ')' : '') + (pl ? ' · ' + d.cfg.spread + ': ' + pl : '')));
      if (g.probable_goalies && (g.probable_goalies.away || g.probable_goalies.home)) c.append(el('p', 'sel-muted', 'Probable goalies (unconfirmed): ' + (g.probable_goalies.away || '?') + ' vs ' + (g.probable_goalies.home || '?')));
    } else {                // football-style
      c.append(el('p', 'sel-pick', 'Engine pick: ' + (g.engine_pick || '—') + ' · ' + winText(g) + (g.rating ? ' · ' + g.rating + ' ' + stars(g.stars) : '')));
      if (g.bowl) c.append(el('p', 'sel-muted', g.bowl));
      if (d.sport === 'ncaab') {   // basketball: projected score and the engine's ATS/ML calls, exactly as published
        const ps = g.projected_score || {};
        c.append(el('p', '', 'Projected: ' + g.away + ' ' + (ps.away ?? '—') + ' - ' + g.home + ' ' + (ps.home ?? '—') + (g.neutral ? ' · neutral site' : '') + (g.low_data ? ' · low data' : '')));
        const calls = [g.ats_pick ? 'ATS ' + g.ats_pick + ' ' + pct(g.ats_cover_prob) + ' ' + (g.ats_tier || '') : '', g.ml_pick ? 'ML ' + g.ml_pick + ' ' + pct(g.ml_prob) + ' ' + (g.ml_tier || '') : '',
          g.total_lean ? 'Total (research only) ' + g.total_lean : ''].filter(Boolean).join(' · ');
        if (calls) c.append(el('p', 'sel-muted', calls));
        { const gc = el('a', 'sel-play', 'Game Center ›'), gp = el('p'); gc.href = './ncaab-game.html?game=' + encodeURIComponent(g.game_id); gp.append(gc); c.append(gp); }
        /* win % each price needs (need.mjs), against the card's own chance for that side */
        if (g.ats_pick) { const n = needTag({ price: g.ats_price }, g.ats_cover_prob); if (n) { n.prepend('ATS ' + g.ats_pick + ' · '); c.append(n); } }
        if (g.ml_pick) { const n = needTag({ price: g.ml_price }, g.ml_prob); if (n) { n.prepend('ML ' + g.ml_pick + ' · '); c.append(n); } }
      }
      c.append(el('p', '', d.cfg.spread + ': engine ' + g.home + ' ' + sgn(g.engine_home_spread) + ' · market ' + g.home + ' ' + sgn(g.market_home_spread) +
        ' · Total: engine ' + (g.engine_total ?? '—') + ' · market ' + (g.market_total ?? '—')));
      const extra = [g.qb, (g.qb_flags || []).join(', '), g.dome ? 'dome' : g.wind_mph != null ? 'wind ' + g.wind_mph + ' mph' : ''].filter(Boolean).join(' · ');
      if (extra) c.append(el('p', 'sel-muted', extra));
    }
    [...(d.feed.plays || []), ...(d.feed.early || [])].filter(p => p.game_id === g.game_id)
      .forEach(p => c.append(el('p', 'sel-play', (d.sport === 'nfl' && p.tier === 'EARLY' ? 'SNIPER EARLY (baseline)' : p.tier) + ': ' + playLabel(p) + ' ' + odds(p.price) + playTail(p))));
    (d.feed.totals_audit || []).filter(p => p.game_id === g.game_id)
      .forEach(p => c.append(el('p', 'sel-muted', 'Totals audit (not a pick): ' + playLabel(p) + ' · ' + (p.reason || ''))));
    const w = d.writeupFor(g.matchup);
    if (w) { const r = el('div', 'sel-writeup verdict-' + (w.verdict || 'none').toLowerCase()); r.append(el('strong', '', 'Research' + (w.verdict ? ': ' + w.verdict : ''))); w.text.split('\n').filter(Boolean).forEach(l => r.append(el('p', '', l))); c.append(r); }
    return c;
  }

  async function page(root, sport) {
    const d = await load(sport), cfg = d.cfg;
    root.innerHTML = '';
    root.append(el('h1', 'sel-sport-title', cfg.label + ' — Engine Card'));
    if (!d.feed) {
      root.append(el('p', 'sel-note', d.stale ? 'No current card yet. Last card: ' + d.stale.date + '.' : 'No ' + cfg.label + ' engine card yet.'));
      return;
    }
    const f = d.feed;
    root.append(el('p', 'sel-note', f.date + (f.week ? ' · week ' + f.week : '') + ' · ' + [f.engines.games, f.engines.props].filter(Boolean).join(' · ') + ' · updated ' + time(f.generated_utc) + (d.writeups ? ' · research write-ups included' : ' · research write-ups not posted yet')));
    const plays = sortPlays([...(f.plays || []), ...(f.early || [])]);
    if (plays.length) { root.append(el('h2', 'sel-section', 'Plays')); const t = el('div', 'sel-list'); plays.forEach(p => t.append(playRow(p))); root.append(t); }
    root.append(el('h2', 'sel-section', 'Every game'));
    f.games.slice().sort((a, b) => Date.parse(start(a)) - Date.parse(start(b))).forEach(g => root.append(gameCard(d, g)));
    if (f.props && f.props.length) {
      const h = el('h2', 'sel-section', 'Props'); h.id = 'props'; root.append(h);
      const notes = d.writeups?.prop_notes || [];
      const t = el('div', 'sel-list');
      sortPlays(f.props).forEach(p => { const r = el('div', 'sel-row tier-' + p.tier.toLowerCase());
        const note = noteFor(notes, p);
        r.append(el('strong', '', propLabel(p) + ' ' + odds(p.price) + (p.book ? ' (' + p.book + ')' : '')),
          el('span', '', p.team + ' · proj ' + p.projection + ' · engine ' + pct(p.model_prob) + ' / market ' + pct(p.market_prob) + ' · EV ' + evs(p.ev) + ' · fair ' + odds(p.fair_odds)), needTag(p, p.model_prob),
          el('em', 'sel-tier', p.tier));
        if (p.cautions && p.cautions.length) r.append(el('span', 'sel-muted', 'Cautions: ' + p.cautions.join('; ')));
        if (note) r.append(el('span', 'sel-note', 'Research: ' + note));
        t.append(r); });
      root.append(t);
    }
    if (d.writeups && d.writeups.market_movers.length) {
      root.append(el('h2', 'sel-section', 'Market movers'));
      d.writeups.market_movers.forEach(m => root.append(el('p', '', m)));
    }
    if (location.hash) { const t = document.getElementById(location.hash.slice(1)); if (t) t.scrollIntoView(); }
  }



  /* minimal styling for engine blocks placed inside other pages */
  function ensureStyle() {
    if (document.getElementById('sel-eng-style')) return;
    const st = document.createElement('style'); st.id = 'sel-eng-style';
    st.textContent = '.sel-eng-scope .sel-section{color:#ffd34c;border-bottom:2px solid #167d85;padding-bottom:4px;margin:14px 0 8px}' +
      '.sel-eng-scope .sel-note,.sel-eng-scope .sel-muted{color:#9fb6bf;font-size:12px}.sel-eng-scope .sel-list{display:grid;gap:6px}' +
      '.sel-eng-scope .sel-row{display:grid;gap:3px;padding:10px 70px 10px 10px;border:1px solid #3a597a;border-radius:6px;background:#101e2b;position:relative;color:#f5f8fb}' +
      '.sel-eng-scope .sel-row span{color:#b6c8d8;font-size:13px}.sel-eng-scope .sel-tier{position:absolute;top:8px;right:10px;font-style:normal;font-weight:900;font-size:11px;color:#101728;background:#ffd34c;border-radius:3px;padding:2px 6px}' +
      '.sel-eng-scope .sel-team-logo{width:22px;height:22px;object-fit:contain;vertical-align:middle}.sel-eng-scope .sel-logo-code{font-size:11px;color:#9fb6bf}.sel-eng-scope .sel-game{padding:8px 0}.sel-eng-scope .sel-game h3{margin:0 0 4px;color:#f4f7fb;font-size:16px}.sel-eng-scope .sel-game p{margin:3px 0;font-size:13px}' +
      '.sel-eng-scope .sel-pick,.sel-eng-scope .sel-play{color:#ffdb69;font-weight:800}.sel-eng-scope .sel-writeup{margin-top:8px;padding:8px 10px;border-left:4px solid #74d9dd;background:#0b1620}' +
      '.sel-eng-scope .verdict-support{border-color:#3fbf6f}.sel-eng-scope .verdict-caution{border-color:#f0b43a}.sel-eng-scope .verdict-against{border-color:#e0524a}';
    document.head.append(st);
  }

  /* ---------- NFL schedule app (nfl-schedule.html): add the engine to game cards, game center and pregame ---------- */
  const NFL_TEAMS = { 'Arizona Cardinals': 'ARI', 'Atlanta Falcons': 'ATL', 'Baltimore Ravens': 'BAL', 'Buffalo Bills': 'BUF', 'Carolina Panthers': 'CAR',
    'Chicago Bears': 'CHI', 'Cincinnati Bengals': 'CIN', 'Cleveland Browns': 'CLE', 'Dallas Cowboys': 'DAL', 'Denver Broncos': 'DEN', 'Detroit Lions': 'DET',
    'Green Bay Packers': 'GB', 'Houston Texans': 'HOU', 'Indianapolis Colts': 'IND', 'Jacksonville Jaguars': 'JAX', 'Kansas City Chiefs': 'KC',
    'Las Vegas Raiders': 'LV', 'Los Angeles Chargers': 'LAC', 'Los Angeles Rams': 'LA', 'Miami Dolphins': 'MIA', 'Minnesota Vikings': 'MIN',
    'New England Patriots': 'NE', 'New Orleans Saints': 'NO', 'New York Giants': 'NYG', 'New York Jets': 'NYJ', 'Philadelphia Eagles': 'PHI',
    'Pittsburgh Steelers': 'PIT', 'San Francisco 49ers': 'SF', 'Seattle Seahawks': 'SEA', 'Tampa Bay Buccaneers': 'TB', 'Tennessee Titans': 'TEN',
    'Washington Commanders': 'WAS' };
  const teamCode = name => { name = String(name || '').trim(); if (NFL_TEAMS[name]) return NFL_TEAMS[name]; const k = Object.keys(NFL_TEAMS).find(n => n.endsWith(' ' + name) || name.endsWith(' ' + n.split(' ').pop())); return k ? NFL_TEAMS[k] : null; };

  /* college schedule (nfl-schedule.html?sport=CFB): the schedule's game ids are ESPN's, the same ids MATRIX uses */
  /* college schedule (nfl-schedule.html?sport=CFB): THE MATRIX fills the Game Center's own fields (win probability,
     projected score, model confidence, model edge) plus a one-line note on each game card. Matched by ESPN game id. */
  const MODELS = {};   // sport -> projection hook for the Game Center's own fields
  function setModel(sport, fn) { MODELS[sport] = fn; window.SEL_ENGINE_MODEL = g => (g && MODELS[g.sport] ? MODELS[g.sport](g) : null); }
  async function cfbSchedule() {
    const d = await load('ncaaf');
    const f = d.feed || d.stale;
    if (!f) return;
    const byId = id => f.games.find(x => String(x.game_id) === String(id)) || null;
    setModel('CFB', g => {
      const x = byId(g.id); if (!x || x.engine_home_spread == null || x.engine_total == null) return null;
      const homePts = (x.engine_total - x.engine_home_spread) / 2, awayPts = x.engine_total - homePts;
      const plays = sortPlays((f.plays || []).filter(p => p.game_id === x.game_id));
      return { sport: 'CFB', away: g.away.name, home: g.home.name, a: awayPts, h: homePts,
        p: x.home_win_prob != null ? 1 - x.home_win_prob : 0.5, source: f.engines.games,
        confidence: (x.stars ? stars(x.stars) : x.rating || '—'),
        confidenceLabel: plays.length ? plays[0].tier + ' · ' + playLabel(plays[0]) : (x.strength || []).length ? 'STRENGTH: ' + x.strength.join(', ') : (x.rating || 'MATRIX'),
        edgeText: x.edge != null ? x.edge + ' PTS' : '—',
        edgeLabel: x.market_home_spread != null ? 'MATRIX ' + x.home + ' ' + sgn(x.engine_home_spread) + ' vs ' + sgn(x.market_home_spread) : 'LINE PENDING' };
    });
    if (typeof window.SEL_RERENDER === 'function') window.SEL_RERENDER();
    const short = x => 'MATRIX: ' + x.engine_pick + ' · ' + x.home + ' ' + sgn(x.engine_home_spread) + ' (mkt ' + sgn(x.market_home_spread) + ')' + (x.stars ? ' · ' + stars(x.stars) : '');
    let want = new URLSearchParams(location.search).get('selgame');
    function decorate() {
      if (want) { const c = document.querySelector('article.score-tile[data-game-id="' + CSS.escape(want) + '"]'); if (c) { want = null; setTimeout(() => c.click(), 0); } }
      document.querySelectorAll('.sel-eng-cfb').forEach(n => n.remove());   // older long panels, if a cached page added them
      document.querySelectorAll('article.score-tile[data-game-id]').forEach(card => {
        const x = byId(card.dataset.gameId);
        if (!x || card.querySelector('.sel-eng-line')) return;
        const line = el('div', 'sel-eng-line', short(x)); line.style.cssText = 'margin:6px 10px 0;font-size:12px;font-weight:800;color:#ffd34c';
        const report = el('a', '', 'GAME REPORT ›'); report.href = cfbCenter(x); report.style.cssText = 'display:flex;align-items:center;min-height:44px;color:#74d9dd;font-size:14px;text-decoration:none'; report.addEventListener('click', e => e.stopPropagation()); line.append(report);
        const foot = card.querySelector('.tile-footer'); foot ? foot.before(line) : card.append(line);
      });
    }
    let queued = false;
    const obs = new MutationObserver(() => { if (queued) return; queued = true; requestAnimationFrame(() => { queued = false; obs.disconnect(); try { decorate(); } finally { obs.observe(document.body, { childList: true, subtree: true }); } }); });
    decorate(); obs.observe(document.body, { childList: true, subtree: true });
  }

  let nflScheduleData = null;
  function nflCardFor(g) {
    const d = nflScheduleData;
    if (!d || !g || g.sport !== 'NFL') return null;
    const x = d.feed.games.find(x => x.away === teamCode(g.away?.name) && x.home === teamCode(g.home?.name));
    if (!x) return null;
    return gameCard(d, x);
  }
  async function nflSchedule() {
    cfbSchedule();   // college cards are matched by ESPN game id; runs alongside the NFL decorations
    const d = await load('nfl');
    if (!d.feed) return;
    nflScheduleData = d;
    const byTeams = (a, h) => d.feed.games.find(x => x.away === a && x.home === h) || null;
    const playsFor = x => [...(d.feed.plays || []), ...(d.feed.early || [])].filter(p => p.game_id === x.game_id);
    const short = x => nflSummary(x, d.feed);
    const seen = {};   // ESPN game id -> engine game, learned from the cards
    function cardGame(card) {
      const names = [...card.querySelectorAll('.small-name')].map(n => n.textContent);
      if (names.length < 2) return null;
      return byTeams(teamCode(names[0]), teamCode(names[1]));
    }
    let selected = null;
    /* projection for the schedule app's own pregame panels (score, win %, margin, total, fair ML) */
    setModel('NFL', g => {
      if (!g || g.sport !== 'NFL') return null;
      const x = byTeams(teamCode(g.away?.name), teamCode(g.home?.name)); if (!x || x.engine_home_spread == null || x.engine_total == null) return null;
      const homePts = (x.engine_total - x.engine_home_spread) / 2, awayPts = x.engine_total - homePts;
      const pl = sortPlays([...(d.feed.plays || []), ...(d.feed.early || [])].filter(p => p.game_id === x.game_id));
      const gap = x.market_home_spread != null ? Math.round(Math.abs(x.engine_home_spread - x.market_home_spread) * 10) / 10 : null;
      return { sport: 'NFL', away: g.away.name, home: g.home.name, a: awayPts, h: homePts,
        p: x.home_win_prob != null ? 1 - x.home_win_prob : 0.5, source: d.feed.engines.games,
        confidence: nflSelections(x, d.feed).classification, confidenceLabel: 'SEL NFL-G1 · wager classification',
        edgeText: gap != null ? gap + ' PTS' : '—', edgeLabel: 'SEL ENGINE — ATS PICK: ' + nflSelections(x, d.feed).atsLabel };
    });
    /* THE MADDEN EFFECT panel: engine facts plus the posted write-up's labelled lines */
    const MADDEN = [['01 · GAME FLOW', ['GAME FLOW', 'GAME SCRIPT', 'WEATHER / SPOT', 'WEATHER AND SPOT']],
      ['02 · TACTICAL BATTLE', ['TACTICAL BATTLE', 'THE MADDEN EFFECT', 'MATCHUP', 'TEAM IDENTITY', 'INJURIES', 'INJURIES AND PERSONNEL', 'QBS']],
      ['03 · WHY THE PICK', ['WHY THE PICK', "WHY THE ENGINE LIKES IT", "WHY THE ENGINE'S PICK MAKES SENSE"]],
      ['04 · UPSET / RISK FACTORS', ['UPSET / RISK FACTORS', 'RISKS', 'RISK', 'WHAT COULD GO WRONG', 'THE BLIND SIDE']],
      ['05 · BETTING IMPLICATION', ['BETTING IMPLICATION', 'MARKET', 'VERDICT']]];
    window.SEL_ENGINE_MADDEN = g => {
      if (!g || g.sport !== 'NFL') return null;
      const x = byTeams(teamCode(g.away?.name), teamCode(g.home?.name)); if (!x) return null;
      const w = d.writeupFor(x.matchup), got = {}, rest = [];
      (w ? w.text.split('\n') : []).forEach(line => { const i = line.indexOf(':'); const k = i > 0 ? line.slice(0, i).trim().toUpperCase() : '';
        const sec = MADDEN.find(m => m[1].includes(k)); if (sec && line.slice(i + 1).trim()) got[sec[0]] = ((got[sec[0]] || '') + ' ' + line.slice(i + 1).trim()).trim();
        else if (line.trim() && !/^ENGINE\b/i.test(line.trim()) && !/^pick\s/i.test(line.trim())) rest.push(line.trim()); });
      const pw = x.engine_pick === x.home ? x.home_win_prob : (x.home_win_prob != null ? 1 - x.home_win_prob : null);
      const plays = sortPlays([...(d.feed.plays || []), ...(d.feed.early || [])].filter(p => p.game_id === x.game_id));
      const audit = (d.feed.totals_audit || []).filter(p => p.game_id === x.game_id);
      const engineWhy = nflSummary(x, d.feed) + '. Projected home spread ' + sgn(x.engine_home_spread) + '; market home spread ' + sgn(x.market_home_spread) + '.' + ((x.qb_flags || []).length ? ' QB flags: ' + x.qb_flags.join(', ') + '.' : '');
      const engineBet = plays.length ? plays.map(p => p.tier + ': ' + playLabel(p) + ' ' + odds(p.price) + (p.tier === 'EARLY' ? playTail(p) : p.ev != null ? ' (EV ' + evs(p.ev) + ')' : '')).join(' · ')
        : 'Wager classification: PASS.' + (audit.length ? ' Totals audit (not a pick): ' + audit.map(p => playLabel(p) + ' — ' + (p.reason || '')).join('; ') : '');
      const body = (t, fallback) => got[t] || fallback;
      return Object.assign([
        ['01 · GAME FLOW', body('01 · GAME FLOW', rest.join(' ') || (x.dome ? 'Indoors.' : x.wind_mph != null ? 'Forecast wind ' + x.wind_mph + ' mph.' : 'Research not posted yet.'))],
        ['02 · TACTICAL BATTLE', body('02 · TACTICAL BATTLE', (x.qb ? 'Projected QBs: ' + x.qb + '. ' : '') + 'Matchup research not posted yet.')],
        ['03 · WHY THE PICK', body('03 · WHY THE PICK', engineWhy)],
        ['04 · UPSET / RISK FACTORS', body('04 · UPSET / RISK FACTORS', 'Research not posted yet.')],
        ['05 · BETTING IMPLICATION', (w && w.verdict ? 'Research verdict: ' + w.verdict + '. ' : '') + body('05 · BETTING IMPLICATION', '') + (got['05 · BETTING IMPLICATION'] ? ' ' : '') + engineBet],
      ].map(([t, b]) => [t, esc(b)]), { status: w ? 'SEL ENGINE + RESEARCH' + (w.verdict ? ' · ' + w.verdict : '') : 'SEL ENGINE · RESEARCH NOT POSTED' });
    };
    if (typeof window.SEL_RERENDER === 'function') window.SEL_RERENDER();
    /* ?selgame=AWAY-HOME (from the homepage) opens that game once its card is on screen */
    let want = new URLSearchParams(location.search).get('selgame');
    const openWanted = () => {
      if (!want) return;
      const [wa, wh] = want.toUpperCase().split('-');
      const card = [...document.querySelectorAll('article.score-tile[data-game-id]')].find(c => { const x = cardGame(c); return x && x.away === wa && x.home === wh; });
      if (card) { want = null; card.click(); }
    };
    document.addEventListener('click', ev => { const t = ev.target.closest('[data-game-id]'); if (t && seen[t.dataset.gameId] !== undefined) selected = seen[t.dataset.gameId]; }, true);
    function panel(x) {
      ensureStyle(); const box = el('div', 'panel glow sel-eng-nfl sel-eng-scope'); box.style.cssText = 'margin:10px 0;padding:12px;border:1px solid #ffd34c;border-radius:10px;background:#0b1a22;color:#eaf4f6';
      box.append(el('div', 'panel-head', 'SEL ENGINE · ' + d.feed.engines.games));
      box.append(gameCard(d, x));
      const a = el('a', '', 'FULL NFL ENGINE CARD ›'); a.href = pageOf('nfl') + '#' + gameAnchor(x.matchup); a.style.cssText = 'display:block;margin-top:6px;color:#74d9dd;font-weight:800';
      box.append(a); return box;
    }
    function decorate() {
      setTimeout(openWanted, 0);
      document.querySelectorAll('article.score-tile[data-game-id]').forEach(card => {
        const x = cardGame(card); seen[card.dataset.gameId] = x;
        if (!x || card.querySelector('.sel-eng-line')) return;
        const line = el('div', 'sel-eng-line', short(x)); line.style.cssText = 'margin:6px 10px 0;font-size:12px;font-weight:800;color:#ffd34c';
        const report = el('a', '', 'GAME REPORT ›'); report.href = nflCenter(x.matchup); report.style.cssText = 'display:flex;align-items:center;min-height:44px;color:#74d9dd;font-size:14px;text-decoration:none'; report.addEventListener('click', e => e.stopPropagation());
        const pl = sortPlays(playsFor(x)); if (pl.length) line.textContent += ' · ' + pl[0].tier + ' ' + playLabel(pl[0]);
        const w = d.writeupFor(x.matchup); if (w && w.verdict) line.textContent += ' · research ' + w.verdict;
        line.append(report);
        const foot = card.querySelector('.tile-footer'); foot ? foot.before(line) : card.append(line);
      });
      document.querySelectorAll('.sel-eng-nfl').forEach(n => n.remove());   // engine numbers live in the Game Center's own fields now
    }
    let queued = false;
    const obs = new MutationObserver(() => { if (queued) return; queued = true; requestAnimationFrame(() => { queued = false; obs.disconnect(); try { decorate(); } finally { obs.observe(document.body, { childList: true, subtree: true }); } }); });
    document.addEventListener('click', () => setTimeout(() => { obs.disconnect(); try { decorate(); } finally { obs.observe(document.body, { childList: true, subtree: true }); } }, 50));
    decorate(); obs.observe(document.body, { childList: true, subtree: true });
  }

  /* ---------- SNIPER page: the pipeline's EARLY picks (engine vs the Tuesday line) ---------- */
  /* NFL and NCAA football sit in their own boxes, so a problem with one never hides the other. */
  async function sniper(root) {
    const nfl = el('div'), ncaa = el('div'); root.replaceChildren(nfl, ncaa);
    await Promise.allSettled([sniperNfl(nfl), sniperNcaa(ncaa)]);
  }

  /* NCAA football: THE MATRIX's picks 7-10 points off the early-week line (sel-daily sel/ncaa_sniper.py). Shown as saved. */
  async function sniperNcaa(root) {
    const [f] = await Promise.all([getJSON('./data/sel/ncaaf/sniper.json'), needReady]); ensureStyle(); root.classList.add('sel-eng-scope');
    root.replaceChildren(el('h2', 'sel-section', 'SNIPER · NCAA FOOTBALL EARLY PICKS'));
    const monday = f && Date.parse(f.week_of + 'T12:00:00Z');
    if (!monday || Date.now() - monday > 7 * DAY) { root.append(el('p', 'sel-note', "Awaiting this week's Monday baseline.")); return; }
    root.append(el('p', 'sel-note', 'Week of ' + new Date(monday).toLocaleDateString('en-US', { timeZone: 'UTC', month: 'short', day: 'numeric' }) + ' · THE MATRIX, 7-10 points off the early line · Independent research'));
    if (f.note) root.append(el('p', 'sel-note', f.note));
    for (const day of ['monday', 'tuesday']) {
      const b = f.sniper_baselines?.[day], ok = b && b.baseline === day && b.week_of === f.week_of && Array.isArray(b.games);
      const at = ok && Date.parse(b.run_at) ? ' · ' + new Date(b.run_at).toLocaleString('en-US', { timeZone: 'America/New_York', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) + ' ET' : '';
      root.append(el('h3', 'sel-section', day.toUpperCase() + at));
      if (!ok) { root.append(el('p', 'sel-note', 'Awaiting ' + (day === 'monday' ? 'Monday' : 'Tuesday') + ' baseline.')); continue; }
      if (!b.games.length) { root.append(el('p', 'sel-note', 'No game was 7-10 points off its line.')); continue; }
      const list = el('div', 'sel-list');
      for (const p of b.games) {
        const row = el('div', 'sel-row tier-early');
        row.append(el('strong', '', playLabel(p) + ' ' + odds(p.price) + (p.book ? ' (' + p.book + ')' : '')),
          el('span', '', p.matchup + (p.bowl ? ' · ' + p.bowl : '') + ' · ' + time(p.kickoff_utc)), el('em', 'sel-tier', 'EARLY'),
          el('span', 'sel-muted', 'MATRIX: ' + p.engine_pick + ' · ' + p.gap.toFixed(1) + ' points off this line'));
        if (p.caution) row.append(el('span', 'sel-muted', 'CAUTION · ' + p.caution));
        list.append(row);
      }
      root.append(list);
    }
  }

  async function sniperNfl(root) {
    const d = await load('nfl'); ensureStyle(); root.classList.add('sel-eng-scope');
    root.replaceChildren(el('h2', 'sel-section', 'SNIPER · ENGINE EARLY PICKS'));
    if (!d.feed) { root.append(el('p', 'sel-note', 'No current NFL engine card.')); return; }
    const feed = d.feed;
    root.append(el('p', 'sel-note', 'Week ' + feed.week + ' · ' + feed.engines.games + ' · Independent research'));
    for (const day of ['monday', 'tuesday']) {
      const snapshot = feed.sniper_baselines?.[day];
      const valid = snapshot && Number(snapshot.week) === Number(feed.week)
        && (!feed.season || Number(snapshot.season) === Number(feed.season))
        && snapshot.baseline === day && Array.isArray(snapshot.games);
      const legacy = day === 'tuesday' && !snapshot && Array.isArray(feed.early) && feed.early.length;
      const title = day === 'monday' ? 'MONDAY' : 'TUESDAY';
      const stamp = valid && Date.parse(snapshot.run_at);
      const time = stamp ? ' · ' + new Date(stamp).toLocaleString('en-US', {
        timeZone:'America/New_York', month:'short', day:'numeric', hour:'numeric', minute:'2-digit'
      }) + ' ET' : '';
      root.append(el('h3','sel-section',title + time));
      if (!valid && !legacy) {
        root.append(el('p','sel-note',snapshot ? 'Baseline unavailable for this week.' : 'Awaiting ' + (day === 'monday' ? 'Monday' : 'Tuesday') + ' baseline.'));
        continue;
      }
      const picks = (valid ? snapshot.games : feed.early).filter(p => p?.tier === 'EARLY');
      if (!picks.length) { root.append(el('p','sel-note','No EARLY selections in this snapshot.')); continue; }
      const list = el('div','sel-list');
      for (const p of sortPlays(picks)) {
        const row = el('div','sel-row tier-early');
        row.append(el('strong','',playLabel(p) + ' ' + odds(p.price) + (p.book ? ' (' + p.book + ')' : '')),
          el('span','',p.matchup || p.game || p.game_id),el('em','sel-tier','EARLY'));
        const probability = p.model_p ?? p.model_prob;
        if (Number.isFinite(probability)) row.append(el('span','sel-muted','Engine ' + (p.market === 'spread' ? 'ATS ' : '') + pct(probability)));
        if (p.caution) row.append(el('span','sel-muted','CAUTION · ' + p.caution));
        list.append(row);
      }
      root.append(list);
    }
  }

  window.SEL_ENGINE = { load, addTonight, home, page, propsPage, nflSchedule, cfbSchedule, sniper, SPORTS, logoUrl, teamLogo, top5, playLabel, nflSelections, nflPickBlock, nflCardFor, nflResearchText, nflResearchNote };
})();
