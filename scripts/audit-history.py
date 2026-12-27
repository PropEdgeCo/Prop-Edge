"""Check the files the app will serve before publishing historical updates."""
import json
import sys
from collections import Counter, defaultdict
from pathlib import Path


def audit(league):
    base = Path("data") / league
    nba = league == "nba"
    profiles = base if nba else base / "profiles"
    index = json.loads((profiles / "index.json").read_text())
    board = json.loads((base / "board.json").read_text())
    finals = {}
    for day, away, home, a, h, *_ in board:
        if a is None and h is None:
            continue
        if a is None or h is None or away == home:
            raise ValueError(f"Invalid score for {day} {away} at {home}")
        finals[day, away, home] = a
        finals[day, home, away] = h
    totals = defaultdict(Counter)
    fields = ("attempts", "completions", "targets", "receptions",
              "passing_yards", "receiving_yards", "passing_tds", "receiving_tds")
    count = 0
    for player in index["players"]:
        pid = player["id"]
        data = json.loads((profiles / f"{pid}.json").read_text())
        if nba:
            games = data
            if len(games) != player["records"]:
                raise ValueError(f"Wrong record count for {pid}")
            if "lastPlayedDate" in player and player["lastPlayedDate"] != (games[0][0] if games else None):
                raise ValueError(f"Wrong last played date for {pid}")
        else:
            if any(data[k] != index[k] for k in ("season", "retrieved_at")) or data["id"] != pid:
                raise ValueError(f"Mixed profile generations for {pid}")
            games = [g for g in data["games"] if g["season_type"] == "REG"]
        last = None
        for game in games:
            if nba:
                day, team, opponent, _, *values = game
                s = dict(zip(index["keys"], values, strict=True))
                if (s["points"] != 2*s["field_goals"] + s["threes"] + s["free_throws"]
                    or s["rebounds"] != s["offensive_rebounds"] + s["defensive_rebounds"]
                    or day > index["asof"]):
                    raise ValueError(f"Inconsistent box score for {pid} {day}")
            else:
                day, team, opponent = game["date"], game["team"], game["opponent"]
                s = game["stats"]
                if s["completions"] > s["attempts"] or s["receptions"] > s["targets"]:
                    raise ValueError(f"Inconsistent opportunities for {pid} {day}")
            if last and day >= last:
                raise ValueError(f"Duplicate or out-of-order game for {pid} {day}")
            last = day
            count += 1
            if day < str(index["season"]) + "-08-01":
                continue
            key = day, team, opponent
            for stat in (("points",) if nba else fields):
                totals[key][stat] += s[stat]
    if set(totals) != set(finals):
        raise ValueError(f"Unmatched team games {sorted(set(totals) ^ set(finals))[:4]}")
    for key, s in totals.items():
        if nba:
            if s["points"] != finals[key]:
                raise ValueError(f"Player points do not match final score for {key}")
        else:
            for a, b in (("passing_yards", "receiving_yards"),
                         ("completions", "receptions"), ("passing_tds", "receiving_tds")):
                if s[a] != s[b]:
                    raise ValueError(f"{a} and {b} disagree for {key}")
    print(league.upper(), count, "player games checked,", len(finals)//2, "finals reconciled")


if __name__ == "__main__":
    for sport in sys.argv[1:] or ["nfl", "nba"]:
        audit(sport)
