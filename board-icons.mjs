/* line icons for the homepage boards (Market Movers, Top 5) */
const svg = (d, extra = '') => '<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">' + d + extra + '</svg>';
export const ICONS = {
  all: svg('<circle cx="16" cy="16" r="11"/><circle cx="16" cy="16" r="5.5"/><circle cx="16" cy="16" r="1.5" fill="currentColor"/><path d="M16 1v7M16 24v7M1 16h7M24 16h7"/>'),
  nfl: svg('<path d="M5 27C2 14 14 2 27 5c3 13-9 25-22 22z"/><path d="M11 21 21 11M12.5 16.5l3 3M15 14l3 3M17.5 11.5l3 3"/>'),
  nhl: svg('<ellipse cx="16" cy="11" rx="13" ry="5.5"/><path d="M3 11v10c0 3 6 5.5 13 5.5S29 24 29 21V11"/>'),
  ncaaf: svg('<path d="M4 18C4 9 10 4 17 4c7 0 11 5 11 11l-9 2 1 5-6 3H8c-2.5-1.5-4-4-4-7z"/><path d="M19 17l10 3v7h-5l-4-5M21 23h8"/><circle cx="13" cy="18" r="1.5"/>'),
  ncaab: svg('<circle cx="16" cy="16" r="13"/><path d="M3 16h26M16 3v26M7 6.5c5 5 5 14 0 19M25 6.5c-5 5-5 14 0 19"/>'),
  card: svg('<rect x="6" y="3" width="20" height="26" rx="3"/><path d="M11 10h10M11 16h10M11 22h6"/>'),
  full: svg('<path d="M4 29h24"/><path d="M6 24v-4M11.5 24v-8M17 24V12M22.5 24V8M28 24V4" stroke-width="3.5" stroke-linecap="butt"/>'),
};
