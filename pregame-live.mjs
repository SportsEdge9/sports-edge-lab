/* Injuries, weather and live stats for the pregame centers. Read in the browser from ESPN (injuries, box score) and Open-Meteo (forecast), plus the
   absences the Game Lab read from the owner's research. Shown as sent: nothing here reaches an engine, and no number is worked out. */
import {CODES} from './market-movers.mjs?v=20261228f';
import {banner, board, el, fold, link} from './pregame-ui.mjs?v=20261228p';
const API = 'https://site.api.espn.com/apis/site/v2/sports/', PATH = {nfl:['football/nfl', ''], ncaaf:['football/college-football', '&groups=80'], nhl:['hockey/nhl', '']}, ET = 'America/New_York';
const num = v => typeof v === 'number' && Number.isFinite(v), code = (s, c) => { c = String(c || '').toUpperCase(); return (CODES[s] || {})[c] || c; }, last = n => String(n).toLowerCase().replace(/\b(jr|sr|ii|iii|iv)\b\.?/g, '').trim().split(/[\s.]+/).pop();
const day = t => new Intl.DateTimeFormat('en-CA', {timeZone:ET}).format(new Date(t)), clock = t => new Date(t).toLocaleTimeString('en-US', {timeZone:ET, hour:'numeric', minute:'2-digit'}) + ' ET', short = t => new Date(t).toLocaleDateString('en-US', {timeZone:ET, month:'short', day:'numeric'});
const json = async url => { const c = new AbortController(), t = setTimeout(() => c.abort(), 12000); try { const r = await fetch(url, {cache:'no-store', signal:c.signal}); return r.ok ? await r.json() : null; } catch { return null; } finally { clearTimeout(t); } };

/* ---- injuries ---- */
const ORDER = ['out', 'doubtful', 'questionable', 'day-to-day', 'injured reserve'], place = s => { const i = ORDER.indexOf(String(s).toLowerCase()); return i < 0 ? ORDER.length : i; };
/* ESPN's list for one side, worst first. facts: absences from the owner's research, listed first and never twice */
export function injured(sport, summary, team, facts = [], now = Date.now()) {
  const side = (summary?.injuries || []).find(t => code(sport, t.team?.abbreviation) === team);
  const espn = (side?.injuries || []).filter(x => x.athlete?.displayName && x.status && !/^active$/i.test(x.status)).map(x => { const back = Date.parse(String(x.details?.returnDate || '').slice(0, 10) + 'T17:00:00Z'), what = x.details?.type || x.type?.description || '';
    return {name:x.athlete.displayName, pos:x.athlete.position?.abbreviation || '', status:x.status, what:/^(undisclosed|not specified|other|out|questionable|doubtful|active|injured reserve|day-to-day)$/i.test(what) ? '' : what, back:back > now ? short(back) : ''}; }).sort((a, b) => place(a.status) - place(b.status));
  const mine = facts.filter(f => f.team === team && (f.kind === 'OUT' || f.kind === 'IN')).map(f => ({name:f.name, pos:'', status:f.kind === 'IN' ? 'Back in' : f.status === 'EXPECTED' ? 'Likely out' : f.status === 'UNCONFIRMED' ? 'Out, unconfirmed' : 'Out', what:'From your research', back:'', mine:true}));
  return [...mine, ...espn.filter(e => !mine.some(m => last(m.name) === last(e.name) && m.name[0] === e.name[0]))];
}
function injuryList(list, known) {
  const row = x => { const li = el('li', undefined, 'pg-hurt pg-s-' + String(x.status).toLowerCase().replace(/[^a-z]+/g, '-')), d = el('div'); d.append(el('b', x.name), ...(x.pos ? [el('small', ' ' + x.pos)] : []), el('span', [x.what, x.back && 'back about ' + x.back].filter(Boolean).join(', '))); li.append(d, el('em', x.status)); return li; };
  if (!list.length) return [el('p', known ? 'Nobody listed.' : 'No list posted.', 'gx-note')]; const u = el('ul', undefined, 'pg-hurts'); u.append(...list.slice(0, 5).map(row)); if (list.length <= 5) return [u];
  const more = el('ul', undefined, 'pg-hurts'); more.append(...list.slice(5).map(row)); return [u, fold((list.length - 5) + ' more', [more])];
}

/* ---- weather ---- */
const STATE = {AL:'Alabama', AR:'Arkansas', AZ:'Arizona', CA:'California', CO:'Colorado', CT:'Connecticut', DC:'District of Columbia', DE:'Delaware', FL:'Florida', GA:'Georgia', HI:'Hawaii', IA:'Iowa', ID:'Idaho', IL:'Illinois', IN:'Indiana', KS:'Kansas', KY:'Kentucky', LA:'Louisiana', MA:'Massachusetts', MD:'Maryland', MI:'Michigan', MN:'Minnesota', MO:'Missouri', MS:'Mississippi', MT:'Montana', NC:'North Carolina', NE:'Nebraska', NJ:'New Jersey', NM:'New Mexico', NV:'Nevada', NY:'New York', OH:'Ohio', OK:'Oklahoma', OR:'Oregon', PA:'Pennsylvania', SC:'South Carolina', TN:'Tennessee', TX:'Texas', UT:'Utah', VA:'Virginia', WA:'Washington', WI:'Wisconsin', WV:'West Virginia', WY:'Wyoming'};
/* the city, in the right state. A name that only matches somewhere else is not used */
export function pickPlace(results, state) { const want = STATE[state] || state || ''; return (results || []).find(r => want && r.admin1 === want) || (want ? null : results?.[0]) || null; }
const SKY = c => !num(c) ? '' : c === 0 ? 'Clear' : c <= 2 ? 'Partly cloudy' : c === 3 ? 'Cloudy' : c <= 48 ? 'Fog' : c <= 57 ? 'Drizzle' : c <= 67 ? 'Rain' : c <= 77 ? 'Snow' : c <= 82 ? 'Showers' : c <= 86 ? 'Snow showers' : 'Thunderstorms';
/* the forecast hour nearest kickoff, or null when it isn't covered */
export function atKickoff(f, kickoff) {
  const h = f?.hourly, t = Date.parse(kickoff) / 1000; let i = -1, best = 3601; (h?.time || []).forEach((x, k) => { const d = Math.abs(x - t); if (d < best) { best = d; i = k; } });
  return i < 0 || !num(h.temperature_2m?.[i]) ? null : {temp:h.temperature_2m[i], feels:h.apparent_temperature?.[i], wind:h.wind_speed_10m?.[i], gust:h.wind_gusts_10m?.[i], rain:h.precipitation_probability?.[i], sky:SKY(h.weather_code?.[i])};
}

/* ---- live stats ---- */
const KEEP = ['firstDowns', 'thirdDownEff', 'totalYards', 'netPassingYards', 'rushingYards', 'turnovers', 'totalPenaltiesYards', 'possessionTime'];
/* rows of [label, away, home]. Before kickoff ESPN sends season averages here instead */
export function teamStats(sport, summary, away, home) {
  const of = c => (summary?.boxscore?.teams || []).find(t => code(sport, t.team?.abbreviation) === c)?.statistics || [], a = of(away), h = of(home), other = new Map(h.map(x => [x.name || x.label, x]));
  const rows = a.map(x => [x.name || x.label, x.label || x.displayName || x.name, x.displayValue, other.get(x.name || x.label)?.displayValue]).filter(x => x[2] != null && x[3] != null), key = rows.filter(x => KEEP.includes(x[0])); return (key.length >= 4 ? key : rows).slice(0, 10).map(x => x.slice(1));
}
/* from the box score's header, or the scoreboard's own entry for the game */
export function liveScore(sport, from, away, home) {
  const c = (from?.header || from)?.competitions?.[0], st = c?.status?.type || from?.status?.type, of = x => c?.competitors?.find(t => code(sport, t.team?.abbreviation) === x)?.score; if (!st || !['in', 'post'].includes(st.state)) return null; const a = of(away), h = of(home);
  return a == null || h == null ? null : {state:st.state, away:a, home:h, text:st.state === 'post' ? st.shortDetail || 'Final' : st.shortDetail || st.detail || 'Live'};
}
export const findEvent = (sport, sb, away, home) => (sb?.events || []).find(e => { const c = e.competitions?.[0]?.competitors || [], of = s => code(sport, c.find(t => t.homeAway === s)?.team?.abbreviation); return of('away') === away && of('home') === home; }) || null;

/* ---- the three sections. o: {sport, away, home, kickoff, id (ESPN's, when the card has it), game_id, logo(code), venue 'Stadium, City, ST', dome, cardWind} ---- */
export function extras(o) {
  const wait = () => el('p', 'Loading…', 'gx-note'), football = o.sport !== 'nhl', started = () => Date.parse(o.kickoff) <= Date.now(), box = (art, name, id) => { const s = banner(art, name, id, '', wait()); return [s, s.childNodes[1]]; };
  const [injuries, hurt] = box('injuries', 'Injuries', 'injuries'), [stats, live] = box('live-stats', 'Live stats', 'stats'), [weather, sky] = football ? box('weather', 'Weather', 'weather') : [null, null];
  const names = {nfl:'NFL', ncaaf:'CFB', nhl:'NHL'}, center = id => link('Play-by-play and player stats ›', './live-game-center.html?sport=' + names[o.sport] + (id ? '&game=' + encodeURIComponent(id) : '') + '&date=' + day(o.kickoff), 'gx-more');
  let id = o.id, timer = 0;

  function drawInjuries(sum, facts) {
    const grid = el('div', undefined, 'pg-two'), known = (sum?.injuries || []).length > 0; for (const c of [o.away, o.home]) { const d = el('div'), h = el('h3'); h.append(o.logo(c), el('span', c)); d.append(h, ...injuryList(injured(o.sport, sum, c, facts), known)); grid.append(d); }
    hurt.replaceChildren(grid, el('p', !sum ? "ESPN's list couldn't be loaded. Only your research shows." : known ? "ESPN's list, plus absences from your research. Teams update it through the day." : o.sport === 'ncaaf' ? 'ESPN has no college list for this game, so this shows only what your research names.' : 'ESPN has no list for this game yet.', 'gx-note'));
  }
  function drawStats(sum, event) {
    const s = liveScore(o.sport, sum, o.away, o.home) || liveScore(o.sport, event, o.away, o.home), rows = teamStats(o.sport, sum, o.away, o.home), out = [];
    if (s) { const p = el('div', undefined, 'pg-score' + (s.state === 'in' ? ' pg-on' : '')); p.append(el('b', o.away + ' ' + s.away), el('span', s.text), el('b', o.home + ' ' + s.home)); out.push(p); }
    else if (!started()) out.push(el('p', 'Starts at ' + clock(o.kickoff) + '. Until then, these are season averages.', 'gx-note'));
    if (rows.length) { const b = board(['Stat', o.away, o.home], [[s ? 'Team stats' : 'Season averages', rows]], null); b.classList.add('pg-stats'); out.push(b); } else out.push(el('p', sum ? 'No team stats posted yet.' : "ESPN's stats couldn't be loaded.", 'gx-note'));
    if (s?.state === 'in') out.push(el('p', 'Updated ' + clock(Date.now()) + '. Refreshes every minute.', 'gx-note')); live.replaceChildren(...out, center(id)); return s;
  }
  async function drawWeather(event) {
    const say = t => sky.replaceChildren(el('p', t, 'gx-note')), v = event?.competitions?.[0]?.venue, parts = String(o.venue || '').split(',').map(x => x.trim()), city = v?.address?.city || parts[1], state = v?.address?.state || parts[2], where = v?.fullName || parts[0] || '';
    if (o.dome || v?.indoor === true) return say((where ? where + ' is indoors' : 'Indoors') + ', so weather is not a factor.');
    if (Date.parse(o.kickoff) < Date.now() - 5 * 36e5) return say('This game has been played.'); if (!city) return say('The stadium is not known yet.');
    const geo = await json('https://geocoding-api.open-meteo.com/v1/search?count=10&language=en&format=json&name=' + encodeURIComponent(city)), at = pickPlace(geo?.results, state); if (!at) return say("The forecast for " + city + " couldn't be loaded.");
    const f = await json('https://api.open-meteo.com/v1/forecast?' + new URLSearchParams({latitude:at.latitude, longitude:at.longitude, timezone:'auto', timeformat:'unixtime', temperature_unit:'fahrenheit', wind_speed_unit:'mph', forecast_days:'16', hourly:'temperature_2m,apparent_temperature,precipitation_probability,wind_speed_10m,wind_gusts_10m,weather_code'})), w = atKickoff(f, o.kickoff);
    if (!w) return say(f ? 'The forecast reaches 16 days out. This game is later than that.' : "The forecast for " + city + " couldn't be loaded.");
    const g = el('div', undefined, 'pg-tiles pg-sky'), n = (x, u) => num(x) ? Math.round(x) + u : '—'; for (const [k, t, sub] of [['Temperature', n(w.temp, '°'), num(w.feels) ? 'feels like ' + n(w.feels, '°') : ''], ['Wind', n(w.wind, ' mph'), num(w.gust) ? 'gusts to ' + Math.round(w.gust) : ''], ['Rain or snow', n(w.rain, '%'), 'chance'], ['Sky', w.sky || '—', '']]) { const d = el('div', undefined, 'pg-tile'); d.append(el('small', k), el('b', t)); if (sub) d.append(el('span', sub)); g.append(d); }
    sky.replaceChildren(g, el('p', 'Forecast for kickoff in ' + city + (state ? ', ' + state : '') + '.' + (num(o.cardWind) ? ' The card used ' + Math.round(o.cardWind) + ' mph wind.' : ''), 'gx-note'), link('Forecast: Open-Meteo', 'https://open-meteo.com/', 'gx-note'));
  }
  async function run() {
    const [path, extra] = PATH[o.sport], board = () => json(API + path + '/scoreboard?limit=300&dates=' + day(o.kickoff).replace(/-/g, '') + extra), [sb, lab] = await Promise.all([board(), json('./data/sel/game-lab/' + o.sport + '.json?v=' + Date.now())]), event = findEvent(o.sport, sb, o.away, o.home); id = id || event?.id;
    const facts = lab?.games?.find(g => String(g.game_id) === String(o.game_id))?.facts || []; if (football) drawWeather(event);
    const load = async first => { if (!first && document.hidden) return; const sum = id ? await json(API + path + '/summary?event=' + encodeURIComponent(id)) : null; if (!first && !sum) return; if (first) drawInjuries(sum, facts); const s = drawStats(sum, first || liveScore(o.sport, sum, o.away, o.home) ? event : findEvent(o.sport, await board(), o.away, o.home)); if (s?.state === 'post') clearInterval(timer); };
    await load(true); timer = setInterval(() => { if (started()) load(false); }, 60000);
  }
  run().catch(e => { console.error(e); for (const x of [hurt, live, sky]) if (x?.textContent === 'Loading…') x.replaceChildren(el('p', "This couldn't be loaded. Refresh to try again.", 'gx-note')); });
  return {injuries, weather, stats, started:started()};
}
