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
