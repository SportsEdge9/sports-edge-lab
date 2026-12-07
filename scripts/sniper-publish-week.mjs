import {readdirSync,readFileSync,mkdtempSync,rmSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {tmpdir} from 'node:os';
import {execFileSync} from 'node:child_process';
const [archive,week,feed]=process.argv.slice(2);
if(!archive||!/^\d{4}-\d{2}-\d{2}$/.test(week||'')||!feed)throw Error('Usage: ARCHIVE_ROOT WEEK_START FEED');
const root=resolve(archive),base=join(root,'data/nfl-early-week');
const frozen=join(base,'frozen',week+'.json');
const candidates=readdirSync(join(base,'reports')).filter(n=>n.endsWith('.json')).map(n=>join(base,'reports',n)).filter(p=>{const r=JSON.parse(readFileSync(p,'utf8'));return r.week_start===week&&r.status==='PICK_CAPTURE'&&Array.isArray(r.errors)&&!r.errors.length;});
if(candidates.length!==1)throw Error('Expected exactly one verified capture report for week');
const dir=mkdtempSync(join(tmpdir(),'sniper-publish-'));
try{
 const output=join(dir,'report.json');
 execFileSync('node',['scripts/sniper-export.mjs',frozen,candidates[0],output,root],{stdio:'inherit'});
 const s=JSON.parse(readFileSync(output,'utf8')).reports[0].sniper;
 if(s.games.some(g=>g.classification==='LEAN'&&g.line===null))throw Error('Unverified tickets: publication blocked');
 execFileSync('node',['scripts/sniper-import-cli.mjs','freeze',feed,output],{stdio:'inherit'});
}finally{rmSync(dir,{recursive:true,force:true});}
