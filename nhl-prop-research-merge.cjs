'use strict';
/* Merge frozen NHL research rows without filtering by EV or model tier. Other league untouched. */
function mergePropResearch(previous,incoming,schema,now=Date.now()){
  const price=schema==='SEL_PROP_MACHINE_PRICE_RESEARCH_PUBLIC_V1';
  const mode=price?'RESEARCH_ONLY':'UNPRICED_RESEARCH_ONLY';
  const dateOK=x=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(x);
  const validTime=x=>typeof x==='string'&&/T.*(?:Z|[+-]\d\d:\d\d)$/.test(x)&&Number.isFinite(Date.parse(x))&&Date.parse(x)<=now;
  const hash=x=>typeof x==='string'&&/^[0-9a-f]{64}$/i.test(x);
  const text=x=>typeof x==='string'&&x.trim().length>0;
  const day=x=>new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(x));
  if(previous?.schema!==schema||previous.mode!==mode||!dateOK(previous.date)||!previous.leagues)throw Error('Existing prop feed invalid');
  if(incoming?.schema!==schema||incoming.mode!==mode||!dateOK(incoming.date)||!incoming.leagues?.NHL)throw Error('Incoming NHL prop feed invalid');
  const n=incoming.leagues.NHL, nd=n.date||incoming.date;
  if(!dateOK(nd)||!Array.isArray(n.rows)||(price?(!hash(n.freeze_sha256)||!validTime(n.frozen_at)):(!hash(n.source_sha256)||!validTime(n.generated_at)||!/^SEL Prop Machine v1\.\d+$/.test(n.engine))))throw Error('NHL prop snapshot invalid');
  const old=previous.leagues.NHL,od=old?.date||previous.date;
  if(old&&nd<od)return {feed:previous,added:0,retained:0,rejected:0};
  const key=a=>JSON.stringify(price?[String(a[0]),String(a[1]),a[2],a[3],a[4]]:[String(a[0]),String(a[4]),a[7]]);
  const rowOK=a=>Array.isArray(a)&&a.length===12&&(price?(/^\d{10}$/.test(String(a[0]))&&/^\d{5,10}$/.test(String(a[1]))&&['sog','goals','assists','points','saves'].includes(a[2])&&Number.isFinite(a[3])&&a[3]>=0&&a[3]%1===.5&&['over','under'].includes(a[4])&&text(a[5])&&Number.isInteger(a[6])&&Math.abs(a[6])>=100&&[a[7],a[8]].every(x=>Number.isFinite(x)&&x>=0&&x<=1)&&[a[9],a[10]].every(Number.isFinite)&&Math.abs(a[8]*(a[6]>0?a[6]/100:100/-a[6])-(1-a[8])-a[9])<=.000051*(2+(a[6]>0?a[6]/100:100/-a[6]))&&['WAGER','LEAN','PASS'].includes(a[11])):(/^\d{10}$/.test(String(a[0]))&&[a[1],a[2],a[4],a[5],a[6],a[7]].every(text)&&a[1]!==a[2]&&[a[1],a[2]].includes(a[6])&&validTimeOrFuture(a[3])&&day(a[3])===nd&&[a[8],a[9],a[10]].every(Number.isFinite)&&a[10]>=0&&a[10]<=1));
  function validTimeOrFuture(x){return typeof x==='string'&&/T.*(?:Z|[+-]\d\d:\d\d)$/.test(x)&&Number.isFinite(Date.parse(x));}
  const rows=new Map(),meta={},priorRows=old&&od===nd&&Array.isArray(old.rows)?old.rows:[];
  function provenance(v,a){const k=key(a),m=v.row_meta?.[k]||{};return price?{frozen_at:m.frozen_at||v.frozen_at,freeze_sha256:m.freeze_sha256||v.freeze_sha256,...(text(m.source)?{source:m.source}:{}),...(validTime(m.observed_at)?{observed_at:m.observed_at}:{})}:{generated_at:m.generated_at||v.generated_at,source_sha256:m.source_sha256||v.source_sha256};}
  for(const a of priorRows){const k=key(a);rows.set(k,a);meta[k]=provenance(old,a);}
  let added=0,rejected=0,retained=0;
  for(const a of n.rows){if(!rowOK(a)){rejected++;continue;}const k=key(a);if(rows.has(k)){retained++;continue;}const m=provenance(n,a);if(price?(!validTime(m.frozen_at)||!hash(m.freeze_sha256)):(!validTime(m.generated_at)||!hash(m.source_sha256)||Date.parse(m.generated_at)>=Date.parse(a[3]))){rejected++;continue;}rows.set(k,a);meta[k]=m;added++;}
  const leagues=Object.fromEntries(Object.entries(previous.leagues).map(([s,v])=>[s,{...v,date:v.date||previous.date}]));
  leagues.NHL={...n,date:nd,rows:[...rows.values()],row_meta:meta};
  return {feed:{...previous,date:nd>previous.date?nd:previous.date,leagues},added,retained,rejected};
}
module.exports={mergePropResearch};
