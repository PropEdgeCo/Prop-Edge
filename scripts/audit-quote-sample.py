"""Read one displayed matchup per sport. Print coverage only, never offer IDs or payloads."""
from collections import Counter
from datetime import datetime, timedelta, timezone
from html.parser import HTMLParser
import json
from subprocess import check_output

PAGES = "https://propedgeco.github.io/Prop-Edge/"
WORKER = "https://propedge-api-sky-f722.db59th5d46.workers.dev"


def read(url):
    return check_output(["curl", "-fsS", "--max-time", "10", "-H",
                         "Origin: https://propedgeco.github.io", url], text=True)


class Cards(HTMLParser):
    def __init__(self, league, now):
        super().__init__()
        self.league, self.now, self.fixture = league, now, None
        self.rows = []

    def handle_endtag(self, tag):
        if tag == "section":
            self.fixture = None

    def handle_starttag(self, tag, attrs):
        d = {k[5:]: v for k, v in attrs if k.startswith("data-")}
        try:
            if tag == "section":
                self.fixture = None
                if d["league"] == self.league and datetime.fromisoformat(d["start"]) > self.now:
                    self.fixture = tuple(d[k] for k in ("date", "away", "home"))
            if tag == "option" and self.fixture:
                updated, expires = [datetime.fromisoformat(d[k]) for k in ("updated","expires")]
                if updated <= self.now < expires <= updated + timedelta(minutes=15):
                    self.rows.append((self.fixture, d["player"], d["provider"], d["market"],
                                      d.get("alt") == "1", updated))
        except (ValueError, KeyError, TypeError):
            return


def report(rows, now):
    ages = [int((now - r[5]).total_seconds()) for r in rows]
    return {
        "offers": len(rows),
        "players": len({r[1] for r in rows}),
        "books": dict(sorted(Counter(r[2] for r in rows).items())),
        "markets": len({r[3] for r in rows}),
        "alternates": sum(r[4] for r in rows),
        "ageSeconds": [min(ages), max(ages)] if ages else [],
    }


def sample(league, now):
    cards = Cards(league, now)
    cards.feed(read(PAGES + "data/" + league.lower() + "-lines.html"))
    cards.close()
    catalog = json.loads(read(WORKER + "/v1/" + league))
    games = [g for g in catalog["games"] if g["ids"] and
             datetime.fromisoformat(g["startsAt"]) > now]
    exact = {(r[0]) for r in cards.rows}
    if not games:
        return {"league":league,"workerStatus":catalog["status"],"pricedFixture":None}
    def fixture(g):
        return g["date"], g["away"], g["home"]
    game = min(games, key=lambda g: (fixture(g) not in exact, g["startsAt"]))
    # Prefer shared players within this game. At most four displayed player reads.
    common = {r[1] for r in cards.rows if r[0] == fixture(game)}
    players = sorted(game["ids"], key=lambda pid: (pid not in common, pid))[:4]
    quotes = []
    mismatches = 0
    for pid in players:
        result = json.loads(read(f"{WORKER}/v1/{league}/{pid}"))
        if result.get("at") != catalog.get("at"):
            mismatches += 1
            continue
        for record in result["games"]:
            if record["player"] != pid or fixture(record) != fixture(game):
                continue
            for q in record["offers"]:
                ts = datetime.fromisoformat(q["updatedAt"])
                if now - timedelta(minutes=10) < ts <= now:
                    quotes.append((fixture(record), pid, q["bookId"], q["market"],
                                   q["alternate"], ts))
    static = [r for r in cards.rows if r[0] == fixture(game) and r[1] in players]
    return {"league":league,"asOf":now.isoformat(),"fixture":fixture(game),
            "sampledPlayers":len(players),"catalogPricedFixtures":len(games),
            "snapshotRolloverReads":mismatches,"status":catalog["status"],
            "propLine":report(quotes,now),"oddsApi":report(static,now)}


if __name__ == "__main__":
    for league in ("NFL","NBA"):
        print(json.dumps(sample(league, datetime.now(timezone.utc))))
