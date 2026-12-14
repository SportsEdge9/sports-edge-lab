"""Copy published targeted results into the website without running an engine.

This importer writes only data/sel/targeted-props/nhl/. It preserves the source
JSON bytes, including every submitted selection and all native engine fields.
"""
from __future__ import annotations

import json
import os
from pathlib import Path
import re
import sys
import urllib.request
import uuid

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "data" / "sel" / "targeted-props" / "nhl"
SOURCE = "https://sel-daily.jyburns9.workers.dev/targeted-props/nhl/latest.json"


def validate(raw: bytes) -> dict:
    feed = json.loads(raw)
    if feed.get("schema_version") != 1 or feed.get("sport") != "NHL":
        raise ValueError("Not an NHL targeted evaluation feed")
    if feed.get("official_daily_card") is not False:
        raise ValueError("Targeted results must be separate from the official card")
    if not isinstance(feed.get("results"), list):
        raise ValueError("Missing targeted results")
    if len(feed["results"]) != feed.get("selections_requested"):
        raise ValueError("Incomplete requested selections")
    if not re.fullmatch(r"\d{4}-\d{2}-\d{2}", str(feed.get("date", ""))):
        raise ValueError("Missing source slate label")
    if not re.fullmatch(r"[A-Za-z0-9_-]+", str(feed.get("run_id", ""))):
        raise ValueError("Missing source run identity")
    numbers = [r.get("selection_number") for r in feed["results"]]
    if any(type(n) is not int or n < 1 for n in numbers) or len(set(numbers)) != len(numbers):
        raise ValueError("Invalid selection identities")
    if any(r.get("status") == "EVALUATED" for r in feed["results"]):
        if feed.get("parity", {}).get("status") != "PASS":
            raise ValueError("Source numerical parity has not passed")
    return feed


def fetch() -> bytes:
    last = None
    for _ in range(2):
        try:
            req = urllib.request.Request(
                SOURCE + "?v=" + uuid.uuid4().hex,
                headers={"User-Agent": "Mozilla/5.0 (compatible; SEL-Hit-List/1.0)", "Cache-Control": "no-cache"},
            )
            with urllib.request.urlopen(req, timeout=25) as response:
                return response.read()
        except Exception as error:
            last = error
    raise RuntimeError("Targeted source unavailable after one retry") from last


def save(raw: bytes, out: Path = OUT) -> bool:
    feed = validate(raw)  # Complete validation before any existing file is touched.
    paths = [out / feed["date"] / (feed["run_id"] + ".json"), out / "latest.json"]
    changed = False
    for path in paths:
        if path.exists() and path.read_bytes() == raw:
            continue
        path.parent.mkdir(parents=True, exist_ok=True)
        temporary = path.with_suffix(".json.tmp")
        temporary.write_bytes(raw)
        os.replace(temporary, path)
        changed = True
    return changed


def main() -> int:
    try:
        raw = fetch()
        feed = validate(raw)
        changed = save(raw)
    except Exception as error:
        print("Hit List: source unavailable or invalid; saved evaluations retained (" + str(error) + ")")
        return 1
    print("Hit List: " + feed["date"] + " · " + str(len(feed["results"])) + " evaluations · " + ("updated" if changed else "no change"))
    return 0


if __name__ == "__main__":
    sys.exit(main())
