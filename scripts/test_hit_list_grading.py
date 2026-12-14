"""Isolated grading fixtures; never run an engine or publish fixture results."""
import copy
import json
from pathlib import Path
import tempfile
import unittest

import grade_hit_list as g


def box(player, state="OFF"):
    return {"id": 2026020532, "gameState": state, "gameScheduleState": "OK", "awayTeam": {"abbrev": "FLA"}, "homeTeam": {"abbrev": "PHI"},
            "playerByGameStats": {"awayTeam": {"defense": [player]}}}


def player(**overrides):
    p = {"playerId": 8477495, "name": {"default": "S. Jones"}, "toi": "24:01", "sog": 3, "goals": 0, "assists": 1, "points": 1}
    p.update(overrides)
    return p


class GradingTests(unittest.TestCase):
    def setUp(self):
        self.feed = json.loads((g.INPUT / "2026-12-14/49347118832-1.json").read_text())
        self.ledger = g.empty_ledger()
        g.ingest(self.ledger, self.feed, "2026-12-14T22:30:00Z", "archive")
        self.row = next(r for r in self.ledger["records"] if r["research"]["evaluation"]["requested"]["player"] == "Seth Jones")

    def test_preserves_eight_and_only_two_qualified_without_changing_engine(self):
        self.assertEqual(len(self.ledger["records"]), 8)
        self.assertEqual(len(g.cohort_rows(self.ledger, "hit_list")), 2)
        for original, record in zip(self.feed["results"], self.ledger["records"]):
            self.assertEqual(original, record["research"]["evaluation"])

    def test_identical_imports_are_idempotent(self):
        before = copy.deepcopy(self.ledger)
        g.ingest(self.ledger, self.feed, "later", "latest.json")
        self.assertEqual(before, self.ledger)

    def test_grader_top_three_matches_the_website_ranking_and_cap(self):
        feed = copy.deepcopy(self.feed)
        for result in feed["results"]:
            result["tier"] = "LEAN"
        ledger = g.empty_ledger()
        g.ingest(ledger, feed, "observed", "test")
        rows = sorted(g.cohort_rows(ledger, "hit_list"), key=lambda r: r["snapshot"]["rank"])
        self.assertEqual([r["snapshot"]["evaluation"]["selection_number"] for r in rows], [3, 6, 1])
        self.assertEqual(len(rows), 3)

    def test_reprices_keep_original_quotes_and_do_not_count_twice(self):
        feed = copy.deepcopy(self.feed)
        feed["run_id"] = "later-run"
        feed["results"][2]["requested"]["odds"] = -125
        feed["results"][2]["ev"] = .001
        g.ingest(self.ledger, feed, "later", "next-archive")
        self.assertEqual(len(self.ledger["records"]), 8)
        self.assertEqual(self.row["hit_list"]["evaluation"]["requested"]["odds"], -105)
        self.assertEqual(len(self.row["observations"]), 2)

    def test_promotion_retains_both_original_research_and_first_qualifying_quote(self):
        feed = copy.deepcopy(self.feed)
        feed["run_id"] = "promote"
        first = feed["results"][0]
        first.update(tier="WAGER", ev=.1)
        first["requested"]["odds"] = 105
        g.ingest(self.ledger, feed, "later", "promoted")
        r = self.ledger["records"][0]
        self.assertEqual(r["research"]["evaluation"]["requested"]["odds"], -135)
        self.assertEqual(r["hit_list"]["evaluation"]["requested"]["odds"], 105)
        self.assertEqual(r["research"]["evaluation"]["tier"], "PASS")

    def test_zero_is_a_real_stat_and_missing_is_unresolved(self):
        self.assertEqual(g.settle(self.row["research"], box(player(points=0)))["outcome"], "LOSS")
        p = player();p.pop("points");p.pop("assists")
        self.assertEqual(g.settle(self.row["research"], box(p))["outcome"], "UNRESOLVED")
        self.assertEqual(g.settle(self.row["research"], box(player(), "LIVE"))["outcome"], "OPEN")

    def test_wins_unders_and_integer_pushes(self):
        snap = copy.deepcopy(self.row["research"])
        self.assertEqual(g.settle(snap, box(player()))["outcome"], "WIN")
        snap["evaluation"]["requested"].update(market="sog", side="under", threshold=3.5)
        self.assertEqual(g.settle(snap, box(player()))["outcome"], "WIN")
        snap["evaluation"]["requested"]["threshold"] = 3
        self.assertEqual(g.settle(snap, box(player()))["outcome"], "PUSH")

    def test_missing_player_and_identity_conflicts_are_not_losses_or_voids(self):
        for p in [player(playerId=1234567), player(name={"default": "A. Other"})]:
            self.assertEqual(g.settle(self.row["research"], box(p))["outcome"], "UNRESOLVED")
        b = box(player());b["id"] = 2026020001
        self.assertEqual(g.settle(self.row["research"], b)["outcome"], "UNRESOLVED")

    def test_official_name_spacing_and_accents_do_not_create_false_conflicts(self):
        for name in ["S.Jones", "S. Jones", "Seth Jones", "Séth Jones"]:
            self.assertEqual(g.settle(self.row["research"], box(player(name={"default": name})))["outcome"], "WIN")

    def test_book_participation_rules_and_goalie_start(self):
        snap = copy.deepcopy(self.row["research"])
        self.assertEqual(g.settle(snap, box(player(toi="0:00")))["outcome"], "VOID")
        snap["evaluation"]["requested"]["sportsbook"] = "draftkings"
        self.assertEqual(g.settle(snap, box(player(toi="0:00", points=0)))["outcome"], "LOSS")
        snap["evaluation"]["requested"].update(market="saves", threshold=2.5)
        b = box(player(starter=False));b["playerByGameStats"]["awayTeam"] = {"goalies": [player(starter=False, saves=3)]}
        self.assertEqual(g.settle(snap, b)["outcome"], "VOID")
        b["playerByGameStats"]["awayTeam"]["goalies"][0]["starter"] = True
        self.assertEqual(g.settle(snap, b)["outcome"], "WIN")

    def test_payout_and_roi_use_original_odds_and_refund_voids(self):
        self.assertEqual(g.returns("WIN", -125), {"units": .8, "risk_units": 1})
        self.assertEqual(g.returns("WIN", 150), {"units": 1.5, "risk_units": 1})
        self.assertEqual(g.returns("VOID", -125), {"units": 0, "risk_units": 0})
        rows = [{"result": {"outcome": x, **g.returns(x, 150)}} for x in ["WIN", "LOSS", "PUSH", "VOID", "OPEN"]]
        summary = g.summarize(rows)
        self.assertEqual(summary["units"], .5)
        self.assertEqual(summary["risk_units"], 3)
        self.assertAlmostEqual(summary["roi"], .5 / 3)
        self.assertEqual(summary["hit_rate"], .5)

    def test_final_settlement_is_repeatable_outage_safe_and_corrections_are_audited(self):
        g.refresh(self.ledger, {"2026020532": box(player())}, "first")
        before = copy.deepcopy(self.ledger)
        g.refresh(self.ledger, {"2026020532": box(player())}, "later")
        self.assertEqual(before, self.ledger)
        g.refresh(self.ledger, {"2026020532": None}, "outage")
        self.assertEqual(before, self.ledger)
        g.refresh(self.ledger, {"2026020532": box(player(points=0))}, "correction")
        self.assertEqual(self.row["hit_list_settlement"]["outcome"], "LOSS")
        self.assertEqual(len(self.row["corrections"]), 2)  # One audit entry per cohort.
        self.assertEqual(self.row["hit_list"]["evaluation"]["requested"]["odds"], -105)

    def test_output_is_isolated_and_repeated_saves_are_unchanged(self):
        original = (g.INPUT / "latest.json").read_bytes()
        with tempfile.TemporaryDirectory() as directory:
            output = Path(directory) / "only-hit-list"
            self.assertTrue(g.save(self.ledger, output))
            self.assertFalse(g.save(self.ledger, output))
            self.assertEqual(sorted(p.name for p in output.iterdir()), ["ledger.json", "report.txt"])
        self.assertEqual((g.INPUT / "latest.json").read_bytes(), original)


if __name__ == "__main__":
    unittest.main()
