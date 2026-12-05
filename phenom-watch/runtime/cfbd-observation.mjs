import { freezeScoreboardFavorites, provisionalFootballFit } from './scoreboard-pregame.mjs';
import { normalizeScoreboardGame } from './cfbd-scoreboard.mjs';
// Bounded championship-weekend live scoreboard observation; no odds calls or model changes.
// Stores aggregate diagnostics and private minimal checkpoint state, not raw provider payloads.
function inWindow(ms) {
  return (ms>=Date.parse("2026-12-04T22:30:00Z")&&ms<Date.parse("2026-12-05T05:30:00Z"))||(ms>=Date.parse("2026-12-05T16:30:00Z")&&ms<Date.parse("2026-12-06T05:30:00Z"));
}

function initial() {
  return {status:"not_started",attempts:0,successes:0,liveObservations:0,completeSituations:0,thirdQuarterObservations:0,exactQ3EndObservations:0,observedQ3ToQ4Transitions:0,checkpointsCrossed:0,exactCheckpoints:0,maximumObservedClockJumpSeconds:0,nearQ3:false,lastAttempt:null,lastSuccess:null,inFlight:false,previous:{}};
}

function publicStatus(state) {
  const {previous,inFlight,nearQ3,radar,frozenFavorites,...safe}=state||initial();
  return {...safe,maximumAttempts:480,automaticOddsEnabled:false,sourceEventFreshnessVerified:false,firstQ4SnapVerified:false};
}

function clock(c) {
  if(typeof c!=="string"||!/^\d{1,2}:[0-5]\d$/.test(c))return null;
  const [m,s]=c.split(":").map(Number);return m*60+s<=900?m*60+s:null;
}

function ingest(state,rows,now) {
  if(!Array.isArray(rows)||rows.length>1000)return false;
  const next={},radar=[];let near=false;
  state.frozenFavorites=freezeScoreboardFavorites(state.frozenFavorites,rows,now);
  for(const row of rows){
    if(!row||!Number.isSafeInteger(row.id)||row.status!=="in_progress")continue;
    const id=String(row.id),c=clock(row.clock),p=row.period;
    state.liveObservations++;
    if(c!==null&&typeof row.possession==="string"&&row.possession.trim()&&typeof row.situation==="string"&&row.situation.trim())state.completeSituations++;
    if(p===3){state.thirdQuarterObservations++;near=true;if(c===0)state.exactQ3EndObservations++;}
    const prev=state.previous[id];
    if(prev?.period===3&&p===4)state.observedQ3ToQ4Transitions++;
    if(prev?.period===3&&p===3&&prev.clock!==null&&c!==null&&prev.clock>c){
      state.maximumObservedClockJumpSeconds=Math.max(state.maximumObservedClockJumpSeconds,prev.clock-c);
      for(const threshold of [480,240,120,60,0])if(prev.clock>threshold&&c<=threshold){state.checkpointsCrossed++;if(c===threshold)state.exactCheckpoints++;}
    }
    if(p===3){
      const g=normalizeScoreboardGame(row,{},now);
      if(g&&row.homeTeam?.classification==='fbs'&&row.awayTeam?.classification==='fbs'&&g.clockSeconds!==null&&g.clockSeconds<=480){
        const name=t=>typeof t?.name==='string'?t.name.trim().slice(0,100):null;
        radar.push({gameId:g.gameId,home:name(g.home),away:name(g.away),homeScore:g.home.points,awayScore:g.away.points,clockSeconds:g.clockSeconds,possession:[g.home,g.away].find(t=>t.id===g.possessionTeamId)?.name?.slice(0,100)??null,situation:g.situation,observedMs:now,phase:'Q3',...provisionalFootballFit(g,state.frozenFavorites[g.gameId],now)});
      }
    }
    next[id]={period:Number.isInteger(p)?p:null,clock:c};
  }
  state.previous=next;state.radar=radar.filter((g,_,all)=>all.filter(v=>v.gameId===g.gameId).length===1).sort((a,b)=>(b.fit??-1)-(a.fit??-1)||a.clockSeconds-b.clockSeconds||a.gameId.localeCompare(b.gameId)).slice(0,30);state.nearQ3=near;state.lastSuccess=now;state.successes++;return true;
}

async function observe(storage,request,now) {
  const key="cfbd-observation-041";
  if(!Number.isSafeInteger(now)||!inWindow(now))return publicStatus(await storage.get(key));
  const auth=await storage.get("cfbd-probe-040");
  if(!auth||auth.httpStatus!==200||!["live_payload_received","authenticated_no_live_games"].includes(auth.status))return {...publicStatus(await storage.get(key)),status:"authentication_pending"};
  const reserved=await storage.transaction(async tx=>{
    const s=(await tx.get(key))||initial();
    if(s.inFlight||s.status==="halted"||s.attempts>=480)return null;
    const interval=s.status==="retry_pending"?60000:s.nearQ3?60000:300000;
    if(s.lastAttempt!==null&&now-s.lastAttempt<interval)return null;
    s.attempts++;s.inFlight=true;s.lastAttempt=now;s.status="observing";await tx.put(key,s);return s;
  });
  if(!reserved)return publicStatus(await storage.get(key));
  // Retry only transient transport/5xx failures on subsequent scheduled ticks; never bypass the cap or rate/auth/invalid-payload stop.
  let httpStatus=null;
  const transient=()=>{reserved.consecutiveFailures=(reserved.consecutiveFailures??0)+1;reserved.status=reserved.consecutiveFailures<=2?"retry_pending":"halted";};
  try{
    const response=await request();httpStatus=response.status;reserved.lastHttpStatus=httpStatus;
    if(response.status===200){if(ingest(reserved,await response.json(),now)){reserved.consecutiveFailures=0;reserved.failurePhase=null;reserved.errorCategory=null;}else{reserved.status="halted";reserved.failurePhase="invalid_payload";}}
    else if([500,502,503,504].includes(response.status)){reserved.failurePhase="provider_http";transient();}
    else {reserved.failurePhase="provider_http";reserved.status="halted";}
  }catch(e){reserved.lastHttpStatus=httpStatus;reserved.failurePhase=httpStatus===null?"before_http_response":"response_processing";reserved.errorCategory=["TypeError","TimeoutError","AbortError","SyntaxError"].includes(e?.name)?e.name:"OtherError";if(httpStatus===null&&["TypeError","TimeoutError","AbortError"].includes(e?.name))transient();else reserved.status="halted";}
  reserved.inFlight=false;if(reserved.attempts>=480&&reserved.status!=="halted")reserved.status="cap_reached";
  await storage.put(key,reserved);return publicStatus(reserved);
}

export {inWindow,publicStatus,observe};
