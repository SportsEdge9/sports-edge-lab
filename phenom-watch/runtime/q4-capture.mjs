// Staged opening-Q4 market adapter. Internal only; no real request wired or authorized.
// Provider contract: The Odds API v4 event odds, h2h_q4 and spreads_q4, US FanDuel, American prices.
function extractQuarterQuote(body,fixture,receivedMs){
 const unavailable={ML:null,ATS:null};
 if(!body||!fixture||body.id!==fixture.eventId||body.sport_key!=='americanfootball_ncaaf'||body.home_team!==fixture.home||body.away_team!==fixture.away||![fixture.home,fixture.away].includes(fixture.favorite)||!Number.isSafeInteger(receivedMs)||!Number.isSafeInteger(fixture.boundaryMs)||fixture.boundaryMs>receivedMs||!Array.isArray(body.bookmakers))return unavailable;
 const books=body.bookmakers.filter(b=>b?.key==='fanduel');if(books.length!==1)return unavailable;
 const markets=books[0].markets;if(!Array.isArray(markets))return unavailable;
 const parse=(key,spread)=>{
  const found=markets.filter(m=>m?.key===key);if(found.length!==1)return null;
  const m=found[0],updatedMs=Date.parse(m.last_update);
  // Pre-boundary quotes or stale updates are not opening-Q4 evidence.
  if(!Number.isSafeInteger(updatedMs)||updatedMs<fixture.boundaryMs||updatedMs>receivedMs||receivedMs-updatedMs>15000||!Array.isArray(m.outcomes))return null;
  const a=m.outcomes.filter(o=>o?.name===fixture.home),b=m.outcomes.filter(o=>o?.name===fixture.away);
  if(a.length!==1||b.length!==1||m.outcomes.length!==2)return null;
  const prices=[a[0].price,b[0].price];if(!prices.every(p=>Number.isSafeInteger(p)&&Math.abs(p)>=100&&Math.abs(p)<=100000))return null;
  const fav=fixture.favorite===fixture.home?a[0]:b[0],opp=fav===a[0]?b[0]:a[0];
  if(spread&&(![fav.point,opp.point].every(p=>Number.isFinite(p)&&Math.abs(p)<=28&&p*2===Math.round(p*2))||fav.point!==-opp.point))return null;
  return {bookmaker:'fanduel',market:key,updatedMs,favoritePrice:fav.price,opponentPrice:opp.price,...(spread?{favoriteLine:fav.point}: {})};
 };
 return {ML:parse('h2h_q4',false),ATS:parse('spreads_q4',true)};
}
async function captureQuarter({ledger,storage,fixture,request,clock,gate}){
 // Never called from browser routes. The gate is derived only from verified private feed evidence.
 if(gate?.enabled!==true||gate?.providerEntitlementVerified!==true||gate?.displayRightsVerified!==true||gate?.eventMappingVerified!==true)return {status:'DISABLED'};
 const now=clock();
 if(!fixture||typeof fixture.eventId!=='string'||!/^[a-zA-Z0-9_-]{1,128}$/.test(fixture.eventId)||!Number.isSafeInteger(fixture.boundaryMs)||fixture.boundaryMs>now||now-fixture.boundaryMs>15000)return {status:'WINDOW_UNVERIFIED'};
 const reserve=ledger.reserve({gameId:fixture.gameId,nowMs:now,observedMs:gate.observedMs,enabled:true,qualified:gate.qualified,openingBoundary:gate.openingBoundary,firstSnap:gate.firstSnap});
 if(reserve!=='RESERVED')return {status:reserve};
 let status='FAILED',result={gameId:fixture.gameId,attemptedMs:now,ML:null,ATS:null};
 try{
  // Reservation is permanent even if this request fails or its window expires.
  if(clock()-fixture.boundaryMs>15000)status='WINDOW_CLOSED';
  else{
   const r=await request(fixture.eventId),receivedMs=clock();
   if(r.status!==200)status='FAILED';
   else if(receivedMs-fixture.boundaryMs>15000)status='WINDOW_CLOSED';
   else {
    const q=extractQuarterQuote(await r.json(),fixture,receivedMs);
    if(clock()-fixture.boundaryMs>15000)status='WINDOW_CLOSED';
    else {Object.assign(result,q,{receivedMs,firstSnapReconciled:false});status=q.ML||q.ATS?'CAPTURED':'UNAVAILABLE';}
   }
  }
 }catch{status='FAILED';}
 result.status=status;
 // These are private observations, not certified markets, until independently reconciled with first Q4 snap.
 await storage.put('q4-private-observation:'+fixture.gameId,result);
 ledger.finish(fixture.gameId,status);
 return {status};
}
export {extractQuarterQuote,captureQuarter};
