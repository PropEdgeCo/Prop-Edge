"""Score a frozen prospective cohort against currently verified outcomes.

The thresholds are reference cuts, not sportsbook claims or release gates.
No model output, official grade, quote or probability is published by this script.
"""
from argparse import ArgumentParser
from collections import defaultdict
from datetime import datetime, timedelta
import json
from math import isclose
from statistics import fmean

from ehr_features import dataset, numeric
from ehr_publish import ROOT, VERSION, identity

REFERENCE = {
    "points": 20.5, "rebounds": 5.5, "assists": 4.5,
    "points_assists": 24.5, "points_rebounds": 25.5,
    "points_rebounds_assists": 30.5, "rebounds_assists": 9.5,
    "attempts": 29.5, "completions": 18.5, "passing_tds": 1.5,
    "receiving_yards": 44.5, "receptions": 3.5, "targets": 5.5,
    "passing_rushing_receiving_tds": 0.5,
}


def score(row, result):
    bins = row["bins"]
    values = [value for value, _ in bins]
    if (values != sorted(set(values)) or not all(numeric(v) for v in values)
            or not all(type(n) is int and n > 0 for _, n in bins)
            or sum(n for _, n in bins) != 200):
        raise ValueError("Invalid finite frozen distribution")

    accum = accum_value = spread = 0.0
    for value, count in bins:
        weight = count / 200
        spread += weight * (accum * value - accum_value)
        accum_value += weight * value
        accum += weight
    mean_error = abs(row["estimate"] - result)
    mean_distance = sum(abs(v-result)*n for v, n in bins) / 200
    if not isclose(row["estimate"], sum(v*n for v, n in bins) / 200, abs_tol=1e-9):
        raise ValueError("Stored estimate differs from the frozen distribution")
    cut = REFERENCE.get(row["market"])
    if cut is not None and (not all(v % 1 == 0 for v in values) or result % 1 != 0):
        cut = None  # A half-step diagnostic must not create pushes.
    probability = sum(n for v, n in bins if v > cut) / 200 if cut is not None else None
    hit = int(result > cut) if cut is not None else None
    return {
        "error": mean_error,
        "covered": row["low"] <= result <= row["high"],
        "crps": mean_distance - spread,
        "brier": (probability - hit)**2 if cut is not None else None,
        "referencePrediction": probability,
        "referenceObserved": hit,
    }


def report(league):
    payload = json.loads((ROOT / (league + ".json")).read_text())
    rows = list(payload["rows"])
    for path in sorted((ROOT / "archive").glob(league + "-*.json")):
        rows.extend(json.loads(path.read_text()))

    _, players = dataset(league)
    results = {pid: {(date, team, opponent): stats for date, team, opponent, _, stats in games}
               for pid, games in players.items()}
    metrics = defaultdict(list)
    dates = defaultdict(set)
    paired = defaultdict(list)
    withheld = defaultdict(int)
    seen = set()
    for row in rows:
        key = identity(row)
        if key in seen:
            raise ValueError("Duplicate prospective forecast")
        seen.add(key)
        if row["version"] != VERSION or not payload["markets"].get(row["market"], {}).get("released"):
            withheld["legacyOrUnreleased"] += 1
            continue
        issued, start = [datetime.fromisoformat(row[k]) for k in ("issued", "start")]
        if not issued < start <= issued + timedelta(days=1) or not row["through"] < row["date"]:
            withheld["invalidTiming"] += 1
            continue
        if "actual" not in row:
            withheld["ungraded"] += 1
            continue
        outcome = results.get(row["id"], {}).get((row["date"], row["team"], row["opp"]), {}).get(row["market"])
        if not numeric(outcome):
            withheld["missingVerifiedOutcome"] += 1
            continue
        if outcome != row["actual"]:
            withheld["correctedOutcomeNeedsReview"] += 1
            continue
        if not isclose(abs(row["estimate"] - outcome), row["error"], abs_tol=1e-9):
            raise ValueError("Stored grade is inconsistent")
        market = row["market"]
        value = score(row, outcome)
        metrics[market].append(value)
        dates[market].add(row["date"])
        if all(numeric(row.get(k)) for k in ("season", "recent")):
            paired[market].append((value["error"], abs(row["season"]-outcome), abs(row["recent"]-outcome)))

    markets = {}
    for key, rows in sorted(metrics.items()):
        subset = paired[key]
        summaries = {}
        for metric in rows[0]:
            sample = [row[metric] for row in rows if row[metric] is not None]
            if sample:
                summaries[metric] = round(fmean(sample), 4)
        markets[key] = {
            "n": len(rows),
            "dates": len(dates[key]),
            **summaries,
            "diagnosticThreshold": REFERENCE.get(key),
            "pairedN": len(subset),
            "pairedMAE": dict(zip(("projection","season","recent"), (round(fmean(v),4) for v in zip(*subset)))),
        }
    return {"league":league,"withheld":dict(withheld),"markets":markets,
            "probabilityReleased":sum(m.get("probabilityReleased", False) for m in payload["markets"].values())}


if __name__ == "__main__":
    parser = ArgumentParser()
    parser.add_argument("--league", choices=["nfl", "nba"])
    args = parser.parse_args()
    for league in ([args.league] if args.league else ["nfl", "nba"]):
        print(json.dumps(report(league), allow_nan=False))
