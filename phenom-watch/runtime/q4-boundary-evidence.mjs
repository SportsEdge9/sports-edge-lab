// CFBD live-play boundary observation based on documented /live/plays and /scoreboard schemas.
// A last-play timestamp is NOT a current-state timestamp. Absence of Q4 plays does NOT establish that the first snap has not occurred.
function inspectBoundary(scoreboard,body,receivedMs){
 const fail=reason=>({status:'boundary_unverified',reason,sourceEventFreshnessVerified:false,firstQ4SnapVerified:false,canInfer:false});
 if(!Number.isSafeInteger(receivedMs)||!scoreboard||scoreboard.status!=='in_progress'||scoreboard.period!==3||scoreboard.clock!=='0:00')return fail('scoreboard_not_at_boundary');
 if(!body||body.id!==scoreboard.id||body.status!=='in_progress'||!Array.isArray(body.teams)||!Array.isArray(body.drives))return fail('payload_unrecognized');
 const h=scoreboard.homeTeam,a=scoreboard.awayTeam;
 if(!Number.isSafeInteger(h?.id)||!Number.isSafeInteger(a?.id)||h.id===a.id||body.teams.length!==2)return fail('identity');
 const ht=body.teams.filter(t=>t.teamId===h.id&&t.homeAway==='home'),at=body.teams.filter(t=>t.teamId===a.id&&t.homeAway==='away');
 if(ht.length!==1||at.length!==1||ht[0].points!==h.points||at[0].points!==a.points)return fail('score_or_team_conflict');
 if(body.drives.length>200||body.drives.some(d=>!Array.isArray(d?.plays)||d.plays.length>250))return fail('drive_shape');
 const plays=body.drives.flatMap(d=>d.plays);
 if(!plays.length||plays.length>1000||plays.some(p=>!Number.isInteger(p?.period)||p.period<1))return fail('play_shape');
 const q4=plays.filter(p=>p.period>=4);
 if(q4.length)return {status:'q4_play_already_reported',reason:'fourth_quarter_play_present',sourceEventFreshnessVerified:false,firstQ4SnapVerified:false,canInfer:false};
 if(body.period!==3||body.clock!=='0:00'||typeof body.possession!=='string'||body.possession!==scoreboard.possession)return fail('period_clock_possession_conflict');
 if(!Number.isInteger(body.down)||body.down<1||body.down>4||!Number.isInteger(body.distance)||body.distance<1||body.distance>100||!Number.isInteger(body.yardsToGoal)||body.yardsToGoal<1||body.yardsToGoal>100)return fail('situation_missing');
 const p3=plays.filter(p=>p.period===3);
 const timed=p3.filter(p=>typeof p.wallClock==='string'&&Number.isFinite(Date.parse(p.wallClock))&&Date.parse(p.wallClock)<=receivedMs);
 const latest=timed.length?Math.max(...timed.map(p=>Date.parse(p.wallClock))):null;
 return {status:'corroborated_boundary_observation',reason:'no_explicit_first_snap_or_state_timestamp',playCount:plays.length,q3PlayCount:p3.length,q4PlayCount:0,latestQ3PlayAgeMs:latest===null?null:receivedMs-latest,situationPresent:true,sourceEventFreshnessVerified:false,firstQ4SnapVerified:false,canInfer:false};
}
export {inspectBoundary};
