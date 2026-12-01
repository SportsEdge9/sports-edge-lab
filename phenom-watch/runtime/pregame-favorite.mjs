// Pregame-only parser and conservative cross-provider join. No external calls or public data publication. Source: OddsPapi /markets, /participants and /odds-by-tournaments documentation. Handicap sign is interpreted from participant 1; production mapping requires actual feed reconciliation. No fuzzy matches.
function parsePregameSpreads(body,catalog,participants,now){
 if(!Number.isSafeInteger(now)||!Array.isArray(catalog)||catalog.length>50000||!participants||typeof participants!=='object')throw Error('invalid source');
 const rows=Array.isArray(body)?body:body?.fixtureId?[body]:null;if(!rows||rows.length>1000)throw Error('invalid fixtures');
 const defs=new Map(),duplicate=new Set();
 for(const m of catalog){
  if(m?.sportId!==14||m.marketName!=='Handicap (incl. overtime)'||m.playerProp!==false||m.marketLength!==2||!Number.isSafeInteger(m.marketId)||!Number.isFinite(m.handicap)||Math.abs(m.handicap)>100||m.handicap*2!==Math.round(m.handicap*2)||!Array.isArray(m.outcomes)||m.outcomes.length!==2)continue;
  const a=m.outcomes.find(o=>o.outcomeName==='1'),b=m.outcomes.find(o=>o.outcomeName==='2');
  if(!Number.isSafeInteger(a?.outcomeId)||!Number.isSafeInteger(b?.outcomeId)||a.outcomeId===b.outcomeId)continue;
  const k=String(m.marketId);if(defs.has(k))duplicate.add(k);defs.set(k,{line:m.handicap,a:String(a.outcomeId),b:String(b.outcomeId)});
 }
 for(const k of duplicate)defs.delete(k);
 const records=[],rejected={};const reject=k=>{rejected[k]=(rejected[k]??0)+1};const seen=new Set();
 for(const g of rows){
  const kickoff=Date.parse(g?.startTime);
  if(g?.sportId!==14||![27653,27625].includes(g.tournamentId)||g.statusId!==0||g.trueStartTime!=null||!Number.isFinite(kickoff)||kickoff<=now||typeof g.fixtureId!=='string'||!g.fixtureId||!Number.isSafeInteger(g.participant1Id)||!Number.isSafeInteger(g.participant2Id)||g.participant1Id===g.participant2Id){reject('not_verified_pregame');continue;}
  if(seen.has(g.fixtureId)){reject('duplicate_fixture');continue;}seen.add(g.fixtureId);
  const p1=participants[String(g.participant1Id)],p2=participants[String(g.participant2Id)];
  if(typeof p1!=='string'||typeof p2!=='string'||!p1.trim()||!p2.trim()||p1===p2){reject('participant_unknown');continue;}
  const book=g.bookmakerOdds?.fanduel;if(book?.bookmakerIsActive!==true||book.suspended!==false){reject('book_unavailable');continue;}
  const lines=[];
  for(const [id,market] of Object.entries(book.markets??{})){
   const d=defs.get(id);if(!d||market?.marketActive!==true)continue;
   const a=market.outcomes?.[d.a]?.players?.['0'],b=market.outcomes?.[d.b]?.players?.['0'];
   const good=v=>v?.active===true&&v.mainLine===true&&Number.isFinite(v.price)&&v.price>1&&Number.isFinite(Date.parse(v.changedAt))&&Date.parse(v.changedAt)<=now;
   if(good(a)&&good(b))lines.push({id,line:d.line,quoteMs:Math.max(Date.parse(a.changedAt),Date.parse(b.changedAt))});
  }
  if(lines.length!==1||lines[0].line===0){reject(lines.length>1?'ambiguous_main_line':'no_nonzero_main_line');continue;}
  const l=lines[0],fav1=l.line<0;
  records.push({fixtureId:g.fixtureId,participant1:p1,participant2:p2,favorite:fav1?p1:p2,spread:-Math.abs(l.line),kickoffMs:kickoff,quoteMs:l.quoteMs,captureMs:now,marketId:l.id,bookmaker:'fanduel',source:'ODDSPAPI',verifiedPregame:true});
 }
 return {records:records.filter(r=>rows.filter(g=>g?.fixtureId===r.fixtureId).length===1),rejected};
}
function matchFrozenFavorite(record,schedule,now){
 const norm=s=>typeof s==='string'?s.trim().toLowerCase().replace(/\s+/g,' '):'';
 if(!record||record.verifiedPregame!==true||record.bookmaker!=='fanduel'||record.source!=='ODDSPAPI'||!Number.isFinite(record.spread)||record.spread>=0||![record.quoteMs,record.captureMs,record.kickoffMs,now].every(Number.isSafeInteger)||record.quoteMs>record.captureMs||record.captureMs>=record.kickoffMs||record.captureMs>now)return null;
 if(!Array.isArray(schedule))return null;
 const a=norm(record.participant1),b=norm(record.participant2),f=norm(record.favorite);
 if(!a||!b||a===b||![a,b].includes(f))return null;
 const matches=schedule.filter(g=>g?.fbsVsFbs===true&&typeof g.gameId==='string'&&g.kickoffMs===record.kickoffMs&&[norm(g.home?.name),norm(g.away?.name)].sort().join('|')===[a,b].sort().join('|'));
 if(matches.length!==1)return null;const g=matches[0],team=[g.home,g.away].filter(t=>norm(t.name)===f);
 if(team.length!==1||!Number.isSafeInteger(team[0].id)||team[0].id<=0)return null;
 return {gameId:g.gameId,teamId:team[0].id,spread:record.spread,quoteMs:record.quoteMs,kickoffMs:g.kickoffMs,captureMs:record.captureMs,verifiedPregame:true,fbsVsFbs:true,evidence:{source:record.source,fixtureId:record.fixtureId,marketId:record.marketId,bookmaker:record.bookmaker}};
}
export {parsePregameSpreads,matchFrozenFavorite};
