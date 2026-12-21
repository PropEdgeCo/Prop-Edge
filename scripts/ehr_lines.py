"""Forward evaluation using only already-committed public comparison cards.
Store revision pointers and aggregated grades, never another copy of the feed.
"""

from datetime import datetime, timedelta
from html.parser import HTMLParser
from math import isfinite
import json, subprocess
from ehr_publish import ROOT, VERSION, identity


class Lines(HTMLParser):
    def __init__(self, league, now, rows):
        super().__init__()
        self.now, self.league = now, league
        self.active = None
        self.by_key = {
            identity(r): r
            for r in rows
            if r.get("version") == VERSION
            and r["league"] == league
            and datetime.fromisoformat(r["issued"])
            <= now
            < datetime.fromisoformat(r["start"])
            and "actual" not in r
        }
        self.records = {}

    def handle_endtag(self, tag):
        if tag == "section":
            self.active = None

    def handle_starttag(self, tag, attrs):
        d = {k[5:]: v for k, v in attrs if k.startswith("data-")}
        try:
            if tag == "section":
                self.active = None
                if d["league"] == self.league.upper() and d["id"]:
                    self.active = (
                        d["date"],
                        d["away"],
                        d["home"],
                        datetime.fromisoformat(d["start"]),
                        d["id"],
                    )
            if tag != "option" or not self.active:
                return
            day, a, h, start, event = self.active
            key = (VERSION, self.league, d["player"], d["market"], day, a, h)
            r = self.by_key.get(key)
            if (
                not r
                or r["team"] != d["team"]
                or r["name"] != d["name"]
                or datetime.fromisoformat(r["start"]) != start
            ):
                return
            updated, expiry = [
                datetime.fromisoformat(d[k]) for k in ("updated", "expires")
            ]
            if not updated <= self.now < expiry <= updated + timedelta(minutes=15):
                return
            cut = float(d["line"])
            if (
                not isfinite(cut)
                or d["side"] not in ("Over", "Under")
                or not d["provider"]
                or d.get("format")
                or abs(int(d["price"])) < 100
            ):
                return
            self.records[(key, event, d["provider"], cut, d["side"], d.get("alt"))] = r
        except (KeyError, ValueError, TypeError):
            return


def grade(records, results):
    summary = {}
    for (key, event, book, cut, side, alt), r in records.items():
        stats = summary.setdefault(
            key[3], dict(selections=0, graded=0, pushes=0, hits=0, brierSum=0)
        )
        stats["selections"] += 1
        if key not in results:
            continue
        y = results[key]
        if y == cut:
            stats["pushes"] += 1
            continue
        total = sum(n for x, n in r["bins"] if x != cut)
        if not total:
            continue
        p = (
            sum(n for x, n in r["bins"] if (x > cut if side == "Over" else x < cut))
            / total
        )
        hit = y > cut if side == "Over" else y < cut
        stats["graded"] += 1
        stats["hits"] += int(hit)
        stats["brierSum"] += (p - hit) ** 2
    return summary


def git(*args):
    return subprocess.check_output(["git", *args], text=True)


def run(league):
    path = f"data/{league}-lines.html"
    ledger = f"data/ehr-v2/{league}.json"
    newest = json.loads((ROOT / (league + ".json")).read_text())
    results = {identity(r): r["actual"] for r in newest["rows"] if "actual" in r}
    # Only use pregame forecasts that were already committed at observation time.
    # Include the initial model commit if its lines were still current.
    seen = set()
    records = {}
    for entry in git(
        "log",
        "--first-parent",
        "--reverse",
        "--format=%H %cI",
        "--since=72 hours ago",
        "--",
        path,
        ledger,
    ).splitlines():
        rev, stamp = entry.split()
        if len(git("ls-tree","--name-only",rev,"--",ledger,path).splitlines()) != 2:
            continue
        snapshot = json.loads(git("show", rev + ":" + ledger))
        if snapshot.get("lineProtocol") != 1:
            continue
        blob = git("rev-parse", rev + ":" + path).strip()
        if blob in seen:
            continue
        seen.add(blob)
        lines = Lines(league, datetime.fromisoformat(stamp), snapshot["rows"])
        lines.feed(git("show", rev + ":" + path))
        for key, r in lines.records.items():
            records.setdefault(key, r)
    return dict(snapshots=len(seen), markets=grade(records, results))


if __name__ == "__main__":
    report = {league: run(league) for league in ["nfl", "nba"]}
    (ROOT / "line-study.json").write_text(
        json.dumps(report, sort_keys=True, allow_nan=False) + "\n"
    )
