"""Daily NFL research order from pregame regular-season player logs. No book data."""
from collections import defaultdict
from datetime import datetime, timedelta
import json
import sys
from zoneinfo import ZoneInfo
from ehr_data import DATA, histories, numeric, read

PATHS = (("carries", "rushing_tds"), ("targets", "receiving_tds"))
ET = ZoneInfo("America/New_York")


def record(stats):
    values = [stats.get(key) for pair in PATHS for key in pair]
    if any(not numeric(v) or v < 0 or int(v) != v for v in values):
        return None
    if values[1] > values[0] or values[3] > values[2]:
        return None
    return tuple(map(int, values))


def totals(rows):
    return [sum(r[i] for r in rows) for i in range(4)]


def order(rows, prior):
    # Independent channels contribute to an ordering, never a joint probability.
    def value(p):
        score = 0
        for i in (0, 2):
            league = p["league"][i+1] / p["league"][i]
            volume = p["recent"][i] / 5
            amount = prior * volume
            player = (p["season"][i+1] + amount * league) / (p["season"][i] + amount) if volume else 0
            allowed = p["allowed"]
            weight = prior * p["league"][i] / p["teamGames"]
            defense = (allowed[i+1] + weight * league) / (allowed[i] + weight)
            score += volume * player * defense / league
        return score
    return sorted(rows, key=lambda p: (-value(p), p["id"]))


def slate(day, games, logs, roster=None):
    fixtures = {}
    for date, away, home, a, h, start in games:
        if date != day or not start or (roster is not None and (a is not None or h is not None)):
            continue
        for team in (away, home):
            if team in fixtures:
                raise ValueError("Ambiguous team date")
            fixtures[team] = [away, home, start]
    defense = defaultdict(list)
    dates = defaultdict(set)
    candidates = []
    for pid, history in logs.items():
        past = []
        for d, team, opp, _, stats in history:
            if d >= day:
                break
            row = record(stats)
            if row is not None:
                defense[opp].append(row)
                dates[opp].add(d)
            past.append((team, row, stats))
        if len(past) < 5 or past[-1][0] not in fixtures:
            continue
        team = past[-1][0]
        if roster is not None and roster.get(pid, {}).get("last_recorded_team") != team:
            continue
        recent = past[-5:]
        if any(t != team or row is None for t,row,_ in recent):
            continue
        season = [r for t,r,_ in past if r is not None and t == team]
        last = [r for _,r,_ in recent]
        if not sum(r[0]+r[2] for r in last):
            continue
        away, home, time = fixtures[team]
        opp = home if team == away else away
        red = []
        for _, r, stats in recent:
            values = [stats.get(k) if r[i*2] else 0 for i,k in enumerate(("red_zone_carries","red_zone_targets"))]
            if all(map(numeric,values)):
                red.append(int(sum(values)))
        candidates.append(dict(id=pid, team=team, away=away, home=home, time=time, opp=opp,
            n=len(season), hits=sum(bool(r[1]+r[3]) for r in season),
            last=sum(bool(r[1]+r[3]) for r in last), recent=totals(last),
            season=totals(season), red=sum(red) if red else None, redGames=len(red)))
    league = totals([r for rows in defense.values() for r in rows])
    if not all(league):
        return []
    team_rates = {opp:totals(values) for opp,values in defense.items() if len(dates[opp]) >= 5}
    result = []
    for p in candidates:
        opp = p["opp"]
        if len(dates[opp]) < 5:
            continue
        allowed = team_rates[opp]
        ranks = []
        for i in (0,2):
            if not allowed[i] or not all(t[i] for t in team_rates.values()):
                ranks.append(None)
                continue
            ranks.append(1 + sum(t[i+1]*allowed[i] > allowed[i+1]*t[i] for t in team_rates.values()))
        p.update(allowed=allowed, ranks=ranks, teams=len(team_rates), games=len(dates[opp]), league=league,
                 teamGames=sum(map(len, dates.values())))
        result.append(p)
    return result


def validate(days, games, logs):
    results = {}
    for day in days:
        # Determine eligibility before joining any outcome. Absent records remain unresolved.
        rows = slate(day, games, logs)
        if not rows:
            continue
        outcomes = {}
        for p in rows:
            for d, team, opp, _, stats in logs[p["id"]]:
                if (d,team,opp) == (day,p["team"],p["opp"]):
                    r = record(stats)
                    if r is not None:
                        outcomes[p["id"]] = int(bool(r[1]+r[3]))
        for k in (1, 3, 5, 10, "frequency"):
            ranked = (sorted(rows,key=lambda p:(-p["hits"]/p["n"],p["id"]))
                      if k=="frequency" else order(rows,k))
            picked = [outcomes.get(p["id"]) for p in ranked[:15]]
            counts = results.setdefault(k,[0,0,0])
            counts[0] += picked.count(1)
            counts[1] += len(picked)-picked.count(None)
            counts[2] += picked.count(None)
    return results


def build():
    year, all_logs = histories("nfl")
    index, roster, board = (read("nfl/"+k) for k in ("profiles/index","roster","board"))
    stamp = index["retrieved_at"]
    if roster["retrieved_at"] != stamp or read("nfl/context")["retrieved_at"] != stamp:
        raise ValueError("Mixed NFL snapshots")
    today = datetime.fromisoformat(stamp).astimezone(ET).date().isoformat()
    logs = {pid:[g for g in rows if g[0] >= f"{year}-09-01"] for pid,rows in all_logs.items()}
    active = {p["id"]:p for p in roster["players"] if p.get("confirmed") and
              p["week"]==roster["week"] and p["status"]=="ACT"}
    # Fixed after the Oct 20-Nov 19 2026 validation window. Never retune on later results.
    prior = 5
    if "--audit" in sys.argv:
        complete = sorted({d for d,_,_,a,h,_ in board if d<today and a is not None and h is not None})
        tune = validate([d for d in complete if f"{year}-10-20" <= d < f"{year}-11-20"],board,logs)
        held = validate([d for d in complete if d>=f"{year}-11-20"],board,logs)
        print("TD validation [hits, graded, unresolved]", tune, "prior",prior,"later dates",held)
    slates = {}
    for offset in (0, 1):
        day = (datetime.fromisoformat(today)+timedelta(days=offset)).date().isoformat()
        rows = order(slate(day,board,logs,active),prior)
        for p in rows:
            p.update(name=active[p["id"]]["name"], position=active[p["id"]]["position"])
            del p["league"],p["teamGames"]
        slates[day] = rows
    return dict(at=stamp, slates=slates, prior=prior)


if __name__ == "__main__":
    snapshot = build()
    (DATA/"nfl/touchdowns.json").write_text(json.dumps(snapshot,separators=(",",":"),allow_nan=False))
    print({day:len(rows) for day,rows in snapshot["slates"].items()})
