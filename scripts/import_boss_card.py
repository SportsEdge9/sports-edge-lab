"""Append or settle confirmed personal wagers without replacing their history."""
from __future__ import annotations

import argparse
import datetime as dt
import json
import math
import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parents[1]
LEDGER = ROOT / "data" / "boss-card" / "wagers.json"
SCHEMA = "SEL_BOSS_CARD_V1"
SPORTS = {"nfl", "ncaaf", "nhl", "ncaab", "mlb", "other"}
RESULTS = {"OPEN", "WIN", "LOSS", "PUSH", "VOID"}
FIELDS = {"id", "date", "sport", "pick", "odds", "risk_units", "result", "book", "matchup", "actual", "notes", "issue_number"}
ORIGINAL = {"date", "sport", "pick", "odds", "risk_units", "book", "issue_number"}
ALIASES = {"ncaa football": "ncaaf", "ncaa fb": "ncaaf", "ncaa": "ncaaf", "cfb": "ncaaf", "ncaa basketball": "ncaab", "ncaa bb": "ncaab", "cbb": "ncaab"}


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
        raise ValueError("Sport must be NFL, NCAA Football, NHL, NCAA Basketball, MLB or Other.")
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
    return {"id": f"ticket-{issue_number}", "issue_number": issue_number, **{key: fields.get(label, "") for label, key in mapping.items()}}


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
