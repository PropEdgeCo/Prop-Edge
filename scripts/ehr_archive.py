"""Offline CC0 archive reader. Files are the CSVs used by scripts/nba.py."""

from collections import Counter, defaultdict
import csv, sys, json
from pathlib import Path
from ehr_features import COMBOS


def archive(directory):
    games = {}
    for g in csv.DictReader((directory / "Games").open()):
        gid = g["gameId"]
        if g["gameType"] == "Regular Season" and gid[:3] in (
            "221",
            "222",
            "223",
            "224",
        ):
            assert gid not in games
            games[gid] = g
    assert len(games) == 4 * 1230 - 66  # 66 Cup labels excluded in 2023–24
    keys = "points reboundsTotal assists threePointersMade steals blocks turnovers reboundsOffensive reboundsDefensive fieldGoalsMade fieldGoalsAttempted threePointersAttempted freeThrowsMade freeThrowsAttempted foulsPersonal plusMinusPoints".split()
    labels = json.loads(
        (Path(__file__).resolve().parents[1] / "data/nba/index.json").read_text()
    )["keys"]
    scores = Counter()
    records = defaultdict(list)
    seen = set()
    for row in csv.DictReader((directory / "PlayerStatistics").open()):
        gid = row["gameId"]
        if gid not in games:
            continue
        g = games[gid]
        day = g["gameDateTimeEst"][:10]
        assert all(not row[k] or float(row[k]).is_integer() for k in keys)
        values = [int(float(row[k])) if row[k] else None for k in keys]
        if not any(values) and float(row["numMinutes"] or 0) <= 0:
            continue
        pid = row["personId"]
        assert (
            pid.isdigit()
            and (pid, day) not in seen
            and day == row["gameDateTimeEst"][:10]
        )
        seen.add((pid, day))
        side, other = ("home", "away") if row["home"] == "1" else ("away", "home")
        team, opp = g[side + "teamName"], g[other + "teamName"]
        assert team == row["playerteamName"] and opp == row["opponentteamName"]
        assert all(v is not None and v >= 0 for v in values[:-1])
        pts, reb, ast, t, _, _, _, oreb, dreb, fg, fga, tpa, ft, fta, _, _ = values
        assert (
            pts == 2 * fg + t + ft
            and reb == oreb + dreb
            and t <= fg <= fga
            and t <= tpa <= fga
            and ft <= fta
        )
        scores[gid, side] += pts
        stats = dict(zip(labels, values, strict=True))
        for key, parts in COMBOS.items():
            if all(k in stats for k in parts.split()):
                stats[key] = sum(stats[k] for k in parts.split())
        records[pid].append((day, team, opp, side, stats))
    for gid, g in games.items():
        for side in ("away", "home"):
            assert scores[gid, side] == int(g[side + "Score"])
    return {pid: sorted(rows) for pid, rows in records.items()}


if __name__ == "__main__":
    print(json.dumps(archive(Path(sys.argv[1])), separators=(",", ":")))
