"""Describe paired historical threshold outcomes. No joint forecast."""
from collections import defaultdict
import json

from ehr import features
from ehr_data import histories, numeric
import numpy as np


def paired(league, markets):
    year, players = histories(league)
    start = str(year) + ("-11-01" if league == "nfl" else "-11-21")
    games = defaultdict(lambda: [[], []])
    for pid, logs in players.items():
        for i, (day, team, opponent, venue, stats) in enumerate(logs):
            if day < start or not team or not opponent or team == opponent:
                continue
            for j, market in enumerate(markets):
                base = features(logs[:i], day, venue, market)
                if base and numeric(stats.get(market)):
                    key = (day, *sorted((team, opponent)))
                    games[key][j].append((pid, team, stats[market] > base[0]))
    samples = defaultdict(list)
    for key, (left, right) in games.items():
        for pid, team, hit in left:
            for other, opp, second in right:
                group = "player" if pid == other else "teammate" if team == opp else "opponent"
                samples[group].append((key, hit, second))
    result = {}
    for group, rows in samples.items():
        games, a, b = zip(*rows)
        result[group] = dict(games=len(set(games)), pairs=len(rows),
                             phi=float(np.corrcoef(a,b)[0,1]) if np.std(a) and np.std(b) else None)
    return result


if __name__ == "__main__":
    for league, markets in [("nba", ("points","assists")), ("nfl", ("receiving_yards","receptions"))]:
        print(league, markets, json.dumps(paired(league, markets)))
