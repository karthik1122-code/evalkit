import json
import unittest

from evalkit import DEFAULT, DEFAULT_RUN, DEFAULT_BASE, bootstrap, compare, score, normalize, f1, validate


class TestEvalkit(unittest.TestCase):
    def setUp(self):
        self.rows = json.loads(DEFAULT.read_text())

    def test_normalize(self):
        self.assertEqual(normalize("  Req.Params  "), "req.params")

    def test_duplicate_tokens(self):
        self.assertAlmostEqual(f1("a a", "a"), 2/3)

    def test_empty_prediction(self):
        self.assertEqual(f1("", "a"), 0)

    def test_duplicate_id(self):
        with self.assertRaises(ValueError):
            validate(self.rows * 2, [DEFAULT_RUN])

    def test_missing_run(self):
        with self.assertRaises(KeyError):
            compare(self.rows, run="absent")

    def test_invalid_answer(self):
        self.rows[0]["runs"][DEFAULT_RUN]["answer"] = 4
        with self.assertRaises(ValueError):
            compare(self.rows)

    def test_skips_unanswerable(self):
        self.assertIsNone(score(self.rows[-1], DEFAULT_RUN, "exact"))

    def test_refusal(self):
        self.assertEqual(score(self.rows[-1], DEFAULT_RUN, "refusal"), 1)

    def test_all_systems(self):
        expected = {"bm25-extractive": (0, 33), DEFAULT_RUN: (10, 26),
                    "bm25-flan-t5-small": (7, 25), DEFAULT_BASE: (1, 11)}
        for name, counts in expected.items():
            for metric, count in zip(("exact", "refusal"), counts):
                self.assertEqual(sum(score(r, name, metric) or 0 for r in self.rows), count)

    def test_difference(self):
        result = compare(self.rows)
        self.assertEqual(result["n"], 26)
        self.assertAlmostEqual(result["delta_pp"], 900/26)
        self.assertEqual([round(v, 1) for v in result["ci95_pp"]], [15.4, 53.8])

    def test_retrieval(self):
        self.assertEqual(sum(score(r, DEFAULT_RUN, "recall1") or 0 for r in self.rows), 24)
        self.assertEqual(sum(score(r, DEFAULT_RUN, "recall3") or 0 for r in self.rows), 26)

    def test_identical_systems(self):
        self.assertEqual(compare(self.rows, base=DEFAULT_RUN)["ci95_pp"], [0, 0])

    def test_cache(self):
        bootstrap.cache_clear()
        bootstrap((1, 0), 100, 1)
        bootstrap((1, 0), 100, 1)
        self.assertEqual(bootstrap.cache_info().hits, 1)

    def test_insufficient_resamples(self):
        with self.assertRaises(ValueError):
            bootstrap((0,), 1, 5)
