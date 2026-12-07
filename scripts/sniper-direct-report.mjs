import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
// Direct ChatGPT evaluation adapter; no network or archive dependencies.
export function directReport(input){
 if(!/^\d{4}-\d{2}-\d{2}$/.test(input.week)||!Number.isFinite(Date.parse(input.freeze_time))||!input.source_ref||!Array.isArray(input.games)||!input.games.length)throw Error('Invalid evaluation');
 const ids=new Set();
 const games=input.games.map(g=>{
 if(!g.game_id||ids.has(g.game_id)||!g.home_team||!g.away_team||g.home_team===g.away_team)throw Error('Invalid fixture');ids.add(g.game_id);
 if(!['LEAN','UNAVAILABLE'].includes(g.classification))throw Error('Invalid classification');
 const kickoff=typeof g.kickoff_utc==='string'&&/T.*(?:Z|[+-]\d{2}:\d{2})$/.test(g.kickoff_utc)&&Number.isFinite(Date.parse(g.kickoff_utc))?new Date(g.kickoff_utc).toISOString():null;
 const active=g.classification==='LEAN';
 if(active&&(!['HOME','AWAY'].includes(g.current_ats_direction)||!['INFO','OVERREACTION','KEY_NUMBER','WEATHER','MODEL'].includes(g.reason_code)||!g.reason||!g.evidence_ref||![1,2,3].includes(g.confidence)))throw Error('Invalid lean');
 const side=active?(g.current_ats_direction==='HOME'?g.home_team:g.away_team):null;
 const q=g.fanduel;
 const valid=active&&q&&kickoff&&Date.parse(input.freeze_time)<Date.parse(kickoff)&&q.team===side&&q.opponent===(side===g.home_team?g.away_team:g.home_team)&&Number.isFinite(q.line)&&q.opponent_line===-q.line&&Number.isSafeInteger(q.price)&&Math.abs(q.price)>=100&&q.evidence_ref&&Number.isFinite(Date.parse(q.observed_at))&&Date.parse(q.observed_at)<=Date.parse(input.freeze_time);
 if(q&&active&&!valid)throw Error('Invalid FanDuel team/quote assignment');
 const p=g.pinnacle;
 const bookOk=!!(valid&&p&&p.team===side&&Number.isFinite(p.line)&&p.evidence_ref&&Number.isFinite(Date.parse(p.observed_at))&&((p.capture_session&&p.capture_session===q.capture_session)||Math.abs(Date.parse(p.observed_at)-Date.parse(q.observed_at))<=60000)&&q.line>=p.line);
 const a=valid?Math.abs(q.line):null;
 const keyOk=valid&&[3,7].every(k=>Math.abs(a-k)>1||(q.line>0?a>k:a<k));
 const confidence=active?Math.min(g.confidence,g.confidence===3&&(!['INFO','OVERREACTION','WEATHER'].includes(g.reason_code)||!keyOk||!bookOk)?2:3):null;
 const opener=valid&&g.opener_book==='FanDuel'&&g.opener_evidence_ref&&Number.isFinite(g.opener_line)?g.opener_line:null;
 return {...g,kickoff_utc:kickoff,side,matchup:g.away_team+' @ '+g.home_team,signal:valid?'RESEARCH':'TRACKING',confidence,frozen_confidence:active?g.confidence:null,book_ok:bookOk,key_number_ok:!!keyOk,line:valid?q.line:null,price:valid?q.price:null,book:valid?'FanDuel':null,freeze_time:input.freeze_time,opener_line:opener,public_review_line:valid?q.line:null,public_review_at_utc:valid?q.observed_at:null,move_since_open:opener!==null?opener-q.line:null,settlement_verified:false,settlement:null,clv:null,closing_line:null};
 });
 const lean_sha256=createHash('sha256').update(JSON.stringify(input)).digest('hex');
 return {schema:'SEL_NFL_REPORT_V1',reports:[{sniper:{status:'FROZEN',research_only:true,week:input.week,source_ref:input.source_ref,freeze_time:input.freeze_time,lean_sha256,games}}]};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){const [src,dst]=process.argv.slice(2);writeFileSync(dst,JSON.stringify(directReport(JSON.parse(readFileSync(src,'utf8'))),null,2)+'\n',{flag:'wx'});}
