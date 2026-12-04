// Bounded NFL shadow pilot; preserve the original Thursday and NCAA schedules. UTC timestamps.
const ts=Date.parse;
export const WINDOWS=[
 {id:'2026-12-03',start:ts('2026-12-04T01:15:00Z'),end:ts('2026-12-04T06:30:00Z'),preStart:ts('2026-12-04T00:30:00Z'),preEnd:ts('2026-12-04T01:00:00Z')},
 {id:'2026-12-06',start:ts('2026-12-06T18:00:00Z'),end:ts('2026-12-07T05:30:00Z'),preStart:ts('2026-12-06T17:30:00Z'),preEnd:ts('2026-12-06T18:00:00Z')}
];
export const liveWindow=now=>WINDOWS.find(w=>now>=w.start&&now<w.end)??null;
export const pregameWindow=now=>WINDOWS.find(w=>now>=w.preStart&&now<w.preEnd)??null;
export const currentWindow=now=>[...WINDOWS].reverse().find(w=>now>=w.preStart)??null;
export const belongsToWindow=(kick,w)=>!!w&&Number.isSafeInteger(kick)&&kick>=w.start-15*60000&&kick<w.end;
