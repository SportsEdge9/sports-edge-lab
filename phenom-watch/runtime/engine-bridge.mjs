import { captureQuarter } from './q4-capture.mjs';
import { parsePregameSpreads, matchFrozenFavorite } from './pregame-favorite.mjs';
import { rankSituations } from './situational-ranking.mjs';
import { normalizeScoreboardGame, crossedQ3Checkpoints } from './cfbd-scoreboard.mjs';
// Account-private service binding replay; no external provider requests, odds, approvals or enrollment.
async function engineReplay(storage,service,now){
 const key='engine-bridge-052',revision='055';
 if(!service||typeof service.selfTest!=='function'||typeof service.evaluate!=='function')return {status:'binding_pending',productionEnabled:false,providerRequests:0};
 const old=await storage.get(key);if(old?.status==='bridge_pass'&&old.revision===revision)return old;
 const reserved=await storage.transaction(async tx=>{const s=await tx.get(key);const same=s?.revision===revision;if(same&&(s.status==='bridge_pass'||s.status==='reserved'||(s.attempts??0)>=3))return null;const p={status:'reserved',revision,attempts:(same?s.attempts??0:0)+1,attemptedAt:new Date(now).toISOString(),productionEnabled:false,providerRequests:0};await tx.put(key,p);return p});
 if(!reserved)return await storage.get(key);
 const result={...reserved,status:'bridge_failed'};
 try{
  const self=await service.selfTest();
  if(self?.status!=='parity_pass'||self.comparisons!==1785||self.maxAbsoluteError>=1e-8||self.providerRequests!==0||self.productionEnabled!==false)throw Error('parity');
  const ts=Date.now(),g={gameId:'synthetic-bridge-052',favorite:'Synthetic A',opponent:'Synthetic B',fbsVsFbs:true,verifiedPregame:true,openingBoundaryVerified:true,openingPossessionConfirmed:true,firstSnapStatus:'NOT_STARTED',period:3,clockSeconds:0,contradiction:false,pregameQuoteMs:ts-10800000,kickoffMs:ts-7200000,boundaryMs:ts-100,sourceEventMs:ts,favoriteScore:10,opponentScore:17,pregameSpread:-7,pregameEvidence:'SYNTHETIC',boundaryEvidence:'SYNTHETIC',possessionEvidence:'SYNTHETIC',featureEvidence:'SYNTHETIC',phaseEvidence:'SYNTHETIC',yardsToGoal:35,down:2,distance:5,home:1,neutral:0,features:{fav_yards:5.2,fav_success:.44,fav_thirdconv:.42,fav_sack:.06,opp_sack:.09,fav_is_pos_team_turnover:.03,opp_is_pos_team_turnover:.04,fav_q3_yp:5.8,fav_q3_success:.48}};
  // Explicit synthetic source evidence only; receipt time alone can never confirm a real boundary.
  const raw={id:5253,status:'in_progress',period:3,clock:'0:00',homeTeam:{id:1,name:'Synthetic A',points:10},awayTeam:{id:2,name:'Synthetic B',points:17},possession:'Synthetic A',situation:'2nd & 5 at Synthetic B 35'};
  const board=normalizeScoreboardGame(raw,{},ts);
  if(!board||board.situation?.yardsToGoal!==35||board.possessionTeamId!==1||board.sourceEventTime!==null)throw Error('scoreboard mapping');
  const earlier=normalizeScoreboardGame({...raw,clock:'8:01'}, {},ts-1);
  const crossed=crossedQ3Checkpoints(earlier,board);
  if(crossed.length!==5||crossed.filter(x=>x.exact).length!==1||crossed.some(x=>x.openingWindowVerified))throw Error('checkpoint gate');
  const market={marketId:123,marketLength:2,marketName:'Handicap (incl. overtime)',playerProp:false,sportId:14,handicap:-7,outcomes:[{outcomeId:2,outcomeName:'2'},{outcomeId:1,outcomeName:'1'}]};
  const price={active:true,mainLine:true,price:1.91,changedAt:new Date(g.pregameQuoteMs).toISOString()};
  const fixture={fixtureId:'synthetic',sportId:14,tournamentId:27625,statusId:0,participant1Id:1,participant2Id:2,startTime:new Date(g.kickoffMs).toISOString(),trueStartTime:null,bookmakerOdds:{fanduel:{bookmakerIsActive:true,suspended:false,markets:{123:{marketActive:true,outcomes:{1:{players:{0:price}},2:{players:{0:price}}}}}}}};
  const pregame=parsePregameSpreads([fixture],[market],{1:board.home.name,2:board.away.name},g.pregameQuoteMs+100);
  const favorite=matchFrozenFavorite(pregame.records[0],[{gameId:board.gameId,fbsVsFbs:true,kickoffMs:g.kickoffMs,home:board.home,away:board.away}],ts);
  if(favorite?.teamId!==board.home.id||favorite.spread!==-7)throw Error('pregame join');
  const ranked={...board,frozenFavorite:favorite,sourceEventMs:ts,contradiction:false,openingBoundaryVerified:true,firstSnapStatus:'NOT_STARTED',openingPossessionConfirmed:true,possessionConfidence:'strict'};
  const rank=rankSituations([ranked],ts)[0];
  if(rank.status!=='QUALIFIED_PENDING_SNAP_RECONCILIATION'||rank.enrollmentAllowed||rank.automaticOddsAllowed)throw Error('rank gate');
  if(rankSituations([{...ranked,sourceEventMs:null}],ts)[0].status!=='UNRESOLVED')throw Error('freshness gate');
  if(rankSituations([{...ranked,firstSnapStatus:'STARTED'}],ts)[0].status!=='MISSED')throw Error('late rank gate');
  // Map from the scanner's normalized game record, not a separately typed score or field position.
  const captured={...g,gameId:'synthetic-bridge-'+board.gameId,favorite:board.home.name,opponent:board.away.name,favoriteScore:board.home.points,opponentScore:board.away.points,pregameSpread:ranked.frozenFavorite.spread,yardsToGoal:board.situation.yardsToGoal,down:board.situation.down,distance:board.situation.distance};
  const p=await service.evaluate(captured);
  if(p?.status!=='shadow_inference'||p.ML?.status!=='computed'||p.ATS?.status!=='computed'||p.productionEnabled!==false||p.approvalEnabled!==false)throw Error('inference');
  if(!['frequency','direct_off_pressure','hurdle_off_pressure'].every(k=>p.ML.predictions?.[k])||Object.keys(p.ML.predictions).length!==3||Object.keys(p.ATS.predictions??{}).length!==4||p.ATS.marketVerified!==false)throw Error('engine shape');
  const valid=(o,keys)=>keys.every(k=>typeof o[k]==='number'&&Number.isFinite(o[k])&&o[k]>=0&&o[k]<=1)&&Math.abs(keys.reduce((a,k)=>a+o[k],0)-1)<1e-8;
  if(!Object.values(p.ML.predictions).every(o=>valid(o,['win','loss','tie']))||!Object.values(p.ATS.predictions).every(o=>valid(o,['win','loss','push'])))throw Error('probability integrity');
  const noVenue=await service.evaluate({...captured,home:null});
  if(noVenue?.ML?.status!=='computed'||noVenue?.ATS?.status!=='venue_unverified')throw Error('engine independence');
  const bad=await service.evaluate({...captured,firstSnapStatus:'STARTED'});
  if(bad?.status!=='input_rejected')throw Error('boundary gate');
  // Exercise the exact capture adapter against a synthetic provider and private in-memory ledger.
  let reserved=false,marketCalls=0,finished=null;const store=new Map();
  const fakeLedger={reserve:()=>reserved?'ALREADY_RESERVED':(reserved=true,'RESERVED'),finish:(_id,status)=>{finished=status}};
  const fakeStorage={put:async(k,v)=>store.set(k,v)};
  const t=Date.now(),fixtureQ4={gameId:captured.gameId,eventId:'synthetic-event',home:captured.favorite,away:captured.opponent,favorite:captured.favorite,boundaryMs:t-1000};
  const quarterMarket=key=>({key,last_update:new Date(t).toISOString(),outcomes:[{name:fixtureQ4.home,price:-110,...(key==='spreads_q4'?{point:-2.5}:{})},{name:fixtureQ4.away,price:-110,...(key==='spreads_q4'?{point:2.5}:{})}]});
  const request=async()=>{marketCalls++;return {status:200,json:async()=>({id:fixtureQ4.eventId,sport_key:'americanfootball_ncaaf',home_team:fixtureQ4.home,away_team:fixtureQ4.away,bookmakers:[{key:'fanduel',markets:[quarterMarket('h2h_q4'),quarterMarket('spreads_q4')]}]})}};
  const gate={enabled:true,providerEntitlementVerified:true,displayRightsVerified:true,eventMappingVerified:true,observedMs:t,qualified:true,openingBoundary:true,firstSnap:false};
  const args={ledger:fakeLedger,storage:fakeStorage,fixture:fixtureQ4,request,clock:()=>t,gate};
  if((await captureQuarter({...args,gate:{...gate,enabled:false}})).status!=='DISABLED'||marketCalls!==0)throw Error('odds disabled gate');
  const pair=await Promise.all([captureQuarter(args),captureQuarter(args)]);
  const quote=store.get('q4-private-observation:'+captured.gameId);
  if(marketCalls!==1||finished!=='CAPTURED'||!pair.some(x=>x.status==='ALREADY_RESERVED')||quote?.ML?.favoritePrice!==-110||quote?.ATS?.favoriteLine!==-2.5||quote.firstSnapReconciled!==false)throw Error('odds replay');
  Object.assign(result,{status:'bridge_pass',comparisons:self.comparisons,maximumError:self.maxAbsoluteError,ML:'computed',ATS:'computed',mlPaths:3,atsPaths:4,scannerMappingVerified:true,pregameMappingVerifiedInSyntheticReplay:true,checkpointCount:5,missingFreshnessRejected:true,independentVenueGate:true,lateInputRejected:true,q4CaptureReplay:true,syntheticMarketAttempts:1,actualMarketRequests:0,synthetic:true});
 }catch(e){result.errorCategory=['parity','inference','engine shape','boundary gate','scoreboard mapping','checkpoint gate','rank gate','freshness gate','late rank gate','probability integrity','engine independence','pregame join','odds disabled gate','odds replay'].includes(e?.message)?e.message:'service_error';}
 await storage.put(key,result);return result;
}
export {engineReplay};
