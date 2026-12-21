"""Forward evaluation using only already-committed public comparison cards.
Store revision pointers and aggregated grades, never another copy of the feed.
"""

from datetime import datetime, timedelta, timezone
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
    players = set()
    for (key, event, book, cut, side, alt), r in records.items():
        stats = summary.setdefault(
            key[3],
            dict(
                selections=0,
                graded=0,
                pushes=0,
                hits=0,
                brierSum=0,
                playerGames=0,
                gradedPlayerGames=0,
                altSelections=0,
            ),
        )
        stats["selections"] += 1
        stats["altSelections"] += int(alt == "1")
        if key not in players:
            stats["playerGames"] += 1
            players.add(key)
            stats["gradedPlayerGames"] += int(key in results)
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


def totals(days):
    summary = {}
    for day in days.values():
        for market, values in day["markets"].items():
            dest = summary.setdefault(market, {})
            for key, value in values.items():
                dest[key] = dest.get(key, 0) + value
    return summary


def run(league):
    path = f"data/{league}-lines.html"
    ledger = f"data/ehr-v2/{league}.json"
    newest = json.loads((ROOT / (league + ".json")).read_text())
    results = {identity(r): r["actual"] for r in newest["rows"] if "actual" in r}
    archive = ROOT / ("study-days-" + league + ".json")
    days = json.loads(archive.read_text()) if archive.exists() else {}
    for date, d in days.items():
        file = ROOT / "archive" / ("nba-" + date + ".json")
        if league == "nba" and not d["closed"] and file.exists():
            results.update(
                {
                    identity(r): r["actual"]
                    for r in json.loads(file.read_text())
                    if "actual" in r
                }
            )
    # Revision pointers preserve the original frozen forecast and first price.
    # A shallow CI checkout can revisit delayed grades without downloading feeds.
    pending = {rev for d in days.values() if not d["closed"] for rev in d["refs"]}
    recent = git(
        "log",
        "--first-parent",
        "--format=%H",
        "--since=72 hours ago",
        "--",
        path,
        ledger,
    ).splitlines()
    import re

    if not all(re.fullmatch("[a-f0-9]{40}", rev) for rev in pending):
        raise ValueError("Invalid observation pointer")
    missing = [
        rev
        for rev in sorted(pending)
        if subprocess.run(
            ["git", "cat-file", "-e", rev + "^{commit}"], stderr=subprocess.DEVNULL
        ).returncode
    ]
    if missing:
        git("fetch", "--no-tags", "--depth=1", "origin", *missing)
    ordered = sorted(
        (git("show", "-s", "--format=%ct", rev).strip(), rev)
        for rev in set(recent) | pending
    )
    observations = {}
    refs = {}
    for stamp, rev in ordered:
        if (
            len(git("ls-tree", "--name-only", rev, "--", ledger, path).splitlines())
            != 2
        ):
            continue
        snapshot = json.loads(git("show", rev + ":" + ledger))
        if snapshot.get("lineProtocol") != 1:
            continue
        lines = Lines(
            league, datetime.fromtimestamp(int(stamp), timezone.utc), snapshot["rows"]
        )
        if not lines.by_key:
            continue
        lines.feed(git("show", rev + ":" + path))
        for key, r in lines.records.items():
            day = r["date"]
            if days.get(day, {}).get("closed"):
                continue
            group = observations.setdefault(day, {})
            if key not in group:
                group[key] = r
                refs.setdefault(day, set()).add(rev)
    now = datetime.now(timezone.utc)
    for day, group in observations.items():
        markets = grade(group, results)
        age = (now.date() - datetime.fromisoformat(day).date()).days
        complete = all(k[0] in results for k in group)
        days[day] = dict(
            markets=markets,
            refs=sorted(refs[day]),
            closed=age > 14 or (age >= 2 and complete),
        )
    archive.write_text(json.dumps(days, sort_keys=True, allow_nan=False) + "\n")
    return dict(
        snapshots=len({rev for d in days.values() for rev in d["refs"]}),
        markets=totals(days),
        days=len(days),
    )


if __name__ == "__main__":
    report = {league: run(league) for league in ["nfl", "nba"]}
    (ROOT / "line-study.json").write_text(
        json.dumps(report, sort_keys=True, allow_nan=False) + "\n"
    )
