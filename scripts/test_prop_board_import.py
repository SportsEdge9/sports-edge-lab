"""The Prop Finder board import: complete boards only, kept apart from the pick feeds."""
import io
import json
from pathlib import Path
import tempfile
import unittest
from unittest import mock

import import_sel_daily as imp


class BoardImport(unittest.TestCase):
    board = {"schema": imp.BOARD_SCHEMA, "sport": "NHL", "date": "2026-12-16", "count": 1, "props": [{"tier": "PASS"}]}

    def test_saved_whole_and_only_in_its_own_folder(self):
        with tempfile.TemporaryDirectory() as tmp:
            out = Path(tmp)
            self.assertTrue(imp.save_board("nhl", self.board, out))
            self.assertFalse(imp.save_board("nhl", self.board, out))
            self.assertFalse(imp.save_board("nhl", {**self.board, "date": "2026-12-15"}, out))   # never go back a day
            self.assertEqual([str(p.relative_to(out)) for p in out.rglob("*.json")], ["prop-board/nhl.json"])
            self.assertEqual(json.loads((out / "prop-board/nhl.json").read_text()), self.board)

    def test_incomplete_or_wrong_board_is_refused(self):
        with tempfile.TemporaryDirectory() as tmp:
            for bad in ({**self.board, "count": 2}, {**self.board, "schema": "x"}, {**self.board, "sport": "NFL"}):
                with self.assertRaises(ValueError):
                    imp.save_board("nhl", bad, Path(tmp))

    def test_research_list_is_saved_and_never_goes_back(self):
        feed = {"schema": "SEL_SITE_RESEARCH_PROPS_V1", "sport": "NHL", "date": "2026-12-28", "generated_utc": "x", "props": []}
        with tempfile.TemporaryDirectory() as tmp:
            self.assertTrue(imp.save_research(feed, Path(tmp)))
            self.assertFalse(imp.save_research(feed, Path(tmp)))
            self.assertFalse(imp.save_research({**feed, "date": "2026-12-27"}, Path(tmp)))
            self.assertEqual([str(p.relative_to(tmp)) for p in Path(tmp).rglob("*.json")], ["research-props/nhl.json"])
            self.assertTrue(imp.save_research({**feed, "sport": "NFL"}, Path(tmp)))      # beside hockey's, never over it
            self.assertEqual(json.loads((Path(tmp) / "research-props/nhl.json").read_text())["sport"], "NHL")
            with self.assertRaises(ValueError):
                imp.save_research({**feed, "schema": "x"}, Path(tmp))

    def test_mondays_night_game_is_kept_beside_next_weeks_card(self):
        nfl = {**self.board, "sport": "NFL", "props": [{"start_utc": "2999-01-01T01:15Z"}]}
        empty = {**nfl, "date": "2026-12-17", "count": 0, "props": []}
        card = {"schema": "SEL_SITE_NFL_V1", "date": "2026-12-28", "generated_utc": "2026-12-28T21:00", "week": 16, "games": [], "plays": [], "props": []}
        with tempfile.TemporaryDirectory() as tmp:
            out = Path(tmp)
            self.assertTrue(imp.save_board("nfl", nfl, out))
            self.assertFalse(imp.save_board("nfl", empty, out))          # tonight's props stay until kickoff
            (out / "prop-board/nfl.json").write_text(json.dumps({**nfl, "props": [{"start_utc": "2020-01-01T01:15Z"}]}))
            self.assertTrue(imp.save_board("nfl", empty, out))
            self.assertTrue(imp.save_current_week(card, out))
            self.assertFalse(imp.save_current_week({**card, "generated_utc": "2026-12-21T21:00"}, out))      # never goes back

    def test_nan_in_a_feed_is_saved_as_null(self):
        with mock.patch.object(imp.urllib.request, "urlopen", return_value=io.BytesIO(b'{"away_rank": NaN, "home_rank": 13.0}')):
            self.assertEqual(imp.fetch("https://example.test/x.json"), {"away_rank": None, "home_rank": 13.0})


if __name__ == "__main__":
    unittest.main()
