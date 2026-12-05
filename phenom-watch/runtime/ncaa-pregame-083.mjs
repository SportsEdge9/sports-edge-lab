// Bounded pre-kickoff scoreboard checks. No market calls, no live evaluation.
import {freezeScoreboardFavorites} from './scoreboard-pregame.mjs';
import {updateMapping} from './ncaa-q4-mapping-068.mjs';
const KEY='ncaa-pregame-083', BOARD='cfbd-observation-041';
const slots=['2026-12-04T13:00Z','2026-12-04T15:00Z','2026-12-04T21:00Z','2026-12-05T13:00Z','2026-12-05T15:00Z','2026-12-05T16:00Z'].map(Date.parse);
// Allow delayed scheduler delivery and catch-up before the next scheduled capture.
// One persisted reservation per original slot; no new slots or request allowance.
// Final capture closes before Saturday's 11:30 AM ET live observation window.
const slotGraceMinutes=[15,15,15,120,60,25];
export const pregameSlot=now=>slots.find((t,i)=>now>=t&&now<t+slotGraceMinutes[i]*60000)??null;
const dayRange=now=>{const d=new Date(now-5*3600000).toISOString().slice(0,10);const start=Date.parse(d+'T05:00Z');return [start,start+86400000]};
export async function pregameStatus(storage){const s=await storage.get(KEY);return {revision:'ncaa-pregame-085',status:s?.latest?.status??'not_started',scheduledET:['Fri 8 AM','Fri 10 AM','Fri 4 PM','Sat 8 AM','Sat 10 AM','Sat 11 AM'],attempts:Object.keys(s?.slots??{}).length,maxAttempts:6,latest:s?.latest??null,liveCertified:false,productionEnabled:false};}
export async function runPregame(storage,request,now,clock=Date.now){
 const slot=pregameSlot(now);if(slot===null||typeof request!=='function')return pregameStatus(storage);
 const claimed=await storage.transaction(async tx=>{
  const s=await tx.get(KEY)??{slots:{}};if(s.slots[slot])return false;
  const b=await tx.get(BOARD);if(b?.inFlight||(b?.attempts??0)>=480)return false;
  const [day]=dayRange(now);
  // A prior-day halt may be probed using allocated pregame slots only.
  // A pre-response transport failure may use the next existing slot, never an extra call.
  // HTTP errors (including 429), response-processing failures and same-day live halts remain stopped.
  const recovering=b?.status==='halted';
  const prior=s.latest;
  const transportRetry=prior?.status==='request_failed'&&prior.httpStatus==null&&prior.slotMs>=day&&prior.slotMs<slot;
  if(recovering&&(!Number.isSafeInteger(b.lastAttempt)||b.lastAttempt>=day||(b.recoveryDay===day&&!transportRetry)))return false;
  // Each pregame request counts against the original 480-call observation budget.
  const base=b??{status:'not_started',attempts:0,successes:0,liveObservations:0,completeSituations:0,thirdQuarterObservations:0,exactQ3EndObservations:0,observedQ3ToQ4Transitions:0,checkpointsCrossed:0,exactCheckpoints:0,maximumObservedClockJumpSeconds:0,nearQ3:false,lastAttempt:null,lastSuccess:null,previous:{},inFlight:false};
  s.slots[slot]={status:'reserved'};await tx.put(KEY,s);await tx.put(BOARD,{...base,attempts:base.attempts+1,...(recovering?{recoveryDay:day}: {})});return true;
 });if(!claimed)return pregameStatus(storage);
 let record={status:'request_failed',slotMs:slot,observedMs:null};
 try{
  const r=await request();record.httpStatus=r.status;
  if(r.status===200){const rows=await r.json(),received=clock();record.observedMs=received;
   if(Array.isArray(rows)&&rows.length<=1000&&Number.isSafeInteger(received)&&received>=now&&received-now<=30000){
    const [start,end]=dayRange(received);
    const metadata=await storage.get('ncaa-q4-preflight-065:2026-12-03')??await storage.get('ncaa-q4-preflight-065:2026-12-02');
    const expected=metadata?.status==='metadata_verified'&&Array.isArray(metadata.events)?metadata.events.filter(e=>e.kickoffMs>=start&&e.kickoffMs<end&&e.kickoffMs>received):[];
    const map=await updateMapping(storage,rows,received);
    const favorites=await storage.transaction(async tx=>{const b=await tx.get(BOARD);const f=freezeScoreboardFavorites(b?.frozenFavorites,rows,received);const recovered=b?.status==='halted'&&b.recoveryDay===start&&rows.length>0&&rows.some(g=>Number.isSafeInteger(g?.id)&&g.homeTeam?.classification==='fbs'&&g.awayTeam?.classification==='fbs');await tx.put(BOARD,{...b,frozenFavorites:f,...(recovered?{status:'not_started',nearQ3:false,previous:{},radar:[],recoveredMs:received}: {})});return f;});
    const byEvent=new Map(Object.values(map.mappings??{}).map(m=>[m.eventId,m]));
    const games=expected.map(e=>{const m=byEvent.get(e.eventId),f=m?favorites[m.gameId]:null;const fresh=!!f&&f.captureMs===received&&f.kickoffMs===m.kickoffMs&&[m.homeTeamId,m.awayTeamId].includes(f.teamId);return {home:e.home,away:e.away,kickoffMs:e.kickoffMs,mapped:!!m,pregameCaptured:fresh,favorite:fresh?f.favorite:null,spread:fresh?f.spread:null};});
    const mappedCount=games.filter(g=>g.mapped).length,pregameCount=games.filter(g=>g.pregameCaptured).length;
    record={...record,status:games.length&&pregameCount===games.length?'pregame_inputs_observed':games.length?'pregame_inputs_incomplete':'expected_events_unavailable',boardCount:rows.length,expectedCount:games.length,mappedCount,pregameCount,games,source:'CFBD_SCOREBOARD_PREGAME',verifiedBookmaker:false,liveCertified:false};
   }else record.status='invalid_or_stale_payload';
  }else record.status='provider_error';
 }catch(e){record.failurePhase=record.httpStatus==null?'before_http_response':'response_processing';record.errorCategory=['TypeError','TimeoutError','AbortError','SyntaxError'].includes(e?.name)?e.name:'OtherError';}
 await storage.transaction(async tx=>{const s=await tx.get(KEY);s.slots[slot]=record;if(!s.latest||s.latest.slotMs<=slot)s.latest=record;await tx.put(KEY,s)});
 return pregameStatus(storage);
}
