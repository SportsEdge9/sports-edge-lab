import {readFileSync,writeFileSync,renameSync} from 'node:fs';
import {mergeSniper,appendReview} from './sniper-import.mjs';
const [mode,feedPath,inputPath]=process.argv.slice(2);
if(!['freeze','review'].includes(mode)||!feedPath||!inputPath)throw Error('Usage: node scripts/sniper-import-cli.mjs freeze|review FEED INPUT');
const feed=JSON.parse(readFileSync(feedPath,'utf8'));
const input=JSON.parse(readFileSync(inputPath,'utf8'));
const merged=mode==='freeze'?mergeSniper(feed,input):appendReview(feed,input);
if(JSON.stringify(feed)!==JSON.stringify(merged)){
 const tmp=feedPath+'.sniper.tmp';
 writeFileSync(tmp,JSON.stringify(merged,null,2)+'\n',{flag:'wx'});
 renameSync(tmp,feedPath);
}
console.log('SNIPER merge complete; publication requires repository commit.');
