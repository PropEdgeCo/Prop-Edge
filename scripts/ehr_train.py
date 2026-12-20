"""Offline fit. Store only inert parameters and aggregate validation results."""

from collections import Counter
import argparse, json, hashlib
from pathlib import Path
from ehr import metrics, paired_interval
from ehr_features import GROUPS, LABELS, VERSION, dataset, cases, numeric
from ehr_data import DATA
import numpy as np
from scipy.special import ndtri
from sklearn.linear_model import RidgeCV, BayesianRidge
from sklearn.preprocessing import StandardScaler
from sklearn.ensemble import RandomForestRegressor, GradientBoostingRegressor
from xgboost import XGBRegressor

GRID = (np.arange(200) + 0.5) / 200


def distribution(grid, line, n=10000, seed=48):
    """Sample one discrete distribution and grade the same draws at any line."""
    if not numeric(line) or n < 1 or not len(grid) or not np.isfinite(grid).all():
        raise ValueError("Invalid simulation")
    draws = np.random.default_rng(seed).choice(grid, n)
    if not np.equal(draws, np.rint(draws)).all():
        raise ValueError("Expected integer outcomes")
    probs = {}
    for side, op in (("over", np.greater), ("under", np.less), ("push", np.equal)):
        p = float(op(draws, line).mean())
        probs[side] = dict(
            probability=p,
            exact_grid=float(op(grid, line).mean()),
            simulation_se=float(np.sqrt(p * (1 - p) / n)),
        )
    return dict(
        draws=n,
        seed=seed,
        variance=float(draws.var()),
        mean=float(draws.mean()),
        median=float(np.median(draws)),
        interval90=np.quantile(draws, [0.05, 0.95], method="inverted_cdf").tolist(),
        histogram=dict(sorted(Counter(map(int, draws)).items())),
        **probs,
    )


def crps(grid, y):
    # E|X-y| - .5 E|X-X'| for equally weighted sorted mass points.
    return (np.abs(grid - y[:, None]) - grid * (2 * GRID - 1)).mean(axis=1)


def scores(grid, y, cuts):
    p = (grid > cuts[:, None]).mean(axis=1)
    error = grid.mean(axis=1) - y
    lo, hi = grid[:, 19], grid[:, 179]
    m = metrics(y > cuts, p)
    return dict(
        n=len(y),
        mae=float(abs(error).mean()),
        rmse=float(np.sqrt(np.mean(error**2))),
        crps=float(crps(grid, y).mean()),
        coverage=float(((lo <= y) & (hi >= y)).mean()),
        width=float((hi - lo).mean()),
        **{k: m[k] for k in ("brier", "log_loss", "ece", "calibration")},
    )


def train(league, market, year, players):
    rows = list(cases(league, market, players))
    if not rows:
        return dict(released=False, reason="Missing history")
    days, ids, v, x, y = map(np.array, zip(*rows))
    a, b = ("09-01", "11-01") if league == "nfl" else ("10-01", "11-21")
    old = days < f"{year}-{a}"
    dates = np.unique(days[old])
    if not len(dates):
        return dict(released=False, reason="No previous-season training records")
    fit = days < dates[3 * len(dates) // 4]
    cal = old & ~fit
    test = days >= f"{year}-{b}"
    val = ~(test | old)
    report = dict(
        released=False,
        counts=[int(m.sum()) for m in (fit, cal, val, test)],
        dates=len(set(days[test])),
    )
    if (
        any(n < minimum for n, minimum in zip(report["counts"], [100, 30, 75, 100]))
        or report["dates"] < 10
    ):
        return dict(report, reason="Insufficient chronological samples")
    # One threshold per case for research metrics only. Never a feature.
    cuts = np.sort(v, axis=1)[:, 4] + 0.5
    scaler = StandardScaler().fit(x[fit])
    z = scaler.transform(x)
    models = {
        "ridge": RidgeCV(alphas=[0.1, 1, 10, 100, 1000]),
        "bayes": BayesianRidge(),
        "forest": RandomForestRegressor(
            n_estimators=32, max_depth=5, min_samples_leaf=12, random_state=51, n_jobs=1
        ),
        "boost": GradientBoostingRegressor(
            n_estimators=45, max_depth=2, random_state=51
        ),
        "xgb": XGBRegressor(n_estimators=45, max_depth=2, n_jobs=1, random_state=51),
    }
    pred = {}
    for k, model in models.items():
        model.fit(z[fit], y[fit])
        pred[k] = model.predict(z)
    # Nonnegative blend learned on calibration only.
    from scipy.optimize import nnls

    mat = np.column_stack(list(pred.values()))
    weights, _ = nnls(mat[cal], y[cal])
    pred["ensemble"] = mat @ weights
    signed = market.endswith("_yards")

    def discrete(values):
        return np.rint(values if signed else np.maximum(values, 0))

    def scale(mask):
        return x[mask, 6] + 1

    recipes = {}

    def grid_for(k, mask):
        name, kind = k.split("/")
        offsets = recipes[k]
        return discrete(pred[name][mask, None] + scale(mask)[:, None] * offsets)

    validation = {}
    loss = {}
    for name, p in pred.items():
        errors = (y[cal] - p[cal]) / scale(cal)
        for kind, offsets in (
            ("empirical", np.quantile(errors, GRID, method="inverted_cdf")),
            ("normal", errors.mean() + errors.std() * ndtri(GRID)),
        ):
            key = name + "/" + kind
            recipes[key] = offsets
            g = grid_for(key, val)
            loss[key] = crps(g, y[val])
            validation[key] = float(loss[key].mean())
    best = min(validation, key=validation.get)

    # Pick the first (simplest) model within one date-cluster SE of best.
    def competitive(k):
        diff = loss[k] - loss[best]
        grouped = [diff[days[val] == d].sum() for d in np.unique(days[val])]
        return diff.mean() <= np.std(grouped, ddof=1) * np.sqrt(len(grouped)) / len(
            diff
        )

    chosen = next(k for k in validation if competitive(k))
    name = chosen.split("/")[0]
    g = grid_for(chosen, test)
    actual = y[test]
    testset = scores(g, actual, cuts[test])
    control = {}
    for i, k in enumerate(("last", "L5", "L10", "L15", "L20", "season")):
        err = x[test, i] - actual
        control[k] = dict(
            mae=float(abs(err).mean()), rmse=float(np.sqrt(np.mean(err**2)))
        )
    baseline = np.repeat(np.sort(v[test], axis=1), 20, axis=1)
    base = scores(baseline, actual, cuts[test])
    freq = ((v[test] > cuts[test, None]).sum(1) + 1) / 12
    p = (g > cuts[test, None]).mean(1)
    target = (actual > cuts[test]).astype(float)
    rng = np.random.default_rng(51)
    influence = {}
    for i, label in enumerate(LABELS):
        zz = z[val].copy()
        zz[:, i] = rng.permutation(zz[:, i])
        alt = (
            models[name].predict(zz)
            if name in models
            else np.column_stack([m.predict(zz) for m in models.values()]) @ weights
        )
        influence[label] = float(
            np.mean(abs(y[val] - alt) - abs(y[val] - pred[name][val]))
        )
    report.update(
        model=chosen,
        validation=validation,
        test=testset,
        baselines=control,
        empirical=base,
        legacyFrequency=metrics(target, freq),
        delta=paired_interval(target, p, freq, days[test]),
        importance=influence,
        first=min(days[test]),
        through=max(days[test]),
        players=len(set(ids[test])),
        split=str(dates[3 * len(dates) // 4]),
        alpha=float(models["ridge"].alpha_),
    )
    passed = (
        testset["mae"] < min(control[k]["mae"] for k in ("season", "L5", "last"))
        and testset["crps"] < base["crps"]
        and 0.7 <= testset["coverage"] <= 0.9
    )
    if not passed:
        report["reason"] = "Held-out error or coverage gate failed"
    if name not in ("ridge", "bayes"):
        return dict(report, reason="Nonlinear scorer pending portability checks")
    coef = models[name].coef_ / scaler.scale_
    intercept = float(models[name].intercept_ - coef @ scaler.mean_)
    assert np.allclose(x @ coef + intercept, pred[name])
    return dict(
        report,
        released=passed,
        params=dict(
            weights=coef.tolist(),
            bias=intercept,
            offsets=recipes[chosen].tolist(),
            signed=signed,
        ),
    )


def main():
    cli = argparse.ArgumentParser()
    cli.add_argument("phase", type=int, choices=range(1, 6))
    args = cli.parse_args()
    league, keys = GROUPS[args.phase - 1]
    year, players = dataset(league)
    root = DATA / "ehr-v2"
    root.mkdir(exist_ok=True)
    for market in keys.split():
        row = train(league, market, year, players)
        target = root / (league + "-" + market + ".json")
        target.write_text(
            json.dumps(
                dict(row, version=VERSION, league=league, market=market),
                separators=(",", ":"),
                allow_nan=False,
            )
            + "\n"
        )
        print(
            market,
            row.get("model"),
            row.get("counts"),
            row.get("reason", "PASS"),
            flush=True,
        )


if __name__ == "__main__":
    main()
