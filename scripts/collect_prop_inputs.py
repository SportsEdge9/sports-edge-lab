#!/usr/bin/env python3
"""Convert verified pregame game/player data and an odds snapshot to Prop Machine input.
No network calls: provider adapters must supply sourced, time-stamped records.
The append-only quote ledger also accepts closing snapshots for later grading.
"""
import argparse, datetime as dt, hashlib, json, math, pathlib, os
from publish_prop_machine import stamp, LABELS

def read(p): return json.loads(pathlib.Path(p).read_text())
def dump(p,x): pathlib.Path(p).write_text(json.dumps(x,indent=2,allow_nan=False)+"\n")
def quote_key(q): return tuple(q[k] for k in ("game_id","player_id","market","line","book","side"))
def collect(base,snapshot,now=None):
    now=now or dt.datetime.now(dt.timezone.utc)
    if base.get("synthetic") is not False or snapshot.get("synthetic") is not False or base.get("identity_verified") is not True:
        raise ValueError("verified real input required")
    if base["league"] not in ("NFL","NHL") or snapshot.get("league")!=base["league"]:
        raise ValueError("sport mismatch")
    if not stamp(base["as_of"])<=now or not stamp(snapshot["captured_at"])<=now:
        raise ValueError("future input")
    games={str(g["game_id"]):g for g in base["games"]}; players={str(p["player_id"]):p for p in base["players"]}
    if not games or not players or len(games)!=len(base["games"]) or len(players)!=len(base["players"]): raise ValueError("missing or duplicate IDs")
    gmeta={}
    for gid,g in games.items():
        if not stamp(base["as_of"])<stamp(g["kickoff"]) or stamp(g["kickoff"])<=now or g["home"]==g["away"]:
            raise ValueError("not a pregame slate")
        gmeta[gid]={k:g[k] for k in ("home","away","kickoff")}
    allowed=set(("pass_yds","pass_att","pass_comp","pass_td","rush_yds","rush_att","rec_yds","receptions","anytime_td") if base["league"]=="NFL" else ("sog","goals","assists","points","saves"))
    selected={}
    for raw in snapshot["quotes"]:
        q=dict(raw)
        q["game_id"]=str(q["game_id"]);q["player_id"]=str(q["player_id"])
        if q["game_id"] not in games: continue
        if q["player_id"] not in players: raise ValueError("unknown player ID")
        p=players[q["player_id"]];g=games[q["game_id"]]
        if str(p["game_id"])!=q["game_id"] or p["team"] not in (g["away"],g["home"]): raise ValueError("player/game mismatch")
        if p.get("status") in ("OUT","IR","SCRATCH"): continue
        if q["market"] not in allowed or q["side"] not in ("over","under"): continue
        if q.get("price_verified") is not True or not str(q.get("source","")).startswith("https://") or not q.get("book") or not isinstance(q["odds"],int) or abs(q["odds"])<100 or not isinstance(q["line"],(int,float)) or not math.isfinite(q["line"]) or q["line"]<0:
            raise ValueError("invalid quote")
        t=stamp(q["quote_time"])
        if not t<=stamp(snapshot["captured_at"])<=now or t>=stamp(g["kickoff"]) or (now-t).total_seconds()>7200: raise ValueError("stale or non-pregame quote")
        q.update(player=p["name"],team=p["team"],espn_player_id=p.get("espn_player_id"))
        k=quote_key(q); prev=selected.get(k)
        if prev and stamp(prev["quote_time"])==t and prev!=q: raise ValueError("conflicting same-time quotes")
        if not prev or stamp(prev["quote_time"])<t: selected[k]=q
    if not selected: raise ValueError("no eligible priced props")
    # Keep lines distinct across sportsbooks; do not combine different lines.
    props={}
    for q in selected.values():
        k=(q["player_id"],q["market"],q["line"])
        row=props.setdefault(k,dict(player_id=q["player_id"],market=q["market"],line=q["line"],books={}))
        b=row["books"].setdefault(q["book"],dict(book=q["book"]))
        b[q["side"]]=q["odds"]
        if q.get("open_line") is not None:
            if "open_line" in b and b["open_line"]!=q["open_line"]: raise ValueError("conflicting opening line")
            b["open_line"]=q["open_line"]
    slate=dict(league=base["league"],slate_id=base["slate_id"],games=[dict(g,game_id=k) for k,g in games.items()],players=[dict(p,player_id=k,game_id=str(p["game_id"])) for k,p in players.items()],props=[dict(v,books=list(v["books"].values())) for v in props.values()])
    meta=dict(synthetic=False,identity_verified=True,games=gmeta,quotes=list(selected.values()),input_as_of=base["as_of"],snapshot_captured_at=snapshot["captured_at"])
    return slate,meta

def archive(snapshot,ledger):
    if snapshot.get("synthetic") is not False or snapshot.get("league") not in ("NFL","NHL"): raise ValueError("real snapshot required")
    captured=stamp(snapshot["captured_at"])
    if captured>dt.datetime.now(dt.timezone.utc): raise ValueError("future snapshot")
    for q in snapshot["quotes"]:
        if stamp(q["quote_time"])>captured or q.get("price_verified") is not True or not str(q.get("source","")).startswith("https://"): raise ValueError("unverified snapshot quote")
    raw=json.dumps(snapshot,sort_keys=True,separators=(",",":"),allow_nan=False).encode()
    digest=hashlib.sha256(raw).hexdigest()
    ledger=pathlib.Path(ledger);ledger.mkdir(parents=True,exist_ok=True)
    path=ledger/(digest+".json")
    try:
        with path.open("xb") as f: f.write(raw)
    except FileExistsError:
        if path.read_bytes()!=raw: raise ValueError("archive collision")
    return path

if __name__=="__main__":
    a=argparse.ArgumentParser(description=__doc__)
    a.add_argument("snapshot");a.add_argument("--ledger",required=True);a.add_argument("--base");a.add_argument("--out")
    opt=a.parse_args()
    snap=read(opt.snapshot);path=archive(snap,opt.ledger);print("Snapshot archived:",path)
    if opt.base:
        if not opt.out: a.error("--out required with --base")
        slate,meta=collect(read(opt.base),snap);out=pathlib.Path(opt.out);out.mkdir(parents=True,exist_ok=True)
        dump(out/"slate.json",slate);dump(out/"metadata.json",meta);print("Prepared",len(slate["props"]),"priced markets")
