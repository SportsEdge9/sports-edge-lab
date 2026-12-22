"""NCAA SNIPER import: python -m unittest scripts/test_ncaa_sniper_import.py"""
import json
import pathlib
import sys
import tempfile
import unittest

sys.path.insert(0, str(pathlib.Path(__file__).parent))
from import_sel_daily import save_sniper  # noqa: E402


def feed(date="2026-12-21", **kw):
    return {"schema": "SEL_NCAAF_SNIPER_V1", "date": date, "week_of": "2026-12-21", "sniper_baselines": {"monday": {"games": []}}, **kw}


class SniperImport(unittest.TestCase):
    def test_save_repeat_and_older_week(self):
        with tempfile.TemporaryDirectory() as d:
            out = pathlib.Path(d)
            self.assertTrue(save_sniper(feed(), out))
            self.assertFalse(save_sniper(feed(), out))
            self.assertFalse(save_sniper(feed("2026-12-14"), out))
            self.assertTrue(save_sniper(feed("2026-12-22"), out))
            self.assertEqual(json.loads((out / "ncaaf" / "sniper.json").read_text())["date"], "2026-12-22")

    def test_bad_files_are_refused(self):
        with tempfile.TemporaryDirectory() as d:
            for bad in (feed(schema="x"), feed(week_of=None), feed(sniper_baselines=[]), feed(sniper_baselines={"monday": {}})):
                with self.assertRaises(ValueError):
                    save_sniper(bad, pathlib.Path(d))


if __name__ == "__main__":
    unittest.main()
