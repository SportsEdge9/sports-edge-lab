"""NFL publishing policy: game verdicts only, independent player props unchanged."""
import unittest

from import_writeup import parse_copy, parse_nfl_copy


class NFLWriteupTests(unittest.TestCase):
    def test_engine_verdict_and_tactical_evidence_survive(self):
        doc = parse_nfl_copy("PIT @ JAX\nVERDICT: AGAINST\nOL injuries weaken the engine favorite.\nSources: https://example.test/team")
        game = doc["games"][0]
        self.assertEqual(game["verdict"], "AGAINST")
        self.assertEqual(game["verdict_basis"], "SEL NFL-G1")
        self.assertIn("OL injuries", game["text"])
        self.assertIn("https://example.test/team", game["text"])

    def test_old_independent_support_is_not_reassigned_to_engine(self):
        doc = parse_nfl_copy("PITTSBURGH STEELERS @ JACKSONVILLE JAGUARS\n"
                             "Moneyline direction: JACKSONVILLE\nATS direction: PITTSBURGH\n"
                             "Preferred research number: PITTSBURGH +6.5\nResearch verdict: SUPPORT\n"
                             "Official wager classification: PASS\nEngine EV: UNVERIFIED\n"
                             "Tactical battle: Jacksonville has tackle injuries.\n"
                             "THE HIT LIST\nJaylen Warren UNDER 57.5 RUSHING YARDS -113\nVERDICT: SUPPORT")
        game = doc["games"][0]
        self.assertEqual(game["matchup"], "PIT @ JAX")
        self.assertIsNone(game["verdict"])
        self.assertNotIn("PITTSBURGH +6.5", game["text"])
        self.assertNotIn("ATS direction", game["text"])
        self.assertIn("tackle injuries", game["text"])
        self.assertIn("Jaylen Warren UNDER 57.5 RUSHING YARDS -113", doc["prop_notes"])
        self.assertIn("VERDICT: SUPPORT", doc["prop_notes"])

    def test_independent_prop_directions_are_preserved(self):
        text = "PIT @ JAX\nResearch verdict: CAUTION\nPROP NOTES\nPlayer over 0.5 interceptions -124\nATS direction: describes a prop game script"
        doc = parse_nfl_copy(text)
        self.assertEqual(doc["games"][0]["verdict"], "CAUTION")
        self.assertEqual(doc["prop_notes"], parse_copy(text)["prop_notes"])

    def test_nhl_and_ncaa_parser_is_unchanged(self):
        game = parse_copy("BUF @ NYR\nML direction: NYR\nVERDICT: SUPPORT")["games"][0]
        self.assertIn("ML direction: NYR", game["text"])
        self.assertEqual(game["verdict"], "SUPPORT")

    def test_summary_counts_do_not_start_the_prop_section(self):
        text = "Hit List selections: 2\nPITTSBURGH STEELERS @ JACKSONVILLE JAGUARS\nResearch verdict: AGAINST\nTHE HIT LIST\nPlayer Under 57.5 -113"
        doc = parse_nfl_copy(text)
        self.assertEqual(len(doc["games"]), 1)
        self.assertEqual(doc["games"][0]["verdict"], "AGAINST")
        self.assertIn("Player Under 57.5 -113", doc["prop_notes"])


if __name__ == "__main__":
    unittest.main()
