"""Validated regular-season NBA box scores. Only publish after both teams reconcile."""
import csv, json, pathlib, urllib.request, datetime, os
from collections import defaultdict
from hashlib import sha256
from start_times import nba_time

base="https://www.kaggle.com/api/v1/datasets/"
slug="eoinamoore/historical-nba-data-and-player-box-scores"
year=int(os.environ.get("NBA_YEAR","2026"))
dest=pathlib.Path("data/nba")
inputs = {}

def rows(name):
    url = base + "download/" + slug + "/" + name + ".csv"
    digest = sha256()
    with urllib.request.urlopen(url, timeout=150) as response:
        def lines():
            for i, raw in enumerate(response):
                digest.update(raw)
                yield raw.decode("utf-8-sig" if i == 0 else "utf-8")
        yield from csv.DictReader(lines())
    inputs[name] = {"url": url, "sha256": digest.hexdigest()}

def source_version():
    with urllib.request.urlopen(base+"view/"+slug,timeout=60) as response:
        meta = json.load(response)
    version = meta.get("currentVersionNumber")
    if meta.get("licenseName") != "CC0: Public Domain" or type(version) is not int or version < 1:
        raise ValueError("Unverified NBA source license or version")
    return version

version = source_version()

prefix=f"2{year%100:02}"
games={}
defense=defaultdict(list)
for g in rows("Games"):
    gid=g["gameId"]
    if g["gameType"]!="Regular Season" or gid[:3] not in (prefix,str(int(prefix)-1)):continue
    assert gid not in games and g["homeScore"].isdigit() and g["awayScore"].isdigit()
    games[gid]=g
    if gid.startswith(prefix):
        for side,other in (("home","away"),("away","home")):
            defense[g[side+"teamName"]].append([int(g[other+"Score"])])
fixtures={}
times={}
for r in rows(f"LeagueSchedule{year%100}_{(year+1)%100}"):
    gid=r["gameId"]
    if not gid.startswith(prefix):continue
    assert gid not in fixtures
    times[gid]=nba_time(r)
    fixtures[gid]=[r["gameDateTimeEst"][:10],r["awayTeamName"],r["homeTeamName"]]
assert len(fixtures)==1230 and len(defense)==30
bios={r["personId"]:r for r in rows("Players")}
keys="points reboundsTotal assists threePointersMade steals blocks turnovers reboundsOffensive reboundsDefensive fieldGoalsMade fieldGoalsAttempted threePointersAttempted freeThrowsMade freeThrowsAttempted foulsPersonal plusMinusPoints".split()
labels="points rebounds assists threes steals blocks turnovers offensive_rebounds defensive_rebounds field_goals field_goal_attempts three_attempts free_throws free_throw_attempts fouls plus_minus".split()
players={}
starts={}
scores=defaultdict(int)
seen=set()
for r in rows("PlayerStatistics"):
    gid=r["gameId"]
    if gid not in games:continue
    g=games[gid]
    pid=r["personId"]
    side,other=("home","away") if r["home"]=="1" else ("away","home")
    date=g["gameDateTimeEst"][:10]
    if not r["gameType"] and date!=r["gameDateTimeEst"][:10] and not any(float(r[k] or 0) for k in keys+["numMinutes"]):continue
    assert date==r["gameDateTimeEst"][:10] and r["playerteamName"]==g[side+"teamName"] and r["opponentteamName"]==g[other+"teamName"], (gid,pid,r["playerteamName"],r["opponentteamName"],date,r["gameDateTimeEst"])
    assert r["playerteamId"] in ("",g[side+"teamId"]) and r["opponentteamId"] in ("",g[other+"teamId"])
    assert pid.isdigit() and (gid,pid) not in seen
    seen.add((gid,pid))
    team=g[side+"teamName"]
    if gid.startswith(prefix) and r.get("startingPosition"):
        starts[team,date,pid]=r["startingPosition"]
    bio=bios.get(pid,{})
    roles=[k for k in ("guard","forward","center") if bio.get(k)=="1"]
    p=players.setdefault(pid,dict(id=pid,name=(r["firstName"]+" "+r["lastName"]).strip(),position=" / ".join(roles),bio=[bio.get(k,"") for k in ("heightInches","bodyWeightLbs","school","jersey","draftYear","draftNumber","country")],last_date="",games=[]))
    if date>p["last_date"]: p.update(last_date=date,last_recorded_team=team)
    vals=[int(r[k]) if r[k] else None for k in keys]
    if not any(vals) and float(r["numMinutes"] or 0)<=0:continue
    pts,reb,ast,three,stl,blk,tov,orb,drb,fg,fga,tpa,ft,fta,pf,pm=vals
    assert all(v is not None and v>=0 for v in vals[:-1]) and reb==orb+drb and pts==2*fg+three+ft
    assert three<=fg<=fga and three<=tpa<=fga and ft<=fta
    scores[gid,side]+=pts
    p["games"].append([date,team,g[other+"teamName"],side,*vals])
for gid,g in games.items():
    for side in ("home","away"):
        assert scores[gid,side]==int(g[side+"Score"]), (gid,side,scores[gid,side],g[side+"Score"])
if source_version() != version:
    raise ValueError("NBA dataset changed during import. Replay a stable source revision.")
dest.mkdir(parents=True,exist_ok=True)
index=[]
for p in players.values():
    logs=sorted(p.pop("games"),reverse=True)
    played = bool(logs and logs[0][:2] == [p["last_date"], p["last_recorded_team"]])
    index.append({**p,"records":len(logs),"playedLastListing":played,"lastPlayedDate":logs[0][0] if logs else None})
    (dest/(p["id"]+".json")).write_text(json.dumps(logs,separators=(",",":")))
data=dict(season=year,asof=max(p["last_date"] for p in index),keys=labels,players=sorted(index,key=lambda p:p["name"]),fixtures=sorted(fixtures.values()),defense=defense)
data["provenance"] = {"dataset": slug, "version": version, "license": "CC0-1.0", "inputs": inputs}
from lineups import nba_starts
nba_starts(data,starts)
(dest/"index.json").write_text(json.dumps(data,separators=(",",":")))
print(len(players),len(games),sum(p["records"] for p in index),data["asof"])
board=[]
for gid,fixture in fixtures.items():
    if gid in games:
        g=games[gid]
        fixture=[g["gameDateTimeEst"][:10],g["awayteamName"],g["hometeamName"]]
        scores=[int(g["awayScore"]),int(g["homeScore"])]
    else:
        scores=[None,None]
    board.append(fixture+scores+[times[gid] if fixture==fixtures[gid] else None])
(dest/"board.json").write_text(json.dumps(sorted(board),separators=(",",":")))
