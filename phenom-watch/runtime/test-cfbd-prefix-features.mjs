import assert from 'node:assert/strict';
import {prefixFeatures} from './cfbd-prefix-features.mjs';
const now=Date.parse('2026-12-05T02:00:00Z');
const g={id:100,status:'in_progress',period:3,clock:'0:00',possession:'Alpha',homeTeam:{id:1,points:14},awayTeam:{id:2,points:21}};
const play=(id,teamId,period,down,distance,yardsGained,playType,rushPass)=>({id:String(id),teamId,period,down,distance,yardsGained,playType,rushPass,wallClock:new Date(now-1000).toISOString()});
const p1=play(1,1,1,1,10,5,'Rush','rush'),p2=play(2,1,2,3,4,4,'Pass Reception','pass'),p3=play(3,1,3,2,10,-4,'Sack','pass'),p4=play(4,1,3,3,14,12,'Pass Interception Return','pass'),p5=play(5,2,2,1,10,8,'Pass Reception','pass'),p6=play(6,2,3,2,8,0,'Pass Incompletion','pass');
const b={id:100,status:'in_progress',period:3,clock:'0:00',possession:'Alpha',down:1,distance:10,yardsToGoal:70,teams:[{teamId:1,homeAway:'home',points:14},{teamId:2,homeAway:'away',points:21}],drives:[{offenseId:1,plays:[p1,p2,p3,p4]},{offenseId:2,plays:[p5,p6]}]};
const r=prefixFeatures(g,b,1,now);
assert.equal(r.status,'provisional_cfbd_prefix_proxy');assert.equal(r.certified,false);
assert.equal(r.features.fav_yards,1.25);assert.equal(r.features.fav_success,.5);assert.equal(r.features.fav_thirdconv,.5);
assert.equal(r.features.fav_sack,1/3);assert.equal(r.features.opp_sack,0);assert.equal(r.features.fav_is_pos_team_turnover,.25);
assert.equal(r.features.opp_is_pos_team_turnover,0);assert.equal(r.features.fav_q3_yp,-2);assert.equal(r.features.fav_q3_success,0);
assert.equal(prefixFeatures(g,b,3,now).reason,'favorite_identity');
for(const [patch,reason] of [[{period:4},'boundary_mismatch'],[{id:'1'},'duplicate_or_missing_play_id'],[{playType:'Unmapped'},'unmapped_scrimmage_play'],[{teamId:2},'play_identity_or_class']]){
 const x=structuredClone(b);Object.assign(x.drives[0].plays[1],patch);assert.equal(prefixFeatures(g,x,1,now).reason,reason);
}
const x=structuredClone(b);x.drives[0].plays=x.drives[0].plays.filter(p=>p.down!==3);assert.equal(prefixFeatures(g,x,1,now).reason,'insufficient_denominators');
console.log('16 through-Q3 feature proxy assertions passed; no provider requests; synthetic only.');
