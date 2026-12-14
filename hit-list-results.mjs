/* Displays the independent grader's results. Never computes engine values or payouts. */
const E=(tag,text,cls)=>{const el=document.createElement(tag);if(text!==undefined)el.textContent=text;if(cls)el.className=cls;return el;};
const finite=x=>typeof x==='number'&&Number.isFinite(x);
const units=x=>finite(x)?(x>0?'+':'')+x.toFixed(2)+'u':'—';
const pct=x=>finite(x)?(x*100).toFixed(2)+'%':'—';
const price=x=>finite(x)?(x>0?'+':'')+x:'—';
const resultFor=(record,cohort)=>record[cohort==='hit_list'?'hit_list_settlement':'settlement'];

function resultText(record,cohort){
  const snap=record[cohort], q=snap.evaluation.requested||{}, result=resultFor(record,cohort), payout=record.returns?.[cohort];
  return 'Original graded quote: '+price(q.odds)+' '+(q.sportsbook||'')+' · Actual: '+(result.actual??'—')+' · '+result.outcome+' · '+units(payout?.units);
}

export function showResults(root,ledger){
  if(ledger?.schema!=='SEL_HIT_LIST_LEDGER_V1'||!Array.isArray(ledger.records))throw Error('Independent results unavailable');
  const box=root.querySelector('[data-hl-results]'), summary=ledger.summary?.hit_list;
  if(box&&summary){
    box.replaceChildren();
    const stats=E('div',undefined,'hl-results-stats');
    for(const [label,value] of [['TOP 3 RECORD',summary.record],['NET UNITS',units(summary.units)],['ROI',pct(summary.roi)],['OPEN / REVIEW',String(summary.counts.OPEN)+' / '+summary.counts.UNRESOLVED]]){
      const m=E('span');m.append(E('small',label),E('strong',value));stats.append(m);
    }
    box.append(stats,E('p','Hypothetical 1u per selection · Original quotes · Voids '+summary.counts.VOID+' · Separate from personal wagers','hl-note'));
    const link=E('a','Results history & full research archive ›');link.href='./hit-list.html#hit-list-history';box.append(link);
  }
  const cohort=Number(root.dataset.hlLimit)>0?'hit_list':'research';
  for(const item of root.querySelectorAll('.hl-item[data-selection-number]')){
    const record=ledger.records.find(r=>r[cohort]&&r.observations.some(o=>o.run_id===root.dataset.runId&&String(o.selection_number)===item.dataset.selectionNumber));
    item.querySelector('.hl-grade')?.remove();item.querySelector('.hl-settlement')?.remove();
    if(!record)continue;
    const result=resultFor(record,cohort), tag=E('span','RESULT '+result.outcome,'hl-badge hl-grade hl-grade-'+result.outcome.toLowerCase());
    item.querySelector('.hl-badges')?.append(tag);
    const info=E('div',undefined,'hl-settlement');info.append(E('h3','Independent result'),E('p',resultText(record,cohort)),E('p',result.reason));
    if(result.source){const source=E('a','Official NHL box score');source.href=result.source;source.target='_blank';source.rel='noopener';info.append(source);}
    item.querySelector('.hl-analysis')?.prepend(info);
  }
  const history=root.querySelector('[data-hl-history]');
  if(history){
    history.replaceChildren();
    for(const [cohort,title] of [['hit_list','Published Top 3'],['research','All targeted research — including PASS']]){
      const section=E('details',undefined,'hl-history-group');if(cohort==='hit_list')section.open=true;
      const sum=ledger.summary[cohort];section.append(E('summary',title+' · '+sum.record+' · '+units(sum.units)+' · ROI '+pct(sum.roi)));
      const wrap=E('div',undefined,'hl-history-table'), table=E('table'),head=E('thead'),hr=E('tr');
      for(const label of ['Date / Player','Original selection / quote','Actual','Result','Units'])hr.append(E('th',label));head.append(hr);table.append(head);
      const body=E('tbody');
      const records=ledger.records.filter(r=>r[cohort]).slice().reverse();
      for(const record of records){
        const snap=record[cohort],q=snap.evaluation.requested||{}, result=resultFor(record,cohort),tr=E('tr');
        for(const value of [record.date+' · '+(q.player||'Unresolved request'),String(q.side||'').toUpperCase()+' '+(q.threshold??'—')+' '+(q.market||'')+' @ '+price(q.odds)+' '+(q.sportsbook||''),String(result.actual??'—'),result.outcome,units(record.returns?.[cohort]?.units)])tr.append(E('td',value));
        body.append(tr);
      }
      table.append(body);wrap.append(table);section.append(wrap);history.append(section);
    }
    const text=E('a','Download the full grading report');text.href='./data/sel/hit-list/report.txt';history.append(text);
  }
}

async function start(root){
  let ledger=null;
  const paint=()=>{if(ledger)showResults(root,ledger);};
  new MutationObserver(paint).observe(root.querySelector('[data-hl-rows]'),{childList:true});
  async function update(){
    for(let attempt=0;attempt<2;attempt++){
      try{
        const response=await fetch('./data/sel/hit-list/ledger.json?v='+Date.now()+'-'+Math.random().toString(36).slice(2),{cache:'no-store'});
        if(!response.ok)throw Error('Grading feed unavailable');
        const next=await response.json();showResults(root,next);ledger=next;return;
      }catch(error){}
    }
    if(!ledger){const box=root.querySelector('[data-hl-results]');if(box)box.textContent='Results are not available yet. Prop evaluations remain unchanged.';}
  }
  await update();setInterval(()=>{if(document.visibilityState!=='hidden')update();},60000);
}
if(typeof document!=='undefined')document.querySelectorAll('[data-hit-list]').forEach(start);
