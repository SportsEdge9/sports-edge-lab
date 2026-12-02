// Exact, fail-closed NCAA event mapping; no provider calls and no model changes.
const normalize=s=>typeof s==='string'?s.normalize('NFKC').trim().toLowerCase().replace(/[’']/g,'').replace(/\s+/g,' '):'';
const names=t=>new Set([normalize(t?.name),normalize(t?.school),normalize(t?.mascot&&t?.name?t.name+' '+t.mascot:''),normalize(t?.mascot&&t?.school?t.school+' '+t.mascot:'')].filter(Boolean));
export function mapEvents(rows,events,now){
 if(!Array.isArray(rows)||rows.length>1000||!Array.isArray(events)||events.length>500||!Number.isSafeInteger(now))return {};
 const mappings=Object.create(null),counts=new Map(),eventCounts=new Map();
 for(const g of rows)if(Number.isSafeInteger(g?.id))counts.set(g.id,(counts.get(g.id)??0)+1);
 for(const e of events)if(typeof e?.eventId==='string')eventCounts.set(e.eventId,(eventCounts.get(e.eventId)??0)+1);
 for(const g of rows){
  if(!Number.isSafeInteger(g?.id)||g.id<=0||counts.get(g.id)!==1||g.startTimeTBD!==false||g.homeTeam?.classification!=='fbs'||g.awayTeam?.classification!=='fbs')continue;
  const kickoffMs=Date.parse(g.startDate),h=g.homeTeam,a=g.awayTeam;
  if(!Number.isSafeInteger(kickoffMs)||!Number.isSafeInteger(h.id)||!Number.isSafeInteger(a.id)||h.id===a.id||kickoffMs<now-86400000||kickoffMs>now+604800000)continue;
  const hn=names(h),an=names(a);
  const candidates=[];
  for(const e of events){
   if(typeof e?.eventId!=='string'||!/^([a-zA-Z0-9_-]{1,128})$/.test(e.eventId)||eventCounts.get(e.eventId)!==1||!Number.isSafeInteger(e.kickoffMs)||Math.abs(e.kickoffMs-kickoffMs)>900000)continue;
   const x=normalize(e.home),y=normalize(e.away);
   const forward=hn.has(x)&&an.has(y),reverse=hn.has(y)&&an.has(x);
   if(forward===reverse)continue;
   candidates.push({eventId:e.eventId,home:e.home,away:e.away,homeTeamId:forward?h.id:a.id,awayTeamId:forward?a.id:h.id,kickoffMs,providerKickoffMs:e.kickoffMs});
  }
  if(candidates.length===1)mappings[String(g.id)]={gameId:String(g.id),...candidates[0]};
 }
 const unique=new Map();for(const m of Object.values(mappings))unique.set(m.eventId,(unique.get(m.eventId)??0)+1);
 for(const [id,m] of Object.entries(mappings))if(unique.get(m.eventId)!==1)delete mappings[id];
 return mappings;
}
export async function updateMapping(storage,rows,now){
 const p=await storage.get('ncaa-q4-preflight-065:2026-12-03')??await storage.get('ncaa-q4-preflight-065:2026-12-02');
 if(p?.status!=='metadata_verified'||p.quotaVerified!==true||!Number.isSafeInteger(p.observedMs)||p.observedMs>now||now-p.observedMs>345600000)return {status:'metadata_pending',mappedCount:0};
 const mappings=mapEvents(rows,p.events,now);
 const record={status:'mapping_observed',mappedCount:Object.keys(mappings).length,eventCount:p.events.length,observedMs:now,mappings};
 await storage.put('ncaa-q4-mapping-068',record);return record;
}
export async function mappingStatus(storage){
 const m=await storage.get('ncaa-q4-mapping-068');
 return {status:m?.status??'not_attempted',mappedCount:m?.mappedCount??0,eventCount:m?.eventCount??0,observedMs:m?.observedMs??null};
}
