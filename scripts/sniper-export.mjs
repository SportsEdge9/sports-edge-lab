import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {resolve} from 'node:path';
import {exportSniper} from './sniper-report-adapter.mjs';
import {extractTickets} from './sniper-archive-reader.mjs';
const [frozenPath,capturePath,outputPath,archiveRoot]=process.argv.slice(2);
if(process.argv.length!==6||!frozenPath||!capturePath||!outputPath||!archiveRoot)throw Error('Usage: node scripts/sniper-export.mjs FROZEN_JSON CAPTURE_JSON NEW_REPORT_JSON ARCHIVE_ROOT');
const bytes=await readFile(frozenPath);
const hash=createHash('sha256').update(bytes).digest('hex');
const input=JSON.parse(bytes.toString('utf8'));
const capture=JSON.parse(await readFile(capturePath,'utf8'));
exportSniper(input,capture,hash); // Validate frozen inputs before decrypting.
const catalog=JSON.parse(await readFile(resolve(archiveRoot,'data/nfl-spread-research/spread_catalog.json'),'utf8'));
if(!catalog.catalog||!catalog.receipt||catalog.receipt.sha256!==capture.catalog_receipt?.sha256)throw Error('Capture catalog mismatch');
const tickets=await extractTickets(input,capture,archiveRoot,catalog.catalog,hash);
const report=exportSniper(input,capture,hash,tickets);
await writeFile(outputPath,JSON.stringify(report,null,2)+'\n',{flag:'wx'});
