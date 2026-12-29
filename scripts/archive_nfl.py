"""Build or replay a completed NFL season from the existing nflverse import."""
import argparse
import csv
import gzip
from collections import Counter, defaultdict
from datetime import date
from hashlib import sha256
from io import BytesIO, TextIOWrapper
import json
from pathlib import Path
from urllib.request import urlopen

from collect_nfl import BASE, parse_player_rows

LICENSE = "https://github.com/nflverse/nflverse-data/blob/main/LICENSE.md"
MARKETS = (
    "attempts completions passing_yards passing_tds passing_interceptions "
    "carries rushing_yards rushing_tds targets receptions receiving_yards receiving_tds"
).split()


def fixtures(raw, season):
    games, finals = {}, {}
    with TextIOWrapper(gzip.GzipFile(fileobj=BytesIO(raw)), encoding="utf-8-sig") as f:
        for r in csv.DictReader(f):
            if r["season_type"] != "REG":
                continue
            week = int(r["week"])
            day = date.fromisoformat(r["game_date"]).isoformat()
            away, home = r["away_team"], r["home_team"]
            gid = r["game_id"]
            if (int(r["season"]) != season or not 1 <= week <= 18 or
                    gid != f"{season}_{week:02}_{away}_{home}" or away == home or
                    r["location"] not in ("Home", "Neutral")):
                raise ValueError("Unexpected regular-season game identity")
            final = (day, away, home, int(r["away_score"]), int(r["home_score"]))
            if finals.setdefault(gid, final) != final:
                raise ValueError("Conflicting final in play-by-play records")
            for team, opponent, side in ((away, home, "away"), (home, away, "home")):
                key = (week, "REG", team, opponent)
                game = {"game_id": gid, "date": day,
                        "venue_side": "neutral" if r["location"] == "Neutral" else side}
                if games.setdefault(key, game) != game:
                    raise ValueError("Conflicting venue or date")
    if len(finals) != 272:
        raise ValueError("Expected a complete 17-game regular season")
    return games, finals


def build(season, player_bytes, play_bytes, player_url, play_url):
    games, finals = fixtures(play_bytes, season)
    players, rejected = parse_player_rows(player_bytes, games, season, MARKETS, regular_only=True)
    rows = []
    totals = defaultdict(Counter)
    for pid, player in players.items():
        for g in player["games"]:
            stats = g["stats"]
            key = g["game_id"], g["team"]
            totals[key].update({k: v for k, v in stats.items()
                                if k in ("passing_yards", "receiving_yards", "completions", "receptions",
                                         "passing_tds", "receiving_tds")})
            rows.append([g["game_id"], pid, g["date"], g["team"], g["opponent"],
                         g["venue_side"], *(stats.get(k) for k in MARKETS)])
    if set(totals) != {(gid, team) for gid, final in finals.items() for team in final[1:3]}:
        raise ValueError("Incomplete team-game coverage")
    for key, s in totals.items():
        for a, b in (("passing_yards", "receiving_yards"), ("completions", "receptions"),
                     ("passing_tds", "receiving_tds")):
            if a not in s or b not in s or s[a] != s[b]:
                raise ValueError(f"Player totals disagree for {key}, {a}/{b}")
    return {
        "schema": 1,
        "league": "NFL",
        "season": season,
        "license": LICENSE,
        "attribution": "nflverse contributors / nflfastR. Filtered, joined and reformatted by PropEdge.",
        "inputs": [{"role": role, "url": url, "sha256": sha256(blob).hexdigest()}
                   for role, url, blob in (("player summaries", player_url, player_bytes),
                                           ("game identity and date", play_url, play_bytes))],
        "coverage": {"regularSeasonGames": len(finals), "players": len(players),
                     "playerGames": len(rows), "excludedInvalidPlayerIds": rejected},
        "columns": ["game_id", "player", "date", "team", "opponent", "venue", *MARKETS],
        "rows": sorted(rows),
    }


def changes(prior, incoming):
    def index(snapshot):
        keyed = {tuple(row[:2]): row for row in snapshot["rows"]}
        if len(keyed) != len(snapshot["rows"]):
            raise ValueError("Duplicate player/game")
        return keyed

    current = index(incoming)
    if prior is None:
        return len(current), 0
    for field in ("schema", "league", "season", "columns"):
        if prior[field] != incoming[field]:
            raise ValueError("Incompatible historical generation")
    old = index(prior)
    if old.keys() - current.keys():
        raise ValueError("Historical rows disappeared. Review the source before replacement.")
    return len(current.keys() - old.keys()), sum(row != current[key] for key, row in old.items())


def bounded(source, limit):
    with (source.open("rb") if isinstance(source, Path) else urlopen(source, timeout=90)) as f:
        raw = f.read(limit + 1)
    if len(raw) > limit:
        raise ValueError("Archive input exceeds the size limit")
    return raw


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("season", type=int)
    parser.add_argument("--input-dir", type=Path, help="Replay players.csv and pbp.csv.gz locally")
    parser.add_argument("--out-dir", type=Path, default=Path("data/nfl/history"))
    args = parser.parse_args()
    if not 2021 <= args.season < date.today().year + 1:
        parser.error("Use a completed 17-game NFL season")
    player_url = f"{BASE}stats_player_week_{args.season}.csv"
    play_url = f"{BASE.replace('stats_player/', 'pbp/')}play_by_play_{args.season}.csv.gz"
    player = bounded(args.input_dir / "players.csv" if args.input_dir else player_url, 20_000_000)
    play = bounded(args.input_dir / "pbp.csv.gz" if args.input_dir else play_url, 32_000_000)
    incoming = build(args.season, player, play, player_url, play_url)
    path = args.out_dir / f"{args.season}.json"
    prior = json.loads(path.read_text()) if path.exists() else None
    added, corrected = changes(prior, incoming)
    if incoming != prior:
        args.out_dir.mkdir(parents=True, exist_ok=True)
        temporary = path.with_suffix(".tmp")
        temporary.write_text(json.dumps(incoming, separators=(",", ":"), allow_nan=False) + "\n")
        temporary.replace(path)
    print(json.dumps({**incoming["coverage"], "added": added, "corrected": corrected}))


if __name__ == "__main__":
    main()
