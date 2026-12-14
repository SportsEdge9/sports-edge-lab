"""Exercise source preservation and failure isolation, without engine execution."""
import copy
import json
from pathlib import Path
import tempfile
import unittest

import import_hit_list as importer


class HitListImportTests(unittest.TestCase):
    def setUp(self):
        self.raw = (importer.OUT / "2026-12-14" / "49347118832-1.json").read_bytes()
        self.feed = json.loads(self.raw)

    def test_all_eight_native_evaluations_are_copied_byte_for_byte(self):
        with tempfile.TemporaryDirectory() as directory:
            out = Path(directory) / "targeted"
            self.assertTrue(importer.save(self.raw, out))
            self.assertEqual((out / "latest.json").read_bytes(), self.raw)
            self.assertEqual((out / "2026-12-14" / "49347118832-1.json").read_bytes(), self.raw)
            self.assertEqual(len(json.loads((out / "latest.json").read_bytes())["results"]), 8)
            self.assertFalse(importer.save(self.raw, out))

    def test_passes_and_rejected_requests_are_retained(self):
        feed = copy.deepcopy(self.feed)
        feed["results"][0] = {"selection_number": 1, "requested": {"player": "Unknown player"}, "status": "REJECTED", "cautions": ["Identity unresolved"]}
        raw = json.dumps(feed).encode()
        with tempfile.TemporaryDirectory() as directory:
            out = Path(directory)
            importer.save(raw, out)
            saved = json.loads((out / "latest.json").read_bytes())
            self.assertEqual(saved["results"], feed["results"])
            self.assertEqual(len(saved["results"]), 8)

    def test_incomplete_or_non_targeted_payload_cannot_replace_saved_data(self):
        variants = []
        for change in [{"official_daily_card": True}, {"results": self.feed["results"][:-1]}, {"parity": {"status": "FAIL"}}, {"run_id": "../outside"}]:
            invalid = copy.deepcopy(self.feed)
            invalid.update(change)
            variants.append(invalid)
        with tempfile.TemporaryDirectory() as directory:
            out = Path(directory)
            importer.save(self.raw, out)
            for invalid in variants:
                with self.subTest(change=invalid):
                    with self.assertRaises(ValueError):
                        importer.save(json.dumps(invalid).encode(), out)
                    self.assertEqual((out / "latest.json").read_bytes(), self.raw)

    def test_published_slate_is_available_regardless_of_current_date(self):
        feed = copy.deepcopy(self.feed)
        feed["date"] = "2025-01-01"
        raw = json.dumps(feed).encode()
        with tempfile.TemporaryDirectory() as directory:
            out = Path(directory)
            importer.save(raw, out)
            self.assertEqual((out / "latest.json").read_bytes(), raw)


if __name__ == "__main__":
    unittest.main()
