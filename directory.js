const teamNames = {
  NE: "Patriots",
  SF: "49ers",
  ARI: "Cardinals",
  ATL: "Falcons",
  BAL: "Ravens",
  BUF: "Bills",
  CHI: "Bears",
  CLE: "Browns",
  DAL: "Cowboys",
  GB: "Packers",
  MIA: "Dolphins",
  NO: "Saints",
  NYJ: "Jets",
  TB: "Buccaneers",
  WAS: "Commanders",
  DEN: "Broncos",
  DET: "Lions",
  CAR: "Panthers",
  CIN: "Bengals",
  IND: "Colts",
  JAX: "Jaguars",
  LV: "Raiders",
  MIN: "Vikings",
  PHI: "Eagles",
  PIT: "Steelers",
  SEA: "Seahawks",
  NYG: "Giants",
  HOU: "Texans",
  KC: "Chiefs",
  LA: "Rams",
  LAC: "Chargers",
  TEN: "Titans",
};

let browseAll = false;
let directory,
  request = 0,
  limit = 60;
const results = $("nflResults"),
  teamFilter = $("historyTeam");
const normalize = (s) =>
  s.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "");
// Identity and city aliases are search terms, never a source of lineup status.
const footballCities = {
  NE: "New England",
  SF: "San Francisco",
  ARI: "Arizona",
  ATL: "Atlanta",
  BAL: "Baltimore",
  BUF: "Buffalo",
  CHI: "Chicago",
  CLE: "Cleveland",
  DAL: "Dallas",
  GB: "Green Bay",
  MIA: "Miami",
  NO: "New Orleans",
  NYJ: "New York",
  TB: "Tampa Bay",
  WAS: "Washington",
  DEN: "Denver",
  DET: "Detroit",
  CAR: "Carolina",
  CIN: "Cincinnati",
  IND: "Indianapolis",
  JAX: "Jacksonville",
  LV: "Las Vegas",
  MIN: "Minnesota",
  PHI: "Philadelphia",
  PIT: "Pittsburgh",
  SEA: "Seattle",
  NYG: "New York",
  HOU: "Houston",
  KC: "Kansas City",
  LA: "Los Angeles",
  LAC: "Los Angeles",
  TEN: "Tennessee",
};
const basketballTeams = {
  Raptors: "TOR Toronto",
  Wizards: "WAS Washington",
  Bucks: "MIL Milwaukee",
  Pelicans: "NOP New Orleans",
  Lakers: "LAL Los Angeles",
  Nuggets: "DEN Denver",
  Rockets: "HOU Houston",
  Pacers: "IND Indiana",
  Hawks: "ATL Atlanta",
  Jazz: "UTA Utah",
  Grizzlies: "MEM Memphis",
  Thunder: "OKC Oklahoma City",
  "76ers": "PHI Philadelphia",
  Warriors: "GSW Golden State",
  Kings: "SAC Sacramento",
  Magic: "ORL Orlando",
  Celtics: "BOS Boston",
  Suns: "PHX Phoenix",
  Knicks: "NYK New York",
  Heat: "MIA Miami",
  Timberwolves: "MIN Minnesota",
  Hornets: "CHA Charlotte",
  Pistons: "DET Detroit",
  Clippers: "LAC Los Angeles",
  Nets: "BKN Brooklyn",
  Spurs: "SAS San Antonio",
  "Trail Blazers": "POR Portland",
  Bulls: "CHI Chicago",
  Mavericks: "DAL Dallas",
  Cavaliers: "CLE Cleveland",
};
function teamInfo(t) {
  const [code, ...city] = (basketballTeams[t] || "").split(" ");
  return {
    code: code || t,
    city: footballCities[t] || city.join(" "),
    name: teamNames[t] || t,
  };
}
function compactTerm(s) {
  return normalize(s).replace(/[^a-z0-9]/g, "");
}
function teamTerms(t) {
  const { name, code, city } = teamInfo(t);
  return [
    name,
    code,
    city,
    city + name,
    code + name,
    t === "LA" ? "LAR" : "",
    t === "76ers" ? "Sixers" : "",
  ].map(compactTerm);
}
function teamHits(players, q) {
  const text = compactTerm(q);
  if (text.length < 2) return [];
  return [...new Set(players.map((p) => p.last_recorded_team))].filter((t) =>
    teamTerms(t).some(
      (s) => s === text || (text.length >= 3 && s.startsWith(text)),
    ),
  );
}
const positionNames = {
  qb: "quarterback",
  rb: "runningback",
  wr: "widereceiver",
  te: "tightend",
  ol: "offensiveline",
  db: "defensiveback",
  dl: "defensiveline",
  lb: "linebacker",
  k: "kicker",
  p: "punter",
};
// Player objects are immutable for a directory load. Avoid re-indexing every keystroke.
const playerTerms = new WeakMap();
function searchTerms(p) {
  if (!playerTerms.has(p)) {
    const pos = [
      ...(p.position || "").split(" / "),
      p.started,
      ...roles(p).map((r) => r[1]),
    ]
      .filter(Boolean)
      .map(compactTerm);
    if (positionNames[pos[0]]) pos.push(positionNames[pos[0]]);
    playerTerms.set(p, {
      name: compactTerm(p.name),
      words: p.name.split(" ").map(compactTerm),
      pos,
      status: compactTerm(p.status || ""),
    });
  }
  return playerTerms.get(p);
}
function playerFinder(query) {
  const terms = normalize(query)
    .replace(
      /\b(running back|wide receiver|tight end|defensive back|defensive line|offensive line)\b/g,
      (s) => s.replace(" ", ""),
    )
    .split(/[\s,]+/)
    .map(compactTerm)
    .filter(Boolean);
  const text = terms.join("");
  const teams = new Map();
  return (p) => {
    if (!text) return query.trim() ? 0 : 1;
    const { name, words, pos, status } = searchTerms(p);
    if (name === text) return p.confirmed ? 101 : 100;
    const t = p.last_recorded_team;
    if (!teams.has(t)) teams.set(t, teamTerms(t));
    const aliases = teams.get(t);
    const fit = terms.every(
      (w) =>
        name.includes(w) ||
        aliases.some((s) => s === w || (w.length >= 3 && s.includes(w))) ||
        pos.includes(w) ||
        pos.includes(text) ||
        status === w,
    );
    if (!fit && !name.includes(text) && !aliases.includes(text)) return 0;
    const rank = words.includes(text)
      ? 60
      : name.startsWith(text)
        ? 45
        : name.includes(text)
          ? 32
          : 10;
    return rank + (firstTeam(p) ? 5 : p.confirmed ? 2 : 0);
  };
}
function lineupIndex(players) {
  const dates = new Map();
  for (const p of players)
    if ((dates.get(p.last_recorded_team) || "") < p.last_date)
      dates.set(p.last_recorded_team, p.last_date);
  const starters = new Map();
  for (const p of players) {
    p.confirmed =
      !!p.last_date && p.last_date === dates.get(p.last_recorded_team);
    if (p.confirmed && p.started)
      starters.set(
        p.last_recorded_team,
        (starters.get(p.last_recorded_team) || 0) + 1,
      );
  }
  for (const p of players)
    p.bench =
      p.confirmed &&
      p.playedLastListing === true &&
      !p.started &&
      starters.get(p.last_recorded_team) === 5;
}
function lineupLabel(p, league) {
  const nba = league === "NBA";
  if (firstTeam(p)) return nba ? "Starter" : "First team";
  if (reserveRole(p)) return nba ? "Bench" : "Backup";
  return "";
}
function reserveRole(p, scope = "All") {
  if (p.bench) return true;
  const depth = roles(p).filter((r) => scope === "All" || r[0] === scope);
  return depth.some((r) => r[2] > 1) && !depth.some((r) => r[2] === 1);
}

function nbaGameLogs(index,logs) {
  return logs.map(
    ([date, team, opponent, venue_side, ...values]) => {
      const stats = Object.fromEntries(
        index.keys.map((k, i) => [k, values[i]]),
      );
      const {
        points,
        rebounds,
        assists,
        field_goal_attempts: fga,
        free_throw_attempts: fta,
      } = stats;
      const sum = (...parts) =>
        parts.every(Number.isFinite)
          ? parts.reduce((a, b) => a + b, 0)
          : null;
      stats.points_rebounds_assists = sum(points, rebounds, assists);
      stats.points_assists = sum(points, assists);
      stats.points_rebounds = sum(points, rebounds);
      stats.rebounds_assists = sum(rebounds, assists);
      if([stats.field_goals,stats.threes].every(Number.isFinite) && stats.field_goals>=stats.threes)
        stats.twos_made=stats.field_goals-stats.threes;
      if([fga,stats.three_attempts].every(Number.isFinite) && fga>=stats.three_attempts)
        stats.twos_attempted=fga-stats.three_attempts;
      const categories=[points,rebounds,assists,stats.steals,stats.blocks];
      if(categories.every(Number.isFinite)){
        const doubles=categories.filter(x=>x>=10).length;
        stats.double_double=Number(doubles>=2);
        stats.triple_double=Number(doubles>=3);
      }
      stats.steals_blocks = sum(stats.steals, stats.blocks);
      if (
        fga > 0 &&
        [fga, stats.field_goals, stats.threes].every(Number.isFinite)
      )
        stats.effective_fg_pct =
          (100 * (stats.field_goals + 0.5 * stats.threes)) / fga;
      if ((fga || fta) && [points, fga, fta].every(Number.isFinite))
        stats.true_shooting_pct =
          (100 * points) / (2 * (fga + 0.44 * fta));
      return {
        date,
        team,
        opponent,
        venue_side,
        season_type: "REG",
        stats,
      };
    },
  );
}
// Share public indexes briefly in memory. Never cache player logs or odds here.
const historyTTL = 15 * 60 * 1000;
const historyChecked = new Map();
const indexReads = new Map(), historyDates = new Map();
const recentIndexes = new Map();
async function localJSON(path, fresh=false) {
  if (!globalThis.structuredClone || !/^(?:nba|nfl)\//.test(path))
    return fetchLocal(path);
  const profile = /^(?:nba\/\d+|nfl\/profiles\/\d{2}-\d+)$/.test(path);
  const reusable = profile ||
    ["nba/index","nfl/roster","nfl/context","nfl/profiles/index"].includes(path);
  if (fresh) recentIndexes.delete(path);
  const saved = recentIndexes.get(path);
  const now = Date.now();
  if (saved && saved.at <= now && now-saved.at < 30000) return structuredClone(saved.data);
  if (!indexReads.has(path)) {
    const read = fetchLocal(path).then(data=>{
      const rows = profile ? (Array.isArray(data) ? data : data.games) :
        path === "nfl/context" ? data.fixtures : data.players;
      if (reusable && Array.isArray(rows)) {
        if (recentIndexes.size >= 16 && !recentIndexes.has(path))
          recentIndexes.delete(recentIndexes.keys().next().value);
        recentIndexes.set(path, {at:now,data});
      }
      return data;
    }).finally(()=>indexReads.delete(path));
    indexReads.set(path,read);
  }
  return structuredClone(await indexReads.get(path));
}
async function fetchLocal(path) {
  const r = await fetch("./data/" + path + ".json", {
    cache: "no-cache",
    signal: AbortSignal.timeout(15000),
  });
  if (!r.ok) throw Error();
  const data=await r.json();
  if(path==="nba/index" || path==="nfl/profiles/index"){
    const stamp=path==="nba/index"?data.asof:data.retrieved_at;
    if (typeof stamp === "string" && Number.isFinite(Date.parse(stamp))) {
      if (Date.parse(stamp) < Date.parse(historyDates.get(path))) throw Error();
      historyDates.set(path, stamp);
      historyChecked.set(path, Date.now());
    }
  }
  return data;
}

async function readDirectoryIndex(league) {
  const nba = league === "NBA";
  const index = await localJSON(nba ? "nba/index" : "nfl/profiles/index");
  if (
    !index.players.every(
      (p) =>
        (nba ? /^\d+$/ : /^\d{2}-\d+$/).test(p.id) &&
        typeof p.name === "string",
    )
  )
    throw Error();
  let source = nba
    ? "Through " + index.asof + " · last listed team"
    : "Recorded games only";
  if (!nba) {
    try {
      const roster = await localJSON("nfl/roster");
      if (roster.retrieved_at !== index.retrieved_at) throw Error();
      index.week = roster.week;
      index.depthDate = roster.depthDate;
      const byId = new Map(index.players.map((p) => [p.id, p]));
      for (const p of roster.players) {
        if (p.id && byId.has(p.id)) Object.assign(byId.get(p.id), p);
        else index.players.push({ ...p, records: 0 });
      }
      source = "NFL " + index.season + " · last listed team";
    } catch {
      source += " · roster unavailable";
    }
  }
  if (nba) lineupIndex(index.players);
  return { index, source };
}

async function openDirectory(league) {
  drawBooks($("lineLab"), liveBooks());
  showAvailability($("teamReports"), league);
  loadBooks();
  const token = ++request;
  directory = null;
  browseAll = false;
  $("teamBrowse").hidden = true;
  $("directoryTools").hidden = false;
  group = "all";
  unit = "All";
  positionFilter.value = "";
  $("rosterControls").hidden =
    $("noPlayers").hidden =
    $("resetRoster").hidden =
      true;
  placeTeamSelector("");
  $("teamMatches").replaceChildren();
  $("playerTitle").textContent = "Players";
  $("teamBack").hidden = true;
  $("starTeam").hidden = true;
  $("recentOnly").checked = false;
  $("recentFilter").hidden = true;
  $("morePlayers").hidden = true;
  results.replaceChildren();
  teamFilter.replaceChildren(new Option("All teams", ""));
  $("nflStatus").textContent = "Loading " + league + "…";
  try {
    const { index, source } = await readDirectoryIndex(league);
    const nba = league === "NBA";
    if (token !== request) return;
    directory = { league, index, source };
    $("recentFilter").hidden = !nba && !index.week;
    $("recentLabel").textContent = nba
      ? "Latest listing (incl. DNP)"
      : "Active · week " + index.week;

    for (const team of [
      ...new Set(index.players.map((p) => p.last_recorded_team)),
    ].sort())
      teamFilter.add(
        new Option(teamInfo(team).code + " · " + teamInfo(team).name, team),
      );
    index.players.sort((a, b) => a.name.localeCompare(b.name));
    drawDirectory();
  } catch {
    if (token === request) {
      $("nflStatus").replaceChildren(
        "Directory unavailable. ",
        action("Try again", () => openDirectory(league), "jump"),
      );
    }
  }
}

const positionFilter = $("positionFilter"),
  sortBy = $("rosterSort");
let defaultNbaGroup = null,
  group = "all",
  unit = "All",
  lastPlayer;
function roles(p) {
  return p.depth || [];
}
const firstTeam = (p) => p.started || roles(p).some((r) => r[2] === 1);
const unitFor = (p) =>
  ["QB", "RB", "WR", "TE", "OL"].includes(p.position)
    ? "Offense"
    : ["LB", "DL", "DB"].includes(p.position)
      ? "Defense"
      : "Special";
function inGroup(p) {
  if (group === "bench") return reserveRole(p, unit);
  return group === "all" || (group === "first" ? firstTeam(p) : p.confirmed);
}
function inUnit(p) {
  if (unit === "All") return true;
  if (directory.league === "NBA")
    return p.position?.split(" / ").includes(unit);
  if (group === "first")
    return roles(p).some((r) => r[0] === unit && r[2] === 1);
  return unitFor(p) === unit || roles(p).some((r) => r[0] === unit);
}
function primary(p) {
  if (group === "bench")
    return roles(p)
      .filter((r) => unit === "All" || unit === r[0])
      .sort((a, b) => a[2] - b[2])[0];
  if (group === "first" && unit === "All")
    return roles(p).find((r) => r[2] === 1);
  return roles(p)
    .filter((r) => (unit === "All" ? r[0] === unitFor(p) : r[0] === unit))
    .sort((a, b) => a[2] - b[2])[0];
}
function makeTabs(id, items, current, onchange) {
  const box = $(id);
  box.replaceChildren();
  for (const [key, title] of items) {
    const btn = document.createElement("button");
    btn.textContent = title;
    btn.setAttribute("aria-pressed", String(key === current));
    btn.onclick = () => {
      onchange(key);
      drawDirectory();
    };
    box.append(btn);
  }
  box.hidden = items.length < 2;
}
function placeTeamSelector(team) {
  const picker = teamFilter.parentElement;
  const header = $("playerTitle").parentElement;
  const target = team ? header : $("playerSearch").parentElement;
  if (picker.parentElement !== target)
    target.insertBefore(picker, team ? $("resetRoster") : null);
  $("research").classList.toggle("hasTeam", !!team);
}
function rosterOptions(players, nba) {
  const team = teamFilter.value;
  $("rosterControls").hidden = !team && !browseAll;
  $("recentFilter").hidden = !!team || (!nba && !directory.index.week);
  placeTeamSelector(team);
  $("playerTitle").textContent = team ? teamNames[team] || team : "Players";
  $("teamBack").hidden = !team;
  $("playerSearch").placeholder = team
    ? "Search roster"
    : "Player, team or position";
  $("manualTools").hidden = !!team;
  if (!team && !browseAll) return;
  const tabs = [];
  if (players.some(firstTeam))
    tabs.push(["first", nba ? "Starters" : "First team"]);
  if (players.some((p) => reserveRole(p)))
    tabs.push(["bench", nba ? "Bench" : "Backups"]);
  if (players.some((p) => p.confirmed))
    tabs.push(["active", nba ? "Last game" : "Active"]);
  tabs.push(["all", "All"]);
  makeTabs("roleTabs", tabs, group, (key) => {
    defaultNbaGroup = null;
    group = key;
    if (key === "active" || key === "all") unit = "All";
    positionFilter.value = "";
  });
  const units = nba
    ? [
        ["All", "All"],
        ["guard", "Guards"],
        ["forward", "Forwards"],
        ["center", "Centers"],
      ]
    : ["All", "Offense", "Defense", "Special"].map((x) => [x, x]);
  makeTabs("unitTabs", units, unit, (x) => {
    defaultNbaGroup = null;
    unit = x;
    positionFilter.value = "";
  });
  const positions = [
    ...new Set(
      players
        .filter((p) => inGroup(p) && inUnit(p))
        .flatMap((p) => p.position?.split(" / ") || []),
    ),
  ].sort();
  positionFilter.hidden = nba;
  const existing = positionFilter.value;
  positionFilter.replaceChildren(new Option("All positions", ""));
  for (const pos of positions)
    positionFilter.add(new Option(pos[0].toUpperCase() + pos.slice(1), pos));
  if (positions.includes(existing)) positionFilter.value = existing;
}
function chooseTeam() {
  browseAll = false;
  const team = teamFilter.value;
  const squad =
    directory?.index.players.filter((p) => p.last_recorded_team === team) || [];
  const first = squad.some(firstTeam);
  group = !team
    ? "all"
    : first
      ? "first"
      : squad.some((p) => p.confirmed)
        ? "active"
        : "all";
  defaultNbaGroup = team && directory.league === "NBA" ? group : null;
  unit =
    first &&
    directory.league === "NFL" &&
    squad.some((p) => roles(p).some((r) => r[0] === "Offense" && r[2] === 1))
      ? "Offense"
      : "All";
  sortBy.value = "depth";
  positionFilter.value = "";
  $("recentOnly").checked = false;
  $("playerSearch").value = "";
  research();
  drawDirectory();
}
$("browsePlayers").onclick = () => {
  browseAll = true;
  sortBy.value = "depth";
  drawDirectory();
};
function displayTeams(league) {
  const grid = $("teamGrid");
  grid.replaceChildren();
  const teams = [...teamFilter.options].map((o) => o.value).filter(Boolean);
  const star = (t) => isFavorite(league, "team", t);
  teams.sort(
    (a, b) =>
      Number(star(b)) - Number(star(a)) ||
      (teamNames[a] || a).localeCompare(teamNames[b] || b),
  );
  for (const t of teams) {
    const button = action("", () => {
      teamFilter.value = t;
      chooseTeam();
      window.scrollTo(0, 0);
    });
    button.append(
      node("b", teamInfo(t).code, "clubCode"),
      node("strong", teamNames[t] || t),
      node("span", star(t) ? "★" : "›"),
    );
    grid.append(button);
  }
}
function resetRoster() {
  defaultNbaGroup = null;
  browseAll = false;
  group = "all";
  unit = "All";
  sortBy.value = "depth";
  positionFilter.value = "";
  $("recentOnly").checked = false;
  $("playerSearch").value = "";
  research();
  drawDirectory();
}
$("teamBack").onclick = () => {
  teamFilter.value = "";
  chooseTeam();
};
$("resetRoster").onclick = chooseTeam;
$("widen").onclick = resetRoster;
positionFilter.onchange = sortBy.onchange = () => drawDirectory();
function rankOrder(p) {
  const order = [
    "QB",
    "RB",
    "WR",
    "TE",
    "OL",
    "DL",
    "LB",
    "DB",
    "K",
    "P",
    "LS",
    "guard",
    "forward",
    "center",
  ];
  const i = order.indexOf(p.position?.split(" / ")[0]);
  return (i < 0 ? 99 : i) * 100 + (primary(p)?.[2] || 99);
}
function jersey(p) {
  return /^\d+$/.test(p.bio?.[3]) ? Number(p.bio[3]) : Infinity;
}
function drawDirectory(more = false) {
  if (!directory) return;
  const { league, index, source } = directory;
  const team = teamFilter.value,
    nba = league === "NBA";
  const players = index.players.filter(
    (p) => !team || p.last_recorded_team === team,
  );
  rosterOptions(players, nba);
  syncTeamStar(league, team);
  showAvailability($("teamReports"), league, { team });
  const q = normalize($("playerSearch").value.trim());
  const showTeams =
    !team &&
    !q &&
    !browseAll &&
    !$("recentOnly").checked &&
    teamFilter.options.length > 2;
  $("teamBrowse").hidden = !showTeams;
  $("directoryTools").hidden = showTeams;
  $("resetRoster").hidden = showTeams;
  $("manualTools").hidden = !!team;
  const suggestions = $("teamMatches");
  suggestions.replaceChildren();
  if (!team && q)
    for (const id of teamHits(players, q).slice(0, 4)) {
      suggestions.append(
        action(
          (teamNames[id] || id) + " roster →",
          () => {
            teamFilter.value = id;
            chooseTeam();
          },
          "jump",
        ),
      );
    }
  if (showTeams) {
    results.replaceChildren();
    $("noPlayers").hidden = $("morePlayers").hidden = true;
    displayTeams(league);
    return;
  }
  const score = playerFinder(q);
  const scores = new Map();
  const matches = players.filter((p) => {
    if (
      (team || browseAll) &&
      (!inGroup(p) ||
        !inUnit(p) ||
        (positionFilter.value &&
          !p.position?.split(" / ").includes(positionFilter.value)))
    )
      return false;
    if (!team && $("recentOnly").checked && !p.confirmed) return false;
    const value = score(p);
    if (value) scores.set(p, value);
    return value > 0;
  });
  matches.sort((a, b) => {
    if (q && scores.get(a) !== scores.get(b))
      return scores.get(b) - scores.get(a);
    if ((!team && !browseAll) || sortBy.value === "name")
      return a.name.localeCompare(b.name);
    if (sortBy.value === "number") return jersey(a) - jersey(b);
    if (group === "first" || group === "bench")
      return rankOrder(a) - rankOrder(b);
    return (
      Number(!!firstTeam(b)) - Number(!!firstTeam(a)) ||
      Number(reserveRole(b)) - Number(reserveRole(a)) ||
      rankOrder(a) - rankOrder(b)
    );
  });
  const start = more ? limit : 0;
  limit = start + 60;
  if (!more) results.replaceChildren();
  results.classList.toggle("teamRows", !!team);
  $("morePlayers").hidden = matches.length <= limit;
  $("resetRoster").hidden = !(
    team ||
    q ||
    browseAll ||
    $("recentOnly").checked
  );
  $("noPlayers").hidden = !!matches.length;
  const outside =
    !matches.length &&
    q &&
    (team || browseAll) &&
    players.some((p) => score(p));
  $("widen").textContent = outside ? "Show across roster" : "Clear filters";
  $("widen").onclick = outside
    ? () => {
        group = "all";
        unit = "All";
        positionFilter.value = "";
        $("recentOnly").checked = false;
        drawDirectory();
      }
    : resetRoster;
  let context = source;
  if (team) {
    if (nba)
      context =
        group === "all"
          ? "Last listed team"
          : (group === "first"
              ? "Started"
              : group === "bench"
                ? "Bench"
                : "Listed") +
            " · " +
            players.find((p) => p.confirmed)?.last_date;
    else
      context = ["first", "bench"].includes(group)
        ? "Depth chart · " + index.depthDate
        : group === "active"
          ? "Week " + index.week
          : "Last listed team";
  }
  $("nflStatus").textContent =
    matches.length +
    (matches.length === 1 ? " match" : " matches") +
    " · " +
    context;
  $("morePlayers").textContent =
    "Show more (" +
    Math.min(limit, matches.length) +
    "/" +
    matches.length +
    ")";
  for (const p of matches.slice(start, limit)) {
    const b = document.createElement("button");
    b.className = "playerLink";
    const details = [
      p.position,
      p.status && (p.status === "ACT" ? "Active" : p.status) + " · W" + p.week,
      p.last_date,
    ]
      .filter(Boolean)
      .join(" · ");
    b.dataset.id = listingId(p);
    b.dataset.team = p.last_recorded_team;
    b.dataset.mark = p.name
      .split(" ")
      .map((x) => x[0])
      .slice(0, 2)
      .join("");
    const label = document.createElement("span"),
      name = document.createElement("strong"),
      meta = document.createElement("small");
    name.textContent = p.name;
    const role = primary(p);
    const pos = p.started || role?.[1] || p.position || "";
    const status = {
      DEV: "Practice",
      RES: "Reserve",
      CUT: "Released",
      RET: "Retired",
      TRD: "Traded",
      INA: "Inactive",
    };
    meta.textContent = team
      ? Number.isFinite(jersey(p))
        ? "#" + p.bio[3]
        : ""
      : [p.last_recorded_team, p.position, lineupLabel(p, league)]
          .filter(Boolean)
          .join(" · ");
    label.append(name, meta);
    b.append(label);
    if (team) {
      const flag = document.createElement("span");
      flag.className = "rosterRole";
      const badge = document.createElement("strong");
      badge.textContent =
        nba && !p.started
          ? pos
              .split(" / ")
              .map((x) => ({ guard: "G", forward: "F", center: "C" })[x] || x)
              .join("/")
          : pos;
      if (nba && pos) badge.setAttribute("aria-label", pos);
      const note = document.createElement("small");
      note.textContent = nba
        ? p.started
          ? "Starter"
          : p.bench
            ? "Bench"
            : p.confirmed && p.playedLastListing === false
              ? "DNP"
              : p.records === 0
                ? "Listing only"
                : ""
        : role
          ? "Depth " + role[2]
          : p.confirmed
            ? "Active"
            : status[p.status] || p.status || "";
      flag.append(badge);
      if (group !== "first" && !(nba && group === "bench")) flag.append(note);
      b.append(flag);
    }
    decoratePlayer(b, p.id, p.name);
    b.onclick = () => {
      const origin = b.chartOrigin;
      delete b.chartOrigin;
      return openListedProfile(p, league, index, {b, meta, details, team, origin});
    };
    results.append(b);
  }
  showRosterAlerts();
}
async function openListedProfile(p, league, index, {b, meta, details, team, origin}) {
  const token = ++request;
  b.disabled = true;
  b.setAttribute("aria-busy","true");
  try {
    // The roster can remain open across a Pages publication. Retry a
    // generation mismatch once with a matching directory and player.
    const d = await profileHistory(p, league, index, origin?.page === "home" && !origin.quote).catch(error => {
      if (error.name !== "HistoryMismatch") throw error;
      return latestHistory(league, p.id, p.last_recorded_team, index.season);
    });
    if (token !== request || (origin?.matchday && !$("home").classList.contains("active"))) return;
    d.selectedGame = origin?.game;
    d.selectedEvent = origin?.quote?.event;
    const matchOfferEvent = (books) => bookEvents(books).find(
      (e) => (e.league || "NFL") === league &&
        (!origin?.quote || origin.quote.event === e.id) &&
        (!origin?.game || matchGame(e, origin.game)) &&
        e.offers.some((q) => q.player === p.id && q.team === d.lastTeam),
    );
    const pendingBooks = loadBooks(propLine.want(league, p.id), true);
    // Builder-selected exact offers still wait for identity validation. General
    // research can draw history immediately and attach prices when they arrive.
    d.propEvent = matchOfferEvent(origin?.quote ? await pendingBooks : bookEvent);
    d.priorOnly = !d.games.some((g) => g.date >= index.season + "-08-01");
    if (token !== request) return;
    lastPlayer = origin || { button: b, scroll: window.scrollY };
    showProfile({
      name: p.name,
      team: teamNames[p.last_recorded_team] || p.last_recorded_team,
      position: details,
      league,
      market: (origin?.page === "home" && !origin.predictions && origin.key) || (
        league === "NBA"
          ? "points"
          : {
              QB: "passing_yards",
              RB: "rushing_yards",
              WR: "receiving_yards",
              TE: "receiving_yards",
            }[p.position] || "def_tackles_solo"),
      nflData: d,
      ...(origin?.page === "home" ? {researchIndex:index} : {}),
    });
    $("profileBack").textContent =
      "← " + (teamNames[team] || team || "Players");
    emptyListing(p, league, d);
    if (origin?.page === "home")
      $("profileBack").textContent = origin.matchday ? "← Matchup" : "← Matchday";
    else if (origin?.game) $("profileBack").textContent = "← Parlay";
    if (origin?.quote) {
      $("profileBack").textContent =
        origin.page === "parlay" ? "← Parlay" : "← Compare lines";
      const q = origin.quote;
      const match = currentOffers(d, Date.now(), false, origin.page === "parlay").find((candidate) =>
        samePick(origin.pick, candidate),
      );
      const row = [
        ...document.querySelectorAll("#profile .marketRow"),
      ].find((r) => r.dataset.market === q.market);
      if (row && (match || origin.page === "parlay")) {
        if (match) row.referenceOffer = match;
        row.click();
        const detail = document.querySelector(".marketDetail");
        const books = detail?.querySelector("details");
        if (origin.compare && books?.querySelector("select"))
          books.open = true;
        detail?.querySelector(".returnToBuilder")?.focus({ preventScroll: true });
      } else {
        const warning = node(
          "p",
          match
            ? "No recorded history for this pick."
            : "Selected offer changed or expired.",
          "accent",
        );
        warning.setAttribute("role", "status");
        $("profileBody").prepend(warning);
      }
    }
    if(origin?.predictions){
      $("profileBack").textContent="← EHR research";
      if(!origin.quote&&origin.key){
        const row=[...document.querySelectorAll("#profile .marketRow")].find(r=>r.dataset.market===origin.key);
        if(row&&row.getAttribute("aria-expanded")!=="true")row.click();
      }
    }
    if (origin?.matchday) {
      const openMarket = () => {
        if (!origin.key) return;
        const body = $("profileBody");
        const row = body.querySelector('.marketRow[data-market="' + origin.key + '"]');
        if (!row || row.getAttribute("aria-expanded") === "true") return;
        if (row.closest(".propTile")?.hidden)
          body.querySelector('.featureLinks button[aria-expanded="false"]')?.click();
        row.click();
      };
      openMarket();
    }
    const activeProfile = selectedProfile;
    d.historyReady?.then(() => {
      if (selectedProfile === activeProfile && $("profile").classList.contains("active"))
        redrawHistory();
    });
    if (!origin?.quote) {
      const profile = activeProfile;
      pendingBooks.then(books => {
        if (selectedProfile !== profile || !$("profile").classList.contains("active")) return;
        const event = matchOfferEvent(books);
        if (!event || event === d.propEvent) return;
        d.propEvent = event;
        if (!d.games.length && !$("profileTabs").children.length)
          renderProfile("Props");
        else redrawHistory();
      }).catch(() => {});
    }
    rememberPlayer(p, league);
  } catch {
    if (token === request) meta.textContent = "Unavailable · tap to retry";
  } finally {
    b.disabled = false;
    b.removeAttribute("aria-busy");
  }
}
$("morePlayers").onclick = () => drawDirectory(true);
$("recentOnly").onchange = () => drawDirectory();
teamFilter.onchange = chooseTeam;
$("playerSearch").addEventListener("input", (event) => {
  // Last game's starters are a browsing default. Respect explicit role filters.
  if (defaultNbaGroup && teamFilter.value && directory?.league === "NBA")
    group = event.target.value.trim() ? "all" : defaultNbaGroup;
  drawDirectory();
});
$("playerSearch").addEventListener("keydown", (e) => {
  if (e.key === "Enter" && !e.isComposing && results.childElementCount === 1)
    results.firstElementChild.click();
});
$("profileBack").onclick = () => {
  if (!lastPlayer?.predictions && appHistory.back(
    state => state.page === (lastPlayer?.page || "research"), lastPlayer,
  )) return;
  if (lastPlayer?.page === "home" && !lastPlayer.predictions) {
    const origin = lastPlayer;
    lastPlayer = null;
    switchTab("home");
    window.scrollTo({top:origin.scroll, behavior:"instant"});
    const target = origin.button.isConnected ? origin.button : $("homeSearch");
    target.focus({preventScroll:true});
    return;
  }
  if (lastPlayer?.quote || lastPlayer?.game) {
    const origin = lastPlayer;
    lastPlayer = null;
    if(origin.predictions){navigate("home");ehr.players(origin.game.league,origin.predictions);return;}
    switchTab(origin.page);
    if (origin.page === "parlay") $("builderLab").open = origin.builderOpen;
    const target = origin.button.isConnected
      ? origin.button
      : [...$(origin.page).querySelectorAll(".legChart,.bookChart,.boardName,.propPlayerGroup .jump")].find(
          (b) =>
            b.pick
              ? b.pick === origin.button.pick
              : (origin.pick && b.offer && samePick(origin.pick, b.offer)) ||
                (b.dataset.player && b.dataset.player === origin.button.dataset.player &&
                  b.dataset.market === origin.button.dataset.market) ||
                (b.getAttribute("aria-label") && b.getAttribute("aria-label") === origin.button.getAttribute("aria-label")),
        );
    if (target) {
      window.scrollBy(0, target.getBoundingClientRect().top - origin.top);
      target.focus({ preventScroll: true });
    } else window.scrollTo(0, origin.scroll);
    return;
  }
  switchTab("research");
  if (lastPlayer?.button.isConnected) {
    window.scrollTo(0, lastPlayer.scroll);
    lastPlayer.button.focus({ preventScroll: true });
  }
};
// Restore positions for primary navigation only. Explicit search, matchup
// and player links set their own destination and focus.
const pageOffsets = new Map();
const displayPage = switchTab;
let navigate = displayPage;
switchTab = function (t) {
  const source = document.querySelector(".content.active")?.id;
  const returning = source === "profile";
  if (source && !returning) pageOffsets.set(sport + "/" + source, scrollY);
  displayPage(t);
  collapseSlip();
  if (
    t === "research" &&
    !returning &&
    (!directory || directory.league !== sport) &&
    ["NFL", "NBA"].includes(sport)
  )
    openDirectory(sport);
  if (t !== "research") request++;
};

const gameDays = {};
let buildDay, boardLoad, boardRevision = 0;
async function renderBoard() {
  const revision = ++boardRevision;
  buildDay = null;
  const league = sport,
    board = $("seasonBoard");
  board.hidden = !["NBA", "NFL"].includes(league);
  if (board.hidden) return;
  $("gamePreview").replaceChildren(node("p", "Loading schedule…", "muted"));
  board.textContent = "Loading schedule…";
  try {
    const games = await localJSON(league.toLowerCase() + "/board");
    if (league !== sport || revision !== boardRevision) return;
    games.sort((a, b) => a[0].localeCompare(b[0]) ||
      String(a[5] || "99:99").localeCompare(String(b[5] || "99:99")));
    slates.set(league, games);
    scheduleTimes.set(league, new Map(games.map(([date, away, home, , , time]) =>
      [eventLabel({date, away, home}), time]
    )));
    const profile = selectedProfile;
    const subtitle = $("profileHero").querySelector("p");
    if (subtitle && profile?.league === league && profile.nflData)
      subtitle.textContent = [league, profile.team, nextMatchup(profile.nflData)].filter(Boolean).join(" · ");
    drawSchedule();
    const dates = [...new Set(games.map((g) => g[0]))];
    const days = document.createElement("select");
    days.className = "search";
    days.setAttribute("aria-label", "Game date");
    for (const day of dates) days.add(new Option(day, day));
    const today = new Date().toLocaleDateString("sv-SE", {
      timeZone: "America/New_York",
    });
    days.value = dates.includes(gameDays[league])
      ? gameDays[league]
      : dates.find((d) => d >= today) || dates.at(-1);
    const controls = node("div", null, "dayControl");
    const prev = action("‹", () => {
      days.selectedIndex--;
      days.onchange();
    });
    const next = action("›", () => {
      days.selectedIndex++;
      days.onchange();
    });
    prev.setAttribute("aria-label", "Previous game day");
    next.setAttribute("aria-label", "Next game day");
    controls.append(prev, days, next);
    const list = document.createElement("div");
    list.className = "grid";
    const hasUpcomingGames = matchday.render(league, games, today);
    if (propLine.enabled && hasUpcomingGames) loadBooks(false, true);
    days.onchange = () => {
      gameDays[league] = days.value;
      list.replaceChildren();
      board.querySelector(":scope > .formSheet")?.remove();
      const teams=[...new Set(games.filter(g=>g[0]===days.value).flatMap(g=>g.slice(1,3)))];
      board.querySelector(":scope > .ehrLink")?.remove();
      controls.after(matchupSheet(games,days.value,teams,league), ehr.shortcut(league,"EHR · Accuracy & calibration →"));
      prev.disabled = days.selectedIndex <= 0;
      next.disabled = days.selectedIndex >= dates.length - 1;

      for (const [date, away, home, a, h] of games) {
        if (date !== days.value) continue;
        const row = document.createElement("article");
        row.className = "prop";
        if ([away, home].some((team) => isFavorite(league, "team", team))) {
          row.classList.add("pinnedGame");
          row.style.order = "-1";
        }
        const state = document.createElement("div");
        state.className = "matchState";
        const final = a !== null && h !== null;
        state.textContent = final
          ? "Final"
          : date < today
            ? "Score unavailable"
            : "Scheduled";
        state.append(node("span", gameTime({ league, date, away, home }), "gameTime"));
        if (!final) state.append(spreadLabel({league,date,away,home}));
        row.append(state, gameInjuries({league,date,away,home}));
        for (const team of [away, home]) {
          const b = document.createElement("button");
          b.className = "playerLink";
          const mark = document.createElement("i");
          mark.textContent = team.slice(0, 3).toUpperCase();
          mark.style.setProperty(
            "--hue",
            [...team].reduce((h, x) => h * 7 + x.charCodeAt(0), 0) % 360,
          );
          const result = document.createElement("strong");
          result.textContent =
            (team === home ? h : a) ?? (team === home ? "HOME" : "AWAY");
          b.append(mark, " ", teamNames[team] || team, " ", result, " ›");
          b.setAttribute("aria-label", b.textContent + " " + team + " players");
          b.onclick = async () => {
            $("playerSearch").value = "";
            navigate("research");
            await openDirectory(league);
            if (directory?.league === league) {
              teamFilter.value = team;
              chooseTeam();
            }
          };
          row.append(b);
        }
        if (!final && date >= today)
          row.append(
            action(
              "Props & research ›",
              () => {
                switchTab("parlay");
                selectMatch({ league, date, away, home });
              },
              "jump",
            ),
          );
        row.append(matchupSheet(games,date,[away,home],league,true));
        list.append(row);
      }
    };
    const source = document.createElement("small");
    source.textContent =
      "Regular season · " +
      (league === "NBA" ? "Eoin A Moore / Kaggle" : "nflverse") +
      " · historical scores";
    board.replaceChildren(controls, list, source);
    // Construct the date's matchup tables only when Games is first opened.
    buildDay = () => {
      buildDay = null;
      days.onchange();
    };
    if ($("games").classList.contains("active")) buildDay();
  } catch {
    if (revision !== boardRevision) return;
    if (league === sport) {
      slates.set(league, []);
      drawSchedule();
    }
    if (league === sport) {
      for (const target of [board, $("gamePreview")]) {
        target.replaceChildren("Schedule unavailable. ", action("Try again", renderBoard, "jump"));
      }
    }
  }
}
document
  .querySelectorAll(".tab")
    .forEach(b => b.addEventListener("click", () => { boardLoad = renderBoard(); }));

function setPage(page) {
  if (
    page === "profile" ||
    page === "games" ||
    page === "parlay" ||
    page === "research"
  ) {
    updateReports();
    checkReports();
  }
  if (page === "games") { buildDay?.(); updateGameTracker(); showCoverage(); }
  if (page === "projections") { openLabResearch(); drawLabQuotes(); loadBooks(); }
  if (page === "parlay" || page === "profile") checkLineRevision();
  if (page === "parlay") {
    drawSchedule();
    if (chosenGame || $("builderLab").dataset.league !== sport) {
      $("builderLab").dataset.league = sport;
      drawBooks($("builderLab"), liveBooks());
    }
    loadBooks();
    $("builderLab").open = true;
  }
  const active = page === "profile" ? "research" : page;
  for (const button of document.querySelectorAll("[data-page],#drawer [data-tab]")) {
    if ((button.dataset.page || button.dataset.tab) === active)
      button.setAttribute("aria-current", "page");
    else button.removeAttribute("aria-current");
  }
  if (page !== "games") {
    $("snapshots").open = false;
    $("providerKey").value = "";
  }
  if (page !== "profile") $("profileBack").textContent = "← Players";
  if (page !== "research") $("manualTools").open = false;
  const titles = {
    home: "Home",
    research: "Players",
    profile: selectedProfile?.name,
    games: "Games",
    projections: "Projection lab",
    parlay: "Parlay",
  };
  document.title = titles[page] + " · PROP EDGE";
}
function goMatchday() {
  appHistory.transition(() => {
    if (!$("matchdayGame").hidden) matchday.close();
    switchTab("home");
  });
}
document
  .querySelectorAll("[data-page],#drawer [data-tab]")
  .forEach((button) => (button.onclick = () => {
    const page = button.dataset.page || button.dataset.tab;
    const active = $(page).classList.contains("active");
    const offset = active ? 0 : pageOffsets.get(sport + "/" + page);
    if (page === "home") goMatchday();
    else switchTab(page);
    if (offset) window.scrollTo(0, offset);
  }));
setPage("home");

// Compare only completed games before the slate, including when browsing history.
function teamForm(games, date, team, limit) {
  const sample = games
    .filter(
      ([day, a, h, x, y]) =>
        day < date &&
        [a, h].includes(team) &&
        Number.isFinite(x) &&
        Number.isFinite(y),
    )
    .sort(([a], [b]) => b.localeCompare(a))
    .slice(0, limit);
  const n = sample.length;
  const average = (home) =>
    n
      ? sample.reduce(
          (sum, [, a, , x, y]) => sum + ((a === team) === home ? y : x),
          0,
        ) / n
      : null;
  const scored = average(false),
    allowed = average(true);
  return { team, n, scored, allowed, margin: n ? scored - allowed : null };
}

function matchupSheet(games, date, teams, league, pair = false) {
  const panel = disclosure(pair ? "Matchup research" : "Team cheatsheet");
  panel.classList.add("formSheet");
  panel.append(ehr.shortcut(league,"EHR · Model results →"));
  panel.refreshProjections = () => {
    if (panel.open) return lineModel.matchup(panel, league, date, teams);
  };
  panel.addEventListener("toggle", panel.refreshProjections);
  if (league === "NFL") return defenseSheet(panel, teams, league);
  const limit = node("select", null, "search");
  limit.setAttribute("aria-label", "Games per team");
  for (const n of [5, 10, 15])
    limit.add(new Option("Last " + n + " finals", String(n)));
  const sort = node("select", null, "search");
  sort.setAttribute("aria-label", "Sort teams");
  for (const [key, label] of Object.entries({
    margin: "Margin ↓",
    scored: "Scored ↓",
    allowed: "Allowed ↑",
    team: "Team A–Z",
  }))
    sort.add(new Option(label, key));
  const tools = node("div", null, "sheetTools");
  tools.append(limit, sort);
  const table = node("div");
  function draw() {
    const key = sort.value;
    const rows = teams.map((team) =>
      teamForm(games, date, team, Number(limit.value)),
    );
    rows.sort((a, b) => {
      if (key === "team") return a.team.localeCompare(b.team);
      if (!a.n || !b.n) return Number(!a.n) - Number(!b.n);
      return key === "allowed" ? a[key] - b[key] : b[key] - a[key];
    });
    const value = (x) => (x === null ? "—" : x.toFixed(1));
    const grid = statTable(
      "Team results before " + date,
      ["Team", "GP", "For", "Opp", "Diff"],
      rows.map((r) => [
        r.team,
        r.n,
        value(r.scored),
        value(r.allowed),
        value(r.margin),
      ]),
    );
    rows.forEach(({ team }, i) => {
      const button = action(
        team,
        () => openRef({ league, kind: "team", id: team }),
        "jump",
      );
      button.setAttribute("aria-label", team + " roster");
      grid.tBodies[0].rows[i].cells[0].replaceChildren(button);
    });
    table.replaceChildren(grid);
  }
  limit.onchange = sort.onchange = draw;
  panel.ontoggle = () => {
    if (panel.open && !table.children.length) draw();
  };
  panel.append(
    tools,
    node(
      "small",
      "Before " +
        date +
        " · games played, points scored, allowed and margin per game. Regular season only.",
      "muted",
    ),
    table,
  );
  return panel;
}

// The nflverse team archive contains no date on the defensive rows.
// Never infer chronology or fold undated data into a historical prediction.
function defenseSheet(panel, teams, league) {
  let loading = false;
  panel.ontoggle = async () => {
    if (!panel.open || loading) return;
    loading = true;
    const message = node("small", "Loading team defense…", "muted");
    panel.append(message);
    try {
      supplement ??= localJSON("nfl/context");
      const { defense, retrieved_at } = await supplement;
      const stats = teams.map((team) => {
        const games = defense[team] || [];
        if (!games.every(([a, b]) => Number.isFinite(a) && Number.isFinite(b)))
          throw Error();
        const n = games.length;
        const average = (i) =>
          n ? games.reduce((sum, row) => sum + row[i], 0) / n : null;
        const pass = average(0),
          rush = average(1);
        return { team, n, pass, rush, allowed: n ? pass + rush : null };
      });
      message.textContent =
        "Current season · " +
        retrieved_at.slice(0, 10) +
        " · nflverse. Gross yards allowed per game, including games after earlier slate dates.";
      const sort = node("select", null, "search");
      sort.setAttribute("aria-label", "Sort teams");
      for (const key of ["allowed", "pass", "rush", "team"])
        sort.add(
          new Option(
            {
              allowed: "Total yards ↑",
              pass: "Passing yards ↑",
              rush: "Rushing yards ↑",
              team: "Team A–Z",
            }[key],
            key,
          ),
        );
      const target = node("div");
      sort.onchange = () => {
        const k = sort.value;
        stats.sort((a, b) =>
          k === "team"
            ? a.team.localeCompare(b.team)
            : !a.n || !b.n
              ? Number(!a.n) - Number(!b.n)
              : a[k] - b[k],
        );
        const table = statTable(
          "Season defense",
          ["Team", "GP", "Pass", "Total", "Rush"],
          stats.map((r) => [
            r.team,
            r.n,
            ...[r.pass, r.allowed, r.rush].map((x) =>
              x === null ? "—" : x.toFixed(1),
            ),
          ]),
        );
        stats.forEach(({ team }, i) =>
          table.tBodies[0].rows[i].cells[0].replaceChildren(
            action(
              team,
              () => openRef({ league, kind: "team", id: team }),
              "jump",
            ),
          ),
        );
        target.replaceChildren(table);
      };
      panel.append(sort, target);
      sort.onchange();
    } catch {
      supplement = undefined;
      message.textContent = "Defense unavailable.";
    }
  };
  return panel;
}

async function profileHistory(p, league, index, defer = false, fresh = false) {
  const modelReady = lineModel.load(league);
  let completeHistory;
  let d = {
    id: p.id,
    name: p.name,
    season: index.season,
    games: [],
    retrieved_at: index.retrieved_at,
  };
  if (league === "NBA") {
    const logs = await localJSON("nba/" + p.id, fresh);
    if (logs.length !== p.records || logs[0]?.[0] > index.asof)
      throw new DOMException("History changed", "HistoryMismatch");
    d.games = nbaGameLogs(index, logs);
    d.credit =
      "NBA · Eoin A. Moore / Kaggle · CC0 · regular-season records through " +
      index.asof;
    d.context = index;
    d.regular_season_summaries = summarize(d.games);
  } else if (p.records !== 0) {
    d = await localJSON("nfl/profiles/" + p.id, fresh);
    if (
      d.id !== p.id ||
      d.season !== index.season ||
      d.retrieved_at !== index.retrieved_at
    )
      throw new DOMException("History changed", "HistoryMismatch");
    if (defer && d.games.length) {
      // The player file already contains the verified current-season game rows.
      // Keep a separate result for context and archive enrichment so it cannot
      // mutate what the chart is reading while the request is in flight.
      const complete = { ...d, games: d.games.map(game => ({...game, stats:{...game.stats}})) };
      for (const game of d.games) nflCombinations(game.stats);
      d.regular_season_summaries = summarize(d.games.filter(game => game.season_type === "REG"));
      completeHistory = expandNFL(complete);
    } else await expandNFL(d);
  } else if (p.previous) {
    await expandNFL(d);
    if (d.games.length) d.period = String(index.season - 1);
  }
  d.lastTeam = p.last_recorded_team;
  d.historyChecked = Date.now();
  if (defer && d.games.length) {
    d.historyReady = Promise.all([modelReady, completeHistory])
      .then(([, enriched]) => {
        if (enriched) {
          for (const key of ["context", "games", "period", "regular_season_summaries"])
            d[key] = enriched[key];
        }
      })
      .catch(() => { d.historyError = true; })
      .finally(() => { delete d.historyReady; });
  } else await modelReady;
  return d;
}

// Keep comparisons independent of quote fetches and of the current profile filters.
(() => {
  const modal = $("pair"),
    field = $("pairSearch"),
    list = $("pairList"),
    result = $("pairResult"),
    options = $("pairOptions");
  let revision = 0;
  modal.onclose = () => {
    revision++;
  };
  $("comparePlayers").onclick = () => {
    const { league, nflData: left } = selectedProfile;
    const index = selectedProfile.researchIndex || (directory?.league === league ? directory.index : null);
    field.value = "";
    field.placeholder = "Search " + league + " players";
    $("pairVenue").value = "";
    $("pairRange").selectedIndex = Math.min(2, $("startRange").selectedIndex);
    $("pairTitle").textContent = "Compare · " + selectedProfile.name;
    field.oninput = () => {
      revision++;
      options.hidden = true;
      list.replaceChildren();
      result.textContent = "";
      if (!index || !left?.games.length) {
        result.textContent = "No comparable game history available.";
        return;
      }
      if (!field.value.trim()) return;
      const score = playerFinder(field.value);
      const matches = index.players
        .filter(
          (p) =>
            p.id && p.id !== left.id && (p.records || p.previous) && score(p),
        )
        .sort((a, b) => score(b) - score(a))
        .slice(0, 6);
      if (!matches.length)
        result.textContent = "No matching players with recorded games.";
      for (const p of matches) {
        list.append(
          action(
            [p.name, p.last_recorded_team, p.position]
              .filter(Boolean)
              .join(" · "),
            async () => {
              const token = ++revision;
              list.replaceChildren();
              result.textContent = "Loading game logs…";
              try {
                const right = await profileHistory(p, league, index);
                if (token !== revision || !modal.open) return;
                if (!right.games.length) throw Error();
                const metrics = league === "NBA"
                  ? "points rebounds assists threes steals blocks turnovers field_goal_attempts points_rebounds points_assists rebounds_assists points_rebounds_assists"
                  : "passing_yards attempts completions passing_tds passing_interceptions carries rushing_yards rushing_tds targets receptions receiving_yards receiving_tds def_tackles_solo def_sacks";
                const inputs = [left, right].map(d => ({
                  history: lineModel.history(d.games.filter(g => g.season_type === "REG")),
                  context: lineModel.context(d, league),
                }));
                const comparisons = metrics.split(" ").map(k => [
                  k,
                  inputs.map(({ history, context }) =>
                    lineModel.project(history, k, index.season + "-08-01", null, context),
                  ),
                ]);
                const draw = () => {
                  const venue = $("pairVenue").value;
                  const samples = [left, right].map((d) =>
                    d.games
                      .filter(
                        (g) =>
                          g.season_type === "REG" &&
                          (!venue || venue === g.venue_side),
                      )
                      .slice(0, Number($("pairRange").value)),
                  );
                  const table = node("table");
                  const heading = table.createTHead().insertRow();
                  for (const name of ["Per game", left.name, right.name]) {
                    const th = node("th", name);
                    th.scope = "col";
                    heading.append(th);
                  }
                  const body = table.createTBody();
                  function row(label, cells) {
                    const tr = body.insertRow();
                    const th = node("th", label);
                    th.scope = "row";
                    tr.append(th);
                    for (const text of cells) tr.append(node("td", text));
                  }
                  row(
                    "Latest game",
                    samples.map((g) => g[0]?.date || "—"),
                  );
                  for (const [k, projections] of comparisons) {
                    if (
                      samples.some((g) =>
                        g.some((x) => Number.isFinite(x.stats[k])),
                      )
                    )
                      row(
                        k.replaceAll("_", " "),
                        samples.map((g) => researchSample(g, k)),
                      );
                    if(projections.some(p=>Number.isFinite(p.estimate)))row("PE Projection · "+marketLabel(k),projections.map(p=>Number.isFinite(p.estimate)?lineModel.fmt(p.estimate)+" · "+p.date:"—"));
                  }
                  result.replaceChildren(
                    table,
                    node(
                      "p",
                      "Regular season · latest matching games per player, possibly across seasons. Mean · recorded/games. — means unavailable. PE Projections show upcoming games and ignore history filters.",
                      "muted",
                    ),
                  );
                };
                $("pairRange").onchange = $("pairVenue").onchange = draw;
                options.hidden = false;
                draw();
                $("pairRange").focus();
              } catch {
                if (token === revision)
                  result.textContent =
                    "History unavailable. Search again to retry.";
              }
            },
            "btn ghost",
          ),
        );
      }
    };
    field.oninput();
    modal.showModal();
    field.focus();
  };
})();

// A tab stop may be technically in the viewport but behind sticky navigation.
$("seasonBoard").addEventListener("focusin", ({ target }) => {
  if (!target.matches(".playerLink:focus-visible")) return;
  const bounds = target.getBoundingClientRect();
  const header = document.querySelector(".top").getBoundingClientRect();
  const nav = document.querySelector(".quick").getBoundingClientRect();
  if (bounds.top < header.bottom || bounds.bottom > (nav.top > innerHeight / 2 ? nav.top : innerHeight))
    target.scrollIntoView({ block: "center" });
});

// A tab can outlive a daily Pages publication. Recheck the published files
// independently of the sportsbook revision and never advance a quote's expiry.
function showHistoryDate(d) {
  let stamp = $("historyStamp");
  if (!stamp) {
    stamp = node("small", "", "muted");
    stamp.id = "historyStamp";
    stamp.setAttribute("role", "status");
    $("profileHero").append(stamp);
  }
  const day = d.games.find(g => g.season_type === "REG")?.date;
  stamp.textContent = (d.historyError ? "Stats update unavailable · " : "") +
    (day ? "Last game · " + day : "No regular-season games recorded");
  stamp.title = d.context?.asof ? "Box scores through " + d.context.asof : "";
}

const pendingHistory = new WeakMap();
function refreshHistory(profile) {
  if (pendingHistory.has(profile)) return pendingHistory.get(profile);
  const task = checkHistory(profile).finally(() => pendingHistory.delete(profile));
  pendingHistory.set(profile, task);
  return task;
}

async function latestHistory(league, id, team, season) {
  const nba = league === "NBA";
  const index = await localJSON(nba ? "nba/index" : "nfl/profiles/index",true);
  let player = index.players.find(p => p.id === id);
  if (!nba) {
    const roster = await localJSON("nfl/roster",true);
    if (roster.retrieved_at !== index.retrieved_at) throw Error();
    const listed = roster.players.find(p => p.id === id);
    if (listed) player = { ...(player || {records:0}), ...listed };
  }
  if (!player || player.last_recorded_team !== team || index.season !== season)
    throw Error();
  return profileHistory(player, league, index, false, true);
}

async function checkHistory(profile) {
  const { league, nflData: old } = profile;
  old.historyChecked = Date.now();
  try {
    const next = await latestHistory(league, old.id, old.lastTeam, old.season);
    if (selectedProfile !== profile) return false;
    if ((!next.context && old.context) || (old.games.length && !next.games.length) ||
        next.games[0]?.date < old.games[0]?.date)
      throw Error();
    const changed = next.context?.asof !== old.context?.asof ||
      next.retrieved_at !== old.retrieved_at ||
      JSON.stringify(next.games) !== JSON.stringify(old.games);
    next.priorOnly = !next.games.some(g => g.date >= next.season + "-08-01");
    if (changed) Object.assign(old, next);
    old.historyError = false;
    showHistoryDate(old);
    return changed;
  } catch {
    if (selectedProfile === profile) {
      old.historyError = true;
      showHistoryDate(old);
    }
    return false;
  }
}

function redrawHistory() {
  const tabs = $("profileTabs");
  const tab = tabs.querySelector('[aria-pressed="true"]')?.textContent;
  if (!tab) return;
  const root = $("profileBody");
  const y = scrollY;
  const active = document.activeElement;
  const focusRoot = root.contains(active) ? root : tabs.contains(active) ? tabs : null;
  const focusKey = element => [
    element.tagName,
    element.getAttribute("aria-label") || element.dataset.stat || element.dataset.market ||
      (element.tagName === "SUMMARY" && element.parentElement.dataset.researchPanel) ||
      (element.classList.contains("refreshLines") ? "refresh" : element.textContent),
  ].join("/");
  const key = focusRoot && focusKey(active);
  const caret = focusRoot && active instanceof HTMLInputElement ? active.selectionStart : null;
  const selectionEnd = caret === null ? null : active.selectionEnd;
  const panels = new Map([...root.querySelectorAll(".marketDetail details[data-research-panel]")]
    .map(panel => [panel.dataset.researchPanel, panel.open]));
  const market = root.querySelector('.marketRow[aria-expanded="true"]')?.dataset.market;
  const filters = [".splitFilter", ".ranges"].map(group =>
    [group, root.querySelector(group+' [aria-pressed="true"]')?.textContent]);
  renderProfile(tab);
  if (market) {
    const row = [...root.querySelectorAll(".marketRow")].find(item => item.dataset.market === market);
    if (row && row.getAttribute("aria-expanded") !== "true") row.click();
    for (const [group, value] of filters) {
      const button = [...root.querySelectorAll(group + " button")].find(b => b.textContent === value);
      if (button && button.getAttribute("aria-pressed") !== "true") button.click();
    }
    // Keep shared research disclosures open by purpose, even if a provider adds
    // a quote comparison or an old quote can no longer be selected.
    for (const panel of root.querySelectorAll(".marketDetail details[data-research-panel]"))
      if (panels.has(panel.dataset.researchPanel)) panel.open = panels.get(panel.dataset.researchPanel);
  }
  if (focusRoot) {
    const target = [...focusRoot.querySelectorAll("button,input,select,summary,a")]
      .find(element => focusKey(element) === key && !element.closest("[hidden]"));
    const fallback = root.querySelector('.ranges [aria-pressed="true"]');
    (target || fallback)?.focus({ preventScroll: true });
    if (caret !== null && target instanceof HTMLInputElement) target.setSelectionRange(caret, selectionEnd);
  }
  scrollTo({top:y,behavior:"instant"});
}

async function checkVisibleStats() {
  if (document.hidden || !navigator.onLine) return;
  const profile = selectedProfile;
  if ($("profile").classList.contains("active") && profile?.nflData &&
      Date.now() - profile.nflData.historyChecked >= historyTTL) {
    if (await refreshHistory(profile) && selectedProfile === profile &&
        $("profile").classList.contains("active")) redrawHistory();
  } else if ($("home").classList.contains("active") && Date.now() - pulseChecked >= historyTTL &&
      !$("homeSearch").value && document.activeElement !== $("homeSearch")) {
    updatePulse();
    renderBoard();
  }
}
document.addEventListener("visibilitychange", checkVisibleStats);
window.addEventListener("online", checkVisibleStats);
setInterval(checkVisibleStats, 60000);
