import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {Q4QuotaLedger} from './quota.mjs';
const dir=mkdtempSync(join(tmpdir(),'phenom-quota-'));const file=join(dir,'ledger.sqlite');
let sql,ledger,count=0;
const open=()=>{sql=new DatabaseSync(file);ledger=new Q4QuotaLedger({query:(q,...a)=>sql.prepare(q).all(...a),atomic:fn=>{sql.exec('BEGIN IMMEDIATE');try{const r=fn();sql.exec('COMMIT');return r;}catch(e){sql.exec('ROLLBACK');throw e;}}});};
const eq=(a,b)=>{assert.equal(a,b);count++};
const now=Date.parse('2026-12-05T20:00:00Z');const base={gameId:'game1',nowMs:now,observedMs:now-1000,enabled:true,qualified:true,openingBoundary:true,firstSnap:false};
const reconcile=(remaining,over={})=>ledger.reconcile({month:'2026-12',remaining,observedMs:now,nowMs:now,verified:true,...over});
try{
open();eq(ledger.reserve(base),'QUOTA_UNVERIFIED');eq(reconcile(500,{verified:false}),false);eq(reconcile(501),false);eq(reconcile(500,{month:'2026-11'}),false);eq(reconcile(500,{observedMs:now-60001}),false);eq(reconcile(500),true);eq(ledger.reserve({...base,enabled:false}),'DISABLED');eq(ledger.reserve({...base,firstSnap:true}),'WINDOW_OR_QUALIFICATION_UNVERIFIED');eq(ledger.reserve({...base,firstSnap:undefined}),'WINDOW_OR_QUALIFICATION_UNVERIFIED');eq(ledger.reserve({...base,qualified:false}),'WINDOW_OR_QUALIFICATION_UNVERIFIED');eq(ledger.reserve({...base,openingBoundary:false}),'WINDOW_OR_QUALIFICATION_UNVERIFIED');eq(ledger.reserve({...base,observedMs:now-15001}),'WINDOW_OR_QUALIFICATION_UNVERIFIED');eq(ledger.reserve({...base,observedMs:now+1}),'WINDOW_OR_QUALIFICATION_UNVERIFIED');eq(ledger.reserve({...base,gameId:''}),'WINDOW_OR_QUALIFICATION_UNVERIFIED');eq(ledger.reserve(base),'RESERVED');eq(ledger.reserve(base),'ALREADY_RESERVED');eq(ledger.finish('game1','FAILED'),true);eq(ledger.finish('game1','CAPTURED'),false);eq(ledger.finish('unknown','FAILED'),false);eq(reconcile(500,{observedMs:now+1,nowMs:now+1}),true);eq(sql.prepare('SELECT remaining FROM q4_budget').get().remaining,498);sql.close();open();eq(ledger.reserve(base),'ALREADY_RESERVED');
for(let i=2;i<=200;i++)eq(ledger.reserve({...base,gameId:'game'+i}),'RESERVED');eq(ledger.reserve({...base,gameId:'game201'}),'QUOTA_RESERVED');eq(sql.prepare('SELECT remaining FROM q4_budget').get().remaining,100);eq(sql.prepare('SELECT count(*) n FROM q4_attempt').get().n,200);eq(reconcile(90,{observedMs:now+2,nowMs:now+2}),true);eq(reconcile(500,{observedMs:now+3,nowMs:now+3}),true);eq(sql.prepare('SELECT remaining FROM q4_budget').get().remaining,90);eq(reconcile(500),false);const jan=Date.parse('2027-01-01T00:00:00Z');const j={...base,gameId:'new',nowMs:jan,observedMs:jan};eq(ledger.reserve(j),'QUOTA_UNVERIFIED');eq(reconcile(500,{month:'2027-01',observedMs:jan,nowMs:jan}),true);eq(ledger.reserve({...j,gameId:'game1'}),'ALREADY_RESERVED');eq(ledger.reserve(j),'RESERVED');console.log(`${count} assertions passed; real local SQLite persistence; no provider or Cloudflare runtime requests.`);
}finally{sql?.close();rmSync(dir,{recursive:true,force:true});}
