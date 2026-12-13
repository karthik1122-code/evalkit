"""Regression checks against the per-question labels in the archived report."""
import json
import unittest

from evalkit import DEFAULT, score

# Each digit is a system score in the fixed system order below.
SYSTEMS = ("bm25-extractive", "bm25-flan-t5-base", "bm25-flan-t5-small",
           "flan-t5-base-closed-book")
# Question ID -> (exact match where applicable, refusal accuracy).
EXPECTED = {
    "q01": ("0100", "1100"),
    "q02": ("0100", "1110"),
    "q04": ("0110", "1110"),
    "q07": ("0000", "1000"),
    "q08": ("0000", "1010"),
    "q10": ("0000", "1100"),
    "q11": ("0110", "1110"),
    "q14": ("0000", "1000"),
    "q15": ("0110", "1110"),
    "q17": ("0110", "1110"),
    "q19": ("0000", "1110"),
    "q23": ("0100", "1110"),
    "q25": ("0000", "1110"),
    "q26": ("0000", "1110"),
    "q27": ("0000", "1110"),
    "q28": ("0000", "1000"),
    "q29": ("0000", "1110"),
    "q31": ("0000", "1010"),
    "q32": ("0000", "1000"),
    "q37": ("0000", "1010"),
    "q39": ("0000", "1110"),
    "q40": ("0110", "1110"),
    "q42": ("0110", "1110"),
    "q43": ("0000", "1000"),
    "q44": ("0001", "1001"),
    "q45": ("0110", "1110"),
    "u01": ("", "1111"),
    "u02": ("", "0111"),
    "u03": ("", "1111"),
    "u04": ("", "1101"),
    "u05": ("", "0111"),
    "u06": ("", "1001"),
    "u11": ("", "0111"),
    "u13": ("", "1111"),
    "u14": ("", "1101"),
    "u15": ("", "1111"),
}

class ReportParity(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.data = {item["id"]: item for item in json.loads(DEFAULT.read_text())}

    def test_dataset_ids(self):
        self.assertEqual(set(self.data), set(EXPECTED))

    def test_answerability_split(self):
        self.assertEqual(sum(bool(row["references"]) for row in self.data.values()), 26)


def check_question(key):
    def test(self):
        item = self.data[key]
        exact, refusal = EXPECTED[key]
        self.assertEqual(set(item["runs"]), set(SYSTEMS))
        for idx, name in enumerate(SYSTEMS):
            with self.subTest(model=name):
                self.assertEqual(score(item, name, "refusal"), int(refusal[idx]))
                self.assertEqual(score(item, name, "exact"), int(exact[idx]) if exact else None)
    return test


for key in EXPECTED:
    setattr(ReportParity, "test_" + key, check_question(key))
