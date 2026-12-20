import unittest
from datetime import date, timedelta
import numpy as np
from simulation import calibration_uncertainty, GRID, distribution, observations, crps, fit


class Simulation(unittest.TestCase):
    def test_convergence_mass_and_alternates(self):
        grid = np.repeat([0, 1, 2, 3], 50)
        a = distribution(grid, 1)
        self.assertEqual(a, distribution(grid, 1))
        self.assertEqual(a["push"]["exact_grid"], .25)
        self.assertAlmostEqual(sum(a[k]["probability"] for k in ("over","under","push")), 1)
        b = distribution(grid, 2.5)
        self.assertEqual(a["histogram"], b["histogram"])
        self.assertGreater(a["over"]["probability"], b["over"]["probability"])
        self.assertEqual(b["push"]["probability"], 0)
        for seed in range(20):
            d = distribution(grid, 1, seed=seed)
            self.assertLess(abs(d["over"]["probability"]-.5), .025)
        for v in (None, float("nan"), True):
            with self.assertRaises(ValueError):
                distribution(grid, v)

    def test_band_uncertainty_requires_distinct_dates(self):
        p = np.array([.41, .45, .43, .42, 1.0])
        y = np.array([1, 0, 0, 1, 1])
        bands = calibration_uncertainty(p, y, np.array([1, 1, 2, 3, 4]))
        self.assertEqual(bands[4]["dates"], 3)
        self.assertLess(bands[4]["observed95"][0], .5)
        self.assertGreater(bands[4]["observed95"][1], .5)
        self.assertIsNone(bands[9]["observed95"])

    def test_crps(self):
        grid = np.array([np.repeat([0, 2], len(GRID)//2)])
        self.assertAlmostEqual(crps(grid, np.array([1]))[0], .5)
        self.assertEqual(crps(grid*0, np.array([0]))[0], 0)

    @staticmethod
    def games():
        return [(str(date(2025,10,20) + timedelta(days=i*4)), "A", "B", "home",
                 {"points": i % 9, "field_goal_attempts": i % 5 + 1}) for i in range(105)]

    def test_teammate_same_day_and_missing(self):
        games = self.games()
        self.assertEqual(list(observations("nba","points",{"a":games[:10]},{})), [])
        games[5][-1]["points"] = None
        self.assertEqual(list(observations("nba","points",{"a":games[:11]},{})), [])
        games = self.games()
        other = self.games()
        other[10][-1]["points"] = 100
        rows = list(observations("nba","points",{"a":games[:12],"b":other[:12]},{}))
        self.assertEqual(rows[0][5][-1], 0)
        self.assertEqual(rows[1][5][-1], 0)
        self.assertGreater(rows[2][5][-1], 0)

    def test_holdout_isolation(self):
        games = self.games()
        run = lambda: fit("nba","points",2026,{"p":games},{})[0]
        a = run()
        games[-1][-1]["points"] += 100
        b = run()
        for key in ("model","validation","coefficients"):
            self.assertEqual(a[key], b[key])
        self.assertNotEqual(a["test"], b["test"])


if __name__ == "__main__":
    unittest.main()
