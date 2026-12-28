import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

// A small DOM fixture exercises the actual renderer without any engine runtime.
class Element {
  constructor(tag) { this.tagName = tag.toUpperCase(); this.children = []; this.style = {}; this._text = ''; }
  append(...nodes) { this.children.push(...nodes); }
  replaceChildren(...nodes) { this.children = nodes; this._text = ''; }
  set textContent(text) { this._text = String(text); this.children = []; }
  get textContent() { return this._text + this.children.map(n => n?.textContent ?? String(n)).join('\n'); }
  set innerHTML(text) { this.replaceChildren(); }
}
let feed = {date:'2000-01-01',week:14,engines:{games:'NFL-G1'},games:[],plays:[],early:[],props:[]};
const context = vm.createContext({Intl,Date,URLSearchParams,setTimeout,location:{hash:''},
  document:{createElement:tag=>new Element(tag),getElementById:()=>null},
  fetch:async path=>({ok:true,json:async()=>path.includes('team-logos')?{}:path.includes('writeups')?{date:feed.date,games:[],market_movers:[],prop_notes:[]}:JSON.parse(JSON.stringify(feed))})});   // a fresh copy, as a real download gives
context.window = context;
vm.runInContext(readFileSync(new URL('../sel-engine-feed.js',import.meta.url),'utf8'),context);
const api = context.SEL_ENGINE;
const game = {game_id:'fixture',away:'PIT',home:'JAX',matchup:'PIT @ JAX',kickoff_utc:'2000-01-01T18:00:00Z',engine_pick:'JAX',home_win_prob:.69,engine_home_spread:-6,market_home_spread:-5.5};
feed.games=[game];
const text=api.nflPickBlock(game,feed).textContent;
for(const expected of ['SEL ENGINE — ML PICK','JACKSONVILLE','69.0%','SEL ENGINE — ATS PICK','JACKSONVILLE -5.5','Projected margin: 6 | Edge: +0.5 points','Wager classification','PASS'])assert.ok(text.includes(expected),expected);
const opposite=api.nflSelections({...game,market_home_spread:-7},feed);
assert.equal(opposite.ml,'JAX');assert.equal(opposite.ats,'PIT');assert.equal(opposite.line,7);assert.equal(opposite.edge,1);
const away=api.nflSelections({...game,engine_pick:'PIT',home_win_prob:.31,engine_home_spread:6,market_home_spread:5.5},feed);
assert.equal(away.atsLabel,'PITTSBURGH -5.5');assert.equal(away.winProb,.69);
assert.equal(api.nflSelections({...game,market_home_spread:null},feed).atsLabel,'UNAVAILABLE');
assert.equal(api.nflSelections({...game,market_home_spread:-6},feed).atsLabel,'NO EDGE');
const early={game_id:game.game_id,market:'spread',team:'PIT',line:7,tier:'EARLY'};
assert.equal(api.nflSelections(game,{plays:[],early:[early]}).classification,'PASS');
assert.equal(api.nflSelections(game,{plays:[],early:[early]}).ats,'JAX');
assert.equal(api.nflSelections(game,{plays:[{...early,tier:'LEAN',ev:.01234}]}).atsLabel,'PITTSBURGH +7');
const legacy=api.nflResearchNote({verdict:'SUPPORT',text:'ATS direction: PITTSBURGH\nTackle injuries matter.'});
assert.equal(legacy.verdict,null);assert.ok(!legacy.text.includes('ATS direction'));assert.ok(legacy.text.includes('Tackle injuries'));
assert.equal(api.nflResearchNote({verdict:'AGAINST',verdict_basis:'SEL NFL-G1',text:'Tackle injuries matter.'}).verdict,'AGAINST');
// Older published cards still render, and the full production slate is read without mutation.
const root=new Element('main');await api.page(root,'nfl');assert.ok(root.textContent.includes('JACKSONVILLE -5.5'));
feed=JSON.parse(readFileSync(new URL('../data/sel/nfl/latest.json',import.meta.url),'utf8'));
const before=JSON.stringify(feed);await api.page(root,'nfl');
assert.equal(root.children.filter(n=>n.className==='sel-game').length,feed.games.length);
assert.equal(root.textContent.split('SEL ENGINE — ATS PICK').length-1,feed.games.length);
assert.equal(JSON.stringify(feed),before,'Rendering must not mutate forecasts, plays, props or SNIPER baselines');
// Mondays: tonight's game joins next week's card until it is over; its old EARLY picks do not.
const soon=new Date(Date.now()+36e5).toISOString(),night={season:2026,week:16,games:[{...game,game_id:'n',kickoff_utc:soon},{...game,game_id:'done'}],plays:[{game_id:'n'},{game_id:'done'}],props:[{game_id:'n'}],early:[{game_id:'n'}]};
const next=()=>({season:2026,week:17,games:[{game_id:'w17'}],plays:[],props:[],early:[]}),ids=a=>Array.from(a,x=>x.game_id).join();
const both=api.addTonight(next(),night);assert.equal(ids(both.games),'n,w17');assert.equal(ids(both.plays),'n');assert.equal(ids(both.props),'n');assert.equal(both.early.length,0);
assert.equal(ids(api.addTonight(next(),{...night,week:17}).games),'w17');assert.equal(ids(api.addTonight(next(),null).games),'w17');
console.log(`NFL publishing checks passed for the requested example, ATS signs, classifications, legacy research and all ${feed.games.length} current games.`);
