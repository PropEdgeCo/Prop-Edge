"""No training dependencies. Runs in CI against the frozen release."""

from datetime import datetime, timedelta, timezone
from pathlib import Path
import json, unittest
from tempfile import TemporaryDirectory
from unittest.mock import patch
from statistics import fmean, median, pvariance
import ehr_publish as pub
from ehr_features import VERSION, GROUPS, features, cases


def games():
    return [
        (f"2026-12-{i:02d}", "A", "B", "home", {"attempts": i}) for i in range(1, 12)
    ]


class TestEngine(unittest.TestCase):
    def test_pregame_lines(self):
        from ehr_lines import Lines, grade
        r = dict(version=VERSION, league="nfl", id="player", team="A", away="A",
                 home="B", market="attempts", date="2026-12-21", name="Player",
                 issued="2026-12-21T10:00:00Z", start="2026-12-21T18:00:00Z",
                 bins=[[29, 30], [30, 80], [31, 90]])
        html = ('<section data-id="game" data-date="2026-12-21" data-league="NFL" '
                'data-away="A" data-home="B" data-start="2026-12-21T18:00:00Z">'
                '<option data-player="player" data-team="A" data-name="Player" '
                'data-market="attempts" data-side="Over" data-line="30" data-alt="1" '
                'data-price="-110" data-provider="book" data-updated="2026-12-21T10:01:00Z" '
                'data-expires="2026-12-21T10:16:00Z"></option></section>')
        def parse(markup, minute=2):
            parser = Lines("nfl", datetime(2026,12,21,10,minute,tzinfo=timezone.utc), [r])
            parser.feed(markup)
            return parser.records
        self.assertFalse(parse(html, 16))
        self.assertFalse(parse(html.replace("Player", "Other")))
        self.assertFalse(parse(html.replace('team="A"', 'team="B"')))
        rows = parse(html+html)
        self.assertEqual(len(rows), 1)
        self.assertEqual(grade(rows, {pub.identity(r):30})["attempts"]["pushes"], 1)
        self.assertAlmostEqual(grade(rows, {pub.identity(r):31})["attempts"]["brierSum"], .0625)

    def test_time_and_missing(self):
        g = games()
        with self.assertRaises(ValueError):
            features(g, g[-1][0], "B", "home", [], "attempts", "nfl")
        g[4][-1]["attempts"] = None
        self.assertFalse(list(cases("nfl", "attempts", {"1": g})))

    def test_same_day(self):
        a, b = games(), games()

        def get():
            return list(cases("nfl", "attempts", {"1": a, "2": b}))[1][3]

        before = get()
        a[-1][-1]["attempts"] = 500
        self.assertEqual(before, get())

    def test_catalog(self):
        for league, group in GROUPS:
            data = pub.read("ehr-v2/" + league)
            for k in group.split():
                r = pub.read("ehr-v2/" + league + "-" + k)
                self.assertEqual(
                    (r["version"], r["market"], r["league"]), (VERSION, k, league)
                )
                self.assertEqual(
                    pub.approved(r), data["markets"][k]["originalReleased"]
                )
                studies = pub.read("ehr-v2/baselines")
                candidates = [studies.get(league + sep + k) for sep in ("/", "/role/")]
                self.assertEqual(
                    pub.approved(r) or any(pub.approved(x) for x in candidates if x),
                    data["markets"][k]["released"],
                )
                if r.get("test"):
                    m = r["test"]
                    self.assertEqual(sum(b[1] for b in m["calibration"]), m["n"])
                    self.assertAlmostEqual(
                        sum(b[1] * abs(b[2] - b[3]) for b in m["calibration"]) / m["n"],
                        m["ece"],
                    )
                    qualifies = (
                        m["mae"]
                        < min(
                            r["baselines"][x]["mae"] for x in ["season", "L5", "last"]
                        )
                        and m["crps"] < r["empirical"]["crps"]
                        and 0.7 <= m["coverage"] <= 0.9
                    )
                    self.assertEqual(qualifies, r["released"])

    def test_integrity(self):
        for league in ["nba", "nfl"]:
            d = pub.read("ehr-v2/" + league)
            self.assertEqual(len(set(map(pub.identity, d["rows"]))), len(d["rows"]))
            for r in d["rows"]:
                if r["version"] != VERSION:
                    continue
                self.assertTrue(d["markets"][r["market"]]["released"])
                self.assertLess(
                    datetime.fromisoformat(r["issued"]),
                    datetime.fromisoformat(r["start"]),
                )
                self.assertLess(r["through"], r["date"])
                v = [x for x, n in r["bins"] for _ in range(n)]
                self.assertEqual(len(v), 200)
                self.assertEqual(
                    [fmean(v), median(v), pvariance(v), v[19], v[179]],
                    [r[k] for k in ("estimate", "median", "variance", "low", "high")],
                )

    def test_freeze_and_grade(self):
        now = datetime(2026, 12, 23, 12, tzinfo=timezone.utc)
        p = {
            "id": "1",
            "confirmed": True,
            "status": "ACT",
            "name": "Example",
            "last_recorded_team": "A",
        }
        db = {
            "nfl/roster": {"players": [p]},
            "nfl/injuries": {"reports": []},
            "nfl/board": [["2026-12-23", "B", "A", None, None, "13:00"]],
        }
        g = games()
        with TemporaryDirectory() as tmp, patch.object(
            pub, "ROOT", Path(tmp)
        ), patch.object(pub, "read", side_effect=db.get), patch.object(
            pub, "dataset", return_value=(2026, {"1": g})
        ):
            name = "nfl-attempts.json"
            (Path(tmp) / name).write_bytes((pub.DATA / "ehr-v2" / name).read_bytes())

            def run(t):
                pub.update("nfl", t)
                return json.loads((Path(tmp) / "nfl.json").read_text())["rows"]

            db["nfl/injuries"]["reports"] = [
                dict(id="1", status="Out", date="2026-12-23", home="A", away="B")
            ]
            self.assertFalse(run(now))
            db["nfl/injuries"]["reports"] = []
            first = run(now)
            self.assertEqual(len(first), 1)
            self.assertEqual(run(now + timedelta(hours=1)), first)
            g.append(("2026-12-23", "A", "C", "home", {"attempts": 20}))
            self.assertEqual(run(now + timedelta(days=1)), first)
            g[-1] = ("2026-12-23", "A", "B", "home", {"attempts": 0})
            graded = run(now + timedelta(days=1))
            self.assertEqual(graded[0]["actual"], 0)
            self.assertEqual(graded[0]["error"], first[0]["estimate"])
            g[-1][-1]["attempts"] = 5
            self.assertEqual(run(now + timedelta(days=2)), graded)


if __name__ == "__main__":
    unittest.main()
