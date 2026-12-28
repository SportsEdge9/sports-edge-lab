"""Check NFL publishing in the browser with intercepted fixtures; never run an engine."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import json
from pathlib import Path
import threading

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]


def main():
    class Quiet(SimpleHTTPRequestHandler):
        def log_message(self, *args):
            pass

    server = ThreadingHTTPServer(("127.0.0.1", 0), partial(Quiet, directory=str(ROOT)))
    threading.Thread(target=server.serve_forever, daemon=True).start()
    base = "http://127.0.0.1:" + str(server.server_port)
    fixture = {"game_id": "test_PIT_JAX", "away": "PIT", "home": "JAX", "matchup": "PIT @ JAX",
               "kickoff_utc": "2000-01-01T18:00:00Z", "engine_pick": "JAX", "home_win_prob": .69,
               "engine_home_spread": -6, "market_home_spread": -5.5, "engine_total": 40,
               "market_total": 38.5, "qb_flags": []}
    feed = {"date": "2000-01-01", "week": 14, "engines": {"games": "NFL-G1 v1.1", "props": None},
            "games": [fixture], "plays": [], "early": [], "props": []}
    notes = {"date": "2000-01-01", "games": [], "market_movers": [], "prop_notes": []}
    errors = []
    try:
        with sync_playwright() as pw:
            browser = pw.chromium.launch()
            context = browser.new_context(viewport={"width": 393, "height": 852})
            context.route("**/*", lambda r: r.continue_() if r.request.url.startswith(base) else r.abort())
            context.route("**/data/sel/nfl/latest.json?*", lambda r: r.fulfill(json=feed))
            # Mondays add that night's game from its own file (tested in nfl-publishing.test.mjs); here only the main card is counted.
            context.route("**/data/sel/nfl/current-week.json?*", lambda r: r.fulfill(status=404))
            context.route("**/data/sel/nfl/writeups/latest.json?*", lambda r: r.fulfill(json=notes))
            page = context.new_page()
            page.on("pageerror", lambda e: errors.append(str(e)))
            page.goto(base + "/sel-sport.html?sport=nfl&v=482138")
            page.locator(".sel-nfl-picks").wait_for()
            text = page.locator(".sel-nfl-picks").inner_text()
            for expected in ["SEL ENGINE — ML PICK", "JACKSONVILLE", "69.0%", "SEL ENGINE — ATS PICK", "JACKSONVILLE -5.5", "Projected margin: 6 | Edge: +0.5 points", "Wager classification", "PASS"]:
                assert expected in text, (expected, text)
            assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")

            # An engine winner can be the opposite of its ATS direction.
            result = page.evaluate("""g => SEL_ENGINE.nflSelections({...g, market_home_spread:-7},{plays:[]})""", fixture)
            assert result["ml"] == "JAX" and result["ats"] == "PIT"
            assert result["line"] == 7 and result["edge"] == 1
            away = page.evaluate("""g => SEL_ENGINE.nflSelections({...g,engine_pick:'PIT',home_win_prob:.31,engine_home_spread:6,market_home_spread:5.5},{plays:[]})""", fixture)
            assert away["ml"] == "PIT" and away["atsLabel"] == "PITTSBURGH -5.5" and away["winProb"] == .69
            equal = page.evaluate("g => SEL_ENGINE.nflSelections({...g,market_home_spread:-6},{plays:[]})", fixture)
            assert equal["atsLabel"] == "NO EDGE" and equal["ats"] is None
            missing = page.evaluate("g => SEL_ENGINE.nflSelections({...g,market_home_spread:null},{plays:[]})", fixture)
            assert missing["atsLabel"] == "UNAVAILABLE" and missing["edge"] is None
            explicit = page.evaluate("""g => SEL_ENGINE.nflSelections(g,{plays:[{game_id:g.game_id,market:'spread',team:'PIT',line:7,tier:'LEAN',ev:.01234}]})""", fixture)
            assert explicit["atsLabel"] == "PITTSBURGH +7" and explicit["classification"] == "LEAN"
            early = page.evaluate("""g => SEL_ENGINE.nflSelections(g,{plays:[],early:[{game_id:g.game_id,market:'spread',team:'PIT',line:7,tier:'EARLY'}]})""", fixture)
            assert early["atsLabel"] == "JACKSONVILLE -5.5" and early["classification"] == "PASS"
            stale_note = page.evaluate("note => SEL_ENGINE.nflResearchNote(note)", {"verdict": "SUPPORT", "text": "ATS direction: PITTSBURGH\nTackle injuries matter."})
            assert stale_note["verdict"] is None and "ATS direction" not in stale_note["text"]
            clean_note = page.evaluate("""() => SEL_ENGINE.nflResearchNote({verdict:'AGAINST',verdict_basis:'SEL NFL-G1',text:'Tackle injuries matter.'})""")
            assert clean_note["verdict"] == "AGAINST"

            # Verify the entire current production slate through the real card renderer.
            current = json.loads((ROOT / "data/sel/nfl/latest.json").read_text())
            feed.clear()
            feed.update(current)
            page.reload()
            page.wait_for_function("document.querySelectorAll('.sel-nfl-picks').length === " + str(len(current["games"])))
            assert page.locator(".sel-nfl-picks").count() == len(current["games"])
            assert page.locator(".sel-nfl-label").all_text_contents().count("SEL ENGINE — ATS PICK") == len(current["games"])

            # The legacy report bridge must not overwrite an NFL-G1 game center.
            feed.update({"games": [fixture], "plays": [], "early": [], "props": []})
            page.goto(base + "/nfl-schedule.html?sport=NFL&v=823619")
            page.wait_for_function("""() => typeof window.SEL_ENGINE_MODEL === 'function' &&
                window.SEL_ENGINE_MODEL({sport:'NFL',away:{name:'Pittsburgh Steelers'},home:{name:'Jacksonville Jaguars'}}) !== null""")
            source = (ROOT / "nfl-schedule.html").read_text()
            renderer = "function nativeRender(g,target)" + source.split("function nativeRender(g,target)", 1)[1].split("\nconst originalPregame=", 1)[0]
            protected = page.evaluate("""renderer => {
                const g = {sport:'NFL',id:'test-only',date:'2000-01-01T18:00:00Z',
                    away:{name:'Pittsburgh Steelers',abbr:'PIT'},home:{name:'Jacksonville Jaguars',abbr:'JAX'}};
                const target=document.createElement('div');target.innerHTML='<div class="reference-feature"><strong class="protected-score">ENGINE SCORE PRESERVED</strong></div>';
                document.body.append(target);
                const reports=()=>[{phase:'final_review',summary:{away_score:99,home_score:0,ml:'ALTERNATIVE TEAM',ats:'ALTERNATIVE TEAM +7'},engines:[]},
                    {phase:'props',report:'INDEPENDENT PLAYER PROP REPORT PRESERVED'}];
                // Exercise the real private renderer with a controlled report source.
                const render=new Function('selReportFor','forecast','nonblank','selReportExport','return ('+renderer+')')(
                    reports,rows=>rows.find(r=>r.phase==='final_review'),v=>typeof v==='string'&&v.trim(),()=>{});
                try {render(g,target);target.querySelectorAll('details').forEach(d=>d.open=true);return target.innerText;} finally {target.remove();}
            }""", renderer)
            assert "ENGINE SCORE PRESERVED" in protected
            assert "SEL ENGINE — ATS PICK" in protected
            assert "ALTERNATIVE TEAM" not in protected
            assert "INDEPENDENT PLAYER PROP REPORT PRESERVED" in protected
            assert not errors, errors
            browser.close()
    finally:
        server.shutdown()
    print("NFL display checks passed: explicit picks, PASS, spread signs, missing/tied lines, SNIPER isolation, mobile and full current slate.")


if __name__ == "__main__":
    main()
