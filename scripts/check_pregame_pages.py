"""Open the three pregame centers and one game in each, in a real browser. Fails on a script error or a missing section."""
import functools, http.server, json, pathlib, threading
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parents[1]


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass


def main():
    srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=str(ROOT)))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    base, bad = f"http://127.0.0.1:{srv.server_port}/", []
    with sync_playwright() as p:
        b = p.chromium.launch()
        for sport, page, need in (("nfl", "nfl-game.html", "call qbs odds research props"), ("ncaaf", "ncaa-game.html", "call qbs odds research"), ("nhl", "nhl-pregame.html", "call goalies odds research props")):
            games = json.loads((ROOT / f"data/sel/{sport}/latest.json").read_text())["games"]
            for url, sel in ((page, None), *(((f"{page}?game={g['game_id']}", need) for g in games[:1]))):
                pg, errs = b.new_page(viewport={"width": 390, "height": 844}), []
                pg.on("pageerror", lambda e, errs=errs: errs.append(str(e)))
                pg.on("console", lambda m, errs=errs: errs.append(m.text) if m.type == "error" and "Failed to load resource" not in m.text else None)
                pg.route("**/*", lambda r: r.continue_() if r.request.url.startswith(base) else r.abort())
                pg.goto(base + url)
                try:
                    pg.wait_for_selector(".pg-hero", timeout=15000)
                except Exception:
                    errs.append("the page never drew")
                errs += [f"no #{i}" for i in (sel or "").split() if not pg.locator(f"#gx #{i}").count()]
                if not sel and games and not pg.locator(".pg-match").count():
                    errs.append("no games listed")
                if pg.evaluate("document.documentElement.scrollWidth") > 390:
                    errs.append("wider than the phone")
                print(url, "OK" if not errs else errs)
                bad += errs
                pg.close()
        b.close()
    srv.shutdown()
    if bad:
        raise SystemExit("Pregame page checks failed.")


if __name__ == "__main__":
    main()
