"""Offline numerical tests using the model development environment."""

import unittest
import numpy as np
from ehr_train import distribution, scores
from ehr_data import read


class TestSimulation(unittest.TestCase):
    def test_convergence_and_alternates(self):
        worst = 0
        for row in read("ehr-v2/nfl")["rows"]:
            v = [x for x, n in row["bins"] for _ in range(n)]
            cut = int(row["median"])
            a, b, c = [distribution(v, line) for line in (cut - 0.5, cut, cut + 0.5)]
            self.assertEqual(b, distribution(v, cut))
            self.assertEqual(a["histogram"], c["histogram"])
            self.assertAlmostEqual(
                a["over"]["probability"],
                b["push"]["probability"] + c["over"]["probability"],
            )
            self.assertEqual(c["push"]["probability"], 0)
            self.assertAlmostEqual(
                sum(b[k]["probability"] for k in ("over", "under", "push")), 1
            )
            for k in ("over", "under", "push"):
                worst = max(worst, abs(b[k]["probability"] - b[k]["exact_grid"]))
            self.assertAlmostEqual(b["push"]["exact_grid"], v.count(cut) / len(v))
        self.assertLess(worst, 0.02)
        print("max Monte Carlo discrepancy", worst)

    def test_degenerate_and_invalid(self):
        self.assertEqual(distribution([0], 0)["push"]["probability"], 1)
        self.assertEqual(distribution([-1], 0)["under"]["probability"], 1)
        for bad in (None, True, float("nan"), float("inf")):
            with self.assertRaises(ValueError):
                distribution([1], bad)
        for bad in ([], [1.5], [float("nan")]):
            with self.assertRaises(ValueError):
                distribution(bad, 0)

    def test_proper_scores(self):
        g = np.array([[0] * 100 + [2] * 100])
        y = np.array([0])
        m = scores(g, y, np.array([0.5]))
        self.assertAlmostEqual(m["brier"], 0.25)
        self.assertAlmostEqual(m["log_loss"], np.log(2))
        self.assertAlmostEqual(m["crps"], 0.5)
        self.assertAlmostEqual(m["ece"], 0.5)
        self.assertEqual(m["coverage"], 1)


if __name__ == "__main__":
    unittest.main()
