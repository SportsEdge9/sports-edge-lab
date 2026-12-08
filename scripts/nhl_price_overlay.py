"""Independent NHL post-publication pricing overlay. Never writes the base feed."""
import json, sys, unicodedata, re, math
from pathlib import Path

def norm(s):
    return re.sub(r'[^a-z0-9]', '', unicodedata.normalize('NFKD',str(s)).encode('ascii','ignore').decode().lower())

def key(r):
    return (r['game'],norm(r['player']),r['market'],float(r['line']),r.get('side','over').lower())

def build(base, snapshot):
    slate=base['nhl_v12_unpriced']
    if snapshot['date']!=slate['date']: raise ValueError('Slate date mismatch')
    rows={key(r):r for r in slate['rows']}
    priority={'fanduel':0,'draftkings':1,'betmgm':2}
    matches={}
    for q in snapshot['quotes']:
        k=key(q)
        if k not in rows or q.get('synthetic') is not False: continue
        if not str(q.get('source','')).startswith('https://') or not q.get('book'): continue
        odds=q.get('odds')
        if type(odds) is not int or abs(odds)<100 or k[3]%1!=0.5: continue
        p=rows[k]['probability']
        if not 0<=p<=1: continue
        profit=odds/100 if odds>0 else -100/odds
        candidate={**{x:q[x] for x in ('game','player','market','line','book','odds','source')},'side':k[4],'probability':p,'break_even':1/(1+profit),'ev':p*profit-(1-p)}
        if q.get('observed_at'): candidate['observed_at']=q['observed_at']
        prev=matches.get(k)
        if prev is None or priority.get(norm(q['book']),9)<priority.get(norm(prev['book']),9): matches[k]=candidate
    return {'schema':'SEL_NHL_PRICE_OVERLAY_V1','date':slate['date'],'rows':list(matches.values()),'matched':len(matches),'total':len(rows)}

if __name__=='__main__':
    base,quotes,out=map(Path,sys.argv[1:])
    if out.resolve() in (base.resolve(),quotes.resolve()): raise ValueError('Output must be separate')
    result=build(json.loads(base.read_text()),json.loads(quotes.read_text()))
    if not result['matched']: raise SystemExit('No exact matches; existing overlay untouched')
    out.write_text(json.dumps(result,indent=2,allow_nan=False)+'\n')
