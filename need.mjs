/* The win chance a bet needs at its price. One rule for the whole site (cheat-sheet.html explains it).
   need = break-even % at the price + CUSHION, for games and props alike. There is no minimum win chance (owner, Dec 17, 2026);
   only THE RUN DOWN keeps 55% for props, and sel-daily applies that before the results get here.
   The cushion is a rule of thumb for the card being a little off, not a tested cutoff. Display only: it never changes an engine
   number, a tier, a pick or a grade. Change the number here and every page follows. */
export const CUSHION = 0.03;
const num = v => typeof v === 'number' && Number.isFinite(v);
const pct = v => (v * 100).toFixed(1) + '%';

export const breakEven = odds => !num(odds) || Math.abs(odds) < 100 ? null : odds > 0 ? 100 / (odds + 100) : -odds / (100 - odds);

/* prob = the card's final win chance for this exact side, or nothing when the feed has only the engine's own number */
export function need(odds, {prob} = {}) {
  const even = breakEven(odds); if (even === null) return null;
  const min = even + CUSHION, r = v => Math.round(v * 1000);      // compare what the page shows
  const state = !num(prob) ? null : r(prob) >= r(min) ? 'clears' : r(prob) > r(even) ? 'thin' : 'short';
  return {even, need:min, state, label:'IMPLIED ' + pct(even), needText:pct(min), evenText:pct(even)};
}
/* Beside a bet the site shows IMPLIED (break-even), green when blended is higher and red when it isn't. Need and CLEARS / THIN / SHORT are for the cheat sheet only. */
export const KIND = {clears:'support', thin:'support', short:'against'};       // badge colours in hit-list.css
export const SHOWN = {clears:'#74f2b8', thin:'#74f2b8', short:'#ff9d9d'};
export const COLOR = {clears:'#74f2b8', thin:'#ffd76a', short:'#ff9d9d'};
