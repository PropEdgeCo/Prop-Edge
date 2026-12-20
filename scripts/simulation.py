"""Private distribution research. No sportsbook line or public player estimates."""
import argparse
from collections import Counter, defaultdict
from datetime import datetime, timezone
import hashlib
import json
import os
from pathlib import Path

from ehr import features, metrics, paired_interval, score
from ehr_data import histories, numeric, read, MARKETS, DATA
import numpy as np
from scipy.special import ndtri
from sklearn.linear_model import LinearRegression
from sklearn.preprocessing import StandardScaler
from sklearn.pipeline import make_pipeline

GRID = (np.arange(200) + .5) / 200
LABELS = ["mean10", "sd10", "volume_change", "log_gap", "home", "neutral",
          "season_difference", "recent_difference", "opponent_residual"]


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
        probs[side] = dict(probability=p, exact_grid=float(op(grid, line).mean()),
                           simulation_se=float(np.sqrt(p*(1-p)/n)))
    return dict(draws=n, seed=seed, mean=float(draws.mean()), median=float(np.median(draws)),
                interval90=np.quantile(draws, [.05, .95], method="inverted_cdf").tolist(),
                histogram=dict(sorted(Counter(map(int, draws)).items())), **probs)


def sample(league, market, past, day, venue):
    base = features(past, day, venue, market)
    if not base:
        return
    cut, x, freq, _ = base
    values = [g[4][market] for g in past[-10:]]
    if any(int(v) != v for v in values):
        return
    mean = sum(values)/10
    month = 9 if league == "nfl" else 10
    season = int(day[:4]) - (int(day[5:7]) < month)
    current = [g[4][market] for g in past if g[0] >= f"{season}-{month:02d}-01"
               and numeric(g[4].get(market))]
    x[0] = mean
    x.extend([sum(current)/len(current)-mean if current else 0, sum(values[-5:])/5-mean])
    return cut, freq, values, x


def observations(league, market, players, fixtures):
    """Group by date before updating opponent history, including same-day teammates."""
    days = defaultdict(list)
    for pid, games in players.items():
        for i in range(10, len(games)):
            day, _, opp, venue, stats = games[i]
            y = stats.get(market)
            if numeric(y) and int(y) == y:
                days[day].append((pid, i, opp, venue, y))
        if pid in fixtures:
            day, opp, venue = fixtures[pid]
            days[day].append((pid, len(games), opp, venue, None))
    allowed = defaultdict(list)
    for day in sorted(days):
        updates = defaultdict(list)
        for pid, i, opp, venue, y in sorted(days[day]):
            row = sample(league, market, players[pid][:i], day, venue)
            if not row:
                continue
            cut, freq, values, x = row
            prior = allowed[opp][-10:]
            x.append(sum(prior)/len(prior) if prior else 0)
            yield day, pid, cut, freq, values, x, y
            if y is not None:
                updates[opp].append(y-x[0])
        for opp, residuals in updates.items():
            allowed[opp].append(sum(residuals)/len(residuals))


def crps(grid, y):
    # E|X-y| - .5 E|X-X'| for equally weighted sorted mass points.
    return (np.abs(grid-y[:, None])-grid*(2*GRID-1)).mean(axis=1)


def calibration_uncertainty(probabilities, actual, days):
    """Descriptive uncertainty of held-out band rates, not individual probabilities."""
    result = {}
    bands = np.minimum(9, (probabilities * 10).astype(int))
    for band in np.unique(bands):
        mask = bands == band
        unique, ids = np.unique(days[mask], return_inverse=True)
        counts = np.bincount(ids)
        wins = np.bincount(ids, weights=actual[mask].astype(float))
        interval = None
        if len(unique) > 1 and 0 < wins.sum() < counts.sum():
            draws = np.random.default_rng(48).integers(len(unique), size=(1000, len(unique)))
            rates = wins[draws].sum(axis=1)/counts[draws].sum(axis=1)
            interval = np.quantile(rates, [.025, .975]).tolist()
        result[int(band)] = dict(n=int(mask.sum()), dates=len(unique), observed95=interval)
    return result


def assess(grid, y, cut):
    p = (grid > cut[:, None]).mean(axis=1)
    lo, hi = grid[:, 9], grid[:, 189]
    return dict(**metrics(y > cut, p), crps=float(crps(grid, y).mean()),
                coverage90=float(((lo <= y) & (y <= hi)).mean()),
                width90=float((hi-lo).mean()), mae=float(np.abs(np.median(grid, axis=1)-y).mean()))


def fit(league, market, year, players, fixtures):
    rows = list(observations(league, market, players, fixtures))
    if not rows:
        return None, []
    days, ids, cuts, freq, values, x, y = map(np.asarray, zip(*rows))
    y = y.astype(float)
    train_end, val_end = ("09-01", "11-01") if league == "nfl" else ("10-01", "11-21")
    train = days < f"{year}-{train_end}"
    held = (days >= f"{year}-{val_end}") & np.isfinite(y)
    val = ~(train | held) & np.isfinite(y)
    dates = np.unique(days[train])
    if len(dates) < 4 or not val.any() or not held.any():
        return None, []
    split = dates[3*len(dates)//4]
    learn, residual = days < split, train & (days >= split)
    if learn.sum() <= x.shape[1] or residual.sum() < 2:
        return None, []
    model = make_pipeline(StandardScaler(), LinearRegression()).fit(x[learn], y[learn])
    errors = y[residual] - model.predict(x[residual])
    offsets = np.quantile(errors, GRID, method="inverted_cdf")
    signed = market.endswith("_yards")

    def discrete(a):
        return np.rint(a if signed else np.maximum(0, a)).astype(int)

    def candidates(mask):
        xx = x[mask]
        return dict(empirical=np.repeat(np.sort(values[mask], axis=1), 20, axis=1),
                    gaussian=discrete(xx[:, :1]+xx[:, 1:2]*ndtri(GRID)),
                    regression=discrete(model.predict(xx)[:, None]+offsets))

    validation = {k: assess(g, y[val], cuts[val]) for k, g in candidates(val).items()}
    choice = min(validation, key=lambda name: validation[name]["crps"])
    grids = candidates(held)
    test = {k: assess(g, y[held], cuts[held]) for k, g in grids.items()}
    base = metrics(y[held] > cuts[held], freq[held])
    probability = (grids[choice] > cuts[held, None]).mean(axis=1)
    delta = paired_interval((y[held] > cuts[held]).astype(float), probability, freq[held], days[held])
    bands = calibration_uncertainty(probability, y[held] > cuts[held], days[held])
    report = dict(model=choice, reliability=bands, learn=int(learn.sum()), calibration=int(residual.sum()),
                  validation=validation, test=test, frequency=base, delta=delta,
                  start=min(days[held]), end=max(days[held]), dates=len(set(days[held])),
                  players=len(set(ids[held])), coefficients=dict(zip(LABELS, model[-1].coef_.tolist())))
    future = ~np.isfinite(y)
    frozen = []
    if future.any():
        for i, grid in zip(np.flatnonzero(future), candidates(future)[choice]):
            pid = ids[i]
            seed = int.from_bytes(hashlib.sha256(f"{league}/{pid}/{market}/{days[i]}".encode()).digest()[:4], "big")
            result = distribution(grid, float(cuts[i]), seed=seed)
            frozen.append(dict(league=league, market=market, player=pid, team=players[pid][-1][1],
                   opponent=fixtures[pid][1], day=days[i], through=players[pid][-1][0],
                   side="Over", line=cuts[i], model=choice, prediction=result["over"]["exact_grid"],
                   baseline=freq[i], grid=grid.tolist(), simulation=result, prior_n=10))
    return report, frozen


def upcoming(league, players, today):
    board = read(league+"/board")
    roster = read("nfl/roster" if league=="nfl" else "nba/index")
    teams = {p["id"]: p["last_recorded_team"] for p in roster["players"] if p.get("id")}
    result = {}
    for pid, games in players.items():
        if not games or games[-1][1] != teams.get(pid):
            continue
        team = teams[pid]
        g = next((g for g in board if g[0] >= today and team in g[1:3]), None)
        if not g or g[0] <= today or not g[5] or g[3:5] != [None, None]:
            continue
        day, away, home = g[:3]
        result[pid] = (day, away, "home") if team==home else (day, home, "away")
    return result


def main():
    cli = argparse.ArgumentParser()
    group = cli.add_mutually_exclusive_group()
    group.add_argument("--freeze", type=Path)
    group.add_argument("--score", type=Path)
    args = cli.parse_args()
    now = datetime.now(timezone.utc).isoformat()
    if args.score:
        print(json.dumps(score(json.loads(args.score.read_text()), now[:10]), indent=2))
        return
    report, forecasts = {}, []
    for league, markets in MARKETS.items():
        year, players = histories(league)
        if any(g and g[-1][0] >= now[:10] for g in players.values()):
            raise ValueError("Exclude today's games")
        fixtures = upcoming(league, players, now[:10]) if args.freeze else {}
        for market in markets:
            result, batch = fit(league, market, year, players, fixtures)
            report[league+"/"+market] = result
            forecasts.extend(batch)
    if args.freeze:
        if args.freeze.resolve().is_relative_to(DATA.parent) or datetime.now(timezone.utc).isoformat()[:10] != now[:10]:
            raise ValueError("Use private path outside checkout and finish before UTC midnight")
        fd = os.open(args.freeze, os.O_CREAT | os.O_EXCL | os.O_WRONLY, 0o600)
        with os.fdopen(fd, "w") as file:
            json.dump(dict(issued=now, predictions=forecasts), file, allow_nan=False)
    print(json.dumps(report, allow_nan=False, indent=2))


if __name__ == "__main__":
    main()
