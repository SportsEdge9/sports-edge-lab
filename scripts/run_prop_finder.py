#!/usr/bin/env python3
"""Run an unchanged Prop Machine V1.1 slate, archive it, and update Prop Finder.
Requires Python 3.10+, numpy, an extracted official engine, and verified real slate metadata.
Use --publish to push ONLY the public feed from a clean authenticated main checkout.
"""
import argparse, datetime as dt, hashlib, json, pathlib, subprocess, sys
from publish_prop_machine import publish, stamp

def read(path):
    return json.loads(pathlib.Path(path).read_text())

def git(root,*args):
    return subprocess.check_output(["git","-C",str(root),*args],text=True).strip()

def validate(slate,meta):
    if meta.get("synthetic") is not False or meta.get("identity_verified") is not True:
        raise ValueError("verified real slate required")
    if "sample" in str(slate.get("slate_id","")).lower() or "fictional" in str(slate.get("_note","")).lower():
        raise ValueError("sample slate prohibited")
    if slate.get("league") not in ("NFL","NHL") or not slate.get("slate_id"):
        raise ValueError("league and slate ID required")
    games={str(g["game_id"]):g for g in slate["games"]}
    if not games or len(games)!=len(slate["games"]) or set(games)!=set(meta["games"]):
        raise ValueError("game IDs do not match")
    now=dt.datetime.now(dt.timezone.utc)
    for k,g in games.items():
        m=meta["games"][k]
        if any(g[t]!=m[t] for t in ("away","home")) or stamp(m["kickoff"])<=now:
            raise ValueError("game mismatch or already started")
    players={str(p["player_id"]):p for p in slate["players"]}
    if len(players)!=len(slate["players"]) or not players:
        raise ValueError("duplicate or missing player IDs")
    if any("sample" in p["name"].lower() for p in players.values()):
        raise ValueError("sample player prohibited")
    for prop in slate["props"]:
        pl=players[str(prop["player_id"])]
        if str(pl["game_id"]) not in games or pl["team"] not in (games[str(pl["game_id"])]["away"],games[str(pl["game_id"])]["home"]):
            raise ValueError("player/game mismatch")
        for b in prop["books"]:
            for side in ("over","under"):
                if b.get(side) is None: continue
                matches=[q for q in meta["quotes"] if all(q.get(k)==v for k,v in dict(game_id=str(pl["game_id"]),player=pl["name"],team=pl["team"],player_id=str(pl["player_id"]),market=prop["market"],line=prop["line"],book=b["book"],side=side,odds=b[side]).items())]
                if len(matches)!=1: raise ValueError("missing/ambiguous quote for "+pl["name"])
                q=matches[0]; t=stamp(q["quote_time"])
                if q.get("price_verified") is not True or not q.get("source","").startswith("https://") or not 0<=(now-t).total_seconds()<=7200:
                    raise ValueError("unverified or stale quote")

def run(slate,meta,engine,feed,archive):
    validate(slate,meta)
    sys.path.insert(0,str(engine.resolve()))
    from propmachine.runner import run_slate,card
    res=run_slate(slate)
    digest=res["frozen"]["sha256"]
    target=archive/digest
    target.mkdir(parents=True,exist_ok=False)
    for name,obj in (("slate.json",slate),("metadata.json",meta),("result.json",res)):
        (target/name).write_text(json.dumps(obj,indent=2,allow_nan=False)+"\n")
    (target/"card.md").write_text(card(res))
    nextfeed=publish(res,meta,read(feed))
    tmp=feed.with_suffix(".tmp")
    tmp.write_text(json.dumps(nextfeed,indent=2,allow_nan=False)+"\n")
    tmp.replace(feed)
    print("Frozen",digest,"; archived",target,"; public records",len(nextfeed["picks"]))
    return digest

def main():
    ap=argparse.ArgumentParser(description=__doc__)
    ap.add_argument("slate",type=pathlib.Path);ap.add_argument("metadata",type=pathlib.Path)
    ap.add_argument("--engine",type=pathlib.Path,required=True);ap.add_argument("--archive",type=pathlib.Path,required=True)
    ap.add_argument("--publish",action="store_true")
    a=ap.parse_args()
    root=pathlib.Path(__file__).resolve().parents[1]; feed=root/"prop-machine-public.json"
    if a.publish:
        if git(root,"branch","--show-current")!="main" or git(root,"status","--porcelain"):
            raise ValueError("clean main checkout required")
        git(root,"pull","--ff-only","origin","main")
    # Keep raw evidence outside the public site repository.
    if a.archive.resolve().is_relative_to(root): raise ValueError("archive must be outside website repo")
    digest=run(read(a.slate),read(a.metadata),a.engine,feed,a.archive.resolve())
    if a.publish:
        if git(root,"status","--porcelain","--","prop-machine-public.json"):
            git(root,"add","--","prop-machine-public.json")
            git(root,"commit","-m","Publish Prop Machine paper slate "+digest[:12],"--","prop-machine-public.json")
            git(root,"push","origin","HEAD:main")
            print("Public feed pushed to main; site deployment follows.")
        else: print("No public feed changes.")
    return digest

if __name__=="__main__":
    main()
