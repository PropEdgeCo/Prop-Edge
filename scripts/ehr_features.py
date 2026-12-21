"""Point-in-time features shared by offline fitting and the free daily job."""

from collections import defaultdict
from datetime import date
from statistics import fmean, pstdev
from math import log1p
from ehr_data import numeric, histories

VERSION = "pe2.0"
GROUPS = [
    ("nba", "points"),
    (
        "nba",
        "rebounds assists points_assists points_rebounds rebounds_assists points_rebounds_assists",
    ),
    ("nfl", "passing_yards rushing_yards receiving_yards"),
    (
        "nba",
        "threes steals blocks turnovers offensive_rebounds defensive_rebounds field_goals field_goal_attempts three_attempts twos_made twos_attempted free_throws free_throw_attempts steals_blocks",
    ),
    (
        "nfl",
        "attempts completions passing_tds passing_interceptions carries rushing_tds targets receptions receiving_tds passing_rushing_yards rushing_receiving_yards passing_rushing_receiving_tds def_sacks def_tackles_solo def_interceptions",
    ),
]
COMBOS = dict(
    points_assists="points assists",
    points_rebounds="points rebounds",
    rebounds_assists="rebounds assists",
    points_rebounds_assists="points rebounds assists",
    steals_blocks="steals blocks",
    passing_rushing_yards="passing_yards rushing_yards",
    rushing_receiving_yards="rushing_yards receiving_yards",
    passing_rushing_receiving_tds="passing_tds rushing_tds receiving_tds",
)
VOLUME = dict(
    points="field_goal_attempts",
    threes="three_attempts",
    field_goals="field_goal_attempts",
    twos_made="twos_attempted",
    free_throws="free_throw_attempts",
    passing_yards="attempts",
    passing_tds="attempts",
    completions="attempts",
    passing_interceptions="attempts",
    rushing_yards="carries",
    rushing_tds="carries",
    receiving_yards="targets",
    receiving_tds="targets",
    receptions="targets",
)
LABELS = "last L5 L10 L15 L20 season volatility trend workload5 workload10 efficiency home neutral log_gap venue_delta matchup_delta opponent_delta trend_workload".split()


def dataset(league):
    year, players = histories(league)
    for games in players.values():
        for *_, stats in games:
            for key, parts in COMBOS.items():
                values = [stats.get(k) for k in parts.split()]
                if all(map(numeric, values)):
                    stats[key] = sum(values)
            for key, a, b in (
                ("twos_made", "field_goals", "threes"),
                ("twos_attempted", "field_goal_attempts", "three_attempts"),
            ):
                if (
                    numeric(stats.get(a))
                    and numeric(stats.get(b))
                    and stats[a] >= stats[b]
                ):
                    stats[key] = stats[a] - stats[b]
    return year, players


def features(past, day, opp, venue, defense, market, league):
    if len(past) < 10 or venue not in ("home", "away", "neutral"):
        return
    if past[-1][0] >= day:
        raise ValueError("Non-pregame input")
    recent = past[-10:]
    v = [r[-1].get(market) for r in recent]
    workload = [r[-1].get(VOLUME.get(market, market)) for r in recent]
    if not all(map(numeric, v + workload)) or sum(x > 0 for x in workload) < 5:
        return
    month = 9 if league == "nfl" else 10
    start = f"{int(day[:4])-(int(day[5:7])<month)}-{month:02d}-01"
    season = [
        r[-1][market] for r in past if r[0] >= start and numeric(r[-1].get(market))
    ]
    if not season:
        return
    avg = fmean(v)

    def rolling(n):
        values = [r[-1].get(market) for r in past[-n:]]
        return fmean(values) if len(values) == n and all(map(numeric, values)) else avg

    def split(index, value):
        values = [
            r[-1][market]
            for r in past[-20:]
            if r[index] == value and numeric(r[-1].get(market))
        ]
        return fmean(values) - avg if values else 0

    change = fmean(v[-5:]) - fmean(v[:5])
    gap = (date.fromisoformat(day) - date.fromisoformat(past[-1][0])).days
    return v, [
        v[-1],
        fmean(v[-5:]),
        avg,
        rolling(15),
        rolling(20),
        fmean(season),
        pstdev(v),
        change,
        fmean(workload[-5:]),
        fmean(workload),
        sum(v) / sum(workload),
        int(venue == "home"),
        int(venue == "neutral"),
        log1p(gap),
        split(3, venue),
        split(2, opp),
        fmean(defense[-10:]) if defense else 0,
        change * (fmean(workload[-5:]) - fmean(workload)),
    ]


def cases(league, market, players, upcoming=None):
    by_day = defaultdict(list)
    for pid, games in players.items():
        for i, (day, _, opp, venue, stats) in enumerate(games):
            if i >= 10 and numeric(stats.get(market)):
                by_day[day].append((pid, i, opp, venue, stats[market]))
        if upcoming and pid in upcoming:
            day, opp, venue = upcoming[pid]
            by_day[day].append((pid, len(games), opp, venue, None))
    defense = defaultdict(list)
    for day in sorted(by_day):
        updates = defaultdict(list)
        for pid, i, opp, venue, y in sorted(by_day[day]):
            pair = features(
                players[pid][:i], day, opp, venue, defense[opp], market, league
            )
            if pair:
                values, x = pair
                if y is not None:
                    updates[opp].append(y - x[2])
                if (upcoming is None) == (y is not None):
                    yield day, pid, values, x, y
        for opp, errors in updates.items():
            defense[opp].append(fmean(errors))


def current_role(history, day, x, market):
    start = f"{int(day[:4])-(int(day[5:7])<10)}-10-01"
    games = [r[-1] for r in history if start <= r[0] < day]
    attempts = [s.get("field_goal_attempts") for s in games]
    if len(games) < 10 or not all(map(numeric, attempts)):
        return
    return [
        x[5],
        x[2] - x[5],
        x[1] - x[5],
        x[6],
        fmean(attempts),
        fmean(attempts[-5:]) - fmean(attempts),
        x[11],
        x[13],
        x[16],
    ]


def season_inputs(history, day, x, market):
    """Role proxies from completed appearances only. No lineup assumptions."""
    prior = [g for g in history if g[0] < day]
    if len(prior) < 10:
        return
    out = [
        x[5],
        x[2] - x[5],
        x[1] - x[5],
        x[6],
        x[11],
        x[13],
        x[16],
        x[14],
        int(prior[-1][1] != prior[-10][1]),
        1 / len(prior),
    ]
    for key in (
        "field_goal_attempts",
        "three_attempts",
        "free_throw_attempts",
        "rebounds",
        "assists",
        "turnovers",
    ):
        v = [r[-1].get(key) for r in prior]
        if not all(map(numeric, v)):
            return
        mu = fmean(v)
        out.extend((mu, fmean(v[-5:]) - mu, fmean(v[-2:]) - mu))
    return out


def season_cases(players, year, key, upcoming=None):
    start, end = f"{year}-10-01", f"{year+1}-07-01"
    local = {
        pid: [g for g in games if start <= g[0] < end] for pid, games in players.items()
    }
    for day, pid, v, x, y in cases("nba", key, local, upcoming):
        z = season_inputs(local[pid], day, x, key)
        if z:
            yield day, pid, v, x, y, z
