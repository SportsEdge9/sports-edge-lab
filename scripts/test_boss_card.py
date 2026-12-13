import copy
import io
import json
import pathlib
import tempfile
import unittest
from unittest.mock import patch

from import_boss_card import SCHEMA, issue_payload, main, merge_ledger


NOW = "2026-12-13T18:00:00+00:00"


def blank():
    return {"schema": SCHEMA, "updated_utc": None, "wagers": []}


def wager(**changes):
    return {"id": "historical-1", "date": "2025-01-03", "sport": "nhl", "pick": "Example under 2.5 shots", "odds": -135, "risk_units": 1, "result": "WIN", **changes}


class BossCardImportTests(unittest.TestCase):
    def test_backfill_preserves_existing_history(self):
        current = merge_ledger(blank(), wager(id="current", date="2026-12-13", result="OPEN"), NOW)
        result = merge_ledger(current, [wager(), wager(id="older", date="2024-02-01", result="LOSS")], NOW)
        self.assertEqual([w["id"] for w in result["wagers"]], ["current", "historical-1", "older"])
        self.assertEqual(result["wagers"][1]["date"], "2025-01-03")
        self.assertEqual(len(current["wagers"]), 1)

    def test_partial_settlement_retains_original_terms(self):
        current = merge_ledger(blank(), wager(result="OPEN"), NOW)
        result = merge_ledger(current, {"id": "historical-1", "result": "WIN", "actual": "2 shots"}, "2026-12-14T03:00:00+00:00")
        saved = result["wagers"][0]
        self.assertEqual((saved["result"], saved["odds"], saved["risk_units"]), ("WIN", -135, 1))
        self.assertEqual(saved["recorded_utc"], NOW)
        self.assertNotEqual(saved["updated_utc"], NOW)
        self.assertEqual(current["wagers"][0]["result"], "OPEN")

    def test_repeated_import_is_idempotent_and_separate_tickets_are_retained(self):
        current = merge_ledger(blank(), wager(), NOW)
        self.assertEqual(merge_ledger(current, wager(), "2026-12-14T00:00:00+00:00"), current)
        result = merge_ledger(current, wager(id="second-ticket"), NOW)
        self.assertEqual(len(result["wagers"]), 2)

    def test_original_price_stake_date_and_selection_cannot_be_replaced(self):
        current = merge_ledger(blank(), wager(), NOW)
        for field, value in {"odds": -150, "risk_units": 2, "date": "2026-01-01", "pick": "Different wager"}.items():
            with self.subTest(field=field), self.assertRaises(ValueError):
                merge_ledger(current, {"id": "historical-1", field: value}, NOW)

    def test_missing_historical_details_can_be_filled_later(self):
        current = merge_ledger(blank(), wager(odds=None, risk_units=None), NOW)
        self.assertEqual(current["wagers"][0]["result"], "WIN")
        result = merge_ledger(current, {"id": "historical-1", "odds": "+150", "risk_units": "0.5"}, NOW)
        self.assertEqual((result["wagers"][0]["odds"], result["wagers"][0]["risk_units"]), (150, 0.5))

    def test_invalid_batches_do_not_mutate_existing_history(self):
        current = merge_ledger(blank(), wager(), NOW)
        original = copy.deepcopy(current)
        for bad in [wager(id="bad", date="2026-02-30"), wager(id="bad", risk_units=-1), wager(id="bad", risk_units=True), wager(id="bad", odds=0), wager(id="bad", odds=100.5), wager(id="bad", result="MAYBE"), wager(id="bad", risk_units="NaN")]:
            with self.subTest(bad=bad), self.assertRaises((ValueError, TypeError)):
                merge_ledger(current, [wager(id="valid-new"), bad], NOW)
            self.assertEqual(current, original)
        with self.assertRaises(ValueError):
            merge_ledger(current, [wager(id="duplicate"), wager(id="duplicate")], NOW)

    def test_issue_form_backfills_and_settles_the_same_ticket(self):
        body = "### Event date\n2025-11-12\n\n### Sport\nNCAA Football\n\n### Wager\nExample +3.5\n\n### American odds\n-110\n\n### Units risked\n0.5\n\n### Result\nOPEN\n\n### Sportsbook\nFanDuel\n\n### Matchup\n_No response_\n\n### Final stat or score\n_No response_\n\n### Notes\nOriginal wager\n"
        current = merge_ledger(blank(), issue_payload(body, 123), NOW)
        result = merge_ledger(current, issue_payload(body.replace("\nOPEN\n", "\nWIN\n"), 123), NOW)
        self.assertEqual(len(result["wagers"]), 1)
        self.assertEqual(result["wagers"][0]["result"], "WIN")
        self.assertEqual(result["wagers"][0]["sport"], "ncaaf")
        self.assertEqual(result["wagers"][0]["date"], "2025-11-12")
        self.assertEqual(result["wagers"][0]["issue_number"], 123)

    def test_cli_rejects_invalid_batch_without_writing_or_leaving_temp_file(self):
        with tempfile.TemporaryDirectory() as directory:
            path = pathlib.Path(directory) / "wagers.json"
            original = json.dumps(merge_ledger(blank(), wager(), NOW))
            path.write_text(original)
            data = json.dumps([wager(id="new"), wager(id="bad", risk_units=0)])
            with patch("import_boss_card.LEDGER", path), patch("sys.argv", ["import_boss_card.py"]), patch("sys.stdin", io.StringIO(data)), patch("sys.stderr", io.StringIO()):
                self.assertEqual(main(), 1)
            self.assertEqual(path.read_text(), original)
            self.assertFalse(path.with_suffix(".tmp").exists())

    def test_presentation_metadata_and_nba_are_preserved(self):
        current = merge_ledger(blank(), wager(sport="nba", bet_type="Player prop", player="Example Player", player_image="https://a.espncdn.com/i/headshots/nba/players/full/1.png", teams="BOS, NYK"), NOW)
        saved = current["wagers"][0]
        self.assertEqual(saved["bet_type"], "prop")
        self.assertEqual(saved["teams"], [{"code": "BOS", "sport": "nba"}, {"code": "NYK", "sport": "nba"}])
        self.assertEqual(merge_ledger(current, {"id": saved["id"], "actual": "2 shots"}, NOW)["wagers"][0]["player"], "Example Player")

    def test_multi_leg_ticket_remains_one_wager_and_original_leg_prices_are_preserved(self):
        entry = wager(result="OPEN", odds=596, legs=[{"pick":"Example A -2.5","sport":"nfl","odds":-110,"teams":["KC"]}, {"pick":"Example B ML","sport":"nhl","odds":-125,"teams":["NYR"]}])
        current = merge_ledger(blank(), entry, NOW)
        self.assertEqual(len(current["wagers"]), 1)
        self.assertEqual(current["wagers"][0]["bet_type"], "parlay")
        self.assertNotIn("risk_units", current["wagers"][0]["legs"][0])
        settled = merge_ledger(current, {"id":entry["id"],"result":"WIN"}, NOW)
        self.assertEqual(len(settled["wagers"]), 1)
        changed = copy.deepcopy(entry)
        changed["legs"][0]["odds"] = -150
        with self.assertRaises(ValueError):
            merge_ledger(current, changed, NOW)

    def test_untrusted_image_urls_and_invalid_team_metadata_are_rejected(self):
        for url in ("javascript:alert(1)","https://a.espncdn.com.evil.example/image.png","https://user:password@assets.nhle.com/image.png","./assets/../private.png"):
            with self.subTest(url=url), self.assertRaises(ValueError):
                merge_ledger(blank(), wager(player_image=url), NOW)
        for teams in ([{"code":"KC<script>"}],[{"code":"ALA","id":"../333"}],[{"code":"KC","sport":"wrong"}]):
            with self.subTest(teams=teams), self.assertRaises(ValueError):
                merge_ledger(blank(), wager(teams=teams), NOW)

    def test_new_ticket_form_accepts_visual_details_and_plain_parlay_legs(self):
        body="### Event date\n2025-01-03\n### Sport\nNFL\n### Wager\nTwo selections\n### American odds\n+264\n### Units risked\n1\n### Result\nWIN\n### Bet type\nParlay\n### Team codes\nKC, BUF\n### Parlay legs\nExample A -2.5\nExample B ML\n"
        saved=merge_ledger(blank(), issue_payload(body, 321), NOW)["wagers"][0]
        self.assertEqual(saved["bet_type"], "parlay")
        self.assertEqual(len(saved["legs"]), 2)
        self.assertEqual(saved["risk_units"], 1)


if __name__ == "__main__":
    unittest.main()
