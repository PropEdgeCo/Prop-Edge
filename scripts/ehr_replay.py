"""Offline replay only. Never serve these research probabilities or picks."""

import argparse, json
from statistics import fmean
import numpy as np
from ehr_train import distribution, scores
from ehr_publish import grid, ROOT
from ehr_features import cases, dataset, VERSION
from ehr_data import read


def replay(r, players):
    k = r["market"]
    rows = [
        row
        for row in cases(r["league"], k, players)
        if r["first"] <= row[0] <= r["through"]
    ]
    days, ids, v, x, y = map(np.array, zip(*rows))
    cuts = np.sort(v, axis=1)[:, 4] + 0.5
    values = np.array([grid(r["params"], xx) for xx in x])
    checked = scores(values, y, cuts)
    for metric in ("mae", "rmse", "coverage", "crps", "brier", "log_loss", "ece"):
        if not np.isclose(checked[metric], r["test"][metric], rtol=1e-11, atol=1e-11):
            raise AssertionError((k, metric, "use the exact training data revision"))
    # Replay old gate on cases where the original estimator would display.
    legacy = []
    for (day, pid, _, _, actual), forecast in zip(rows, values.mean(1)):
        history = [g[-1].get(k) for g in reversed(players[pid]) if g[0] < day]
        errors = []
        for i in range(len(history) - 5):
            w = history[i : i + 6]
            if None not in w:
                errors.append(abs(w[0] - fmean(w[1:])) - abs(w[0] - w[1]))
        if len(errors) >= 10 and sum(errors) < 0:
            legacy.append([abs(fmean(history[:5]) - actual), abs(forecast - actual)])
    # Date-block bootstrap. Measures aggregate sampling uncertainty, not player certainty.
    _, indices = np.unique(days, return_inverse=True)
    rng = np.random.default_rng(52)
    n = np.bincount(indices)
    draw = rng.integers(len(n), size=(2000, len(n)))
    delta = np.abs(values.mean(1) - y) - np.abs(x[:, 5] - y)
    interval = np.quantile(
        np.bincount(indices, weights=delta)[draw].sum(1) / n[draw].sum(1),
        [0.025, 0.975],
    )
    p = (values > cuts[:, None]).mean(1)
    actual = y > cuts
    bands = []
    for i in range(10):
        mask = np.minimum((p * 10).astype(int), 9) == i
        if not mask.any():
            continue
        counts = np.bincount(indices, weights=mask)[draw].sum(1)
        hits = np.bincount(indices, weights=mask & actual)[draw].sum(1)
        bounds = np.quantile(hits[counts > 0] / counts[counts > 0], [0.025, 0.975])
        bands.append(
            [
                int(mask.sum()),
                float(p[mask].mean()),
                float(actual[mask].mean()),
                *bounds.tolist(),
            ]
        )
    return dict(
        n=len(rows),
        legacyN=len(legacy),
        legacyAndNewMAE=np.mean(legacy, axis=0).tolist() if legacy else None,
        maeDeltaSeason95=interval.tolist(),
        calibration95=bands,
    )


def verify():
    out = {}
    for league in ("nba", "nfl"):
        _, players = dataset(league)
        for file in sorted(ROOT.glob(league + "-*.json")):
            r = json.loads(file.read_text())
            if "params" in r:
                out[file.stem] = replay(r, players)
    print(json.dumps(out, separators=(",", ":"), allow_nan=False))


def simulate(league, player, date, market, lines):
    data = read("ehr-v2/" + league)
    archive = ROOT/"archive"/("nba-"+date+".json")
    if league == "nba" and len(date)==10 and date.replace("-","").isdigit() and archive.exists():
        data["rows"].extend(json.loads(archive.read_text()))
    rows = [
        r
        for r in data["rows"]
        if (r["id"], r["date"], r["market"], r["version"])
        == (player, date, market, VERSION)
    ]
    if len(rows) != 1 or not data["markets"][market]["released"]:
        raise ValueError("No matching release")
    values = [x for x, n in rows[0]["bins"] for _ in range(n)]
    if len(values) != 200:
        raise ValueError("Invalid distribution")
    return [distribution(values, cut) for cut in lines]


if __name__ == "__main__":
    cli = argparse.ArgumentParser()
    cli.add_argument("--verify", action="store_true")
    cli.add_argument("selection", nargs="*")
    args = cli.parse_args()
    if args.verify:
        verify()
    elif len(args.selection) >= 5:
        lines = list(map(float, args.selection[4:]))
        print(
            json.dumps(
                dict(zip(lines, simulate(*args.selection[:4], lines))), allow_nan=False
            )
        )
    else:
        cli.error("Provide --verify or league player_id date market line [line ...]")
