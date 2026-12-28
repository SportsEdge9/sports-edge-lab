"""Full school and team names work as headings, and a SNIPER line list never replaces the research."""
import io
import json
from pathlib import Path
import tempfile
import unittest
from unittest import mock

import import_writeup as w

CARD = {"games": [{"matchup": "DUKE @ ARIZ", "away": "DUKE", "home": "ARIZ", "away_name": "Duke", "home_name": "Arizona"},
                  {"matchup": "TA&M @ VT", "away": "TA&M", "home": "VT", "away_name": "Texas A&M", "home_name": "Virginia Tech"},
                  {"matchup": "BAY @ MIA", "away": "BAY", "home": "MIA", "away_name": "Baylor", "home_name": "Miami"}]}
LINES = "SEL NFL SNIPER MARKET IMPORT\nDATE: 2026-12-27\nWEEK: 17\nBASELINE: SUNDAY\n\nGAME | FAVORITE | SPREAD | TOTAL\nBAL @ CIN | CIN | -7 | 50.5\nNYG @ DAL | DAL | PK | 52.5\n\nMARKET WATCH\nBAL @ CIN: 4-point difference"


class Site(unittest.TestCase):
    def setUp(self):
        t = tempfile.TemporaryDirectory(); self.addCleanup(t.cleanup)
        self.out = Path(t.name); (self.out / "ncaaf").mkdir(); (self.out / "ncaaf/latest.json").write_text(json.dumps(CARD))
        p = mock.patch.object(w, "OUT", self.out); p.start(); self.addCleanup(p.stop)

    def post(self, sport, text, date="2026-12-27"):
        body = f"### Sport\n{sport}\n### Date\n{date}\n### WEBSITE COPY\n{text}"
        with mock.patch("sys.stdin", io.StringIO(body)), mock.patch("sys.stdout", new_callable=io.StringIO) as said:
            self.assertEqual(w.main(), 0)
        return said.getvalue()

    def latest(self, sport):
        return json.loads((self.out / sport / "writeups/latest.json").read_text())

    def test_school_names_become_the_card_codes(self):
        self.post("NCAA", "BOWLS\n\nDUKE @ ARIZONA\nHoliday Bowl\nTHE BOSS'S TAKE\nGood.\nTHE FINAL VERDICT\nVerdict: AGAINST\n## Texas A&M @ Virginia Tech | Military Bowl\nText\nBAYLOR @ MIAMI\nMore")
        g = self.latest("ncaaf")["games"]
        self.assertEqual([x["matchup"] for x in g], ["DUKE @ ARIZ", "TA&M @ VT", "BAY @ MIA"])
        self.assertEqual((g[0]["verdict"], g[0]["sections"]["boss_take"]["text"]), ("AGAINST", "Good."))

    def test_the_skinny_holds_the_verdict_and_a_matrix_flag_does_not(self):
        self.post("NCAA", "DUKE @ ARIZONA\nTHE MATRIX\nFlags: CAUTION 10+, BOWL\nTHE SKINNY\nAGAINST \u2014 Arizona -5.5\nBAYLOR @ MIAMI\nTHE MATRIX\nFlags: CAUTION 10+")
        g = self.latest("ncaaf")["games"]
        self.assertEqual([x["verdict"] for x in g], ["AGAINST", None]); self.assertIn("Arizona -5.5", g[0]["sections"]["final_verdict"]["text"])

    def test_codes_still_work_and_a_sentence_is_not_a_heading(self):
        self.post("NCAA", "DUKE @ ARIZ\nWe like Duke @ Arizona.\nTexas A&M @ Virginia Tech.\nEnd")
        g = self.latest("ncaaf")["games"]
        self.assertEqual(len(g), 1); self.assertIn("End", g[0]["text"])

    def test_an_unknown_school_does_not_run_into_the_game_above(self):
        said = self.post("NCAA", "DUKE @ ARIZONA\nA\nNOWHERE STATE @ ARIZONA\nB")
        self.assertEqual([x["text"] for x in self.latest("ncaaf")["games"]], ["A", "B"]); self.assertIn("NOT matched: NOWHERE STATE @ ARIZ", said)

    def test_nfl_nicknames_and_cities(self):
        for head in ("PITTSBURGH STEELERS @ JACKSONVILLE JAGUARS", "Steelers @ Jaguars", "PITTSBURGH @ JACKSONVILLE", "PIT @ JAX"):
            self.assertEqual([g["matchup"] for g in w.parse_nfl_copy(head + "\nVERDICT: CAUTION\nText")["games"]], ["PIT @ JAX"], head)

    def test_the_picks_recap_is_not_the_last_games_research(self):
        doc = w.parse_nfl_copy("BUF @ DEN\nVERDICT: CAUTION\nNYG @ DET\nNo independent research completed.\nOFFICIAL PICKS\n#1\nJosh Jacobs (GB)\nVERDICT: SUPPORT\nHIT LIST\nnone")
        self.assertEqual([(g["verdict"], g["text"]) for g in doc["games"]][1], (None, "No independent research completed."))
        self.assertEqual(doc["prop_notes"], ["HIT LIST", "none"])

    def test_line_list_leaves_research_alone(self):
        self.post("NFL", "NYG @ DET\nVERDICT: SUPPORT\nWhy", "2026-12-24")
        self.assertIn("research write-ups are unchanged", self.post("NFL", LINES))
        self.assertEqual(self.latest("nfl")["games"][0]["verdict"], "SUPPORT")
        d = json.loads((self.out / "nfl/line-imports/2026-12-27-sunday.json").read_text())
        self.assertEqual([(x["matchup"], x["favorite"], x["spread"], x["total"]) for x in d["lines"]], [("BAL @ CIN", "CIN", -7, 50.5), ("NYG @ DAL", "DAL", 0, 52.5)])

    def test_unreadable_copy_keeps_the_last_good_write_up(self):
        self.post("NFL", "NYG @ DET\nVERDICT: SUPPORT\nWhy", "2026-12-24")
        self.assertIn("NO GAMES FOUND", self.post("NFL", "Nothing here"))
        self.assertEqual(self.latest("nfl")["date"], "2026-12-24")


class EngineFacts(unittest.TestCase):
    def test_lab_lines_are_kept_raw_but_never_shown(self):
        body = "DUKE @ ARIZ\nVERDICT: CAUTION\nWait.\n\nENGINE FACTS\nQB | DUKE | Dan Mahan | CONFIRMED | EARLIER | ESPN\n\nPROP NOTES\n- none"
        p = w.parse_copy(body, w.MATCHUP_NCAA)
        self.assertNotIn("Mahan", json.dumps(p))
        self.assertEqual(p["prop_notes"], ["none"])


if __name__ == "__main__":
    unittest.main()
