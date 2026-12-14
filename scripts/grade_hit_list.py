"""Independent Hit List settlement from official NHL box scores; no engine imports."""
from __future__ import annotations

import argparse
import copy
from concurrent.futures import ThreadPoolExecutor
import datetime as dt
import hashlib
import json
import math
from pathlib import Path
import re
import unicodedata
import urllib.request
import uuid

ROOT = Path(__file__).resolve().parents[1]
INPUT = ROOT / "data/sel/targeted-props/nhl"
OUTPUT = ROOT / "data/sel/hit-list"
SCHEMA = "SEL_HIT_LIST_LEDGER_V1"
TIERS = {"WAGER": 0, "LEAN": 1}
FINAL = {"OFF", "FINAL"}


def digest(value):
    return hashlib.sha256(json.dumps(value, sort_keys=True, separators=(",", ":")).encode()).hexdigest()


def normalized(value):
    return re.sub(r"[^a-z0-9]", "", unicodedata.normalize("NFKD", str(value)).encode("ascii", "ignore").decode().lower())


def numeric(value):
    return type(value) in (int, float) and math.isfinite(value)


def identity(date, result):
    q = result.get("requested", {})
    if not isinstance(q, dict):
        q = {"invalid_request": q}
    # Repricing/reordering the same side/line never creates another hypothetical bet.
    key = [date, str(result.get("game_id", "")), str(result.get("player_id") or normalized(q.get("player", ""))),
           q.get("market"), q.get("side"), float(q["threshold"]) if numeric(q.get("threshold")) else str(q)]
    return digest(key)[:24]


def empty_ledger():
    return {"schema": SCHEMA, "sport": "NHL", "basis": "Hypothetical 1u risk per selection; original submitted quotes; not personal wagers",
            "records": [], "summary": {}, "updated_utc": None}


def ingest(ledger, feed, observed_at, source):
    if feed.get("sport") != "NHL" or feed.get("official_daily_card") is not False or not isinstance(feed.get("results"), list):
        raise ValueError("Not an independent targeted feed")
    date, run = feed["date"], str(feed["run_id"])
    ranked = sorted((r for r in feed["results"] if r.get("status") == "EVALUATED" and r.get("tier") in TIERS),
                    key=lambda r: (TIERS[r["tier"]], -r["ev"] if numeric(r.get("ev")) else math.inf,
                                   -r["final_probability"] if numeric(r.get("final_probability")) else math.inf, r["selection_number"]))[:3]
    ranks = {r["selection_number"]: i + 1 for i, r in enumerate(ranked)}
    known = {r["id"]: r for r in ledger["records"]}
    for result in feed["results"]:
        key = identity(date, result)
        snapshot = {"run_id": run, "date": date, "observed_utc": observed_at, "source": source,
                    "source_run_url": feed.get("run_url"), "evaluation": copy.deepcopy(result)}
        if key not in known:
            record = {"id": key, "date": date, "research": snapshot, "hit_list": None, "observations": [],
                      "settlement": {"outcome": "OPEN", "actual": None, "reason": "Awaiting an official final box score"},
                      "hit_list_settlement": {"outcome": "OPEN", "actual": None, "reason": "Awaiting an official final box score"}, "corrections": []}
            ledger["records"].append(record)
            known[key] = record
        record = known[key]
        observation = {"run_id": run, "selection_number": result["selection_number"], "evaluation_sha256": digest(result), "source": source}
        # latest.json and its per-run archive describe the same observation.
        if not any(o["run_id"] == run and o["selection_number"] == result["selection_number"] for o in record["observations"]):
            record["observations"].append(observation)
        if record["hit_list"] is None and result["selection_number"] in ranks:
            snapshot["rank"] = ranks[result["selection_number"]]
            record["hit_list"] = copy.deepcopy(snapshot)


def fetch_box(game_id):
    if not re.fullmatch(r"\d{10}", str(game_id)):
        raise ValueError("Missing official game identity")
    url = "https://api-web.nhle.com/v1/gamecenter/" + str(game_id) + "/boxscore"
    last = None
    for _ in range(2):
        try:
            request = urllib.request.Request(url + "?v=" + uuid.uuid4().hex, headers={"User-Agent": "Mozilla/5.0 (compatible; SEL-Hit-List/1.0)", "Cache-Control": "no-cache"})
            with urllib.request.urlopen(request, timeout=20) as response:
                box = json.load(response)
            if str(box.get("id")) != str(game_id):
                raise ValueError("Official box score game identity mismatch")
            return box
        except Exception as error:
            last = error
    raise RuntimeError(str(last))


def seconds(toi):
    if not isinstance(toi, str) or not re.fullmatch(r"\d+:\d{2}", toi):
        return None
    minutes, sec = map(int, toi.split(":"))
    return minutes * 60 + sec if sec < 60 else None


def settle(snapshot, box):
    r, q = snapshot["evaluation"], snapshot["evaluation"].get("requested", {})
    def outcome(state, reason, actual=None):
        return {"outcome": state, "actual": actual, "reason": reason}
    if r.get("status") != "EVALUATED" or not isinstance(q, dict):
        return outcome("UNRESOLVED", "Original request was not evaluated; no result inferred")
    if str(box.get("id")) != str(r.get("game_id")):
        return outcome("UNRESOLVED", "Official game identity mismatch")
    if box.get("gameScheduleState") in {"CNCL", "CANCELED", "CANCELLED"}:
        return outcome("VOID", "Official game cancellation")
    if box.get("gameState") not in FINAL:
        return outcome("OPEN", "Awaiting an official final box score")
    if box.get("limitedScoring") is True or (numeric(box.get("periodDescriptor", {}).get("number")) and box["periodDescriptor"]["number"] < 3):
        return outcome("UNRESOLVED", "Limited or shortened official game; settlement needs review")
    teams = {box.get(k, {}).get("abbrev") for k in ("awayTeam", "homeTeam")}
    if r.get("team") not in teams:
        return outcome("UNRESOLVED", "Published team does not match the official game")
    matches = []
    for side in ("awayTeam", "homeTeam"):
        for group in ("forwards", "defense", "goalies"):
            for player in box.get("playerByGameStats", {}).get(side, {}).get(group, []):
                if str(player.get("playerId")) == str(r.get("player_id")):
                    matches.append((box.get(side, {}).get("abbrev"), group, player))
    if len(matches) != 1:
        return outcome("UNRESOLVED", "Player missing or ambiguous in final box score; DNP is not confirmed")
    team, group, player = matches[0]
    requested_name = str(q.get("player", "")).split()
    official_name = normalized(player.get("name", {}).get("default", ""))
    allowed_names = {normalized(q.get("player", ""))}
    if len(requested_name) > 1:
        allowed_names.add(normalized(requested_name[0])[:1] + normalized("".join(requested_name[1:])))
    if team != r.get("team") or not requested_name or not official_name or official_name not in allowed_names:
        result = outcome("UNRESOLVED", "Player ID/name/team conflict; requires review")
        result["identity_evidence"] = {"expected_player": q.get("player"), "expected_id": r.get("player_id"), "expected_team": r.get("team"), "official_name": player.get("name", {}).get("default"), "official_id": player.get("playerId"), "official_team": team}
        return result
    played = seconds(player.get("toi"))
    if played is None:
        return outcome("UNRESOLVED", "Participation not confirmed by official time on ice")
    market = q.get("market")
    book = normalized(q.get("sportsbook", ""))
    if market == "saves":
        if group != "goalies" or type(player.get("starter")) is not bool:
            return outcome("UNRESOLVED", "Goalie starting status not confirmed")
        if not player["starter"]:
            return outcome("VOID", "Goalie did not start (FD/DK standard full-game goalie action rule)") if book in {"fanduel", "fd", "draftkings", "dk"} else outcome("UNRESOLVED", "Non-starting goalie: sportsbook action rule requires review")
    if played == 0 and book in {"fanduel", "fd"}:
        return outcome("VOID", "No time on ice: FanDuel full-game player action requirement")
    if played == 0 and book not in {"draftkings", "dk"}:
        return outcome("UNRESOLVED", "No time on ice: sportsbook action rule requires review")
    actual = player.get(market)
    if market == "points" and not numeric(actual) and numeric(player.get("goals")) and numeric(player.get("assists")):
        actual = player["goals"] + player["assists"]
    if market == "saves" and not numeric(actual):
        m = re.fullmatch(r"(\d+)/(\d+)", str(player.get("saveShotsAgainst", "")))
        actual = int(m[1]) if m else None
    if market not in {"sog", "points", "assists", "goals", "saves"} or not numeric(actual) or actual < 0 or int(actual) != actual:
        return outcome("UNRESOLVED", "Required official statistic missing or invalid")
    if not numeric(q.get("threshold")) or q.get("side") not in {"over", "under"}:
        return outcome("UNRESOLVED", "Invalid original threshold or side")
    if actual == q["threshold"]:
        result = outcome("PUSH", "Official statistic equals the original line", actual)
    else:
        result = outcome("WIN" if (actual > q["threshold"]) == (q["side"] == "over") else "LOSS", "Official final NHL statistic", actual)
    result["participation"] = {"player_id": player["playerId"], "name": player["name"]["default"], "team": team, "toi": player["toi"], "starter": player.get("starter")}
    return result


def returns(outcome, price):
    if outcome == "VOID":
        return {"units": 0.0, "risk_units": 0.0}
    if outcome not in {"WIN", "LOSS", "PUSH"} or type(price) not in (int, float) or not math.isfinite(price) or abs(price) < 100:
        return {"units": None, "risk_units": None}
    units = 0 if outcome == "PUSH" else -1 if outcome == "LOSS" else price / 100 if price > 0 else 100 / abs(price)
    return {"units": round(units, 4), "risk_units": 1.0}


def refresh(ledger, boxes, observed_at):
    for record in ledger["records"]:
        r = record["research"]["evaluation"]
        box = boxes.get(str(r.get("game_id")))
        if not isinstance(box, dict):
            continue  # Source outages never overwrite a saved settlement.
        for cohort, field in [("research", "settlement"), ("hit_list", "hit_list_settlement")]:
            if record[cohort] is None:
                continue
            result = settle(record[cohort], box)
            old = record[field]
            # Never downgrade a verified final result on an incomplete later response.
            if old["outcome"] in {"WIN", "LOSS", "PUSH", "VOID"} and result["outcome"] in {"OPEN", "UNRESOLVED"}:
                continue
            comparison = lambda x: {k: v for k, v in x.items() if k not in {"verified_utc", "source", "box_sha256"}}
            if comparison(old) != result:
                if old["outcome"] in {"WIN", "LOSS", "PUSH", "VOID"}:
                    record["corrections"].append({"cohort": cohort, "previous": copy.deepcopy(old)})
                result.update({"verified_utc": observed_at, "source": "https://api-web.nhle.com/v1/gamecenter/" + str(r.get("game_id")) + "/boxscore", "box_sha256": digest(box)})
                record[field] = result


def cohort_rows(ledger, cohort):
    rows = []
    for record in ledger["records"]:
        snap = record[cohort]
        if snap is None:
            continue
        result = copy.deepcopy(record["hit_list_settlement" if cohort == "hit_list" else "settlement"])
        q = snap["evaluation"].get("requested", {})
        result.update(returns(result["outcome"], q.get("odds") if isinstance(q, dict) else None))
        rows.append({"id": record["id"], "date": record["date"], "snapshot": snap, "result": result})
    return rows


def summarize(rows):
    counts = {k: sum(r["result"]["outcome"] == k for r in rows) for k in ("WIN", "LOSS", "PUSH", "VOID", "OPEN", "UNRESOLVED")}
    priced = [r for r in rows if r["result"]["risk_units"] is not None]
    risk = sum(r["result"]["risk_units"] for r in priced)
    units = round(sum(r["result"]["units"] for r in priced), 4)
    decisions = counts["WIN"] + counts["LOSS"]
    return {"tracked": len(rows), "counts": counts, "record": str(counts["WIN"]) + "-" + str(counts["LOSS"]) + "-" + str(counts["PUSH"]),
            "units": units, "risk_units": risk, "roi": units / risk if risk else None,
            "hit_rate": counts["WIN"] / decisions if decisions else None}


def build_report(ledger):
    for record in ledger["records"]:
        record["returns"] = {}
        for cohort, field in [("research", "settlement"), ("hit_list", "hit_list_settlement")]:
            snap = record[cohort]
            if snap is not None:
                q = snap["evaluation"].get("requested", {})
                record["returns"][cohort] = returns(record[field]["outcome"], q.get("odds") if isinstance(q, dict) else None)
    lines = ["THE HIT LIST — INDEPENDENT RESULTS", ledger["basis"], "", "Record = wins-losses-pushes; voids and unresolved selections reported separately.",
             "ROI = net units / settled action risk (push stakes included; voids excluded).", ""]
    for key, title in [("hit_list", "PUBLISHED TOP 3"), ("research", "FULL TARGETED RESEARCH ARCHIVE (INCLUDING PASS)")]:
        rows = cohort_rows(ledger, key)
        summary = summarize(rows)
        ledger["summary"][key] = summary
        roi = f"{summary['roi']:+.2%}" if summary["roi"] is not None else "N/A"
        lines.extend([title, f"Record {summary['record']} | Units {summary['units']:+.4f} | ROI {roi} | Voids {summary['counts']['VOID']} | Open {summary['counts']['OPEN']} | Unresolved {summary['counts']['UNRESOLVED']}"])
        for row in rows:
            q = row["snapshot"]["evaluation"].get("requested", {})
            if not isinstance(q, dict):
                q = {}
            result = row["result"]
            lines.append(f"{row['date']} | {q.get('player', 'Unknown')} {q.get('side', '')} {q.get('threshold', '')} {q.get('market', '')} | original {q.get('odds')} {q.get('sportsbook')} | {result['outcome']} | actual {result['actual']} | units {result['units']}")
        lines.append("")
    return "\n".join(lines).rstrip() + "\n"


def save(ledger, output=OUTPUT):
    text = build_report(ledger)
    output.mkdir(parents=True, exist_ok=True)
    changed = False
    for path, content in [(output / "ledger.json", json.dumps(ledger, indent=2, ensure_ascii=False) + "\n"), (output / "report.txt", text)]:
        if not path.exists() or path.read_text() != content:
            temporary = path.with_suffix(path.suffix + ".tmp")
            temporary.write_text(content)
            temporary.replace(path)
            changed = True
    return changed


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--capture-only", action="store_true", help="Capture existing published evaluations without fetching any results")
    args = parser.parse_args()
    path = OUTPUT / "ledger.json"
    ledger = json.loads(path.read_text()) if path.exists() else empty_ledger()
    if ledger.get("schema") != SCHEMA:
        raise ValueError("Unexpected independent ledger schema; existing file preserved")
    before = copy.deepcopy(ledger)
    now = dt.datetime.now(dt.timezone.utc).isoformat()
    sources = sorted(p for p in INPUT.rglob("*.json") if p.name != "latest.json")
    if (INPUT / "latest.json").exists():
        sources.append(INPUT / "latest.json")
    for source in sources:
        ingest(ledger, json.loads(source.read_text()), now, str(source.relative_to(ROOT)))
    if not args.capture_only:
        game_ids = sorted({str(r["research"]["evaluation"].get("game_id")) for r in ledger["records"] if re.fullmatch(r"\d{10}", str(r["research"]["evaluation"].get("game_id")))})
        def get(game_id):
            try:
                return game_id, fetch_box(game_id)
            except Exception as error:
                print("Official source unavailable for " + game_id + ": " + str(error))
                return game_id, None
        with ThreadPoolExecutor(max_workers=4) as pool:
            boxes = dict(pool.map(get, game_ids))
        refresh(ledger, boxes, now)
    build_report(ledger)
    if ledger != before:
        ledger["updated_utc"] = now
    changed = save(ledger)
    print("Hit List grading: " + str(len(ledger["records"])) + " unique evaluations; " + str(ledger["summary"]["hit_list"]["tracked"]) + " Top 3 selections; " + ("updated" if changed else "no change"))


if __name__ == "__main__":
    main()
