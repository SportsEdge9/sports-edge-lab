import test from 'node:test';
import assert from 'node:assert/strict';
import { atsView } from '../ncaab-ats.mjs';
import { rowOf } from '../top-5.mjs';
const g = Object.freeze({away:'LIN',home:'KC',engine_pick:'KC',home_win_prob:.52,
  market_home_spread:-5.5,ats_pick:'LIN +5.5',ats_tier:'WAGER',ats_price:-110,
  ats_cover_prob:.567,ats_engine_prob:.725,spread_edge:7.7});
test('distinct ML and spread, assumed odds, calibrated value stays gated',()=>{
  const a=atsView({...g,ats_calibrated_prob:.90});
  assert.deepEqual([a.raw,a.final,a.cal,a.required,a.evText,a.priceText],
    ['72.5%','56.7%','Pending','55.4%','+8.2%','-110 assumed']);
  assert.equal(atsView({...g,ats_calibration_validated:true,ats_calibrated_prob:.56}).cal,'56.0%');
});
test('missing, stale or integer lines cannot invent EV',()=>{
  assert.equal(atsView({...g,market_home_spread:null}).pick,null);
  assert.equal(atsView({...g,market_home_spread:-6.5}).pick,null);
  assert.equal(atsView({...g,market_home_spread:-6,ats_pick:'LIN +6'}).evText,'—');
  assert.equal(atsView({...g,ats_price:null}).required,'—');
  assert.equal(atsView({...g,ats_cover_prob:null}).evText,'—');
});
test('ATS tier independent of headline play, including non-featured games',()=>{
  const row=play=>rowOf({sport:'ncaab'},{g,play},{});
  assert.equal(row(null).tag,'WAGER');
  const r=row({market:'ml',team:'KC',price:115,tier:'LEAN'});
  assert.equal(r.tag,'LEAN');
  assert.equal(Object.fromEntries(r.facts)['ATS tier'],'WAGER');
  assert.equal(r.big,'7.7');
});

import {liveATS} from '../ncaab-ats.mjs';
const game={...g,game_id:'10',home_team_id:'1',away_team_id:'2',tipoff_utc:'2026-12-19T20:00Z'};
const feed={date:'2026-12-19',generated_utc:'2026-12-19T11:00Z'};
const quote={tip:game.tipoff_utc,home_id:'1',away_id:'2',at:'2026-12-19T18:01Z',book:'DraftKings',
  home_line:-5.5,away_line:5.5,home_price:-115,away_price:-105};
const snapshot={schema:'SEL_NCAAB_PRICES_V1',date:feed.date,card_utc:feed.generated_utc,generated_utc:'2026-12-19T18:02Z',quotes:{10:quote}};
const current=(change={},time='2026-12-19T18:05Z')=>liveATS(game,feed,{...snapshot,quotes:{10:{...quote,...change}}},Date.parse(time));

test('DK away quote gives normalized probability, price-specific NEED and EV',()=>{
  const f=Object.fromEntries(current().facts);
  assert.equal(f['DK no-vig'],'48.9%');
  assert.equal(f['DK NEED'],'54.2%');
  assert.equal(f['Live blend'],'56.0%');
  assert.equal(f['Live EV'],'+9.3%');
  assert.equal(atsView(game).final,'56.7%');
});
test('stale, switched teams, incomplete odds, revised slate and tip blocked',()=>{
  for (const q of [{home_id:'2'},{tip:'2026-12-19T22:00Z'},{home_price:null},{away_line:7.5},{book:'Other'}])
    assert.equal(current(q).facts.length,0);
  assert.match(current({},'2026-12-19T18:46Z').status,/Stale/);
  assert.match(current({},game.tipoff_utc).status,/closed/);
  assert.equal(liveATS(game,{...feed,date:'2026-12-18'},snapshot,Date.parse('2026-12-19T18:05Z')).facts.length,0);
});
test('moved line displays the new quote only',()=>{
  const moved=current({home_line:-6.5,away_line:6.5});
  assert.match(moved.status,/moved/);
  assert.deepEqual(moved.facts,[['DK spread & price','LIN +6.5 (-105)']]);
});
