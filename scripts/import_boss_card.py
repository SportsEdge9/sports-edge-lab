"""Append or settle confirmed personal wagers without replacing their history."""
from __future__ import annotations

import argparse
import datetime as dt
import json
import math
import pathlib
import re
import sys
from urllib.parse import urlsplit

from boss_card_team_names import resolve_team

ROOT = pathlib.Path(__file__).resolve().parents[1]
LEDGER = ROOT / "data" / "boss-card" / "wagers.json"
SCHEMA = "SEL_BOSS_CARD_V1"
SPORTS = {"nfl", "ncaaf", "nhl", "ncaab", "mlb", "nba", "other"}
RESULTS = {"OPEN", "WIN", "LOSS", "PUSH", "VOID"}
FIELDS = {"id", "date", "sport", "pick", "odds", "risk_units", "result", "book", "matchup", "actual", "notes", "issue_number", "bet_type", "teams", "player", "player_image", "legs"}
ORIGINAL = {"date", "sport", "pick", "odds", "risk_units", "book", "issue_number"}
ALIASES = {"ncaa football": "ncaaf", "ncaa fb": "ncaaf", "ncaa": "ncaaf", "cfb": "ncaaf", "ncaa basketball": "ncaab", "ncaa bb": "ncaab", "cbb": "ncaab"}
TYPES = {"game", "prop", "parlay", "other", "unspecified"}


def normalize_teams(value: object, sport: str) -> list:
    if isinstance(value, str):
        value = [code.strip() for code in re.split(r"[,\n@/]|\s+(?:vs\.?|at)\s+", value, flags=re.I) if code.strip()]
    if value is None:
        value = []
    if not isinstance(value, list) or len(value) > 12:
        raise ValueError("Supply up to twelve team logos as codes or team objects.")
    teams = []
    for team in value:
        team = {"code": team} if isinstance(team, str) else team
        if not isinstance(team, dict) or set(team) - {"code", "sport", "id"}:
            raise ValueError("A team logo accepts code, sport and optional college team id.")
        league = str(team.get("sport", sport)).lower()
        if league not in SPORTS:
            raise ValueError("Use a valid sport for each logo.")
        code = resolve_team(str(team.get("code", "")), league)
        if code is None:
            continue  # optional, unmatched human team names never block the wager
        item = {"code": code, "sport": league}
        if team.get("id") is not None:
            if not re.fullmatch(r"\d{1,10}", str(team["id"])):
                raise ValueError("College team ids must be numeric.")
            item["id"] = str(team["id"])
        teams.append(item)
    return teams


def normalize_visuals(out: dict) -> None:
    kind = str(out.get("bet_type", "unspecified")).strip().lower() or "unspecified"
    kind = {"game (ats / ml)": "game", "player prop": "prop"}.get(kind, kind)
    if kind not in TYPES:
        raise ValueError("Bet type must be game, prop, parlay, other or unspecified.")
    out["bet_type"] = kind
    out["teams"] = normalize_teams(out.get("teams"), out["sport"])
    if len(out["teams"]) <= 1 and re.search(r"@|\s+(?:vs\.?|at)\s+", out.get("matchup", ""), re.I):
        try:
            matchup_teams = normalize_teams(out["matchup"], out["sport"])
        except ValueError:
            matchup_teams = []
        if len(matchup_teams) == 2 and (not out["teams"] or out["teams"][0] in matchup_teams):
            out["teams"] = matchup_teams
    for key in ("player", "player_image"):
        value = out.get(key, "")
        if not isinstance(value, str) or len(value) > 1000:
            raise ValueError(f"{key} must be text up to 1000 characters.")
        out[key] = value.strip()
    image = out["player_image"]
    if image:
        parts = urlsplit(image)
        local = re.fullmatch(r"\./assets/[A-Za-z0-9_./-]+\.(png|webp|jpe?g)", image, re.I) and ".." not in image
        remote = parts.scheme == "https" and parts.hostname in {"a.espncdn.com", "assets.nhle.com"} and not parts.username and not parts.password and not parts.port
        if not local and not remote:
            raise ValueError("Player photos must use a local assets image or official ESPN/NHL HTTPS image.")
    legs = out.get("legs", [])
    if isinstance(legs, str):
        legs = [{"pick": line.strip(), "sport": out["sport"]} for line in legs.splitlines() if line.strip()]
    if not isinstance(legs, list) or len(legs) > 30:
        raise ValueError("A multi-leg ticket accepts up to thirty legs.")
    normalized = []
    for leg in legs:
        if not isinstance(leg, dict) or set(leg) - {"pick", "sport", "odds", "teams", "result", "matchup"}:
            raise ValueError("Each leg accepts pick, sport, odds, teams, result and matchup.")
        # Reuse selection/price validation; legs never receive their own stake.
        checked = normalize({"id": "leg", "date": out["date"], "sport": out["sport"], **leg})
        normalized.append({key: checked[key] for key in ("pick", "sport", "odds", "teams", "result", "matchup")})
    out["legs"] = normalized
    if normalized:
        out["bet_type"] = "parlay"


def normalize(row: dict) -> dict:
    out = dict(row)
    if not re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9_.:-]{0,95}", str(out.get("id", ""))):
        raise ValueError("Each wager needs a stable id (letters, numbers, dots, colons, underscores or dashes).")
    out["id"] = str(out["id"])
    date = out.get("date", "")
    if not isinstance(date, str) or not re.fullmatch(r"\d{4}-\d{2}-\d{2}", date):
        raise ValueError("Use the wager's original event date in YYYY-MM-DD format.")
    dt.date.fromisoformat(date)
    sport = str(out.get("sport", "")).strip().lower()
    out["sport"] = ALIASES.get(sport, sport)
    if out["sport"] not in SPORTS:
        raise ValueError("Sport must be NFL, NCAA Football, NHL, NCAA Basketball, MLB, NBA or Other.")
    for key in ("pick", "book", "matchup", "actual", "notes"):
        value = out.get(key, "")
        if not isinstance(value, str):
            raise ValueError(f"{key} must be text.")
        out[key] = value.strip()
        if len(out[key]) > (8000 if key == "notes" else 1000):
            raise ValueError(f"{key} is too long.")
    if not out["pick"]:
        raise ValueError("Every wager needs a selection.")
    out["result"] = str(out.get("result", "OPEN")).strip().upper()
    if out["result"] not in RESULTS:
        raise ValueError("Result must be OPEN, WIN, LOSS, PUSH or VOID.")
    odds = out.get("odds")
    if odds is None or odds == "":
        out["odds"] = None
    else:
        if isinstance(odds, str) and odds.strip().upper() in {"EVEN", "EVS"}:
            odds = 100
        if isinstance(odds, bool) or not re.fullmatch(r"[+-]?\d+", str(odds).strip()):
            raise ValueError("American odds must be a whole number, such as -135 or +120.")
        out["odds"] = int(odds)
        if abs(out["odds"]) < 100 or abs(out["odds"]) > 1_000_000:
            raise ValueError("American odds must be at least +100 or -100 in magnitude.")
    risk = out.get("risk_units")
    if risk is None or risk == "":
        out["risk_units"] = None
    else:
        if isinstance(risk, bool):
            raise ValueError("Units risked must be a positive number.")
        out["risk_units"] = float(risk)
        if not math.isfinite(out["risk_units"]) or not 0 < out["risk_units"] <= 1_000_000:
            raise ValueError("Units risked must be a positive, finite number.")
    if "issue_number" in out:
        if type(out["issue_number"]) is not int or out["issue_number"] <= 0:
            raise ValueError("Invalid source ticket number.")
    normalize_visuals(out)
    return out


def merge_ledger(ledger: dict, payload: object, now: str | None = None) -> dict:
    if ledger.get("schema") != SCHEMA or not isinstance(ledger.get("wagers"), list):
        raise ValueError("The existing wager history has an invalid schema; it was not changed.")
    if isinstance(payload, dict):
        payload = payload.get("wagers", [payload] if "id" in payload else None)
    if not isinstance(payload, list) or not payload:
        raise ValueError("Supply a wager, a list of wagers, or an object containing a wagers list.")
    now = now or dt.datetime.now(dt.timezone.utc).replace(microsecond=0).isoformat()
    by_id = {}
    for existing in ledger["wagers"]:
        record = normalize(existing)
        if record["id"] in by_id:
            raise ValueError("The existing history contains duplicate ids; it was not changed.")
        by_id[record["id"]] = record
    seen, changed = set(), False
    for raw in payload:
        if not isinstance(raw, dict) or set(raw) - FIELDS:
            raise ValueError("Each wager must be an object containing only documented wager fields.")
        ticket_id = raw.get("id")
        if not isinstance(ticket_id, str) or ticket_id in seen:
            raise ValueError("Each imported wager needs a distinct, stable id.")
        seen.add(ticket_id)
        old = by_id.get(ticket_id)
        new = normalize({**(old or {}), **raw})
        if old:
            for key in ORIGINAL:
                if old.get(key) not in (None, "") and new.get(key) != old[key]:
                    raise ValueError(f"{ticket_id}: original {key} cannot be replaced. Settle the existing ticket or use a new id for a separate wager.")
            if old.get("legs"):
                if len(new["legs"]) != len(old["legs"]) or any(a["pick"] != b["pick"] or a["sport"] != b["sport"] or (a["odds"] is not None and a["odds"] != b["odds"]) for a, b in zip(old["legs"], new["legs"])):
                    raise ValueError(f"{ticket_id}: original leg selections and prices cannot be replaced.")
        if old != new:
            new["recorded_utc"] = old.get("recorded_utc", now) if old else now
            new["updated_utc"] = now
            by_id[ticket_id] = new
            changed = True
    if not changed:
        return ledger
    return {**ledger, "updated_utc": now, "wagers": sorted(by_id.values(), key=lambda w: (w["date"], w["id"]), reverse=True)}


def issue_payload(body: str, issue_number: int) -> dict:
    fields, current = {}, None
    for line in body.replace("\r\n", "\n").split("\n"):
        heading = re.fullmatch(r"###\s+(.+?)\s*", line)
        if heading:
            current = heading.group(1).lower()
            fields[current] = []
        elif current:
            fields[current].append(line)
    fields = {key: "\n".join(value).strip() for key, value in fields.items()}
    fields = {key: "" if value == "_No response_" else value for key, value in fields.items()}
    mapping = {"event date": "date", "sport": "sport", "wager": "pick", "american odds": "odds", "units risked": "risk_units", "result": "result", "sportsbook": "book", "matchup": "matchup", "final stat or score": "actual", "notes": "notes"}
    optional = {"bet type": "bet_type", "team codes": "teams", "teams (optional)": "teams", "player": "player", "player photo": "player_image", "parlay legs": "legs"}
    return {"id": f"ticket-{issue_number}", "issue_number": issue_number, **{key: fields.get(label, "") for label, key in mapping.items()}, **{key: fields[label] for label, key in optional.items() if label in fields}}


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--issue-number", type=int)
    args = parser.parse_args()
    try:
        text = sys.stdin.read().strip()
        if args.issue_number:
            payload = issue_payload(text, args.issue_number)
        else:
            fence = re.fullmatch(r"```(?:json)?\s*\n(.*?)\n```", text, re.S)
            payload = json.loads(fence.group(1) if fence else text)
        ledger = json.loads(LEDGER.read_text(encoding="utf-8"))
        merged = merge_ledger(ledger, payload)
        if merged != ledger:
            temp = LEDGER.with_suffix(".tmp")
            temp.write_text(json.dumps(merged, indent=2, ensure_ascii=False, allow_nan=False) + "\n", encoding="utf-8")
            temp.replace(LEDGER)
        print(f"Saved The Boss's Card: {len(merged['wagers'])} total wagers.")
        return 0
    except (ValueError, TypeError, OSError, OverflowError) as error:
        print(f"Could not save the card: {error}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
