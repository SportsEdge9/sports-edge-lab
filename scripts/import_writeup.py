"""Save a ChatGPT write-up (pasted into a GitHub issue) as website data.

Called by .github/workflows/sel-writeup-intake.yml with the issue body on stdin.
The issue comes from the "NHL write-up" issue form, which produces:

  ### Sport
  NHL
  ### Date
  2026-12-10
  ### WEBSITE COPY
  <pasted text>

Writes data/sel/<sport>/writeups/<date>.json and data/sel/<sport>/writeups/latest.json.
Game write-ups are matched to engine games by their "AWAY @ HOME" heading line.
Engine numbers are never read from or written by this script.
"""
from __future__ import annotations

import datetime as dt
import json
import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parents[1]
OUT = ROOT / "data" / "sel"
MATCHUP = re.compile(r"^\W*([A-Z]{2,3})\s*@\s*([A-Z]{2,3})\b")
SECTION = re.compile(r"^\W*(GAME REPORTS|MARKET MOVERS|PROP NOTES)\b[^@]*$", re.I)   # extra words allowed, e.g. "PROP NOTES — HIT CITY"
VERDICT = re.compile(r"\bverdict\W*(SUPPORT|CAUTION|AGAINST)\b", re.I)
VERDICT_WORD = re.compile(r"\b(SUPPORT|CAUTION|AGAINST)\b")


def form_fields(body: str) -> dict:
    fields, key, buf = {}, None, []
    for line in body.replace("\r\n", "\n").split("\n"):
        m = re.match(r"^###\s+(.+?)\s*$", line)
        if m:
            if key:
                fields[key] = "\n".join(buf).strip()
            key, buf = m.group(1).strip().lower(), []
        else:
            buf.append(line)
    if key:
        fields[key] = "\n".join(buf).strip()
    return {k: ("" if v == "_No response_" else v) for k, v in fields.items()}


def parse_copy(text: str) -> dict:
    """Split WEBSITE COPY into game reports (keyed by 'AWAY @ HOME'), market movers and prop notes."""
    games, movers, props = {}, [], []
    section, current = "GAME REPORTS", None
    for raw in text.replace("\r\n", "\n").split("\n"):
        line = raw.strip().strip("*").strip()
        if not line:
            if current and section == "GAME REPORTS":
                games[current].append("")
            continue
        s = SECTION.match(line)
        if s:
            section, current = s.group(1).upper(), None
            continue
        if section == "GAME REPORTS":
            m = MATCHUP.match(line)
            if m:
                current = f"{m.group(1)} @ {m.group(2)}"
                games.setdefault(current, [])
                rest = line[m.end():].strip(" *:-—|")
                if rest:
                    games[current].append(rest)
            elif current:
                games[current].append(line)
        elif section == "MARKET MOVERS":
            movers.append(line.lstrip("-• ").strip())
        else:
            props.append(line.lstrip("-• ").strip())
    out_games = []
    for k, lines in games.items():
        txt = "\n".join(lines).strip()
        v = VERDICT.search(txt) or VERDICT_WORD.search(txt)
        away, home = k.split(" @ ")
        out_games.append({"matchup": k, "away": away, "home": home, "verdict": v.group(1).upper() if v else None, "text": txt})
    return {"games": out_games, "market_movers": [m for m in movers if m and " @ " in m], "prop_notes": [p for p in props if p]}


def main() -> int:
    body = sys.stdin.read()
    f = form_fields(body)
    sport = (f.get("sport") or "NHL").strip().lower()
    if sport not in ("nhl", "nfl", "ncaa"):
        print(f"unknown sport {sport!r}")
        return 1
    date = (f.get("date") or "").strip()
    if not re.fullmatch(r"\d{4}-\d{2}-\d{2}", date):
        date = (dt.datetime.now(dt.timezone.utc) - dt.timedelta(hours=5)).date().isoformat()
    text = f.get("website copy") or body
    parsed = parse_copy(text)
    doc = {
        "schema": "SEL_SITE_WRITEUP_V1",
        "sport": sport.upper(),
        "date": date,
        "source": "ChatGPT research (WEBSITE COPY); does not change engine numbers",
        "saved_utc": dt.datetime.now(dt.timezone.utc).replace(microsecond=0).isoformat(),
        **parsed,
        "raw_text": text.strip(),
    }
    d = OUT / sport / "writeups"
    d.mkdir(parents=True, exist_ok=True)
    out = json.dumps(doc, indent=1, ensure_ascii=False) + "\n"
    (d / f"{date}.json").write_text(out)
    latest = d / "latest.json"
    keep_latest = False
    if latest.exists():
        try:
            keep_latest = json.loads(latest.read_text()).get("date", "") > date
        except ValueError:
            pass
    if not keep_latest:
        latest.write_text(out)
    print(f"{sport.upper()} {date}: games={len(doc['games'])} movers={len(doc['market_movers'])} "
          f"props={len(doc['prop_notes'])}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
