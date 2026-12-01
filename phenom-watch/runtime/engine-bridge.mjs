// Account-private service binding replay; no external provider requests, odds, approvals or enrollment.
async function engineReplay(storage,service,now){
 const key='engine-bridge-052';
 if(!service||typeof service.selfTest!=='function'||typeof service.evaluate!=='function')return {status:'binding_pending',productionEnabled:false,providerRequests:0};
 const old=await storage.get(key);if(old?.status==='bridge_pass')return old;
 const reserved=await storage.transaction(async tx=>{const s=await tx.get(key);if(s?.status==='bridge_pass'||s?.status==='reserved'||(s?.attempts??0)>=3)return null;const p={status:'reserved',attempts:(s?.attempts??0)+1,attemptedAt:new Date(now).toISOString(),productionEnabled:false,providerRequests:0};await tx.put(key,p);return p});
 if(!reserved)return await storage.get(key);
 const result={...reserved,status:'bridge_failed'};
 try{
  const self=await service.selfTest();
  if(self?.status!=='parity_pass'||self.comparisons!==1785||self.maxAbsoluteError>=1e-8||self.providerRequests!==0||self.productionEnabled!==false)throw Error('parity');
  const ts=Date.now(),g={gameId:'synthetic-bridge-052',favorite:'Synthetic A',opponent:'Synthetic B',fbsVsFbs:true,verifiedPregame:true,openingBoundaryVerified:true,openingPossessionConfirmed:true,firstSnapStatus:'NOT_STARTED',period:3,clockSeconds:0,contradiction:false,pregameQuoteMs:ts-10800000,kickoffMs:ts-7200000,boundaryMs:ts-100,sourceEventMs:ts,favoriteScore:10,opponentScore:17,pregameSpread:-7,pregameEvidence:'SYNTHETIC',boundaryEvidence:'SYNTHETIC',possessionEvidence:'SYNTHETIC',featureEvidence:'SYNTHETIC',phaseEvidence:'SYNTHETIC',yardsToGoal:35,down:2,distance:5,home:1,neutral:0};
  const p=await service.evaluate(g);
  if(p?.status!=='shadow_inference'||p.ML?.status!=='computed'||p.ATS?.status!=='computed'||p.productionEnabled!==false||p.approvalEnabled!==false)throw Error('inference');
  if(!p.ML.predictions?.frequency||Object.keys(p.ATS.predictions??{}).length!==4||p.ATS.marketVerified!==false)throw Error('engine shape');
  const bad=await service.evaluate({...g,firstSnapStatus:'STARTED'});
  if(bad?.status!=='input_rejected')throw Error('boundary gate');
  Object.assign(result,{status:'bridge_pass',comparisons:self.comparisons,maximumError:self.maxAbsoluteError,ML:'computed',ATS:'computed',lateInputRejected:true,synthetic:true});
 }catch(e){result.errorCategory=['parity','inference','engine shape','boundary gate'].includes(e?.message)?e.message:'service_error';}
 await storage.put(key,result);return result;
}
export {engineReplay};
