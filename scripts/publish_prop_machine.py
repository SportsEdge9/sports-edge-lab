"""Publish genuine Prop Machine V1.1 frozen picks from a real slate and verified metadata.
Usage: python scripts/publish_prop_machine.py result.json metadata.json [prop-machine-public.json]
Metadata: {"synthetic":false,"identity_verified":true,"games":{"GAME_ID":{"away":"...","home":"...","kickoff":"ISO timestamp"}},"quotes":[{"game_id":"...","player":"...","player_id":"...","team":"...","espn_player_id":"optional","market":"...","side":"over","line":0.5,"book":"FD","odds":-110,"quote_time":"ISO timestamp","source":"https://...","price_verified":true}]}
The publisher never promotes research to official wagers. Preserve raw inputs and output separately.
"""
import datetime as dt, hashlib, json, math, pathlib, sys
LABELS={"pass_yds":"passing yards","pass_att":"passing attempts","pass_comp":"completions","pass_td":"passing TDs","rush_yds":"rushing yards","rush_att":"rushing attempts","rec_yds":"receiving yards","receptions":"receptions","anytime_td":"anytime TD","sog":"shots on goal","goals":"goals","assists":"assists","points":"points","saves":"saves"}
def stamp(x):
    t=dt.datetime.fromisoformat(x.replace("Z","+00:00"))
    if t.tzinfo is None: raise ValueError("timezone required")
    return t
def publish(result,meta,old):
    f=result.get("frozen",result)
    digest=hashlib.sha256(json.dumps({k:v for k,v in f.items() if k not in ("sha256","frozen_at")},sort_keys=True,separators=(",",":")).encode()).hexdigest()
    if digest!=f["sha256"] or f["engine"]!="SEL Prop Machine v1.1" or f["league"] not in ("NFL","NHL"): raise ValueError("invalid frozen engine result")
    if meta.get("synthetic") is not False or meta.get("identity_verified") is not True or "sample" in str(f.get("slate_id","")).lower(): raise ValueError("real verified slate required")
    frozen=stamp(f["frozen_at"])
    if frozen>dt.datetime.now(dt.timezone.utc): raise ValueError("future freeze")
    if not meta["games"] or any(stamp(g["kickoff"])<=frozen for g in meta["games"].values()): raise ValueError("all slate games must be upcoming at freeze")
    out=[]
    for p in f["picks"]:
        if p["tier"] not in ("WAGER","LEAN") or p["market"] not in LABELS or p["side"] not in ("over","under") or abs(p["line"]%1)!=.5: continue
        game=meta["games"][str(p["game_id"])]
        match=[q for q in meta["quotes"] if all(q.get(k)==v for k,v in {"game_id":str(p["game_id"]),"player":p["player"],"team":p["team"],"market":p["market"],"side":p["side"],"line":p["line"],"book":p["best_book"],"odds":p["best_price"]}.items())]
        if len(match)!=1: raise ValueError("missing or ambiguous matching quote: "+p["player"])
        q=match[0]; qt=stamp(q["quote_time"]); start=stamp(game["kickoff"])
        if q.get("price_verified") is not True or not q["source"].startswith("https://") or not q.get("player_id") or not qt<=frozen<start or (frozen-qt).total_seconds()>7200 or p["team"] not in (game["away"],game["home"]): raise ValueError("invalid quote, player or game metadata")
        if not all(math.isfinite(p[k]) for k in ("model_p","final_p","projection","ev","best_price")) or not 0<p["final_p"]<1 or p["ev"]<=0 or abs(p["best_price"])<100 or int(p["best_price"])!=p["best_price"]: raise ValueError("invalid model result")
        sel=(("Anytime TD — Yes" if p["side"]=="over" else "Anytime TD — No") if p["market"]=="anytime_td" else f'{p["side"].upper()} {p["line"]:g} {LABELS[p["market"]]}')
        out.append(dict(sport=f["league"],engine=f["engine"],synthetic=False,paper_only=True,identity_verified=True,price_verified=True,freeze_sha256=digest,frozen_at=f["frozen_at"],game_id=str(p["game_id"]),away=game["away"],home=game["home"],kickoff=game["kickoff"],player=p["player"],player_id=str(q["player_id"]),espn_player_id=q.get("espn_player_id"),team=p["team"],market=p["market"],side=p["side"],line=p["line"],selection=sel,book=p["best_book"],odds=int(p["best_price"]),quote_time=q["quote_time"],source=q["source"],tier=p["tier"],model_p=p["model_p"],final_p=p["final_p"],projection=p["projection"],ev=p["ev"],cautions=p.get("cautions",[])))
    if old.get("schema")!="SEL_PROP_MACHINE_PUBLIC_V1": raise ValueError("invalid existing feed")
    # Replace only previously published picks for this exact league and slate games.
    ids={str(k) for k in meta["games"]}
    keep=[p for p in old["picks"] if not(p["sport"]==f["league"] and p["game_id"] in ids)]
    return {"schema":"SEL_PROP_MACHINE_PUBLIC_V1","picks":keep+out}
if __name__=="__main__":
    path=pathlib.Path(sys.argv[3] if len(sys.argv)>3 else "prop-machine-public.json")
    read=lambda p:json.loads(pathlib.Path(p).read_text())
    feed=publish(read(sys.argv[1]),read(sys.argv[2]),read(path))
    tmp=path.with_suffix(".tmp");tmp.write_text(json.dumps(feed,indent=2,allow_nan=False)+"\n");tmp.replace(path)
    print("Published",len(feed["picks"]),"paper prop records; commit the feed to main to deploy.")
