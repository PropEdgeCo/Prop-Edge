"""Offline extension. Preserve original splits, statistics and eligibility."""

from ehr_train import np, GRID, scores, metrics
from ehr_features import dataset, cases, LABELS
from ehr_publish import ROOT, approved
from scipy.optimize import minimize
import json


def validate(league, key, year, players, role=False):
    original = json.loads((ROOT / f"{league}-{key}.json").read_text())
    if not original.get("test"):
        return
    rows = [r for r in cases(league, key, players) if r[0] <= original["through"]]
    if role:
        from ehr_features import current_role

        records = [(r, current_role(players[r[1]], r[0], r[3], key)) for r in rows]
        rows = [r for r, z in records if z]
        role_x = np.array([z for r, z in records if z])
    days, ids, v, x, y = map(np.array, zip(*rows))
    fit = days < original["split"]
    cal = (~fit) & (days < f"{year}-" + ("10-01" if league == "nba" else "09-01"))
    test = days >= original["first"]
    val = ~(fit | cal | test)
    counts = [int(m.sum()) for m in (fit, cal, val, test)]
    assert min(days[test]) == original["first"] and min(days[val]) > max(days[cal])
    recipes = {}
    for name, indices in [
        ("season", [5]),
        ("L20", [4]),
        ("pooled", [5, 4]),
        ("form", [5, 4, 2, 6, 8, 9, 10]),
        ("context", [5, 4, 2, 6, 8, 9, 10, 11, 13, 14, 16]),
    ]:
        w = np.zeros(len(LABELS))
        bias = 0.0
        if len(indices) == 1:
            w[indices[0]] = 1
        else:
            a = x[fit][:, indices]
            mu = a.mean(0)
            scale = a.std(0)
            z = np.column_stack(
                [np.ones(len(a)), (a - mu) / np.where(scale > 0, scale, 1)]
            )

            def loss(b):
                e = z @ b - y[fit]
                h = np.hypot(e, 1.0)
                return h.mean(), z.T @ (e / h) / len(a)

            reg = minimize(loss, np.zeros(z.shape[1]), jac=True, method="L-BFGS-B")
            assert reg.success
            w[indices] = reg.x[1:] / np.where(scale > 0, scale, 1)
            bias = reg.x[0] - mu @ w[indices]
        residual = (y[cal] - x[cal] @ w - bias) / (1 + x[cal, 6])
        offsets = np.quantile(residual, GRID, method="inverted_cdf")
        recipes[name] = dict(
            weights=w.tolist(),
            bias=float(bias),
            offsets=offsets.tolist(),
            signed=key.endswith("_yards"),
        )

    def dist(params, mask):
        a = (x[mask] @ params["weights"] + params["bias"])[:, None] + (
            1 + x[mask, 6, None]
        ) * params["offsets"]
        return np.rint(a if params["signed"] else np.maximum(a, 0))

    if role:
        # Estimate deviation from season mean on training games only.
        design = np.column_stack([np.ones(len(x)), role_x])
        coef = np.linalg.lstsq(design[fit], y[fit] - x[fit, 5], rcond=None)[0]
        coef[1] += 1
        error = (y[cal] - design[cal] @ coef) / (1 + x[cal, 6])
        offset = np.quantile(error, GRID, method="inverted_cdf")
        recipes = {
            "role": dict(
                weights=coef[1:].tolist(),
                bias=float(coef[0]),
                offsets=offset.tolist(),
                signed=False,
                role=True,
            )
        }

        def dist(params, mask):
            return np.rint(
                np.maximum(
                    0, (design[mask] @ coef)[:, None] + (1 + x[mask, 6, None]) * offset
                )
            )

    ranking = {
        name: float(abs(dist(p, val).mean(1) - y[val]).mean())
        for name, p in recipes.items()
    }
    choice = min(ranking, key=ranking.get)
    params = recipes[choice]
    t = y[test]
    cut = np.sort(v[test], axis=1)[:, 4]
    ref = np.repeat(np.sort(v[test], axis=1), 20, axis=1)
    baselines = {
        name: dict(mae=float(abs(x[test, i] - t).mean()))
        for i, name in enumerate(["last", "L5", "L10", "L15", "L20", "season"])
    }
    g = dist(params, test)
    candidate = dict(
        model="baseline/" + choice,
        version="pe2.0",
        market=key,
        league=league,
        dates=len(set(days[test])),
        counts=counts,
        first=min(days[test]),
        through=max(days[test]),
        validationMAE=ranking,
        baselines=baselines,
        test=scores(g, t, cut + 0.5),
        empirical=scores(ref, t, cut + 0.5),
        released=True,
        params=params,
    )
    candidate["released"] = approved(candidate) and not original["released"]
    if original["released"]:
        g = dist(original["params"], test)

    def evaluate(lines):
        result = {}
        for k, op in [("over", np.greater), ("under", np.less), ("push", np.equal)]:
            y0 = op(t, lines)
            p = op(g, lines[:, None]).mean(1)
            result[k] = dict(
                metrics(y0, p),
                actual=int(y0.sum()),
                mean=float(p.mean()),
                baselineBrier=float(
                    ((op(ref, lines[:, None]).mean(1) - y0) ** 2).mean()
                ),
            )
        return result

    candidate["thresholdStudy"] = {
        str(delta): evaluate(cut + delta) for delta in (-0.5, 0, 0.5)
    }
    candidate["studyModel"] = (
        original["model"] if original["released"] else candidate["model"]
    )
    if not candidate["released"]:
        candidate.pop("params")
    print(
        key,
        choice,
        round(candidate["test"]["mae"], 3),
        round(baselines["season"]["mae"], 3),
        candidate["released"],
        flush=True,
    )
    return candidate


if __name__ == "__main__":
    records = {}
    for league, markets in [
        (
            "nba",
            "points rebounds assists threes points_assists points_rebounds rebounds_assists points_rebounds_assists",
        ),
        (
            "nfl",
            "passing_yards rushing_yards receiving_yards receptions targets attempts completions passing_tds rushing_tds receiving_tds passing_rushing_receiving_tds",
        ),
    ]:
        year, players = dataset(league)
        for k in markets.split():
            records[league + "/" + k] = validate(league, k, year, players)
        if league == "nba":
            for k in markets.split():
                records[league + "/role/" + k] = validate(
                    league, k, year, players, True
                )
    (ROOT / "baselines.json").write_text(
        json.dumps(records, separators=(",", ":"), allow_nan=False) + "\n"
    )
