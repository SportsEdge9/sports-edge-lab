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
# college codes are longer and can hold & or - (ESPN: NAVY, TA&M, M-OH); used for NCAA write-ups only
MATCHUP_NCAA = re.compile(r"^\W*([A-Z][A-Z&\-]{1,5})\s*@\s*([A-Z][A-Z&\-]{1,5})(?![A-Za-z&\-])")
DIRS = {"ncaa": "ncaaf"}   # NCAA write-ups sit next to the NCAA football engine feed (data/sel/ncaaf/)
SECTION = re.compile(r"^\W*(GAME REPORTS|MARKET MOVERS|PROP NOTES|ENGINE FACTS)\b[^@]*$", re.I)   # extra words allowed, e.g. "PROP NOTES — HIT CITY"
VERDICT = re.compile(r"\bverdict\W*(SUPPORT|CAUTION|AGAINST)\b", re.I)
VERDICT_WORD = re.compile(r"\b(SUPPORT|CAUTION(?!\s*10\+)|AGAINST)\b")   # CAUTION 10+ is one of MATRIX's flags, not a verdict
NFL_AUTHORITY = "SEL NFL-G1"
NFL_GAME_PICK = re.compile(
    r"^(?:(?:SEL\s+ENGINE|ENGINE|SYNDICATE|CHET(?:\s+FINAL)?|SCOUT)\s*[-—:]?\s*)?"
    r"(?:(?:ATS|ML|MONEYLINE|SPREAD)\s*(?:DIRECTION|PICK|SELECTION|LEAN)?|"
    r"PREFERRED\s+(?:RESEARCH\s+)?NUMBER|(?:OFFICIAL\s+)?(?:WAGER\s+CLASSIFICATION|GAME\s+PICK)|ENGINE\s+EV)\s*[:—|]", re.I)
NFL_PROP_HEAD = re.compile(r"^(?:(?:THE\s+)?HIT LIST|(?:COMPLETE\s+)?SYNDICATE PROP (?:DEEP DIVE|TRACKER)|PROP NOTES)\s*(?:[—–-].*)?$", re.I)


LINE_IMPORT = re.compile(r"^\W*SEL\s+(?:NFL|NCAA)\s+SNIPER\s+MARKET\s+IMPORT\b", re.I)
LINE_ROW = re.compile(r"^\s*([A-Z][A-Z&\-]{1,5}\s*@\s*[A-Z][A-Z&\-]{1,5})\s*\|\s*([A-Z][A-Z&\-]{1,5})\s*\|\s*([+-]?\d+(?:\.\d+)?|PK)\s*\|\s*(\d+(?:\.\d+)?)\s*$")


def parse_line_import(text: str) -> dict | None:
    """A SNIPER line list is market data, not research: it must never replace the write-ups. None when the text isn't one."""
    first = next((x for x in text.splitlines() if x.strip()), "")
    if not LINE_IMPORT.match(first):
        return None
    about = {k.lower(): v.strip() for k, v in re.findall(r"^(DATE|WEEK|BASELINE|SOURCE):\s*(.+)$", text, re.M)}
    rows = [m.groups() for m in map(LINE_ROW.match, text.splitlines()) if m]
    return {**about, "lines": [{"matchup": re.sub(r"\s*@\s*", " @ ", g), "favorite": f, "spread": 0.0 if s == "PK" else float(s), "total": float(t)}
                               for g, f, s, t in rows]}


def _fold(name: str) -> str:
    return re.sub(r"[^a-z0-9&]+", " ", name.lower().replace("\u2019", "").replace("'", "")).strip()


def college_names(sport: str) -> dict:
    """School name -> the code on the engine card, from the cards already on the site. A name used by two codes is left out."""
    found: dict = {}
    for f in (OUT / DIRS.get(sport, sport)).glob("*.json"):
        try:
            games = json.loads(f.read_text()).get("games") or []
        except (OSError, ValueError, AttributeError):
            continue
        for g in games:
            for side in ("away", "home"):
                if g.get(side) and g.get(f"{side}_name"):
                    found.setdefault(_fold(g[f"{side}_name"]), set()).add(g[side])
    return {k: next(iter(v)) for k, v in found.items() if len(v) == 1}


def name_heading(line: str, names: dict, unknown: bool = False):
    """'DUKE @ ARIZONA' or 'Duke @ Arizona | Holiday Bowl' -> ("DUKE @ ARIZ", "Holiday Bowl"). None when it isn't a game heading."""
    m = re.match(r"^[#>*\s\d.)]*([^@|:]{2,40}?)\s+@\s+([^@|:]{2,40}?)\s*\**\s*(?:[|:\u2014\u2013]\s*(.*))?$", line)
    if not m or m.group(2).endswith("."):
        return None
    away, home = (names.get(_fold(x)) for x in m.group(1, 2))
    if away and home:
        return f"{away} @ {home}", m.group(3) or ""
    if unknown and m.group(1)[0].isalpha() and m.group(1).isupper() and m.group(2).isupper():       # a heading for a game no card has: kept apart, never added to the game above it
        return f"{away or m.group(1).strip()} @ {home or m.group(2).strip()}", m.group(3) or ""
    return None


def parse_nfl_copy(text: str) -> dict:
    """Publish evidence and verdicts only; keep independent prop text intact."""
    # Accept the full team-name headings produced by NFL WEBSITE COPY as well as codes.
    teams = {
        "Arizona Cardinals": "ARI", "Atlanta Falcons": "ATL", "Baltimore Ravens": "BAL",
        "Buffalo Bills": "BUF", "Carolina Panthers": "CAR", "Chicago Bears": "CHI",
        "Cincinnati Bengals": "CIN", "Cleveland Browns": "CLE", "Dallas Cowboys": "DAL",
        "Denver Broncos": "DEN", "Detroit Lions": "DET", "Green Bay Packers": "GB",
        "Houston Texans": "HOU", "Indianapolis Colts": "IND", "Jacksonville Jaguars": "JAX",
        "Kansas City Chiefs": "KC", "Las Vegas Raiders": "LV", "Los Angeles Chargers": "LAC",
        "Los Angeles Rams": "LA", "Miami Dolphins": "MIA", "Minnesota Vikings": "MIN",
        "New England Patriots": "NE", "New Orleans Saints": "NO", "New York Giants": "NYG",
        "New York Jets": "NYJ", "Philadelphia Eagles": "PHI", "Pittsburgh Steelers": "PIT",
        "San Francisco 49ers": "SF", "Seattle Seahawks": "SEA", "Tampa Bay Buccaneers": "TB",
        "Tennessee Titans": "TEN", "Washington Commanders": "WAS",
    }
    nick = {_fold(n.split()[-1]): c for n, c in teams.items()}
    city = {_fold(n.rsplit(" ", 1)[0]): c for n, c in teams.items() if not n.startswith(("New York", "Los Angeles"))}
    names = {**{_fold(n): c for n, c in teams.items()}, **nick, **city, **{_fold(c): c for c in teams.values()}}
    lines, props, recap = [], False, False
    for line in text.splitlines():
        heading = line.strip().strip("#* ")
        if NFL_PROP_HEAD.match(heading):
            lines.append("PROP NOTES")
            props, recap = True, False
        elif not props and re.match(r"^OFFICIAL PICKS\b", heading, re.I):
            recap = True        # the card's picks repeated after the last game: their verdicts belong to props, not to that game
        if not props and " @ " in heading:
            for name, code in teams.items():
                heading = re.sub(re.escape(name), code, heading, flags=re.I)
            line = heading
            short = None if MATCHUP.match(line) else name_heading(line, names)       # "Steelers @ Jaguars", "PITTSBURGH @ JACKSONVILLE"
            if short:
                line = short[0] + (" | " + short[1] if short[1] else "")
        if recap and MATCHUP.match(line):
            recap = False
        if not recap:
            lines.append(line)
    parsed = parse_copy("\n".join(lines))
    for game in parsed["games"]:
        kept = [line for line in game["text"].splitlines()
                if not NFL_GAME_PICK.match(line.lstrip(" #>*•-"))]
        removed = len(kept) != len(game["text"].splitlines())
        game["text"] = "\n".join(kept).strip()
        game["selection_authority"] = NFL_AUTHORITY
        game["verdict_basis"] = NFL_AUTHORITY
        if removed:
            # A legacy SUPPORT may refer to the opposite team. Do not silently relabel it.
            game["verdict"] = None
            game["text"] = "\n".join(line for line in game["text"].splitlines()
                                      if not re.match(r"^(?:(?:RESEARCH|SYNDICATE)\s+)?VERDICT\s*[:—|]", line.strip(), re.I)).strip()
            game["publishing_note"] = "Independent game selections retired; research verdict against SEL NFL-G1 requires review."
    return parsed


# NCAA football SYNDICATE REPORT (ChatGPT: "THE SKINNY"): section headings inside each game's write-up.
# Stored as games[].sections[<id>] = {"title", "text", "sources"} alongside the plain text (backward compatible).
REPORT_SECTIONS = [
    ("boss_take", "THE BOSS'S TAKE", r"(?:THE\s+)?BOSS(?:'|\u2019)?S\s+TAKE"),
    ("dossier", "THE DOSSIER", r"(?:THE\s+)?DOSSIER"),
    ("game_within_game", "THE GAME WITHIN THE GAME", r"(?:THE\s+)?GAME\s+WITHIN\s+THE\s+GAME"),
    ("inside_scoop", "THE INSIDE SCOOP", r"(?:THE\s+)?INSIDE\s+SCOOP"),
    ("follow_money", "FOLLOW THE MONEY", r"FOLLOW\s+THE\s+MONEY"),
    ("matrix", "THE MATRIX", r"(?:THE\s+)?MATRIX"),
    ("second_deep_dive", "SECOND DEEP DIVE", r"(?:THE\s+)?SECOND\s+DEEP\s+DIVE"),
    ("final_verdict", "THE FINAL VERDICT", r"(?:THE\s+)?FINAL\s+VERDICT|THE\s+SKINNY"),
]
REPORT_HEAD = re.compile(r"^[#>\s\d.)\-•*_]*(" + "|".join(f"(?P<{i}>{rx})" for i, _, rx in REPORT_SECTIONS) + r")\b[\s*_]*(?:[:\-—|]\s*(?P<rest>.*))?$", re.I)
SOURCES = re.compile(r"^(?:sources?|cites?|references?)\s*[:\-—]\s*(.*)$", re.I)
UPDATED = re.compile(r"^(?:updated|as of|report updated)\s*[:\-—]\s*(.+)$", re.I)


def split_sections(text: str) -> dict:
    """-> {"sections": {...}, "report_updated": str|None}; empty sections dict when no headings are present."""
    sections, cur, updated = {}, None, None
    for line in text.split("\n"):
        s = line.strip()
        m = REPORT_HEAD.match(s)
        if m:   # a heading is the section name alone, or followed by ":" / "-" / "|" and text
            cur = next(i for i, _, _ in REPORT_SECTIONS if m.group(i))
            title = next(tt for i, tt, _ in REPORT_SECTIONS if i == cur)
            sections.setdefault(cur, {"title": title, "text": [], "sources": []})
            if (m.group("rest") or "").strip():
                sections[cur]["text"].append(m.group("rest").strip().lstrip("*_ ").strip())
            continue
        if cur is None:
            u = UPDATED.match(s)
            if u:
                updated = u.group(1).strip()
            continue
        src = SOURCES.match(s)
        if src:
            sections[cur]["sources"] += [x.strip() for x in re.split(r"\s*[;|]\s*|\s+,\s+", src.group(1)) if x.strip()]
        else:
            sections[cur]["text"].append(line.rstrip())
    out = {}
    for k, v in sections.items():
        body = "\n".join(v["text"]).strip()
        out[k] = {"title": v["title"], "text": body, "sources": v["sources"]}
    return {"sections": out, "report_updated": updated}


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


def parse_copy(text: str, matchup=MATCHUP, names: dict | None = None) -> dict:
    """Split WEBSITE COPY into game reports (keyed by 'AWAY @ HOME'), market movers and prop notes.
    names (college): full school names also work as headings."""
    games, movers, props = {}, [], []
    section, current = "GAME REPORTS", None
    for raw in text.replace("\r\n", "\n").split("\n"):
        line = raw.strip().strip("*").strip()
        if re.fullmatch(r"_.*_", line):   # italic footers added by apps, e.g. "_Generated by ..._"
            continue
        if not line:
            if current and section == "GAME REPORTS":
                games[current].append("")
            continue
        s = SECTION.match(line)
        if s:
            section, current = s.group(1).upper(), None
            continue
        if section == "GAME REPORTS":
            full = name_heading(line, names) if names else None
            m = None if full else matchup.match(line)
            if names and not full and not m:
                full = name_heading(line, names, unknown=True)
            if full:
                current = full[0]
                games.setdefault(current, [])
                if full[1].strip(" *"):
                    games[current].append(full[1].strip(" *"))
            elif m:
                current = f"{m.group(1)} @ {m.group(2)}"
                games.setdefault(current, [])
                rest = line[m.end():].strip(" *:-—|")
                if rest:
                    games[current].append(rest)
            elif current:
                games[current].append(line)
        elif section == "MARKET MOVERS":
            movers.append(line.lstrip("-• ").strip())
        elif section == "PROP NOTES":      # ENGINE FACTS are read by the Game Lab from raw_text and never shown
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
    if sport not in ("nhl", "nfl", "ncaa", "ncaab"):
        print(f"unknown sport {sport!r}")
        return 1
    date = (f.get("date") or "").strip()
    if not re.fullmatch(r"\d{4}-\d{2}-\d{2}", date):
        date = (dt.datetime.now(dt.timezone.utc) - dt.timedelta(hours=5)).date().isoformat()
    text = f.get("website copy") or body
    lines = parse_line_import(text)
    if lines is not None:
        d = OUT / DIRS.get(sport, sport) / "line-imports"
        d.mkdir(parents=True, exist_ok=True)
        base = re.sub(r"[^a-z]", "", lines.get("baseline", "").lower()) or "lines"
        (d / f"{date}-{base}.json").write_text(json.dumps({"schema": "SEL_SITE_LINE_IMPORT_V1", "sport": sport.upper(), **lines, "date": date,
            "saved_utc": dt.datetime.now(dt.timezone.utc).replace(microsecond=0).isoformat(), "raw_text": text.strip()}, indent=1, ensure_ascii=False) + "\n")
        print(f"{sport.upper()} {date}: SNIPER line list saved on its own ({len(lines['lines'])} games). Your research write-ups are unchanged.")
        return 0
    college = college_names(sport) if sport in ("ncaa", "ncaab") else None
    parsed = parse_nfl_copy(text) if sport == "nfl" else parse_copy(text, MATCHUP_NCAA, college) if college is not None else parse_copy(text)
    if sport == "ncaa":   # SYNDICATE REPORT sections; the final verdict section decides the research verdict
        for g in parsed["games"]:
            rep = split_sections(g["text"])
            if rep["sections"]:
                g["sections"] = rep["sections"]
                g["report_updated"] = rep["report_updated"]
                fv = rep["sections"].get("final_verdict", {}).get("text", "")
                v = VERDICT.search(fv) or VERDICT_WORD.search(fv)
                if v:
                    g["verdict"] = v.group(1).upper()
    doc = {
        "schema": "SEL_SITE_WRITEUP_V1",
        "sport": sport.upper(),
        "date": date,
        "source": "ChatGPT research (WEBSITE COPY); does not change engine numbers",
        "saved_utc": dt.datetime.now(dt.timezone.utc).replace(microsecond=0).isoformat(),
        **parsed,
        "raw_text": text.strip(),
    }
    if sport == "nfl":
        doc["game_selection_authority"] = NFL_AUTHORITY
        doc["game_research_role"] = "VERDICTS_ONLY"
        doc["game_grading_authority"] = NFL_AUTHORITY
    d = OUT / DIRS.get(sport, sport) / "writeups"
    d.mkdir(parents=True, exist_ok=True)
    out = json.dumps(doc, indent=1, ensure_ascii=False) + "\n"
    (d / f"{date}.json").write_text(out)
    latest = d / "latest.json"
    empty = not (doc["games"] or doc["market_movers"] or doc["prop_notes"])
    keep_latest = empty      # nothing readable: the last good write-up stays on the pages
    if latest.exists() and not empty:
        try:
            keep_latest = json.loads(latest.read_text()).get("date", "") > date
        except ValueError:
            pass
    if not keep_latest:
        latest.write_text(out)
    print(f"{sport.upper()} {date}: games={len(doc['games'])} movers={len(doc['market_movers'])} "
          f"props={len(doc['prop_notes'])}")
    if empty:
        print("NO GAMES FOUND, so the website still shows the last write-up. Each game needs its own heading line, AWAY @ HOME. Edit this issue with the fixed copy.")
    # which write-up headings match a game in the engine feed (the site joins them by AWAY @ HOME)
    try:
        feed = json.loads((OUT / DIRS.get(sport, sport) / "latest.json").read_text())
        known = {g["matchup"] for g in feed.get("games", [])}
        miss = [g["matchup"] for g in doc["games"] if g["matchup"] not in known]
        if known:
            print(f"Matched {len(doc['games']) - len(miss)}/{len(doc['games'])} games to the engine card"
                  + (f". NOT matched: {', '.join(miss)}. Run FIX COPY in the write-up Project and edit this issue with the fixed copy." if miss else "."))
    except (OSError, ValueError, KeyError):
        pass
    print(NEXT.get(sport, ""))
    return 0


NEXT = {
    "nhl": "Next: RECHECK <#> before puck drop in SEL NHL Research, or REPORT tomorrow.",
    "nfl": "Next: NFL DEEP DIVE again before kickoff if news breaks, or NFL REPORT after the games.",
    "ncaab": "Next: NCAAB RECHECK <AWAY @ HOME> before tip-off in NCAAB RESEARCH, or NCAAB REPORT tomorrow, then NCAAB CARD.",
    "ncaa": "Next: NCAA RECHECK <#> before kickoff in NCAA FOOTBALL RESEARCH, or NCAA REPORT tomorrow, then NCAA CARD.",
}


if __name__ == "__main__":
    sys.exit(main())
