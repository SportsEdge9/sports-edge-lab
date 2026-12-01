// Fixed isolated replay; no writes to real games and no provider requests.
export function replayFixture(f,merge,view){
 let checks=0;const ck=v=>{if(!v)throw Error('check_'+(checks+1));checks++;};
 ck(f?.status==='synthetic_fixture'&&f.synthetic===true&&f.providerRequests===0&&f.productionEnabled===false&&f.approvalEnabled===false);
 const prob=(p,k)=>p&&k.every(x=>Number.isFinite(p[x])&&p[x]>=0&&p[x]<=1)&&Math.abs(k.reduce((a,x)=>a+p[x],0)-1)<1e-8;
 ck(prob(f.ML,['win','loss','tie']));ck(prob(f.ATS.baseline,['cover','push','loss']));ck(prob(f.ATS.challenger,['cover','push','loss']));
 ck(Math.abs(f.ML.win-150/229)<1e-12);ck(Math.abs(f.ATS.baseline.cover-0.5174508164253354)<1e-12);ck(Math.abs(f.ATS.challenger.cover-0.5453412118488882)<1e-12);ck(f.ATS.referenceLine===-3.5&&f.ATS.marketVerified===false&&f.deficit===7);
 const row=(gameId,period,secondsLeft,homeScore,awayScore,extra={})=>({gameId,period,secondsLeft,homeScore,awayScore,status:'in_progress',home:'Synthetic A',away:'Synthetic B',possession:'Synthetic A',down:1,distance:10,yardsToGoal:65,...extra});
 let s=null;const t=1000000;
 for(let i=0;i<4;i++){const ms=t+i*1000;s=merge(s,'NFL',ms,[row('test-a',3,[480,240,120,60][i],14,21)]);ck(view(s,ms).active.length===1&&!view(s,ms).hasFrozen);}
 const ms=t+4000,b={gameId:'test-a',observedMs:ms,freezeMs:ms,status:'provisional_observed_boundary',certified:false,firstSnapVerified:false,approvalEnabled:false,favorite:'Synthetic A',opponent:'Synthetic B',favoriteScore:14,opponentScore:21,pregameSpread:-5.5,ML:f.ML,ATS:f.ATS};
 s=merge(s,'NFL',ms,[row('test-a',3,0,14,21)],[b]);const saved=JSON.stringify(s.games['NFL:test-a'].frozen);
 ck(view(s,ms).hasFrozen);ck(!!s.games['NFL:test-a'].frozen.ML);ck(!!s.games['NFL:test-a'].frozen.ATS);
 s=merge(s,'NFL',ms+1000,[row('test-a',4,420,21,21),row('test-b',3,480,3,10)]);ck(view(s,ms+1000).active.length===2);ck(JSON.stringify(s.games['NFL:test-a'].frozen)===saved);
 s=merge(s,'NFL',ms+2000,[]);ck(view(s,ms+200000).hasFrozen);
 s=merge(s,'NFL',ms+3000,[row('test-a',4,0,24,24),row('test-b',3,240,3,10)]);ck(view(s,ms+3000).hasFrozen);
 s=merge(s,'NFL',ms+4000,[row('test-a',5,null,27,24,{status:'finished',terminalVerified:true}),row('test-b',3,120,3,10)]);
 ck(view(s,ms+4000).history.length===1);ck(view(s,ms+4000).active.length===1);ck(JSON.stringify(s.games['NFL:test-a'].frozen)===saved);
 // Synthetic regulation score is explicitly given, not derived from the OT final.
 const q4Margin=(24-14)-(24-21);ck(q4Margin===7);ck(q4Margin+f.ATS.referenceLine>0);
 s=merge(s,'NFL',ms+5000,[row('test-b',4,0,17,13,{status:'finished',terminalVerified:true})]);ck(view(s,ms+5000).standbyEligible);
 return {status:'synthetic_replay_pass',checks,synthetic:true,providerRequests:0,productionEnabled:false,approvalEnabled:false,regulatedMargin:q4Margin,mlOutcome:'win',hypotheticalAtsOutcome:'cover',renderingTested:false,liveBoundaryTested:false};
}
