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

// Import only a separately retained ChatGPT snapshot. No network calls.
export function appendReview(feed, review) {
 if(feed?.schema!=='SEL_NFL_REPORT_V1'||!Array.isArray(feed.reports)||!review?.week||!review.lean_sha256||!Array.isArray(review.observations)||!Array.isArray(review.coverage)||!Number.isFinite(Date.parse(review.review_time)))throw Error('Invalid review');
 const matches=feed.reports.filter(r=>r.sniper?.week===review.week);
 if(matches.length!==1||matches[0].sniper.lean_sha256!==review.lean_sha256)throw Error('Review freeze mismatch');
 const report=matches[0], freeze=Date.parse(report.sniper.freeze_time), end=Date.parse(review.review_time), games=new Map(report.sniper.games.map(g=>[g.game_id,g]));
 if(!Number.isFinite(freeze)||end<=freeze)throw Error('Invalid review time');
 const coverage=new Map();
 for(const c of review.coverage){if(!games.has(c.game_id)||coverage.has(c.game_id)||!['OBSERVED','UNAVAILABLE','NONCOMPARABLE','STARTED'].includes(c.status)||typeof c.reason!=='string'||!c.reason.trim())throw Error('Invalid coverage');coverage.set(c.game_id,c.status)}
 if(coverage.size!==games.size)throw Error('Incomplete slate coverage');
 const next=[...(report.sniper_reviews??[])], observed=new Set();
 for(const o of review.observations){
  const g=games.get(o.game_id), t=Date.parse(o.observed_at), kickoff=Date.parse(g?.kickoff_utc||g?.kickoff||g?.start_time||g?.kickoff_et);
  if(!g||observed.has(o.game_id)||coverage.get(o.game_id)!=='OBSERVED'||!g.side||!Number.isFinite(g.line)||o.team!==g.side||o.opponent!==(g.side===g.home_team?g.away_team:g.home_team)||o.book!==g.book||o.book!=='FanDuel'||!Number.isFinite(o.line)||o.opponent_line!==-o.line||!Number.isSafeInteger(o.price)||Math.abs(o.price)<100||typeof o.evidence_ref!=='string'||!o.evidence_ref.trim()||!Number.isFinite(t)||t<=freeze||t>end||!Number.isFinite(kickoff)||t>=kickoff)throw Error('Invalid or noncomparable review observation');
  observed.add(o.game_id);
  if(o.context!=null&&(!Array.isArray(o.context)||o.context.some(x=>typeof x?.text!=='string'||!x.text.trim()||typeof x.evidence_ref!=='string'||!x.evidence_ref.trim())))throw Error('Invalid market context');
  const clean={game_id:o.game_id,team:o.team,opponent:o.opponent,book:o.book,line:o.line,opponent_line:o.opponent_line,price:o.price,evidence_ref:o.evidence_ref,observed_at:o.observed_at,context:o.context??[],movement:g.line-o.line,move_since_open:g.opener_book===g.book&&g.opener_evidence_ref&&Number.isFinite(g.opener_line)?g.opener_line-o.line:null};
  const existing=next.find(x=>x.game_id===clean.game_id&&x.book===clean.book&&x.observed_at===clean.observed_at);
  if(existing){if(JSON.stringify(existing)!==JSON.stringify(clean))throw Error('Conflicting review observation');continue;}
  next.push(clean);
 }
 if([...coverage].some(([id,status])=>(status==='OBSERVED')!==observed.has(id)))throw Error('Coverage mismatch');
 const snapshots=[...(report.sniper_market_snapshots??[])], snapshot={review_time:review.review_time,coverage:review.coverage};
 const prior=snapshots.find(s=>s.review_time===snapshot.review_time);
 if(prior&&JSON.stringify(prior)!==JSON.stringify(snapshot))throw Error('Conflicting coverage snapshot');
 if(!prior)snapshots.push(snapshot);
 return {...feed,reports:feed.reports.map(r=>r===report?{...r,sniper_reviews:next,sniper_market_snapshots:snapshots}:r)};
}

// Append verified closing snapshots; never modify Monday freeze or Tuesday observations.
export function appendCLV(feed, snapshot) {
 if(feed?.schema!=='SEL_NFL_REPORT_V1'||!Array.isArray(feed.reports)||!snapshot?.week||!Array.isArray(snapshot.observations)||!Array.isArray(snapshot.coverage))throw Error('Invalid closing snapshot');
 const matches=feed.reports.filter(r=>r.sniper?.week===snapshot.week);
 if(matches.length!==1||matches[0].sniper.lean_sha256!==snapshot.lean_sha256)throw Error('Closing freeze mismatch');
 const report=matches[0], games=new Map(report.sniper.games.map(g=>[g.game_id,g])), end=Date.parse(snapshot.capture_time), freeze=Date.parse(report.sniper.freeze_time);
 if(!Number.isFinite(end)||end<=freeze)throw Error('Invalid capture time');
 const coverage=new Map();
 for(const c of snapshot.coverage){if(!games.has(c.game_id)||coverage.has(c.game_id)||!['OBSERVED','PENDING','UNAVAILABLE','NONCOMPARABLE'].includes(c.status)||typeof c.reason!=='string'||!c.reason.trim())throw Error('Invalid closing coverage');coverage.set(c.game_id,c.status)}
 if(coverage.size!==games.size)throw Error('Incomplete closing coverage');
 const next=[...(report.sniper_closes??[])], observed=new Set();
 for(const o of snapshot.observations){
  const g=games.get(o.game_id), t=Date.parse(o.observed_at), k=Date.parse(g?.kickoff_utc);
  if(!g||observed.has(o.game_id)||coverage.get(o.game_id)!=='OBSERVED'||!g.side||!Number.isFinite(g.line)||o.team!==g.side||o.opponent!==(g.side===g.home_team?g.away_team:g.home_team)||o.book!==g.book||o.book!=='FanDuel'||!Number.isFinite(o.line)||o.opponent_line!==-o.line||!Number.isSafeInteger(o.price)||Math.abs(o.price)<100||typeof o.evidence_ref!=='string'||!o.evidence_ref.trim()||o.closing_verified!==true||typeof o.closing_basis!=='string'||!o.closing_basis.trim()||!Number.isFinite(t)||!Number.isFinite(k)||t<=freeze||t>end||t>=k)throw Error('Invalid closing quote');
  observed.add(o.game_id);
  const clean={game_id:o.game_id,team:o.team,opponent:o.opponent,book:o.book,line:o.line,opponent_line:o.opponent_line,price:o.price,evidence_ref:o.evidence_ref,observed_at:o.observed_at,closing_verified:true,closing_basis:o.closing_basis,clv:g.line-o.line};
  const previous=next.find(x=>x.game_id===o.game_id);
  if(previous){if(JSON.stringify(previous)!==JSON.stringify(clean))throw Error('Conflicting verified close');}else next.push(clean);
 }
 if([...coverage].some(([id,status])=>(status==='OBSERVED')!==observed.has(id)))throw Error('Closing coverage mismatch');
 const history=[...(report.sniper_clv_snapshots??[])], item={capture_time:snapshot.capture_time,coverage:snapshot.coverage}, prior=history.find(x=>x.capture_time===item.capture_time);
 if(prior&&JSON.stringify(prior)!==JSON.stringify(item))throw Error('Conflicting closing snapshot');
 if(!prior)history.push(item);
 return {...feed,reports:feed.reports.map(r=>r===report?{...r,sniper_closes:next,sniper_clv_snapshots:history}:r)};
}
