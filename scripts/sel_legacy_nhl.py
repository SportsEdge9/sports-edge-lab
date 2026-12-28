"""Feed the existing NHL pages (schedule, pregame centers, homepage) from the new engine results.

Reads  data/sel/nhl/latest.json (+ data/sel/nhl/writeups/latest.json when it is for the same day)
Writes nhl-schedule-data.js     today's slate, in the format nhl-schedule.html / nhl-pregame.html read
       nhl-public-reports.json  one SEL_NHL_REPORT_V1 report per game today (other days kept as they are)

Engine numbers are copied, never recalculated. Run by the import and write-up workflows.
"""
from __future__ import annotations

import json
import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parents[1]
FEED = ROOT / "data" / "sel" / "nhl" / "latest.json"
NOTES = ROOT / "data" / "sel" / "nhl" / "writeups" / "latest.json"
REPORTS = ROOT / "nhl-public-reports.json"
SCHEDULE = ROOT / "nhl-schedule-data.js"
TEAMS = set("ANA BOS BUF CAR CBJ CGY CHI COL DAL DET EDM FLA LAK MIN MTL NJD NSH NYI NYR OTT PHI PIT SEA SJS STL TBL TOR "
            "UTA VAN VGK WPG WSH".split())
MARKETS = {"sog": "Shots on goal", "points": "Points", "goals": "Goals", "assists": "Assists", "saves": "Saves"}
SECTION_KEYS = {"rink", "lineup", "market", "bowman", "ice", "cross", "chet", "audit"}


def pct(p):
    return "—" if p is None else f"{p * 100:.1f}%"


def odds(o):
    return "—" if o is None else (f"+{o}" if o > 0 else str(o))


def fair_american(p):
    """Price that matches a probability (display conversion of the engine's own probability)."""
    if not p or p <= 0 or p >= 1:
        return None
    return round(-100 * p / (1 - p)) if p >= 0.5 else round(100 * (1 - p) / p)


def book_line(rows, label, signed=True):
    """Current price from FanDuel (else DraftKings) for one side of a market."""
    rows = rows or []
    r = next((x for x in rows if x.get("book") == "fanduel"), None) or (rows[0] if rows else None)
    if not r or r.get("odds") is None:
        return None
    ln = r.get("line")
    ln_txt = "" if ln is None else " " + (("+" if ln > 0 else "") + str(ln) if signed else str(abs(ln)))
    return f"{label}{ln_txt} {odds(r['odds'])} ({r.get('book')})"


BOWMAN_LABELS = {  # write-up line label -> field the pregame Bowman's Best page reads
    "FIVE-ON-FIVE": "fiveOnFive", "5V5": "fiveOnFive", "SPECIAL TEAMS": "specialTeams", "GOALTENDING": "goaltendingAnalysis",
    "GOALIES": "goaltendingAnalysis", "PERSONNEL": "personnel", "LINEUP NEWS": "personnel", "INJURIES": "personnel",
    "FORWARD LINES": "forwardLines", "RECENT FORM": "form", "FORM": "form", "REST AND TRAVEL": "rest", "REST": "rest",
    "SITUATION": "rest", "GAME WITHIN THE GAME": "gameWithinGame", "TACTICAL BATTLE": "gameWithinGame", "EDGE": "gameWithinGame",
    "PLAYERS TO WATCH": "playersToWatch", "RISKS": "risks", "RISK": "risks", "WHAT COULD GO WRONG": "risks",
    "UPSET / RISK FACTORS": "risks", "VERDICT": "recommendation",
}


def bowman_from(note):
    out, rest = {}, []
    for line in note["text"].replace("\\*", "*").split("\n"):
        k, sep, v = line.partition(":")
        if sep and k.strip().upper() in ("ENGINE", "ENGINE PICK"):
            continue
        key = BOWMAN_LABELS.get(k.strip().upper()) if sep else None
        if key and v.strip():
            v = v.strip()
            if key == "gameWithinGame":
                out[key] = {"advantage": (out.get(key, {}).get("advantage", "") + " " + v).strip()}
            else:
                out[key] = (out.get(key, "") + " " + v).strip()
        elif line.strip():
            rest.append(line.strip())
    summary = " ".join(rest)
    if summary:
        out.setdefault("gameWithinGame", {"advantage": summary})
    v = note.get("verdict") or ""
    r = out.get("recommendation") or ""
    rec = r if r.upper().startswith(v.upper()) else (v + (" — " + r if r else "")).strip(" —")
    out["recommendation"] = rec or summary or None
    out["verdict"] = note.get("verdict")
    out["matchup"] = summary or None
    return {k: v for k, v in out.items() if v}


def play_label(p):
    if p["market"] == "ml":
        return f"{p['team']} ML"
    return f"{p['team']} {'+' if (p.get('line') or 0) > 0 else ''}{p.get('line')}"


def report_for(feed, g, note, props, prop_notes=()):
    away, home = g["away"], g["home"]
    pick = g.get("engine_pick")
    ml = g.get("ml_win_prob") or {}
    pick_side = "away" if pick == away else "home"
    pl = g.get("puckline") or {}
    pl_side = max(pl, key=lambda s: pl[s].get("cover_prob") or 0) if pl else None
    pl_text = f"{away if pl_side == 'away' else home} {'+' if pl[pl_side]['line'] > 0 else ''}{pl[pl_side]['line']}" if pl_side else None
    plays = [p for p in feed["plays"] if p["game_id"] == g["game_id"]]
    tiers = {p["tier"] for p in plays}
    decision = "WAGER" if "WAGER" in tiers else "LEAN" if "LEAN" in tiers else "PASS"
    play_lines = [f"{p['tier']}: {play_label(p)} {odds(p.get('price'))} ({p.get('book')}) · engine {pct(p.get('model_prob'))}"
                  f" / market {pct(p.get('market_prob'))} · EV {p['ev'] * 100:+.1f}%" for p in plays if p.get("ev") is not None]
    engine_line = (f"S1-R pick {pick} · {g.get('rating') or ''} {'★' * (g.get('stars') or 0)} · win {away} {pct(ml.get('away'))}"
                   f" / {home} {pct(ml.get('home'))} · projected total {g.get('projected_total')}")
    reason = "; ".join(play_lines) if play_lines else "No priced edge today: engine pick shown for direction only."
    goalies = g.get("probable_goalies") or {}
    game_props = [p for p in props if p.get("game_id") == g["game_id"]]
    report_text = "\n".join([f"{away} at {home} — {engine_line}.", *play_lines,
                             *(["", "Research" + (f" ({note['verdict']})" if note.get("verdict") else "") + ":", note["text"]] if note else [])])
    market = {"markets": [{
        "selection": play_label(p), "market": "ML" if p["market"] == "ml" else "PL", "referenceOdds": p.get("price"),
        "book": p.get("book"), "probability": p.get("model_prob"), "marketProbability": p.get("market_prob"),
        "estimatedEV": p.get("ev"), "fairOdds": p.get("fair_odds"), "decision": p["tier"], "executable": False,
    } for p in plays]}
    lines = g.get("market") or {}
    ml_txt = " / ".join(x for x in (book_line(lines.get("away_ml"), away + " ML"), book_line(lines.get("home_ml"), home + " ML")) if x)
    pl_txt = " / ".join(x for x in (book_line(lines.get("away_pl"), away), book_line(lines.get("home_pl"), home)) if x)
    tot_txt = " / ".join(x for x in (book_line(lines.get("total_over"), "Over", False), book_line(lines.get("total_under"), "Under", False)) if x)
    if ml_txt:
        market["moneyline"] = ml_txt
    if pl_txt:
        market["puckLine"] = pl_txt
    if tot_txt:
        market["total"] = tot_txt
    if lines:
        market["openVsCurrent"] = {k: [f"{r['book']}: {odds(r.get('open_odds'))} → {odds(r.get('odds'))}"
                                       + (f" ({r['line']})" if r.get("line") is not None else "") for r in v]
                                   for k, v in lines.items() if k in ("away_ml", "home_ml", "away_pl", "home_pl")}
    sections = {
        "rink": {"engine": engine_line, "puckDrop": g.get("puck_drop_utc")},
        "lineup": {"goalies": [{"team": away, "playerName": goalies.get("away"), "status": "unconfirmed"},
                               {"team": home, "playerName": goalies.get("home"), "status": "unconfirmed"}]},
        "market": market,
        "chet": {"decision": decision, "units": 0, "ml": f"{pick} ML" if pick else None, "pl": pl_text,
                 "bestEdge": (f"{top['tier']}: {play_label(top)} {odds(top.get('price'))}" if (top := max(plays, key=lambda p: (p['tier'] == 'WAGER', p.get('ev') or 0), default=None))
                              else f"No priced edge · engine pick {pick}"),
                 "reason": reason, "verdict": note.get("verdict") if note else None},
        "audit": {"status": "Engine output from the automated pipeline (" + feed["engines"]["games"] + ")"},
    }
    if note:
        sections["bowman"] = bowman_from(note)
    if game_props:
        def note_for(p):
            ns = [n for n in prop_notes if p["player"].lower() in n.lower()]
            return next((n for n in ns if re.search(r"(^|[^0-9.])" + re.escape(str(p["line"])) + r"([^0-9]|$)", n)),
                        ns[0] if len(ns) == 1 else None)
        label = lambda p: f"{p['player']} ({p['team']}) {p['side'].upper()} {p['line']} {MARKETS.get(p['market'], p['market'])} {odds(p.get('price'))}"
        ranked = sorted(game_props, key=lambda p: (p["tier"] != "WAGER", -(p.get("ev") or 0)))
        sections["ice"] = {
            "topProps": [f"{p['tier']}: {label(p)} · EV {p['ev'] * 100:+.1f}%" for p in ranked[:3]],
            "methodology": f"{feed['engines']['props']}: player projections from recent and season form, matched to "
                           "DraftKings/FanDuel prices; engine probability blended with the market before EV.",
            "market": "Prices as collected at the engine run; check the current price before acting. "
                      "Opposing goalies are unconfirmed until announced.",
            "players": [{"playerName": p["player"], "playerId": str(p.get("player_id") or ""), "team": p["team"],
                         "market": MARKETS.get(p["market"], p["market"]), "selection": f"{p['side'].upper()} {p['line']}",
                         "price": f"{odds(p.get('price'))} ({p.get('book')})", "projection": p.get("projection"),
                         "engineProbability": pct(p.get("model_prob")), "marketProbability": pct(p.get("market_prob")),
                         "ev": f"{p['ev'] * 100:+.1f}%", "tier": p["tier"], "cautions": "; ".join(p.get("cautions") or []) or None,
                         "research": note_for(p)} for p in ranked],
        }
    assert set(sections) <= SECTION_KEYS
    engines = {"s1r": {"status": "automated pipeline", "engine": feed["engines"]["games"], "rating": g.get("rating"),
                       "stars": g.get("stars"), "projectedTotal": g.get("projected_total"), "puckline": pl,
                       "fairMoneyline": f"{pick} {odds(fair_american(ml.get(pick_side)))}" if pick else None,
                       "frozen": {"asOf": feed["generated_utc"], "awayWinProbability": ml.get("away"), "winner": pick,
                                  "projectedTotal": g.get("projected_total"),
                                  "fairMoneyline": f"{pick} {odds(fair_american(ml.get(pick_side)))}" if pick else None,
                                  "scope": "S1-R engine output"}}}
    if plays:
        engines["nhl002"] = {"pairedMarkets": market["markets"]}
    return {
        "sport": "NHL", "phase": "final_review", "embargo_released": True, "synthetic": False,
        "identity_verified": True, "game_id": g["game_id"], "game_date": feed["date"], "away": away, "home": home,
        "kickoff": g.get("puck_drop_utc"), "as_of": feed["generated_utc"], "paper_only": True, "wager_gate_passed": False,
        "source": "sel-daily",
        "summary": {"away_score": None, "home_score": None, "ml": pick, "pl": pl_text,
                    "win_probability": ml.get(pick_side), "pl_probability": pl[pl_side]["cover_prob"] if pl_side else None,
                    "probability_status": "engine", "decision": decision, "units": 0, "reason": reason},
        "homepage": {"featured": False, "lock": False},
        "engines": engines, "sections": sections, "report": report_text,
    }


def main() -> int:
    if not FEED.exists():
        print("no NHL feed")
        return 0
    feed = json.loads(FEED.read_text())
    notes, prop_notes = {}, []
    if NOTES.exists():
        w = json.loads(NOTES.read_text())
        if w.get("date") == feed["date"]:
            notes = {x["matchup"]: x for x in w.get("games", [])}
            if not notes or any(g["matchup"] in notes for g in feed["games"]):     # a write-up saved after midnight can be dated today but cover last night
                prop_notes = w.get("prop_notes", [])
    games = [g for g in feed["games"] if g["away"] in TEAMS and g["home"] in TEAMS and g.get("puck_drop_utc")]

    # 1. schedule snapshot read by nhl-schedule.html and nhl-pregame.html
    snap = {"source": "https://api-web.nhle.com/v1/schedule/" + feed["date"],
            "description": f"NHL slate for {feed['date']} from the automated engine pipeline; no live scores.",
            "dates": [feed["date"]],
            "games": [{"id": g["game_id"], "time": g["puck_drop_utc"].replace("Z", ".000Z") if g["puck_drop_utc"].endswith("Z") else g["puck_drop_utc"],
                       "away": g["away"], "home": g["home"], "state": "SCHEDULED", "awayScore": None, "homeScore": None}
                      for g in games]}
    SCHEDULE.write_text("/* Today's NHL slate, rebuilt automatically from the engine feed (scripts/sel_legacy_nhl.py). */\n"
                        "const SEL_NHL_SCHEDULE_SNAPSHOT = " + json.dumps(snap, indent=2) + ";\n")

    # 2. game reports read by the pregame centers, schedule and homepage
    data = json.loads(REPORTS.read_text()) if REPORTS.exists() else {"schema": "SEL_NHL_REPORT_V1", "reports": []}
    new = [report_for(feed, g, notes.get(f"{g['away']} @ {g['home']}"), feed.get("props", []), prop_notes) for g in games]
    replace = {(r["game_date"], r["away"], r["home"]) for r in new} | {r["game_id"] for r in new}
    kept = [r for r in data["reports"] if (r.get("game_date"), r.get("away"), r.get("home")) not in replace
            and r.get("game_id") not in replace]
    data["reports"] = kept + new
    REPORTS.write_text(json.dumps(data, indent=1, ensure_ascii=False) + "\n")
    print(f"NHL {feed['date']}: schedule {len(games)} games, reports {len(new)} (kept {len(kept)} older)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
