import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {resolve,sep} from 'node:path';
function americanOdds(v){if(typeof v==='string'&&/^[+-]?\d+$/.test(v.trim()))v=Number(v);return Number.isSafeInteger(v)&&Math.abs(v)>=100?v:null;}
export async function extractTickets(input,capture,root,catalog,hash){
 const key=process.env.SEL_ODDS_ARCHIVE_KEY;if(!key)throw Error('Archive secret missing');
 if(capture.lean_sha256!==hash||capture.errors?.length)throw Error('Capture integrity failure');
 const tickets=[];
 for(const g of input.games){
 const l=g.leans?.SNIPER;if(l?.status!=='LEAN')continue;
 const matches=capture.captures.filter(c=>c.fixture_id===g.fixture_id&&c.target==='PICK'&&c.actual_window==='PICK'&&c.identity_and_pregame_pass===true);
 if(matches.length!==1)continue;
 const c=matches[0],r=c.receipt;
 if(r?.storage!=='ENCRYPTED_RAW'||!r.path?.endsWith('.gpg'))continue;
 const base=resolve(root,'data/raw/oddspapi'),path=resolve(root,r.path);
 if(!path.startsWith(base+sep))throw Error('Invalid archive path');
 await readFile(path);
 const dec=spawnSync('gpg',['--batch','--pinentry-mode','loopback','--passphrase-fd','0','--decrypt',path],{input:key+'\n',maxBuffer:32*1024*1024,env:{...process.env,SEL_ODDS_ARCHIVE_KEY:''}});
 if(dec.status!==0||createHash('sha256').update(dec.stdout).digest('hex')!==r.sha256||dec.stdout.length!==r.bytes)throw Error('Archive authentication failed');
 const o=JSON.parse(dec.stdout);
 if(o.fixtureId!==g.fixture_id||c.participant1!==g.home||c.participant2!==g.away||String(o.statusId)!=='0'||o.trueStartTime||Date.parse(r.received_at)>=Date.parse(g.kickoff_utc))continue;
 // Outcome orientation and signed handicap must be independently certified by settlement decoder.
 // Do not infer either from provider outcome ordering or catalog handicap.
 const rows=[];
 for(const [slug,b] of Object.entries(o.bookmakerOdds??{})){
 if(slug!=='fanduel'||b.bookmakerIsActive!==true||b.suspended===true)continue;
 for(const [id,m] of Object.entries(b.markets??{})){
 const cat=catalog[id];if(!cat||cat.marketName!=='Handicap (incl. overtime)'||m.marketActive!==true)continue;
 const legs=cat.outcomes?.map(x=>({outcome:x.outcomeName,id:x.outcomeId,leg:m.outcomes?.[String(x.outcomeId)]?.players?.['0']}));
 if(legs?.length!==2||new Set(legs.map(x=>String(x.outcome))).size!==2||!legs.some(x=>String(x.outcome)==='1')||!legs.some(x=>String(x.outcome)==='2')||!legs.every(x=>x.leg?.mainLine===true&&x.leg.active===true&&americanOdds(x.leg.priceAmerican)!==null))continue;
 rows.push({market_id:id,legs});
 }
 }
 // No ticket emitted until a verified orientation/handicap decoder is connected.
 // Raw legs remain in process memory and are never returned or logged.
 }
 return tickets;
}
