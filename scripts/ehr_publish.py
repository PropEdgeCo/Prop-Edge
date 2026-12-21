"""Daily pregame forecasts. No network, credentials or training dependencies."""

from collections import Counter
from datetime import datetime, timezone, timedelta
from zoneinfo import ZoneInfo
from statistics import fmean, median, pvariance
from pathlib import Path
import json
from ehr_features import (
    VERSION,
    LABELS,
    cases,
    dataset,
    numeric,
    current_role,
    season_cases,
)
from ehr_data import DATA, read

ROOT = DATA / "ehr-v2"
ET = ZoneInfo("America/New_York")


def approved(r):
    if not r.get("released") or r["version"] != VERSION:
        return False
    t = r["test"]
    return (
        r["model"].split("/")[0] in ("ridge", "bayes", "baseline")
        and len(r["counts"]) == 4
        and all(n >= m for n, m in zip(r["counts"], (100, 30, 75, 100)))
        and r["dates"] >= 10
        and t["n"] == r["counts"][-1]
        and t["mae"] < min(r["baselines"][k]["mae"] for k in ("season", "last", "L5"))
        and t["crps"] < r["empirical"]["crps"]
        and 0.7 <= t["coverage"] <= 0.9
    )


def grid(params, x, role=None):
    inputs = role if params.get("role") or params.get("seasonInputs") else x
    center = params["bias"] + sum(
        a * b for a, b in zip(params["weights"], inputs, strict=True)
    )
    values = [round(center + (1 + x[6]) * z) for z in params["offsets"]]
    if len(values) != 200 or sorted(values) != values or len(x) != len(LABELS):
        raise ValueError("Invalid grid")
    return values if params["signed"] else [max(0, v) for v in values]


def fixtures(league, players, now):
    nfl = league == "nfl"
    roster = read("nfl/roster" if nfl else "nba/index")["players"]
    counts = Counter(p["id"] for p in roster)
    injuries = read("nfl/injuries")["reports"] if nfl else []
    out = {
        (r["id"], r["date"], r["away"], r["home"])
        for r in injuries
        if r["status"] == "Out"
    }
    next_game = {}
    for date, away, home, a, h, time in sorted(
        read(league + "/board"), key=lambda g: g[0]
    ):
        if not time or a is not None or h is not None:
            continue
        start = datetime.fromisoformat(date + "T" + time).replace(tzinfo=ET)
        if now < start <= now + timedelta(hours=24):
            for team in (away, home):
                next_game.setdefault(team, []).append(
                    (date, away, home, start.isoformat())
                )
    result = {}
    for p in roster:
        pid, team = p["id"], p["last_recorded_team"]
        if counts[pid] != 1 or not next_game.get(team):
            continue
        if nfl and (not p["confirmed"] or p["status"] != "ACT"):
            continue
        date, away, home, start = next_game[team][0]
        if (pid, date, away, home) in out:
            continue
        games = players.get(pid)
        if not games or games[-1][1] != team or not games[-1][0] < date:
            continue
        result[pid] = dict(
            date=date,
            away=away,
            home=home,
            start=start,
            team=team,
            name=p["name"],
            through=games[-1][0],
            opp=home if away == team else away,
        )
    return result


def identity(r):
    return tuple(
        r[k] for k in ("version", "league", "id", "market", "date", "away", "home")
    )


def archive_nba(path, rows, today, previous):
    """Keep the phone payload bounded. Commit complete graded distributions by date."""
    active, batches = [], {}
    cutoff = (datetime.fromisoformat(today) - timedelta(days=3)).date().isoformat()
    for row in rows:
        if row["date"] < cutoff and (
            "actual" in row
            or (
                datetime.fromisoformat(today) - datetime.fromisoformat(row["date"])
            ).days
            > 15
        ):
            batches.setdefault(row["date"], []).append(row)
        else:
            active.append(row)
    for date, batch in batches.items():
        dest = path.parent / "archive" / ("nba-" + date + ".json")
        dest.parent.mkdir(exist_ok=True)
        stored = json.loads(dest.read_text()) if dest.exists() else []
        keys = {identity(r) for r in stored}
        for r in batch:
            if identity(r) in keys:
                raise ValueError("Duplicate archived forecast")
            stats = previous.setdefault(r["market"], dict(n=0, graded=0, error=0))
            stats["n"] += 1
            if "error" in r:
                stats["graded"] += 1
                stats["error"] += r["error"]
        dest.write_text(
            json.dumps(stored + batch, allow_nan=False, separators=(",", ":")) + "\n"
        )
    return active


def update(league, now, private=False):
    path = (DATA.parents[1] / "ehr-private" if private else ROOT) / (league + ".json")
    path.parent.mkdir(exist_ok=True, mode=0o700)
    old = json.loads(path.read_text()) if path.exists() else {}
    rows = old.get("rows", [])
    seen = {identity(r) for r in rows}
    if len(rows) != len(seen):
        raise ValueError("Duplicate prediction")
    year, players = dataset(league)
    today = now.astimezone(ET).date().isoformat()
    for r in rows:
        if r["date"] >= today or "actual" in r:
            continue
        for day, team, opp, _, stats in players.get(r["id"], []):
            y = stats.get(r["market"])
            if (day, team, opp) == (r["date"], r["team"], r["opp"]) and numeric(y):
                r.update(actual=y, error=abs(r["estimate"] - y))
    past = {pid: [g for g in games if g[0] < today] for pid, games in players.items()}
    games = fixtures(league, past, now)
    upcoming = {
        pid: (g["date"], g["opp"], "home" if g["team"] == g["home"] else "away")
        for pid, g in games.items()
    }
    markets = {}
    studies = (
        json.loads((ROOT / "baselines.json").read_text())
        if (ROOT / "baselines.json").exists()
        else {}
    )
    if league == "nba" and (ROOT / "season.json").exists():
        for key, item in json.loads((ROOT / "season.json").read_text()).items():
            studies["nba/season/" + key] = item
    archived = old.get("superseded", [])
    prior = {identity(r): r for r in rows}
    for file in sorted(ROOT.glob(league + "-*.json")):
        r = json.loads(file.read_text())
        k = r["market"]
        if (
            file.name != league + "-" + k + ".json"
            or league != r["league"]
            or r["version"] != VERSION
        ):
            raise ValueError("Mixed models")
        original = approved(r)
        for name in (league + "/" + k, league + "/role/" + k, league + "/season/" + k):
            candidate = studies.get(name)
            if (
                not original
                and candidate
                and candidate["league"] == league
                and candidate["market"] == k
                and approved(candidate)
            ):
                r = candidate
                break
        ok = approved(r)
        t = r.get("test", {})
        markets[k] = dict(
            released=ok,
            originalReleased=original,
            method=r.get("model") if ok else None,
            probabilityReleased=False,
            n=t.get("n"),
            mae=t.get("mae"),
            coverage=t.get("coverage"),
            season=r.get("baselines", {}).get("season", {}).get("mae"),
            through=r.get("through"),
        )
        if not upcoming or (not ok and not private) or "params" not in r:
            continue
        season_model = r["params"].get("seasonInputs")
        if season_model and (league != "nba" or year != 2026):
            continue
        inputs = (
            season_cases(past, year, k, upcoming)
            if season_model
            else ((*case, None) for case in cases(league, k, past, upcoming))
        )
        for day, pid, _, x, _, role in inputs:
            if day <= r["through"] or (
                not season_model and int(r["first"][:4]) != year
            ):
                continue
            rec = dict(
                games[pid],
                id=pid,
                league=league,
                market=k,
                version=VERSION,
                issued=now.isoformat(),
            )
            previous = prior.get(identity(rec))
            if previous:
                if (
                    previous["through"] >= rec["through"]
                    or "actual" in previous
                    or datetime.fromisoformat(previous["start"]) <= now
                ):
                    continue
            if r["params"].get("role"):
                role = current_role(past[pid], day, x, k)
                if not role:
                    continue
            v = grid(r["params"], x, role)
            if previous:
                archived.append(previous)
                rows.remove(previous)
            rec.update(
                method=r["model"],
                season=x[5],
                recent=x[1],
                games=sum(
                    g[0] >= str(year) + "-08-01" and numeric(g[-1].get(k))
                    for g in past[pid]
                ),
            )
            rec.update(
                estimate=fmean(v),
                median=median(v),
                variance=pvariance(v),
                low=v[19],
                high=v[179],
                bins=sorted(Counter(v).items()),
            )
            rows.append(rec)
            seen.add(identity(rec))
    payload = dict(
        lineProtocol=1,
        version=VERSION,
        league=league,
        markets=markets,
        rows=rows,
        superseded=archived,
    )
    if league == "nba":
        payload["archived"] = old.get("archived", {})
        payload["rows"] = archive_nba(path, rows, today, payload["archived"])
    path.write_text(json.dumps(payload, separators=(",", ":"), allow_nan=False) + "\n")
    print(league, len(rows), "frozen", sum("actual" in r for r in rows), "resolved")


if __name__ == "__main__":
    import argparse

    cli = argparse.ArgumentParser()
    cli.add_argument("--private", action="store_true")
    args = cli.parse_args()
    now = datetime.now(timezone.utc).replace(microsecond=0)
    for sport in ("nba", "nfl"):
        update(sport, now, args.private)
