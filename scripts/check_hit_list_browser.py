"""Check the published Hit List UI using saved results; never run an engine."""
import argparse
import copy
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import json
from pathlib import Path
import shutil
import threading

from playwright.sync_api import sync_playwright


ROOT = Path(__file__).resolve().parents[1]
SEED = ROOT / "data/sel/targeted-props/nhl/2026-12-14/49347118832-1.json"
WRITEUP = ROOT / "data/sel/nhl/writeups/2026-12-14.json"   # same slate as SEED; the live files change every day


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", type=Path, default=Path("/tmp/hit-list-preview"))
    args = parser.parse_args()
    args.output.mkdir(parents=True, exist_ok=True)
    feed = json.loads(SEED.read_text())
    errors = []

    class Quiet(SimpleHTTPRequestHandler):
        def log_message(self, *args):
            pass

    server = ThreadingHTTPServer(("127.0.0.1", 0), partial(Quiet, directory=str(ROOT)))
    threading.Thread(target=server.serve_forever, daemon=True).start()
    base = "http://127.0.0.1:" + str(server.server_port)
    try:
        with sync_playwright() as p:
            browser = p.chromium.launch(executable_path=shutil.which("chromium"))
            context = browser.new_context(viewport={"width": 1280, "height": 1000})
            context.route("**/*", lambda route: route.continue_() if route.request.url.startswith(base) else route.abort())
            context.route("**/data/sel/targeted-props/nhl/latest.json*", lambda route: route.fulfill(body=SEED.read_text(), content_type="application/json"))
            context.route("**/data/sel/nhl/writeups/latest.json*", lambda route: route.fulfill(body=WRITEUP.read_text(), content_type="application/json"))
            page = context.new_page()
            page.on("pageerror", lambda error: errors.append(str(error)))
            page.goto(base + "/hit-list.html?v=browser-check")
            assert not page.locator(".hl-item").first.is_visible()        # an old run stays closed until asked for
            page.locator("[data-hl-old]").click()
            page.locator(".hl-item").nth(7).wait_for()
            assert page.locator(".hl-item").count() == 8
            assert page.locator(".hl-number").all_text_contents() == [str(i) for i in range(1, 9)]
            assert "8 EVALUATIONS" in page.locator("[data-hl-status]").inner_text()
            assert page.locator(".hl-badge-lean").count() == 2
            assert sum("ENGINE PASS" in t for t in page.locator(".hl-badge").all_text_contents()) == 6
            assert page.locator(".hl-research").count() == 8
            assert "RESEARCH STRONG SUPPORT" in page.locator(".hl-item").first.inner_text()
            assert page.locator(".hl-banner img").evaluate("img => img.complete && img.naturalWidth === 2172")

            # Check every displayed number against its corresponding source field.
            for index, result in enumerate(feed["results"]):
                item = page.locator(".hl-item").nth(index)
                item.locator("summary").focus()
                item.locator("summary").press("Enter")
                assert item.locator("details").get_attribute("open") is not None
                fields = item.locator(".hl-fields").evaluate("dl => Object.fromEntries(Array.from(dl.children).map(x => [x.querySelector('dt').textContent,x.querySelector('dd').textContent]))")
                assert fields["Projection"] == format(result["projection"], ".2f")
                for label, key in [("Raw probability", "raw_probability"), ("Calibrated probability", "calibrated_probability"), ("Market probability", "market_probability"), ("Break-even probability", "break_even_probability"), ("Final probability", "final_probability")]:
                    assert fields[label] == format(result[key] * 100, ".2f") + "%"
                assert fields["Engine tier"] == result["tier"]
                assert fields["Fair American odds"] == ("+" if result["fair_odds"] > 0 else "") + str(result["fair_odds"])
                assert fields["EV"] == ("+" if result["ev"] > 0 else "") + format(result["ev"] * 100, ".2f") + "%"
                assert result["cautions"] == item.locator(".hl-cautions li").all_text_contents()
                item.locator("summary").press("Enter")
            page.locator("#sel-hit-list").screenshot(path=str(args.output / "desktop-hit-list.png"))

            for width in [393, 320]:
                page.set_viewport_size({"width": width, "height": 852})
                assert page.evaluate("document.documentElement.scrollWidth <= innerWidth"), "Dedicated page overflows at " + str(width)
                page.locator(".hl-item").nth(2).locator("summary").click()
                assert page.evaluate("document.documentElement.scrollWidth <= innerWidth"), "Expanded row overflows at " + str(width)
                page.locator(".hl-item").nth(2).locator("summary").click()
            page.set_viewport_size({"width": 393, "height": 852})
            page.locator("#sel-hit-list").screenshot(path=str(args.output / "mobile-hit-list.png"))

            # The homepage shows the owner's own short list as written, whatever the engine graded it.
            mine = {"date": None, "prop_notes": ["HIT LIST: Z. Two (PHI) Points OVER 0.5 -120: CAUTION. Rank 2. Second reason.",
                                                 "HIT LIST: M. Michkov (PHI) Shots on Goal UNDER 2.5 -196: SUPPORT. Rank 1. First reason.",
                                                 "HIT LIST: NYI @ COL Moneyline COL -260: AGAINST. Rank 3. Third reason."]}
            mine["date"] = page.evaluate("new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date())")
            board = {"date": mine["date"], "props": [{"player": "M. Michkov", "player_id": "8484387", "team": "PHI", "matchup": "NYR @ PHI", "market": "sog", "side": "under", "line": 2.5,
                                                       "price": -175, "final_prob": .6475, "tier": "PASS", "start_utc": "2026-12-17T00:30:00Z", "second_opinion": {"prob": .6803}}]}
            page.route("**/data/sel/nhl/writeups/latest.json*", lambda route: route.fulfill(json=mine))
            page.route("**/data/sel/prop-board/nhl.json*", lambda route: route.fulfill(json=board))
            page.route("**/data/sel/nfl/writeups/latest.json*", lambda route: route.fulfill(json={"date": "2000-01-01", "prop_notes": []}))
            page.goto(base + "/homepage-v14.html?v=browser-check")
            page.locator("#sel-hit-list .hl-item").nth(2).wait_for()
            assert page.locator("#sel-hit-list .hl-item").count() == 3
            assert page.locator("#sel-hit-list").evaluate("el => el.previousElementSibling.id") == "sel-prop-finder"
            assert page.locator("#sel-hit-list .hl-player").all_text_contents() == ["M. Michkov (PHI)", "Z. Two (PHI)", "COL"]
            first = page.locator("#sel-hit-list .hl-item").first.inner_text()
            assert all(t in first for t in ["UNDER 2.5 Shots on goal · -196", "Blended 64.8%", "New engine 68.0%", "RESEARCH SUPPORT", "ENGINE PASS AT -175", "First reason."]), first
            assert "No engine number" in page.locator("#sel-hit-list .hl-item").nth(1).inner_text()
            assert "3 picks" in page.locator("#sel-hit-list [data-my-status]").inner_text()
            assert page.locator("[data-top6-rows] [data-hit-list-pick]").count() == 3
            assert page.locator("#sel-hit-list").evaluate("el => el.scrollWidth <= el.clientWidth")
            page.locator("#sel-hit-list").scroll_into_view_if_needed()
            page.wait_for_function("document.querySelector('#sel-hit-list .hl-banner img').naturalWidth === 2172")
            page.locator("#sel-hit-list").screenshot(path=str(args.output / "homepage-hit-list.png"))

            # The full page leads with the same list; an older write-up is never shown as today's.
            page.goto(base + "/hit-list.html?v=mine-check")
            page.locator("#my-hit-list .hl-item").nth(2).wait_for()
            page.locator("#my-hit-list").screenshot(path=str(args.output / "my-hit-list.png"))
            mine["date"] = "2026-12-01"
            page.goto(base + "/homepage-v14.html?v=old-list-check")
            page.locator("#sel-hit-list").get_by_text("isn't posted yet").wait_for()
            assert page.locator("#sel-hit-list .hl-item").count() == 0
            page.unroute("**/data/sel/nhl/writeups/latest.json*")

            # Rejects remain numbered; null values stay unavailable and zeros stay zero.
            fixture = copy.deepcopy(feed)
            fixture["results"][0].update({"projection": 0, "raw_probability": 0, "final_probability": 0, "ev": 0})
            fixture["results"].append({"selection_number": 9, "requested": {"player": "<img src=x onerror=alert(1)>"}, "status": "REJECTED", "tier": None, "cautions": ["Player identity unresolved"]})
            fixture["selections_requested"] = 9
            page.route("**/data/sel/targeted-props/nhl/latest.json*", lambda route: route.fulfill(json=fixture))
            page.goto(base + "/hit-list.html?v=rejected-check")
            page.locator("[data-hl-old]").click()
            page.locator(".hl-item").nth(8).wait_for()
            assert page.locator(".hl-number").last.inner_text() == "9"
            assert "ENGINE REJECTED" in page.locator(".hl-item").last.inner_text()
            assert page.locator(".hl-item").last.locator(".hl-summary-metric strong").all_text_contents() == ["—", "—", "—"]
            assert page.locator(".hl-item").first.locator(".hl-summary-metric strong").all_text_contents() == ["0.00", "0.00%", "0.00%"]
            assert page.locator("img[src='x']").count() == 0

            # Exact selection matching prevents another market/side/line's note attaching.
            checks = page.evaluate("""async input => {
                const {researchFor} = await import('./hit-list.mjs?v=20261214');
                const r=input.result, w=input.writeup, d=input.date;
                return [researchFor(r,w,d)!==null,
                  researchFor({...r,requested:{...r.requested,threshold:8.5}},w,d)===null,
                  researchFor({...r,requested:{...r.requested,side:'under'}},w,d)===null,
                  researchFor({...r,requested:{...r.requested,market:'goals'}},w,d)===null,
                  researchFor(r,{...w,date:'2000-01-01'},d)===null];
            }""", {"result": feed["results"][0], "writeup": json.loads(WRITEUP.read_text()), "date": feed["date"]})
            assert all(checks), checks

            # Grading displays original quotes and supplied results without changing projections.
            graded = json.loads((ROOT / "data/sel/hit-list/ledger.json").read_text())
            jones = next(r for r in graded["records"] if r["research"]["evaluation"]["requested"]["player"] == "Seth Jones")
            for field in ["settlement", "hit_list_settlement"]:
                jones[field].update(outcome="WIN", actual=1, reason="Isolated browser fixture: official final statistic", source="https://api-web.nhle.com/v1/gamecenter/2026020532/boxscore")
            for cohort in ["research", "hit_list"]:
                jones["returns"][cohort] = {"units": .9524, "risk_units": 1}
            graded["summary"]["hit_list"].update(record="1-0-0", units=.9524, roi=.9524)
            page.route("**/data/sel/hit-list/ledger.json*", lambda route: route.fulfill(json=graded))
            page.goto(base + "/hit-list.html?v=grading-check")
            page.locator("[data-hl-old]").click()
            page.locator(".hl-item[data-selection-number='3'] .hl-grade-win").wait_for()
            assert "1-0-0" in page.locator("[data-hl-results]").inner_text()
            assert "+0.95u" in page.locator("[data-hl-results]").inner_text()
            assert "95.24%" in page.locator("[data-hl-results]").inner_text()
            graded_item = page.locator(".hl-item[data-selection-number='3']")
            assert "Original graded quote: -105 fanduel" in graded_item.locator(".hl-settlement").text_content()
            assert "Actual: 1" in graded_item.locator(".hl-settlement").text_content()
            assert graded_item.locator(".hl-summary-metric strong").all_text_contents() == ["0.64", "53.95%", "+5.33%"]
            assert page.locator("#hit-list-history .hl-history-group").count() == 2
            # The live history grows every day, so compare with the ledger rather than a fixed number.
            for group, cohort in enumerate(["hit_list", "research"]):
                expected = sum(bool(r.get(cohort)) for r in graded["records"])
                assert expected and page.locator("#hit-list-history .hl-history-group").nth(group).locator("tbody tr").count() == expected
            assert page.evaluate("document.documentElement.scrollWidth <= innerWidth"), "Grading history overflows mobile"
            page.locator("#sel-hit-list").screenshot(path=str(args.output / "mobile-hit-list-grading.png"))

            page.unroute("**/data/sel/hit-list/ledger.json*")
            page.route("**/data/sel/hit-list/ledger.json*", lambda route: route.fulfill(status=503, body="unavailable"))
            page.goto(base + "/hit-list.html?v=grading-outage-check")
            page.locator("[data-hl-old]").click()
            page.get_by_text("Results are not available yet. Prop evaluations remain unchanged.").wait_for()
            assert page.locator(".hl-item").count() == 9

            fixture["date"] = "2025-01-01"
            page.goto(base + "/hit-list.html?v=older-slate-check")
            page.locator("[data-hl-old]").click()
            page.locator(".hl-item").nth(8).wait_for()
            assert "2025-01-01" in page.locator("[data-hl-status]").inner_text()

            page.unroute("**/data/sel/targeted-props/nhl/latest.json*")
            failures = []
            def unavailable(route):
                failures.append(route.request.url)
                route.fulfill(status=503, body="unavailable")
            page.route("**/data/sel/targeted-props/nhl/latest.json*", unavailable)
            page.goto(base + "/hit-list.html?v=unavailable-check")
            page.locator("[data-hl-old]").click()
            page.get_by_text("Targeted evaluations unavailable. Try again shortly.").wait_for()
            assert len(failures) == 2
            assert page.locator(".hl-item").count() == 0
            assert not errors, errors
            browser.close()
        print("Hit List browser checks passed: all eight evaluations, the owner's short list, native fields, separate research, numbering, rejects, keyboard access, mobile layout, source failures and both destinations.")
    finally:
        server.shutdown()
        server.server_close()


if __name__ == "__main__":
    main()
