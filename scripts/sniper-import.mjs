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

 // Review observations are separate from the frozen games and never authorize wagers.
export function appendReview(feed, review) {
 if(feed?.schema!=='SEL_NFL_REPORT_V1'||!Array.isArray(feed.reports)||!review?.week||!review.lean_sha256||!Array.isArray(review.observations)||!review.observations.length)throw Error('Invalid review');
 const matches=feed.reports.filter(r=>r.sniper?.week===review.week);
 if(matches.length!==1||matches[0].sniper.lean_sha256!==review.lean_sha256)throw Error('Review freeze mismatch');
 const report=matches[0], ids=new Set(report.sniper.games.map(g=>g.game_id));
 const prior=report.sniper_reviews??[];
 const next=[...prior];
 for(const o of review.observations){
  if(!ids.has(o.game_id)||!o.evidence_ref||!o.book||!Number.isFinite(o.line)||!Number.isFinite(Date.parse(o.observed_at))||Date.parse(o.observed_at)<=Date.parse(report.sniper.freeze_time))throw Error('Invalid review observation');
  const clean={game_id:o.game_id,book:o.book,line:o.line,evidence_ref:o.evidence_ref,observed_at:o.observed_at};
  const existing=next.find(x=>x.game_id===clean.game_id&&x.book===clean.book&&x.observed_at===clean.observed_at);
  if(existing){if(JSON.stringify(existing)!==JSON.stringify(clean))throw Error('Conflicting review observation');continue;}
  next.push(clean);
 }
 return {...feed,reports:feed.reports.map(r=>r===report?{...r,sniper_reviews:next}:r)};
}
