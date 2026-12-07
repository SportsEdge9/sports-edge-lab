import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {exportSniper} from './sniper-report-adapter.mjs';
const [frozenPath,capturePath,outputPath]=process.argv.slice(2);
if(process.argv.length!==5||!frozenPath||!capturePath||!outputPath)throw Error('Usage: node scripts/sniper-export.mjs FROZEN_JSON CAPTURE_JSON NEW_REPORT_JSON');
const bytes=await readFile(frozenPath);
const hash=createHash('sha256').update(bytes).digest('hex');
const capture=JSON.parse(await readFile(capturePath,'utf8'));
// No unverified ticket input. Ticket extraction must be separately authenticated.
const report=exportSniper(JSON.parse(bytes.toString('utf8')),capture,hash);
await writeFile(outputPath,JSON.stringify(report,null,2)+'\n',{flag:'wx'});
