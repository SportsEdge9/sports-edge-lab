"""python -m unittest scripts/test_game_lab_import.py"""
import json
import pathlib
import sys
import tempfile
import unittest

sys.path.insert(0, str(pathlib.Path(__file__).parent))
from import_sel_daily import save_lab

FEED = {"schema": "SEL_SITE_GAME_LAB_V1", "date": "2026-12-28", "games": [], "results": [], "record": {"games": 0}}


class GameLabImport(unittest.TestCase):
    def test_saves_once_and_never_goes_back(self):
        with tempfile.TemporaryDirectory() as d:
            out = pathlib.Path(d)
            self.assertTrue(save_lab(FEED, out))
            self.assertFalse(save_lab(FEED, out))
            self.assertFalse(save_lab({**FEED, "date": "2026-12-27"}, out))
            self.assertTrue(save_lab({**FEED, "record": {"games": 3}}, out))
            self.assertEqual(json.loads((out / "game-lab/nhl.json").read_text())["record"]["games"], 3)

    def test_refuses_anything_else(self):
        with tempfile.TemporaryDirectory() as d:
            for bad in ({**FEED, "schema": "X"}, {**FEED, "games": None}, {**FEED, "date": ""}):
                with self.assertRaises(ValueError):
                    save_lab(bad, pathlib.Path(d))

    def test_each_sport_keeps_its_own_file(self):
        nfl = {**FEED, "schema": "SEL_SITE_FOOTBALL_LAB_V1", "sport": "NFL"}
        with tempfile.TemporaryDirectory() as d:
            out = pathlib.Path(d)
            self.assertTrue(save_lab(nfl, out, "nfl"))
            self.assertEqual([p.name for p in (out / "game-lab").iterdir()], ["nfl.json"])
            for feed, sport in ((nfl, "ncaaf"), (nfl, "nhl"), (FEED, "nfl")):
                with self.assertRaises(ValueError):
                    save_lab(feed, out, sport)


if __name__ == "__main__":
    unittest.main()
