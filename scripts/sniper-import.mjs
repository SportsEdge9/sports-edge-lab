// Merge a frozen SNIPER report without changing existing NFL forecasts.
export function mergeSniper(feed, incoming) {
 const schema='SEL_NFL_REPORT_V1';
 if(feed?.schema!==schema||!Array.isArray(feed.reports)||incoming?.schema!==schema||incoming.reports?.length!==1)throw Error('Invalid report envelope');
 const s=incoming.reports[0].sniper;
 if(s?.status!=='FROZEN'||s.research_only!==true||!s.week||!s.source_ref||!s.freeze_time||!/^[a-f0-9]{64}$/.test(s.lean_sha256)||!Array.isArray(s.games)||!s.games.length)throw Error('Invalid freeze');
 if(s.games.some(g=>g.signal==='TARGET_LOCKED'))throw Error('Research cannot authorize wagers');
 const matches=feed.reports.filter(r=>r.sniper?.week===s.week);
 if(matches.length>1)throw Error('Duplicate existing week');
 if(matches.length===1){
  if(JSON.stringify(matches[0].sniper)!==JSON.stringify(s))throw Error('Frozen week conflict; review requires separate append-only operation');
  return feed;
 }
 return {...feed,reports:[...feed.reports,{sniper:s}]};
}
