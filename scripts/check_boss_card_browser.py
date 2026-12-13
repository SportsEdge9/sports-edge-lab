"""Render the supplied artwork with fixture data; never write fixtures to the ledger."""
import argparse
import threading
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from playwright.sync_api import sync_playwright


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", type=Path, default=Path("/tmp/boss-card-preview"))
    args = parser.parse_args()
    args.output.mkdir(parents=True, exist_ok=True)
    root = Path(__file__).resolve().parents[1]

    class Quiet(SimpleHTTPRequestHandler):
        def log_message(self, *args):
            pass

    server = ThreadingHTTPServer(("127.0.0.1", 0), partial(Quiet, directory=str(root)))
    threading.Thread(target=server.serve_forever, daemon=True).start()
    base = f"http://127.0.0.1:{server.server_port}"
    fixture = {"schema": "SEL_BOSS_CARD_V1", "updated_utc": None, "wagers": [
        {"id":"test-game","date":"2026-12-18","sport":"nfl","bet_type":"game","pick":"Miami -6.5 (ATS)","teams":["MIA","NE"],"odds":-115,"risk_units":0.5,"result":"OPEN"},
        {"id":"test-prop","date":"2026-12-18","sport":"nhl","bet_type":"prop","pick":"Test Skater over 4.5 shots","player":"Test Skater","teams":["NYR"],"odds":125,"risk_units":1,"result":"OPEN"},
        {"id":"test-parlay","date":"2026-12-18","sport":"other","bet_type":"parlay","pick":"Two selections","odds":320,"risk_units":0.5,"result":"OPEN","legs":[{"pick":"Minnesota +4.5","sport":"nfl","teams":["MIN"],"odds":-110},{"pick":"New York ML","sport":"nhl","teams":["NYR"],"odds":-135}]},
        {"id":"test-win","date":"2025-01-01","sport":"nhl","bet_type":"prop","pick":"Historical test winner","odds":200,"risk_units":1,"result":"WIN"},
        {"id":"test-loss","date":"2025-01-02","sport":"nfl","bet_type":"game","pick":"Historical test loss","odds":-110,"risk_units":1,"result":"LOSS"}
    ]}
    errors = []
    try:
        with sync_playwright() as p:
            browser = p.chromium.launch()
            page = browser.new_page(viewport={"width":1280,"height":1000})
            page.on("pageerror", lambda error: errors.append(str(error)))
            page.route("**/data/boss-card/wagers.json*", lambda route: route.fulfill(json={"schema":"SEL_BOSS_CARD_V1","updated_utc":None,"wagers":[]}))
            page.goto(base + "/boss-card.html")
            page.get_by_text("Your card starts here.", exact=True).wait_for()
            page.locator(".history-art .art-history-number").first.wait_for()
            page.locator("img.source-art").evaluate_all("images => images.forEach(i => i.loading = 'eager')")
            page.wait_for_function("Array.from(document.querySelectorAll('img.source-art')).every(i => i.complete && i.naturalWidth === 1404)")
            assert page.locator(".history-art .art-history-number").all_text_contents() == ["—","—","—","—"]
            assert page.get_by_role("button", name="Export CSV").is_disabled()
            page.locator(".original-card-board").screenshot(path=str(args.output / "empty-card.png"))
            page.locator(".history-art").screenshot(path=str(args.output / "empty-history.png"))
            page.route("**/data/boss-card/wagers.json*", lambda route: route.fulfill(json=fixture))
            page.reload()
            page.locator(".visual-ticket[data-wager-id='test-game']").wait_for()
            page.locator("img.source-art").evaluate_all("images => images.forEach(i => i.loading = 'eager')")
            page.wait_for_function("Array.from(document.querySelectorAll('img.source-art')).every(i => i.complete && i.naturalWidth === 1404)")
            assert page.locator(".visual-ticket").count() == 5  # three open and two inside historical details
            assert page.locator(".history-art .art-history-number").all_text_contents() == ["1–1–0","50.0%","+1.00u","50.0%"]
            assert "+1.00u" in page.locator(".history-art .art-history-chart").inner_text()
            assert page.locator(".ticket-art-game .art-pick").first.inner_text() == "Miami -6.5 (ATS)"
            assert page.locator(".ticket-art-prop .art-player-name").first.inner_text().startswith("Test Skater")
            assert page.locator(".ticket-art-parlay .art-title").inner_text() == "2-LEG PARLAY"
            assert page.locator(".ticket-art-parlay .original-legs li").count() == 2
            logo_bounds=page.locator(".art-team>.team-logo>img").evaluate_all("images => images.map(image => { const a=image.getBoundingClientRect(), b=image.closest('.art-team').getBoundingClientRect(); return {top:a.top-b.top,bottom:b.bottom-a.bottom,left:a.left-b.left,right:b.right-a.right}; })")
            assert all(all(value >= -1 for value in bounds.values()) for bounds in logo_bounds), "A team logo extends beyond its artwork slot"
            for name, selector in [("all-wagers", ".original-card-board"),("single-game", ".ticket-art-game"),("player-prop", ".ticket-art-prop"),("parlay", ".ticket-art-parlay"),("history", ".history-art")]:
                page.locator(selector).first.screenshot(path=str(args.output / f"desktop-{name}.png"))
            page.set_viewport_size({"width":393,"height":852})
            assert page.evaluate("document.documentElement.scrollWidth <= innerWidth"), "Mobile page overflows horizontally"
            page.locator(".original-card-board").screenshot(path=str(args.output / "mobile-all-wagers.png"))
            page.locator(".history-art").screenshot(path=str(args.output / "mobile-history.png"))
            page.locator("#date").fill("2025-01-01")
            page.locator("#date").press("Tab")
            assert page.locator(".history-art .art-history-number").all_text_contents() == ["1–0–0","100.0%","+2.00u","200.0%"]
            page.get_by_role("button", name="All dates", exact=True).click()
            assert page.locator(".history-art .art-history-number").first.inner_text() == "1–1–0"
            page.locator("#sport").select_option("nhl")
            assert page.locator(".history-art .art-history-number").first.inner_text() == "1–0–0"
            assert not errors, errors
            browser.close()
        print("Browser checks passed: original assets, empty state, live overlays, all ticket types, accounting, historical filters and mobile width.")
    finally:
        server.shutdown()
        server.server_close()


if __name__ == "__main__":
    main()
