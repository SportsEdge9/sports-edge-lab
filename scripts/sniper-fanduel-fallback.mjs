// Only independently authenticated, contemporaneous direct-book records.
export function fallbackTickets(input,capture,hash,records){
 if(capture.lean_sha256!==hash||capture.week_start!==input.week_start||capture.status!=='PICK_CAPTURE'||capture.errors?.length)throw Error('Capture mismatch');
 const out=[];
 for(const g of input.games){
 const l=g.leans?.SNIPER;if(l?.status!=='LEAN'||!['HOME','AWAY'].includes(l.side))continue;
 const matches=records.filter(r=>r.fixture_id===g.fixture_id);
 if(matches.length!==1)continue;
 const r=matches[0],t=Date.parse(r.observed_at),f=Date.parse(l.source_frozen_at_utc),k=Date.parse(g.kickoff_utc);
 // Exact frozen capture time required; never backfill a later quote.
 if(r.book!=='FanDuel'||r.lean_sha256!==hash||r.home!==g.home||r.away!==g.away||!Number.isFinite(t)||t!==f||!(t<k)||!r.evidence_ref||r.main_line!==true||r.pregame!==true||r.independently_verified!==true)continue;
 const h=r.home_quote,a=r.away_quote;
 if(!h||!a||h.team!==g.home||a.team!==g.away||![h,a].every(q=>Number.isFinite(q.line)&&Number.isSafeInteger(q.price)&&Math.abs(q.price)>=100)||h.line!==-a.line)continue;
 const q=l.side==='HOME'?h:a;
 out.push({fixture_id:g.fixture_id,side:l.side,verified:true,lean_sha256:hash,book:'FanDuel',line:q.line,price:q.price,evidence_ref:r.evidence_ref,observed_at:r.observed_at});
 }
 return out;
}
