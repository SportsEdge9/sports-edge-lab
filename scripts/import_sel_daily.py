"""Import the daily engine results from the sel-daily pipeline into the website.

Runs in GitHub Actions on a schedule. Reads the published feed (no ChatGPT, no uploads):
  https://sel-daily.jyburns9.workers.dev/site/<sport>.json (nhl, nfl, ncaaf, ncaab)
and writes:
  data/sel/<sport>/latest.json        latest engine results (what pages should read)
  data/sel/<sport>/<YYYY-MM-DD>.json  one file per run day, kept as history
  data/sel/ncaaf/sniper.json          NCAA football SNIPER's early-week picks, for sniper.html
  data/sel/game-lab/<sport>.json      Game Lab (nhl, nfl, ncaaf): numbers + research, tracking only, for game-lab.html
  data/sel/prop-board/<sport>.json    every evaluated prop, for the Prop Finder board (display only, latest run only)
  data/sel/prop-candidates/<sport>.json  prop candidates research shortlist, for prop-candidates.html (display only)

Only data/sel/ is written. Existing pages and feeds are never touched.
Exit code 0 with "no change" when the feed hasn't changed.
"""
from __future__ import annotations

import json
from datetime import datetime, timezone
import pathlib
import sys
import urllib.request

FEEDS = {
    "nhl": "https://sel-daily.jyburns9.workers.dev/site/nhl.json",
    "nfl": "https://sel-daily.jyburns9.workers.dev/site/nfl.json",
    "ncaaf": "https://sel-daily.jyburns9.workers.dev/site/ncaaf.json",
    "ncaab": "https://sel-daily.jyburns9.workers.dev/site/ncaab.json",
    "rundown": "https://sel-daily.jyburns9.workers.dev/site/rundown.json",
}
EXPECTED = {"nhl": "SEL_SITE_NHL_V1", "nfl": "SEL_SITE_NFL_V1", "ncaaf": "SEL_SITE_NCAAF_V1", "ncaab": "SEL_SITE_NCAAB_V1", "rundown": "SEL_SITE_RUNDOWN_V1"}
BOARDS = {s: f"https://sel-daily.jyburns9.workers.dev/site/board/{s}.json" for s in ("nhl", "nfl")}
BOARD_SCHEMA = "SEL_SITE_PROP_BOARD_V1"
ROOT = pathlib.Path(__file__).resolve().parents[1]
OUT = ROOT / "data" / "sel"


def fetch(url: str) -> dict:
    req = urllib.request.Request(url + "?nocache=1", headers={"User-Agent": "sel-site-import", "Cache-Control": "no-cache"})
    with urllib.request.urlopen(req, timeout=30) as r:
        return json.load(r, parse_constant=lambda _: None)   # NaN is not valid JSON; browsers would reject the whole file


def check(sport: str, feed: dict) -> None:
    if feed.get("schema") != EXPECTED[sport]:
        raise ValueError(f"{sport}: unexpected schema {feed.get('schema')!r}")
    if sport == "rundown":   # graded results (THE RUN DOWN): one file, no slate date
        if not isinstance(feed.get("sports"), dict):
            raise ValueError("rundown: 'sports' is not an object")
        return
    if not isinstance(feed.get("date"), str) or len(feed["date"]) != 10:
        raise ValueError(f"{sport}: missing date")
    for key in ("games", "plays", "props"):
        if not isinstance(feed.get(key), list):
            raise ValueError(f"{sport}: '{key}' is not a list")


def save(sport: str, feed: dict, out: pathlib.Path = OUT) -> bool:
    d = out / sport
    d.mkdir(parents=True, exist_ok=True)
    text = json.dumps(feed, indent=1, sort_keys=False) + "\n"
    latest = d / "latest.json"
    day = d / f"{feed['date']}.json"
    if latest.exists() and latest.read_text() == text and day.exists():
        return False
    # never replace a newer day with an older one in latest.json
    if latest.exists():
        try:
            if json.loads(latest.read_text()).get("date", "") > feed["date"]:
                day.write_text(text)
                return True
        except ValueError:
            pass
    latest.write_text(text)
    day.write_text(text)
    return True


def kickoff_left(rows: list, now: datetime, key: str) -> bool:
    return any(datetime.fromisoformat(str(r.get(key)).replace("Z", "+00:00")) > now for r in rows if r.get(key))


def save_current_week(feed: dict, out: pathlib.Path = OUT) -> bool:
    """NFL Mondays: the main card has moved to next week, so that night's game has its own small file. The pages show both."""
    check("nfl", feed)
    f = out / "nfl" / "current-week.json"
    text = json.dumps(feed, indent=1) + "\n"
    if f.exists() and (f.read_text() == text or json.loads(f.read_text()).get("generated_utc", "") >= feed["generated_utc"]):
        return False
    f.parent.mkdir(parents=True, exist_ok=True)
    f.write_text(text)
    return True


def save_board(sport: str, board: dict, out: pathlib.Path = OUT) -> bool:
    """The full Prop Finder board. Kept apart from the WAGER/LEAN feeds; the full history stays in sel-daily."""
    if board.get("schema") != BOARD_SCHEMA:
        raise ValueError(f"unexpected schema {board.get('schema')!r}")
    if board.get("sport") != sport.upper() or not isinstance(board.get("props"), list) or len(str(board.get("date"))) != 10:
        raise ValueError("not a complete board")
    if len(board["props"]) != board.get("count"):
        raise ValueError(f"{len(board['props'])} props but count says {board.get('count')}")
    f = out / "prop-board" / f"{sport}.json"
    text = json.dumps(board, separators=(",", ":")) + "\n"
    if f.exists():
        old = f.read_text()
        if not board["props"] and kickoff_left(json.loads(old)["props"], datetime.now(timezone.utc), "start_utc"):
            return False       # next week's card has no props yet; tonight's stay up until kickoff
        if old == text or json.loads(old).get("date", "") > board["date"]:
            return False
    f.parent.mkdir(parents=True, exist_ok=True)
    f.write_text(text)
    return True


def save_research(feed: dict, out: pathlib.Path = OUT) -> bool:
    """The owner's pasted prop list (NHL or NFL) with its reasons, for the Prop Chart. Never goes back to an older day."""
    if feed.get("schema") != "SEL_SITE_RESEARCH_PROPS_V1" or feed.get("sport") not in ("NHL", "NFL") or not isinstance(feed.get("props"), list) or len(str(feed.get("date"))) != 10:
        raise ValueError("not a research prop list")
    f = out / "research-props" / f"{feed['sport'].lower()}.json"
    text = json.dumps(feed, ensure_ascii=False, separators=(",", ":")) + "\n"
    if f.exists() and (f.read_text(encoding="utf-8") == text or json.loads(f.read_text(encoding="utf-8")).get("date", "") > feed["date"]):
        return False
    f.parent.mkdir(parents=True, exist_ok=True)
    f.write_text(text, encoding="utf-8")
    return True


LABS = {"nhl": ("SEL_SITE_GAME_LAB_V1", "game-lab.json"), "nfl": ("SEL_SITE_FOOTBALL_LAB_V1", "game-lab-nfl.json"), "ncaaf": ("SEL_SITE_FOOTBALL_LAB_V1", "game-lab-ncaaf.json")}


def save_lab(feed: dict, out: pathlib.Path = OUT, sport: str = "nhl") -> bool:
    """A Game Lab (tracking only): newest slate, record and graded games. Never goes back to an older day."""
    if feed.get("schema") != LABS[sport][0] or (sport != "nhl" and feed.get("sport") != sport.upper()) or not isinstance(feed.get("record"), dict) or any(not isinstance(feed.get(k), list) for k in ("games", "results")) or len(str(feed.get("date"))) != 10:
        raise ValueError("not a game lab feed")
    f = out / "game-lab" / f"{sport}.json"
    text = json.dumps(feed, ensure_ascii=False, separators=(",", ":")) + "\n"
    if f.exists() and (f.read_text(encoding="utf-8") == text or json.loads(f.read_text(encoding="utf-8")).get("date", "") > feed["date"]):
        return False
    f.parent.mkdir(parents=True, exist_ok=True)
    f.write_text(text, encoding="utf-8")
    return True


def save_prices(feed, out=OUT):
    if feed.get("schema") != "SEL_NCAAB_PRICES_V1" or not isinstance(feed.get("quotes"), dict):
        raise ValueError("Invalid NCAAB price feed")
    dest = out / "ncaab" / "prices.json"
    card = json.loads((dest.parent / "latest.json").read_text())
    if (feed["date"],feed["card_utc"]) != (card["date"],card["generated_utc"]):
        return False
    stamp = datetime.fromisoformat(feed["generated_utc"])
    if stamp.tzinfo is None or stamp < datetime.fromisoformat(feed["card_utc"]):
        raise ValueError("Invalid price timestamp")
    if dest.exists() and datetime.fromisoformat(json.loads(dest.read_text())["generated_utc"]) >= stamp:
        return False
    dest.write_text(json.dumps(feed, allow_nan=False)+"\n")
    return True


def save_sniper(feed: dict, out: pathlib.Path = OUT) -> bool:
    """NCAA football SNIPER: the saved early-week picks for sniper.html. A newer week is never replaced by an older one."""
    if feed.get("schema") != "SEL_NCAAF_SNIPER_V1" or not isinstance(feed.get("sniper_baselines"), dict):
        raise ValueError(f"unexpected schema {feed.get('schema')!r}")
    if any(len(str(feed.get(k))) != 10 for k in ("date", "week_of")):
        raise ValueError("missing date or week_of")
    if any(not isinstance(b.get("games"), list) for b in feed["sniper_baselines"].values()):
        raise ValueError("a baseline has no games list")
    f = out / "ncaaf" / "sniper.json"
    text = json.dumps(feed, indent=1) + "\n"
    if f.exists() and (f.read_text() == text or json.loads(f.read_text()).get("date", "") > feed["date"]):
        return False
    f.parent.mkdir(parents=True, exist_ok=True)
    f.write_text(text)
    return True


def main(argv=None) -> int:
    changed = False
    for sport, url in FEEDS.items():
        try:
            feed = fetch(url)
            check(sport, feed)
        except Exception as e:  # a missing feed must not break the site
            print(f"{sport}: skipped ({e})")
            continue
        if sport == "rundown":
            d = OUT / "rundown"
            d.mkdir(parents=True, exist_ok=True)
            text = json.dumps(feed, indent=1) + "\n"
            latest = d / "latest.json"
            body = lambda s: {k: v for k, v in json.loads(s).items() if k != "generated_utc"}  # noqa: E731
            did = not latest.exists() or body(latest.read_text()) != body(text)
            if did:
                latest.write_text(text)
            changed |= did
            print(f"rundown: " + ", ".join(f"{k}={len(v.get('results', []))}" for k, v in feed["sports"].items())
                  + f" -> {'updated' if did else 'no change'}")
            continue
        did = save(sport, feed)
        changed |= did
        print(f"{sport}: {feed['date']} games={len(feed['games'])} plays={len(feed['plays'])} "
              f"props={len(feed['props'])} -> {'updated' if did else 'no change'}")
    try:
        prices = fetch("https://sel-daily.jyburns9.workers.dev/site/ncaab-prices.json")
        if save_prices(prices, OUT):
            print("NCAAB updated price pairs", len(prices["quotes"]))
    except Exception as exc:
        print("NCAAB prices skipped", exc)
    try:      # nothing published yet, or a bad file, must not stop the other feeds
        early = fetch("https://sel-daily.jyburns9.workers.dev/site/ncaaf-sniper.json")
        print(f"NCAA SNIPER: week of {early.get('week_of')} -> {'updated' if save_sniper(early) else 'no change'}")
    except Exception as exc:
        print(f"NCAA SNIPER: skipped ({exc})")
    try:      # CLV Performance Lab summary (display only); a missing file must not stop the other feeds
        clv = fetch("https://sel-daily.jyburns9.workers.dev/site/clv.json")
        if clv.get("schema") != "SEL_SITE_CLV_V1" or not isinstance(clv.get("cards"), list):
            raise ValueError(f"unexpected schema {clv.get('schema')!r}")
        d = OUT / "clv"
        d.mkdir(parents=True, exist_ok=True)
        text = json.dumps(clv, indent=1) + "\n"
        latest = d / "latest.json"
        body = lambda s: {k: v for k, v in json.loads(s).items() if k != "generated_utc"}  # noqa: E731
        did = not latest.exists() or body(latest.read_text()) != body(text)
        if did:
            latest.write_text(text)
        changed |= did
        print(f"CLV: {clv.get('total_graded_picks')} graded -> {'updated' if did else 'no change'}")
    except Exception as exc:
        print(f"CLV: skipped ({exc})")
    try:      # NHL Timing Lab summary (display only); a missing file must not stop the other feeds
        nt = fetch("https://sel-daily.jyburns9.workers.dev/site/nhl_timing.json")
        if nt.get("schema") != "SEL_SITE_NHL_TIMING_V1" or not isinstance(nt.get("windows"), list):
            raise ValueError(f"unexpected schema {nt.get('schema')!r}")
        d = OUT / "timing"
        d.mkdir(parents=True, exist_ok=True)
        text = json.dumps(nt, indent=1) + "\n"
        latest = d / "nhl.json"
        body = lambda s: {k: v for k, v in json.loads(s).items() if k != "generated_utc"}  # noqa: E731
        did = not latest.exists() or body(latest.read_text()) != body(text)
        if did:
            latest.write_text(text)
        changed |= did
        print(f"NHL timing: {nt.get('games')} games -> {'updated' if did else 'no change'}")
    except Exception as exc:
        print(f"NHL timing: skipped ({exc})")
    for sport in ("nhl", "nfl"):   # Prop candidates: a research shortlist (display only, not official picks, not graded)
        try:
            pc = fetch(f"https://sel-daily.jyburns9.workers.dev/site/prop-candidates-{sport}.json")
            if pc.get("schema") != "SEL_SITE_PROP_CANDIDATES_V1" or not isinstance(pc.get("selections"), list):
                raise ValueError(f"unexpected schema {pc.get('schema')!r}")
            if pc.get("official_picks") is not False or pc.get("sport") != sport.upper():
                raise ValueError("not a research shortlist")
            d = OUT / "prop-candidates"
            d.mkdir(parents=True, exist_ok=True)
            text = json.dumps(pc, indent=1) + "\n"
            latest = d / f"{sport}.json"
            body = lambda s: {k: v for k, v in json.loads(s).items() if k != "generated_utc"}  # noqa: E731
            did = not latest.exists() or body(latest.read_text()) != body(text)
            if did:
                latest.write_text(text)
            changed |= did
            print(f"{sport} prop candidates: {pc.get('date')} count={pc.get('count')} -> {'updated' if did else 'no change'}")
        except Exception as exc:
            print(f"{sport} prop candidates: skipped ({exc})")
    try:
        week = fetch("https://sel-daily.jyburns9.workers.dev/site/nfl-current-week.json")
        print(f"NFL tonight: {week.get('date')} -> {'updated' if save_current_week(week) else 'no change'}")
    except Exception as exc:
        print(f"NFL tonight: skipped ({exc})")
    for sport in ("nhl", "nfl"):
        try:      # there is none until the first list is pasted
            mine = fetch(f"https://sel-daily.jyburns9.workers.dev/research-props/{sport}/notes.json")
            print(f"{sport} research props: {mine.get('date')} -> {'updated' if save_research(mine) else 'no change'}")
        except Exception as exc:
            print(f"{sport} research props: skipped ({exc})")
    for sport, (_, name) in LABS.items():
        try:      # there is none until the first research package is run
            lab = fetch(f"https://sel-daily.jyburns9.workers.dev/site/{name}")
            print(f"{sport} Game Lab: {lab.get('date')} -> {'updated' if save_lab(lab, sport=sport) else 'no change'}")
        except Exception as exc:
            print(f"{sport} Game Lab: skipped ({exc})")
    for sport, url in BOARDS.items():
        try:
            board = fetch(url)
            if sport == "nfl" and not board.get("props"):       # Monday: the night game's board is published beside next week's
                try:
                    tonight = fetch(url.replace("/nfl.json", "/nfl-current-week.json"))
                    board = tonight if kickoff_left(tonight.get("props") or [], datetime.now(timezone.utc), "start_utc") else board
                except Exception:
                    pass
            did = save_board(sport, board)
        except Exception as e:  # a missing board must not stop the other feeds
            print(f"{sport} prop board: skipped ({e})")
            continue
        print(f"{sport} prop board: {board['date']} props={board['count']} -> {'updated' if did else 'no change'}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
