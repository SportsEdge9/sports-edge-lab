// Read-only adapter. No provider calls or publication.
export function exportSniper(input, capture, verifiedHash, tickets = []) {
 if(input.schema!=='SEL_NFL_EARLY_WEEK_LEANS_V1'||input.primary_source!=='SNIPER'||!Array.isArray(input.games)||!input.games.length||capture.status!=='PICK_CAPTURE'||capture.week_start!==input.week_start||capture.lean_sha256!==verifiedHash||!/^[a-f0-9]{64}$/.test(verifiedHash)||capture.calibration_sha256!=='b7c2e770f61c9c88d7a0a26b6e21241602b4762ace52229c62d3f365017943d7'||!capture.lean_input_commit||!Array.isArray(capture.errors)||capture.errors.length)throw Error('Unverified capture');
 const ids=new Set();
 const games=input.games.map(g=>{
 if(!g.fixture_id||ids.has(g.fixture_id))throw Error('Invalid fixture');ids.add(g.fixture_id);
 const l=g.leans?.SNIPER;if(!l||!['LEAN','UNAVAILABLE'].includes(l.status))throw Error('Invalid SNIPER row');
 const active=l.status==='LEAN';
 if(active&&(!['HOME','AWAY'].includes(l.side)||!l.source_frozen_at_utc||!l.evidence_ref))throw Error('Missing frozen evidence');
 const matches=tickets.filter(t=>t.fixture_id===g.fixture_id&&t.side===l.side&&t.verified===true&&t.lean_sha256===verifiedHash&&t.book==='FanDuel'&&Number.isFinite(t.line)&&Number.isSafeInteger(t.price)&&Math.abs(t.price)>=100);
 const t=matches.length===1?matches[0]:null;
 const o=Number.isFinite(l.opener_line)?l.opener_line:null, p=Number.isFinite(l.public_review_line)?l.public_review_line:null;
 return {game_id:g.fixture_id,matchup:g.away+' @ '+g.home,side:active?(l.side==='HOME'?g.home:g.away):null,current_ats_direction:active?l.side:null,signal:active&&t?'RESEARCH':'TRACKING',classification:l.status,line:active&&t?t.line:null,price:active&&t?t.price:null,book:active&&t?t.book:null,reason:l.reason_note??l.reason??null,confidence:l.confidence??null,freeze_time:l.source_frozen_at_utc??null,opener_line:o,public_review_line:p,opener_evidence_ref:l.opener_evidence_ref??null,public_review_at_utc:l.public_review_at_utc??null,move_since_open:o!==null&&p!==null&&l.opener_evidence_ref&&l.public_review_at_utc?o-p:null,settlement_verified:false};
 });
 const times=games.map(g=>g.freeze_time).filter(Boolean).sort();if(!times.length)throw Error('No frozen SNIPER timestamps');
 return {schema:'SEL_NFL_REPORT_V1',reports:[{sniper:{status:'FROZEN',research_only:true,week:input.week_start,source_ref:capture.lean_input_commit,freeze_time:times.at(-1),lean_sha256:verifiedHash,games}}]};
}
