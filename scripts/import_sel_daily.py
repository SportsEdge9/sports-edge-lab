"""Import the daily engine results from the sel-daily pipeline into the website.

Runs in GitHub Actions on a schedule. Reads the published feed (no ChatGPT, no uploads):
  https://sel-daily.jyburns9.workers.dev/site/<sport>.json (nhl, nfl, ncaaf, ncaab)
and writes:
  data/sel/<sport>/latest.json        latest engine results (what pages should read)
  data/sel/<sport>/<YYYY-MM-DD>.json  one file per run day, kept as history

Only data/sel/ is written. Existing pages and feeds are never touched.
Exit code 0 with "no change" when the feed hasn't changed.
"""
from __future__ import annotations

import json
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
ROOT = pathlib.Path(__file__).resolve().parents[1]
OUT = ROOT / "data" / "sel"


def fetch(url: str) -> dict:
    req = urllib.request.Request(url + "?nocache=1", headers={"User-Agent": "sel-site-import", "Cache-Control": "no-cache"})
    with urllib.request.urlopen(req, timeout=30) as r:
        return json.load(r)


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
    return 0


if __name__ == "__main__":
    sys.exit(main())
