"""Offline only. Calibrate on 2023, select on early 2024, evaluate on 2024-25."""

import json, sys
from pathlib import Path
from ehr_features import season_cases, VERSION
from ehr_train import np, GRID, scores, metrics, StandardScaler
from ehr_publish import ROOT, approved
from sklearn.linear_model import Ridge

MARKETS = "points rebounds assists threes points_assists points_rebounds rebounds_assists points_rebounds_assists".split()


def study(players, key):
    rows = [r for year in range(2021, 2025) for r in season_cases(players, year, key)]
    days, ids, v, x, y, z = map(np.array, zip(*rows))
    del rows
    fit = days < "2023-10"
    cal = (days >= "2023-10") & (days < "2024-01")
    val = (days >= "2024-01") & (days < "2024-10")
    test = days >= "2024-10"
    counts = [int(m.sum()) for m in (fit, cal, val, test)]
    assert sum(counts) == len(y) and max(days[val]) < min(days[test])
    scaler = StandardScaler().fit(z[fit])
    design = scaler.transform(z[fit])
    anchor = x[:, 5]
    scale = 1 + x[:, 6]

    def grid(params, m):
        center = z[m] @ params["weights"] + params["bias"]
        return np.maximum(
            0, np.rint(center[:, None] + scale[m, None] * params["offsets"])
        )

    models = {}
    losses = {}
    for alpha in (1, 100, 10000):
        model = Ridge(alpha=alpha).fit(design, y[fit] - anchor[fit])
        weights = model.coef_ / scaler.scale_
        bias = float(model.intercept_ - weights @ scaler.mean_)
        weights[0] += 1
        err = (y[cal] - z[cal] @ weights - bias) / scale[cal]
        p = dict(
            weights=weights.tolist(),
            bias=bias,
            signed=False,
            seasonInputs=True,
            offsets=np.quantile(err, GRID, method="inverted_cdf").tolist(),
        )
        models[alpha] = p
        losses[alpha] = float(abs(grid(p, val).mean(1) - y[val]).mean())
    alpha = min(losses, key=losses.get)
    t = y[test]
    g = grid(models[alpha], test)
    ref = np.repeat(np.sort(v[test], axis=1), 20, axis=1)
    cut = ref[:, 80]
    r = dict(
        model="ridge/season-role",
        version=VERSION,
        league="nba",
        market=key,
        dates=len(set(days[test])),
        counts=counts,
        first=min(days[test]),
        through=max(days[test]),
        alpha=alpha,
        validationMAE=losses,
        baselines={
            s: dict(mae=float(abs(x[test, i] - t).mean()))
            for i, s in enumerate(["last", "L5", "L10", "L15", "L20", "season"])
        },
        test=scores(g, t, cut + 0.5),
        empirical=scores(ref, t, cut + 0.5),
        released=True,
    )
    r["released"] = approved(r)
    if r["released"]:
        r["params"] = models[alpha]
    r["thresholdStudy"] = {}
    for delta in (-0.5, 0, 0.5):
        target = cut + delta
        result = {}
        for name, op in (("over", np.greater), ("under", np.less), ("push", np.equal)):
            actual = op(t, target)
            prob = op(g, target[:, None]).mean(1)
            control = op(ref, target[:, None]).mean(1)
            result[name] = dict(
                metrics(actual, prob),
                actual=int(actual.sum()),
                mean=float(prob.mean()),
                baselineBrier=float(((control - actual) ** 2).mean()),
            )
        r["thresholdStudy"][str(delta)] = result
    print(
        key,
        len(t),
        r["test"]["mae"],
        r["baselines"]["season"]["mae"],
        r["released"],
        flush=True,
    )
    return r


if __name__ == "__main__":
    players = json.loads(Path(sys.argv[1]).read_text())
    results = {k: study(players, k) for k in MARKETS}
    (ROOT / "season.json").write_text(
        json.dumps(results, allow_nan=False, separators=(",", ":")) + "\n"
    )
