"""Offline contracts for public comparison cards, settled forecasts and calibration.

Run with --as-of ISO_TIMESTAMP to reproduce freshness counts at a given instant.
Malformed data fails. Expiration is a normal state between free-tier snapshots.
"""
import argparse
from datetime import datetime, timedelta, timezone
from html.parser import HTMLParser
import json
import math
from pathlib import Path
import re
from zoneinfo import ZoneInfo

ROOT = Path(__file__).resolve().parents[1] / "data"
ET = ZoneInfo("America/New_York")


def require(ok, reason):
    if not ok:
        raise ValueError(reason)


def timestamp(value):
    stamp = datetime.fromisoformat(value)
    require(stamp.tzinfo is not None, "missing timezone")
    return stamp


def read(name):
    return json.loads((ROOT / "ehr-v2" / (name + ".json")).read_text())


def quote_status(updated, expires, start, now):
    require(updated < expires <= updated + timedelta(minutes=15), "invalid quote TTL")
    require(updated < start, "post-start pregame quote")
    return updated <= now < min(expires, start)


class Cards(HTMLParser):
    def __init__(self, league, now):
        super().__init__()
        self.league, self.now = league, now
        self.total = self.current = 0
        self.start = None

    def handle_starttag(self, tag, attrs):
        d = {k[5:]: v for k, v in attrs if k.startswith("data-")}
        if tag == "section":
            require(not self.start and d["league"] == self.league.upper(), "invalid league")
            require(re.fullmatch("[a-f0-9]{32}", d["id"]), "invalid fixture ID")
            self.start = timestamp(d["start"])
            self.teams = {d["away"], d["home"]}
            require(len(self.teams) == 2 and all(self.teams), "invalid matchup")
            require(self.start.astimezone(ET).date().isoformat() == d["date"], "fixture day mismatch")
        elif tag == "option":
            require(self.start and d["team"] in self.teams, "quote team mismatch")
            require(all(d[k] for k in ("player", "name", "market", "provider", "book")), "missing identity")
            require(d["side"] in ("Over", "Under") and d["alt"] in ("0", "1"), "invalid side or alternate")
            require(math.isfinite(float(d["line"])) and abs(int(d["price"])) >= 100, "invalid price or line")
            self.current += quote_status(timestamp(d["updated"]), timestamp(d["expires"]), self.start, self.now)
            self.total += 1

    def handle_endtag(self, tag):
        if tag == "section":
            require(self.start is not None, "unexpected closing section")
            self.start = None


def calibration(report, n):
    bins = report["calibration"]
    require(n > 0 and report["n"] == sum(b[1] for b in bins) == n, "wrong calibration sample")
    require(len({b[0] for b in bins}) == len(bins), "duplicate calibration bucket")
    for i, count, prediction, observed in bins:
        require(0 <= i < 10 and count > 0 and 0 <= observed <= 1, "invalid calibration bucket")
        require(i / 10 - 1e-10 <= prediction <= (i+1) / 10 + 1e-10, "wrong forecast bucket")
    actual = sum(count * obs for _, count, _, obs in bins)
    mean = sum(count * p for _, count, p, _ in bins) / n
    ece = sum(count * abs(p-obs) for _, count, p, obs in bins) / n
    require(math.isclose(report["actual"], actual, abs_tol=1e-7), "inconsistent event count")
    # Training clips probabilities at 1e-8 for log loss, but records the raw mean.
    require(math.isclose(report["mean"], mean, abs_tol=1.01e-8), "inconsistent forecast mean")
    require(math.isclose(report["ece"], ece, abs_tol=1e-10), "inconsistent calibration error")
    require(0 <= report["brier"] <= 1 and 0 <= report["baselineBrier"] <= 1, "invalid Brier score")
    require(0 <= report["log_loss"] <= -math.log(1e-8) + 1e-7, "invalid log loss")


def thresholds(model):
    n = model["test"]["n"]
    previous = None
    for delta in ("-0.5", "0", "0.5"):
        outcomes = model["thresholdStudy"][delta]
        require(set(outcomes) == {"over", "under", "push"}, "incomplete outcomes")
        for result in outcomes.values():
            calibration(result, n)
        require(sum(x["actual"] for x in outcomes.values()) == n, "inconsistent decisions")
        require(math.isclose(sum(x["mean"] for x in outcomes.values()), 1), "missing probability mass")
        if delta != "0":
            require(outcomes["push"]["mean"] == outcomes["push"]["actual"] == 0, "half-line push")
        if previous:
            for metric in ("actual", "mean"):
                for side, sign in (("over", 1), ("under", -1)):
                    # Between adjacent integer and half-integer lines only ties change sides.
                    movement = sign * (previous[side][metric] - outcomes[side][metric])
                    ties = (outcomes if side == "over" else previous)["push"][metric]
                    require(math.isclose(movement, ties, abs_tol=1e-10), "alternate line grading mismatch")
        previous = outcomes


def ledger(league, now):
    data = read(league)
    require(data["league"] == league and isinstance(data["rows"], list), "invalid publication")
    current = settled = 0
    for row in data["rows"]:
        issued, start = timestamp(row["issued"]), timestamp(row["start"])
        require(timedelta(0) < start - issued <= timedelta(days=1), "outside forecast window")
        require(start.astimezone(ET).date().isoformat() == row["date"], "forecast day mismatch")
        require(row["team"] != row["opp"] and {row["team"],row["opp"]} == {row["home"],row["away"]}, "forecast team mismatch")
        if "actual" in row:
            require(math.isclose(abs(row["estimate"]-row["actual"]), row["error"], abs_tol=1e-10), "wrong settled error")
            settled += 1
        elif issued <= now < start:
            current += 1
    return current, settled


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--as-of", type=timestamp)
    now = parser.parse_args().as_of or datetime.now(timezone.utc)
    print("As of", now.isoformat())
    for league in ("nba", "nfl"):
        cards = Cards(league, now)
        raw = (ROOT / (league + "-lines.html")).read_text()
        cards.feed(raw)
        cards.close()
        require(not cards.start and (not raw.strip() or cards.total), "malformed comparison snapshot")
        current, settled = ledger(league, now)
        print(f"{league}: {cards.current}/{cards.total} current static offers, {current} in-window forecasts, {settled} checked grades")
        if not cards.current:
            print(f"Notice: {league} static lines expired or unavailable. Worker coverage is separate.")
    models = [m for name in ("baselines","season") for m in read(name).values()]
    for model in models:
        thresholds(model)
    # Prove corrupt inputs are rejected without touching published files.
    bad = dict(models[0]["thresholdStudy"]["0"]["over"], ece=2)
    for reject in (lambda: timestamp("2026-01-01"), lambda: calibration(bad, bad["n"]),
                   lambda: quote_status(now, now+timedelta(minutes=16), now+timedelta(days=1), now)):
        try:
            reject()
        except ValueError:
            continue
        raise AssertionError("bad fixture was accepted")
    print(f"Verified {len(models)} model studies across three thresholds and three negative controls")


if __name__ == "__main__":
    main()
