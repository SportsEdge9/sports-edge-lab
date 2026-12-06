#!/usr/bin/env python3
"""OddsPapi -> Prop Machine V1.3 collector rows. Read-only, private output only.
Home/away orientation is not inferred from participant order. Supply independently
verified fixture mapping for engine ingestion. Smoke mode prints aggregate counts only.
"""
import argparse, collections, datetime as dt, json, math, os, pathlib, re, time, unicodedata, urllib.parse, urllib.request
from urllib.error import HTTPError

BASE="https://api.oddspapi.io/v4/"
BOOKS={"fanduel","draftkings","betmgm","caesars","betrivers","fanatics","espnbet"}
MAP={
"NFL":{"Pass Yards":"pass_yds","Pass Attempts":"pass_att","Pass Completions":"pass_comp","TD Passes":"pass_td","Rush Yards":"rush_yds","Rush Attempts":"rush_att","Receiving Yards":"rec_yds","Receptions":"receptions","TD":"anytime_td"},
"NHL":{"Shots On Goal":"sog","Goals":"goals","Points":"points","Assists":"assists","Saves":"saves","Total Saves":"saves"}}
SPORT={"NFL":("americanfootball","american-football","american football"),"NHL":("icehockey","ice-hockey","ice hockey")}
def now():return dt.datetime.now(dt.timezone.utc)
def parse(t):
    x=dt.datetime.fromisoformat(t.replace("Z","+00:00"))
    if x.tzinfo is None:raise ValueError("missing zone")
    return x
def iso(t):return t.isoformat()
def norm(s):
    s=unicodedata.normalize("NFKD",s).encode("ascii","ignore").decode().lower()
    return re.sub(r"[^a-z]","",re.sub(r"\b(jr|sr|ii|iii|iv)\b\.?","",s))
def get(path,**params):
    k=os.getenv("ODDSPAPI_API_KEY")
    if not k:raise SystemExit("BLOCKED: ODDSPAPI_API_KEY missing")
    try:
        with urllib.request.urlopen(BASE+path+"?"+urllib.parse.urlencode(dict(params,apiKey=k)),timeout=30) as r:return json.load(r)
    except HTTPError as e:raise SystemExit(f"BLOCKED: {path} HTTP {e.code}") from None
    except Exception:raise SystemExit(f"BLOCKED: {path} request failed") from None
def normalize(fixture,payload,cat,league,captured,orientation=None):
    if payload.get("fixtureId")!=fixture["fixtureId"] or payload.get("statusId")!=0 or fixture.get("statusId")!=0 or payload.get("trueStartTime") or parse(fixture["startTime"])<=captured:return []
    if parse(payload["startTime"])!=parse(fixture["startTime"]):return []
    teams=[fixture["participant1Name"],fixture["participant2Name"]]
    if orientation and sorted([orientation["home"],orientation["away"]])!=sorted(teams):raise ValueError("verified fixture participants mismatch")
    rows=[]; diag=collections.Counter()
    for book,b in payload.get("bookmakerOdds",{}).items():
        if book not in BOOKS or b.get("bookmakerIsActive") is not True or b.get("suspended"):continue
        diag["allowed_active_books"]+=1
        for mid,m in b.get("markets",{}).items():
            c=cat.get(str(mid),{})
            if c.get("playerProp") is not True or c.get("sportId")!=fixture["sportId"] or m.get("marketActive") is not True:continue
            diag["active_player_markets"]+=1
            n=c.get("marketName","")
            # Explicit full-game overtime markets only; no milestones or period props.
            prefix="Over Under Player ";suffix=" (incl. overtime)"
            if not(n.startswith(prefix) and n.endswith(suffix)):continue
            market=MAP[league].get(n[len(prefix):-len(suffix)])
            if not market:continue
            diag["supported_markets"]+=1
            try:point=float(c["handicap"])
            except (ValueError,TypeError,KeyError):continue
            if not math.isfinite(point) or point<0 or (market=="anytime_td" and point!=0.5):continue
            outcomes={str(o["outcomeId"]):o["outcomeName"].lower() for o in c.get("outcomes",[])}
            for oid,o in m.get("outcomes",{}).items():
                side={"over":"over","under":"under"}.get(outcomes.get(str(oid)))
                if not side:continue
                diag["recognized_outcomes"]+=1
                for pid,p in o.get("players",{}).items():
                    if p.get("active") is not True or not p.get("playerName") or p.get("exchangeMeta"):continue
                    diag["active_player_sides"]+=1
                    diag["mainLine_"+str(p.get("mainLine"))]+=1
                    # OddsPapi can mark every quote false. Preserve exact alternate lines;
                    # never reinterpret false as a verified main line.
                    try:
                        change=parse(p["changedAt"]);price=int(p["priceAmerican"])
                        if not 0<=(captured-change).total_seconds()<=7200 or abs(price)<100:
                            diag["stale_or_bad_price"]+=1;continue
                        diag["fresh_sides"]+=1
                    except (ValueError,KeyError,TypeError):continue
                    rows.append(dict(event_id=str(fixture["fixtureId"]),commence_time=fixture["startTime"],home=orientation["home"] if orientation else None,away=orientation["away"] if orientation else None,participant1=teams[0],participant2=teams[1],book=book,market=market,player=p["playerName"],player_key=norm(p["playerName"]),provider_player_id=str(pid),side=side,point=point,price=price,last_update=iso(change),bookmaker_changed_at=p.get("bookmakerChangedAt"),snapshot_ts=iso(captured),captured_at=iso(captured),provider="OddsPapi",main_line=p.get("mainLine") is True,line_status="PROVIDER_MAIN" if p.get("mainLine") is True else "ALTERNATE_OR_UNSPECIFIED",market_id=str(mid),outcome_id=str(oid)))
    # Accept only uniquely matched, same-line two-sided quotes.
    groups=collections.defaultdict(list)
    for r in rows:groups[(r["event_id"],r["book"],r["provider_player_id"],r["market"],r["point"])].append(r)
    print(league,"normalization diagnostics",json.dumps(diag,sort_keys=True))
    return [r for rs in groups.values() if len(rs)==2 and {x["side"] for x in rs}=={"over","under"} and len({x["player_key"] for x in rs})==1 for r in rs]
def main():
    a=argparse.ArgumentParser(description=__doc__);a.add_argument("--league",choices=["NFL","NHL"],action="append");a.add_argument("--hours",type=int,default=36);a.add_argument("--max-games",type=int,default=1);a.add_argument("--verified-events",type=pathlib.Path);a.add_argument("--store",type=pathlib.Path);a=a.parse_args()
    if not 1<=a.hours<=36 or not 1<=a.max_games<=20:raise SystemExit("invalid bounds")
    if bool(a.store)!=bool(a.verified_events):raise SystemExit("private store requires verified event mapping")
    mapping=json.loads(a.verified_events.read_text()) if a.verified_events else {}
    sports=get("sports");cat={str(m["marketId"]):m for m in get("markets")}
    failed=[]
    for league in a.league or ("NFL","NHL"):
        sport=next((s for s in sports if str(s.get("slug","")).lower() in SPORT[league] or str(s.get("sportName","")).lower() in SPORT[league]),None)
        if not sport:raise SystemExit("sport missing")
        t=now();fs=get("fixtures",sportId=sport["sportId"],statusId=0,hasOdds="true",**{"from":iso(t),"to":iso(t+dt.timedelta(hours=a.hours))})
        fs=[f for f in fs if str(f.get("tournamentName","")).strip().upper()==league or str(f.get("tournamentSlug","")).lower()==league.lower()]
        fs=sorted(fs,key=lambda x:x["startTime"]);rows=[]
        for f in fs[:a.max_games]:
            orient=mapping.get(str(f["fixtureId"]))
            if a.store and (not orient or orient.get("league")!=league or orient.get("verified") is not True or not orient.get("official_game_id") or not str(orient.get("source","")).startswith("https://")):continue
            payload=get("odds",fixtureId=f["fixtureId"],oddsFormat="american",verbosity=3)
            captured=now();rr=normalize(f,payload,cat,league,captured,orient);rows.extend(rr)
            time.sleep(2.1)
        counts=collections.Counter(r["market"] for r in rows)
        print(league,"eligible fixtures",len(fs),"paired normalized quote rows",len(rows),"books",len({r["book"] for r in rows}),"markets",json.dumps(counts,sort_keys=True))
        if not rows:failed.append(league);continue
        if a.store:
            path=a.store/league/"snapshots.jsonl";path.parent.mkdir(parents=True,exist_ok=True)
            with path.open("a") as fh:
                for r in rows:fh.write(json.dumps(r)+"\n")
    if failed:raise SystemExit("BLOCKED: no fresh paired exact-line quotes for "+",".join(failed))
if __name__=="__main__":main()
