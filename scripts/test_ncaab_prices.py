import json
import tempfile
import unittest
from pathlib import Path
from import_sel_daily import save_prices


class TestImport(unittest.TestCase):
    def test_refresh_is_independent_and_never_rolls_back(self):
        with tempfile.TemporaryDirectory() as d:
            out=Path(d)
            site=out/"ncaab"
            site.mkdir()
            txt='{"date":"2026-12-19","generated_utc":"2026-12-19T13:00Z"}'
            (site/"latest.json").write_text(txt)
            data=dict(date="2026-12-19",card_utc="2026-12-19T13:00Z",
                      schema="SEL_NCAAB_PRICES_V1",generated_utc="2026-12-19T15:00Z",quotes={})
            self.assertTrue(save_prices(data,out))
            self.assertFalse(save_prices(data,out))
            self.assertFalse(save_prices(dict(data,generated_utc="2026-12-19T14:00Z"),out))
            self.assertFalse(save_prices(dict(data,card_utc="2026-12-19T12:00Z"),out))
            self.assertEqual((site/"latest.json").read_text(),txt)
            self.assertEqual(json.loads((site/"prices.json").read_text()),data)
