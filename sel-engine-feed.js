/* SEL engine feed: shows the engines' daily results (data/sel/<sport>/latest.json) and the
   ChatGPT write-ups (data/sel/<sport>/writeups/latest.json) on the site.
   Numbers are displayed exactly as the engines produced them; nothing is recalculated.
   Works for any sport that publishes the SEL_SITE_* feed (NHL now; NFL, NCAA, NBA, MLB later).
   Layout/styling can be changed freely; keep the data paths and the element ids used below. */
(function () {
  'use strict';
  const SPORTS = {
    nhl: { label: 'NHL', spread: 'Puck line', page: './sel-sport.html?sport=nhl' },
    nfl: { label: 'NFL', spread: 'Spread', page: './sel-sport.html?sport=nfl' },
    ncaaf: { label: 'NCAA Football', spread: 'Spread', page: './sel-sport.html?sport=ncaaf' },
    nba: { label: 'NBA', spread: 'Spread', page: './sel-sport.html?sport=nba' },
    mlb: { label: 'MLB', spread: 'Run line', page: './sel-sport.html?sport=mlb' },
    ncaab: { label: 'NCAA Basketball', spread: 'Spread', page: './sel-sport.html?sport=ncaab' },
  };
  const MARKETS = { sog: 'Shots on goal', points: 'Points', goals: 'Goals', assists: 'Assists', saves: 'Saves',
    ml: 'Moneyline', puckline: 'Puck line', spread: 'Spread', total: 'Total' };
  const todayET = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  const pct = p => (p == null ? '—' : (p * 100).toFixed(1) + '%');
  const odds = o => (o == null ? '—' : (o > 0 ? '+' + o : String(o)));
  const evs = e => (e == null ? '—' : (e >= 0 ? '+' : '') + (e * 100).toFixed(1) + '%');
  const time = u => { try { return new Date(u).toLocaleTimeString('en-US', { timeZone: 'America/New_York', hour: 'numeric', minute: '2-digit' }) + ' ET'; } catch (e) { return ''; } };
  const stars = n => '★'.repeat(n || 0);
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };

  async function getJSON(path) {
    try { const r = await fetch(path + '?v=' + Date.now(), { cache: 'no-store' }); return r.ok ? await r.json() : null; } catch (e) { return null; }
  }

  async function load(sport) {
    const [feed, writeups] = await Promise.all([getJSON('./data/sel/' + sport + '/latest.json'), getJSON('./data/sel/' + sport + '/writeups/latest.json')]);
    const today = todayET();
    const fresh = feed && feed.date === today ? feed : null;
    const notes = writeups && fresh && writeups.date === fresh.date ? writeups : null;
    const byMatch = {};
    (notes?.games || []).forEach(g => { byMatch[g.matchup] = g; });
    return { sport, today, feed: fresh, stale: feed && !fresh ? feed : null, writeups: notes, writeupFor: m => byMatch[m] || null };
  }

  function playLabel(p) {
    const ln = p.line == null ? '' : ' ' + (p.line > 0 ? '+' : '') + p.line;
    return p.market === 'ml' ? p.team + ' ML' : p.team + ' ' + (MARKETS[p.market] || p.market) + ln;
  }
  function propLabel(p) { return p.player + ' ' + (p.side === 'over' ? 'Over' : 'Under') + ' ' + p.line + ' ' + (MARKETS[p.market] || p.market); }
  const tierRank = t => ({ WAGER: 0, LEAN: 1 }[t] ?? 2);
  const sortPlays = a => a.slice().sort((x, y) => tierRank(x.tier) - tierRank(y.tier) || (y.ev || 0) - (x.ev || 0));

  /* ---------- homepage ---------- */
  function homeTop5(d) {
    const board = document.getElementById('sel-top-nhl-board');
    if (!board || d.sport !== 'nhl') return;
    const box = el('div', 'sel-native-board'); box.id = 'sel-engine-nhl-board';
    board.style.display = 'none'; board.after(box);
    if (!d.feed) { box.append(el('p', 'sel-board-note', "Today's NHL engine card posts after 2:00 pm ET.")); return; }
    const used = new Set(), rows = [];
    for (const p of sortPlays(d.feed.plays)) {
      if (used.has(p.game_id)) continue; used.add(p.game_id);
      rows.push({ match: p.matchup, proj: playLabel(p) + ' ' + odds(p.price) + ' · EV ' + evs(p.ev), tier: p.tier, game: p.matchup });
    }
    for (const g of d.feed.games.slice().sort((a, b) => (b.stars || 0) - (a.stars || 0) || Math.max(b.ml_win_prob.away || 0, b.ml_win_prob.home || 0) - Math.max(a.ml_win_prob.away || 0, a.ml_win_prob.home || 0))) {
      if (rows.length >= 5) break; if (used.has(g.game_id)) continue; used.add(g.game_id);
      const side = g.engine_pick === g.away ? 'away' : 'home';
      rows.push({ match: g.matchup, proj: g.engine_pick + ' ML ' + pct(g.ml_win_prob[side]), tier: (g.rating || 'PICK') + ' ' + stars(g.stars), game: g.matchup });
    }
    rows.slice(0, 5).forEach((r, i) => {
      const a = el('a', 'sel-native-row'); a.href = SPORTS.nhl.page + '#game-' + r.game.replace(' @ ', '-');
      const w = d.writeupFor(r.game);
      a.append(el('span', 'game-rank', i + 1 + '.'), el('span', 'game-logos'), el('span', 'game-match', r.match),
        el('span', 'game-projection', r.proj + (w && w.verdict ? ' · research ' + w.verdict : '')), el('span', 'game-tier', r.tier));
      box.append(a);
    });
    const more = el('a', 'sel-board-note', 'FULL NHL ENGINE CARD · ALL ' + d.feed.games.length + ' GAMES ›');
    more.href = SPORTS.nhl.page; more.style.cssText = 'display:block;color:#74d9dd;font-weight:800;margin:6px 8px';
    box.append(more);
  }

  function homeProps(d) {
    const rowsBox = document.getElementById('sel-prop-finder-rows');
    if (!rowsBox || !d.feed || !d.feed.props.length) return;
    const box = el('div'); box.id = 'sel-engine-props';
    const head = el('p', 'sel-board-note', d.feed.sport + ' · PROP MACHINE · ' + d.feed.date); head.style.color = '#ffd34c';
    box.append(head);
    const notes = (d.writeups?.prop_notes || []);
    sortPlays(d.feed.props).slice(0, 3).forEach((p, i) => {
      const a = el('a', 'pf-row'); a.href = SPORTS[d.sport].page + '#props';
      const name = el('span', 'pf-name');
      const note = notes.find(n => n.toLowerCase().includes(p.player.toLowerCase()));
      const pl = el('span', 'pf-player', p.player + ' (' + p.team + ')'), sel = el('span', 'pf-selection', propLabel(p) + ' ' + odds(p.price));
      pl.style.cssText = 'display:block;color:#f4f7fb;font-size:15px;font-weight:850'; sel.style.cssText = 'display:block;color:#ffdb69;font-size:13px;font-weight:800;margin-top:3px';
      name.append(pl, sel,
        el('span', 'pf-detail', 'Proj ' + p.projection + ' · Engine ' + pct(p.model_prob) + ' vs market ' + pct(p.market_prob) + ' · EV ' + evs(p.ev) + (note ? ' · ' + note : '')));
      a.append(el('span', 'pf-rank', String(i + 1)), name, el('span', 'pf-tier', p.tier));
      box.append(a);
    });
    rowsBox.before(box);
  }

  function homeMovers(d) {
    const m = document.getElementById('sel-market');
    if (!m || !d.writeups || !d.writeups.market_movers.length) return;
    const box = el('div'); box.id = 'sel-engine-movers';
    d.writeups.market_movers.forEach(t => box.append(el('p', 'sel-board-note', d.feed.sport + ' · ' + t)));
    m.after(box);
  }

  async function home() {
    const d = await load('nhl');
    homeTop5(d); homeProps(d); homeMovers(d);
  }

  /* ---------- full sport page ---------- */
  async function page(root, sport) {
    const cfg = SPORTS[sport] || SPORTS.nhl;
    const d = await load(sport);
    root.innerHTML = '';
    root.append(el('h1', 'sel-sport-title', cfg.label + ' — Engine Card'));
    if (!d.feed) {
      root.append(el('p', 'sel-note', d.stale ? 'Showing nothing yet for today. Last card: ' + d.stale.date + '. Today\'s card posts after 2:00 pm ET.' : 'No ' + cfg.label + ' engine card yet.'));
      return;
    }
    const f = d.feed;
    root.append(el('p', 'sel-note', f.date + ' · ' + f.engines.games + ' · ' + f.engines.props + ' · updated ' + time(f.generated_utc) + (d.writeups ? ' · research write-ups included' : ' · research write-ups not posted yet')));

    const plays = sortPlays(f.plays);
    if (plays.length) {
      root.append(el('h2', 'sel-section', 'Game plays'));
      const t = el('div', 'sel-list');
      plays.forEach(p => { const r = el('div', 'sel-row tier-' + p.tier.toLowerCase());
        r.append(el('strong', '', playLabel(p) + ' ' + odds(p.price) + ' (' + (p.book || '') + ')'),
          el('span', '', p.matchup + ' · engine ' + pct(p.model_prob) + ' / market ' + pct(p.market_prob) + ' · EV ' + evs(p.ev) + ' · fair ' + odds(p.fair_odds)),
          el('em', 'sel-tier', p.tier)); t.append(r); });
      root.append(t);
    }

    root.append(el('h2', 'sel-section', 'Every game'));
    f.games.forEach(g => {
      const c = el('section', 'sel-game'); c.id = 'game-' + g.away + '-' + g.home;
      const w = d.writeupFor(g.matchup);
      c.append(el('h3', '', g.matchup + ' · ' + time(g.puck_drop_utc)));
      c.append(el('p', 'sel-pick', 'Engine pick: ' + (g.engine_pick || '—') + ' · ' + (g.rating || '') + ' ' + stars(g.stars) + (g.projected_total != null ? ' · total ' + g.projected_total : '')));
      const pl = Object.entries(g.puckline || {}).map(([s, x]) => (s === 'away' ? g.away : g.home) + ' ' + (x.line > 0 ? '+' : '') + x.line + ' ' + pct(x.cover_prob)).join(' / ');
      c.append(el('p', '', 'Win: ' + g.away + ' ' + pct(g.ml_win_prob.away) + ' / ' + g.home + ' ' + pct(g.ml_win_prob.home) + (pl ? ' · ' + cfg.spread + ': ' + pl : '')));
      if (g.probable_goalies && (g.probable_goalies.away || g.probable_goalies.home)) c.append(el('p', 'sel-muted', 'Probable goalies (unconfirmed): ' + (g.probable_goalies.away || '?') + ' vs ' + (g.probable_goalies.home || '?')));
      f.plays.filter(p => p.game_id === g.game_id).forEach(p => c.append(el('p', 'sel-play', p.tier + ': ' + playLabel(p) + ' ' + odds(p.price) + ' · EV ' + evs(p.ev))));
      if (w) { const r = el('div', 'sel-writeup verdict-' + (w.verdict || 'none').toLowerCase()); r.append(el('strong', '', 'Research' + (w.verdict ? ': ' + w.verdict : ''))); w.text.split('\n').filter(Boolean).forEach(l => r.append(el('p', '', l))); c.append(r); }
      root.append(c);
    });

    if (f.props.length) {
      const h = el('h2', 'sel-section', 'Props'); h.id = 'props'; root.append(h);
      const notes = d.writeups?.prop_notes || [];
      const t = el('div', 'sel-list');
      sortPlays(f.props).forEach(p => { const r = el('div', 'sel-row tier-' + p.tier.toLowerCase());
        const note = notes.find(n => n.toLowerCase().includes(p.player.toLowerCase()));
        r.append(el('strong', '', propLabel(p) + ' ' + odds(p.price) + ' (' + (p.book || '') + ')'),
          el('span', '', p.team + ' · proj ' + p.projection + ' · engine ' + pct(p.model_prob) + ' / market ' + pct(p.market_prob) + ' · EV ' + evs(p.ev) + ' · fair ' + odds(p.fair_odds)),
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

  window.SEL_ENGINE = { load, home, page, SPORTS };
})();
