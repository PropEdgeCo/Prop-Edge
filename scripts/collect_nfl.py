import csv, io, json, math, datetime, urllib.request, pathlib, re
BASE="https://github.com/nflverse/nflverse-data/releases/download/stats_player/"
METRICS="attempts completions passing_yards passing_tds passing_interceptions passing_epa passing_cpoe passing_air_yards carries rushing_yards rushing_tds rushing_epa targets receptions receiving_yards receiving_tds receiving_epa receiving_air_yards receiving_yards_after_catch target_share air_yards_share wopr racr pacr sacks_suffered sack_yards_lost passing_first_downs passing_yards_after_catch passing_10 passing_16 passing_20 passing_40 rushing_first_downs rushing_10 rushing_12 rushing_20 rushing_40 receiving_first_downs receiving_10 receiving_16 receiving_20 receiving_40 rushing_fumbles rushing_fumbles_lost receiving_fumbles receiving_fumbles_lost def_tackles_solo def_tackle_assists def_tackles_for_loss def_sacks def_qb_hits def_interceptions def_pass_defended def_fumbles_forced".split()
SCHEDULE="https://raw.githubusercontent.com/nflverse/nfldata/master/data/games.csv"
def schedule(year):
    with urllib.request.urlopen(SCHEDULE,timeout=90) as response:
        raw=response.read(20_000_001)
    if len(raw)>20_000_000: raise ValueError("Schedule too large")
    games={}
    today=datetime.datetime.now(datetime.timezone.utc).date()
    for g in csv.DictReader(io.StringIO(raw.decode("utf-8-sig"))):
        if int(g["season"])!=year: continue
        date=datetime.date.fromisoformat(g["gameday"])
        if date>today or any(not re.fullmatch(r"[0-9]+",g[k] or "") for k in ("home_score","away_score")): continue
        if g["game_type"] not in ("REG","WC","DIV","CON","SB"): continue
        stage="REG" if g["game_type"]=="REG" else "POST"
        for side,other in (("home","away"),("away","home")):
            key=(int(g["week"]),stage,g[side+"_team"],g[other+"_team"])
            if key in games: raise ValueError("Ambiguous schedule match")
            games[key]={"game_id":g["game_id"],"date":date.isoformat(),"venue_side":"neutral" if g["location"]=="Neutral" else side}
    if not games: raise ValueError("No completed schedule records")
    return games
COUNT_METRICS="attempts completions passing_tds passing_interceptions carries rushing_tds targets receptions receiving_tds".split()
def validate_stats(stats):
    for k in COUNT_METRICS:
        if k in stats and (stats[k]<0 or not stats[k].is_integer()):
            raise ValueError("Invalid count: "+k)
    for a,b in (("completions","attempts"),("passing_interceptions","attempts"),("passing_tds","completions"),("receptions","targets")):
        if a in stats and b in stats and stats[a]>stats[b]:
            raise ValueError("Inconsistent counts: "+a+"/"+b)
SNAP_BASE="https://github.com/nflverse/nflverse-data/releases/download/snap_counts/"
PLAYER_URL="https://github.com/nflverse/nflverse-data/releases/download/players/players.csv"
def csv_source(url):
    with urllib.request.urlopen(url,timeout=90) as response:
        raw=response.read(40_000_001)
    if len(raw)>40_000_000: raise ValueError("Source too large")
    return list(csv.DictReader(io.StringIO(raw.decode("utf-8-sig"))))
def attach_snaps(players,year):
    ids={}
    for row in csv_source(PLAYER_URL):
        pfr=row.get("pfr_id"); gsis=row.get("gsis_id")
        if pfr and gsis and re.fullmatch(r"[0-9]{2}-[0-9]+",gsis):
            ids.setdefault(pfr,set()).add(gsis)
    url=SNAP_BASE+f"snap_counts_{year}.csv"
    rows=csv_source(url)
    fields=("offense_snaps","offense_pct","defense_snaps","defense_pct","st_snaps","st_pct")
    if not rows or not {"pfr_player_id","game_id","team",*fields}.issubset(rows[0]):
        raise ValueError("Unexpected snap schema")
    lookup={}
    for row in rows:
        candidates=ids.get(row["pfr_player_id"],set())
        if len(candidates)!=1: continue
        key=(next(iter(candidates)),row["game_id"],row["team"])
        if key in lookup: raise ValueError("Duplicate snap record")
        stats={}
        for field in fields:
            raw=row[field]
            if raw in ("","NA","NaN",None): continue
            v=float(raw)
            if not math.isfinite(v) or v<0 or (field.endswith("_pct") and v>1) or (field.endswith("_snaps") and not v.is_integer()):
                raise ValueError("Invalid snap metric "+field)
            stats[field]=v
        lookup[key]=stats
    matched=0
    for pid,p in players.items():
        for g in p["games"]:
            snap=lookup.get((pid,g["game_id"],g["team"]))
            if not snap: continue
            g["stats"].update(snap)
            matched+=1
    if not matched: raise ValueError("No snap records matched")
    print("Matched snap records:",matched)
    return url
def parse_player_rows(raw, games, year, metrics=METRICS, regular_only=False):
    reader=csv.DictReader(io.StringIO(raw.decode("utf-8-sig")))
    required={"player_id","player_display_name","season","week","season_type","passing_yards","rushing_yards","receiving_yards"}
    if not required.issubset(reader.fieldnames or []): raise ValueError("Unexpected schema")
    seen=set(); players={}; rejected=0
    for row in reader:
        if regular_only and row["season_type"] != "REG": continue
        pid=row["player_id"]
        if not re.fullmatch(r"[0-9]{2}-[0-9]+",pid or ""):
            rejected+=1
            continue
        week=int(row["week"])
        if int(row["season"])!=year or not 1<=week<=23 or row["season_type"] not in ("REG","POST"): raise ValueError("Invalid season/week")
        key=(pid,week,row["season_type"])
        if key in seen: raise ValueError("Duplicate player week")
        seen.add(key)
        stats={}
        for k in metrics:
            value=row.get(k)
            if value in (None,"","NA","NaN"): continue
            n=float(value)
            if not math.isfinite(n): raise ValueError("Nonfinite statistic")
            stats[k]=n
        validate_stats(stats)
        # NFL Guide for Statisticians: lateral recipients can score without a reception/carry.
        # Preserve the source values and flag these records for independent review.
        for td,attempt in (("receiving_tds","receptions"),("rushing_tds","carries")):
            if td in stats and attempt in stats and stats[td]>stats[attempt]:
                print(f"Lateral-compatible exception for review: {pid} week {week} {td}={stats[td]} {attempt}={stats[attempt]}")
        name=row["player_display_name"]
        if not name: raise ValueError("Missing name")
        p=players.setdefault(pid,{"id":pid,"name":name,"games":[]})
        team=row.get("team") or row.get("recent_team")
        opponent=row.get("opponent_team")
        match=games.get((week,row["season_type"],team,opponent))
        if not match or (row.get("game_id") and row["game_id"] != match["game_id"]):
            raise ValueError(f"Unmatched completed game: {week} {team} {opponent}")
        p["games"].append({"week":week,"season_type":row["season_type"],"team":team,"opponent":opponent,"stats":stats,**match})
    print("Excluded rows with invalid player IDs:",rejected)
    if rejected>max(10,len(seen)*0.01): raise ValueError("Excessive invalid player IDs")
    if len(players)<100: raise ValueError("Unexpectedly small dataset")
    return players,rejected

def collect(year):
    games=schedule(year)
    url=BASE+f"stats_player_week_{year}.csv"
    with urllib.request.urlopen(url,timeout=90) as response:
        raw=response.read(40_000_001)
    if len(raw)>40_000_000: raise ValueError("Dataset too large")
    players,rejected=parse_player_rows(raw,games,year)
    snap_source=attach_snaps(players,year)
    return {"source":url,"snap_source":snap_source,"player_mapping_source":PLAYER_URL,"schedule_source":SCHEDULE,"attribution":"nflverse contributors / nflfastR player summary statistics","license":"https://creativecommons.org/licenses/by/4.0/","retrieved_at":datetime.datetime.now(datetime.timezone.utc).isoformat(),"season":year,"excluded_invalid_id_rows":rejected,"players":list(players.values())}
if __name__=="__main__":
    now=datetime.datetime.now(datetime.timezone.utc)
    year=now.year-(now.month<8)
    data=collect(year)
    path=pathlib.Path("data/nfl/weekly.json")
    path.parent.mkdir(parents=True,exist_ok=True)
    path.write_text(json.dumps(data,allow_nan=False,separators=(",",":")))
    print("Validated",len(data["players"]),"players")
