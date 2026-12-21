const average = (a) => a.reduce((s, x) => s + x, 0) / a.length;

function summarize(games) {
  const summaries = {};
  for (const key of new Set(games.flatMap((g) => Object.keys(g.stats)))) {
    const windows = {};
    for (const n of new Set([5, 10, 20, games.length])) {
      if (!n || n > games.length) continue;
      const a = games.slice(0, n).map((g) => g.stats[key]);
      if (!a.every(Number.isFinite)) continue;
      a.sort((x, y) => x - y);
      const mean = average(a);
      windows[n] = {
        mean,
        median: (a[Math.floor((n - 1) / 2)] + a[Math.floor(n / 2)]) / 2,
        sd: Math.sqrt(average(a.map((x) => (x - mean) ** 2))),
        min: a[0],
        max: a[n - 1],
      };
    }
    summaries[key] = windows;
  }
  return summaries;
}

function nflCombinations(stats) {
  for (const [key, parts] of [
    ["passing_rushing_yards", ["passing_yards", "rushing_yards"]],
    ["rushing_receiving_yards", ["rushing_yards", "receiving_yards"]],
    ["passing_rushing_receiving_tds", ["passing_tds", "rushing_tds", "receiving_tds"]],
  ]) {
    if (stats[key] == null && parts.every(k => Number.isFinite(stats[k])))
      stats[key] = parts.reduce((sum,k) => sum + stats[k], 0);
  }
}

let supplement;
async function expandNFL(d) {
  try {
    supplement ??= fetch("./data/nfl/context.json", {
      cache: "no-cache",
      signal: AbortSignal.timeout(12000),
    }).then((r) => r.json());
    let c = await supplement;
    if (Date.parse(c.retrieved_at) < Date.parse(d.retrieved_at)) {
      supplement = localJSON("nfl/context");
      c = await supplement;
    }
    if (c.retrieved_at !== d.retrieved_at) throw Error();
    const extra = (c.history[d.id] || []).map(
      ([date, team, opponent, venue_side, ...values]) => ({
        date,
        team,
        opponent,
        venue_side,
        season_type: "REG",
        stats: Object.fromEntries(c.markets.map((k, i) => [k, values[i]])),
      }),
    );
    for (const g of d.games) {
      const red = c.red[d.id]?.[g.date];
      if (red)
        ["red_zone_carries", "red_zone_targets"].forEach((k, i) => {
          if (Number.isFinite(red[i])) g.stats[k] = red[i];
        });
    }
    d.context = c;
    d.games.push(...extra.sort((a, b) => b.date.localeCompare(a.date)));
    if (extra.length) d.period = d.season - 1 + "–" + d.season;
  } catch {
    supplement = null;
  }
  for (const g of d.games) nflCombinations(g.stats);
  d.regular_season_summaries = summarize(d.games.filter(g => g.season_type === "REG"));
  return d;
}

function disclosure(title, ...nodes) {
  const el = document.createElement("details"),
    label = document.createElement("summary");
  el.className = "moreStats";
  label.textContent = title;
  el.append(label, ...nodes);
  return el;
}
function statTable(title, headers, rows) {
  const table = document.createElement("table");
  table.className = "statTable";
  table.setAttribute("aria-label", title);
  const head = table.createTHead().insertRow();
  for (const label of headers) {
    const th = document.createElement("th");
    th.scope = "col";
    th.textContent = label;
    head.append(th);
  }
  const body = table.createTBody();
  for (const values of rows) {
    const row = body.insertRow();
    for (const value of values) row.insertCell().textContent = value;
  }
  return table;
}
// Round only the displayed value. All thresholds use the original record.
function compactStat(value) {
  if (!Number.isFinite(value)) return "—";
  if (Number.isInteger(value)) return String(value);
  const rounded = Number(value.toFixed(3));
  return rounded === value ? String(value) : "≈" + rounded;
}
function showAverages(windows, out, tab) {
  const items = Object.entries(windows);
  if (!items.length) return;
  const strip = document.createElement("div");
  strip.className = "windows";
  for (const [n, s] of items) {
    const tile = document.createElement("article"),
      label = document.createElement("small"),
      value = document.createElement("strong");
    tile.className = "panel";
    label.textContent = "L" + n + " AVG";
    value.textContent = s.mean.toFixed(2);
    tile.append(label, value);
    strip.append(tile);
  }
  const table = statTable(
    "Distribution",
    ["Games", "Median", "SD", "Range"],
    items.map(([n, s]) => [
      "L" + n,
      s.median.toFixed(2),
      s.sd.toFixed(2),
      compactStat(s.min) + " – " + compactStat(s.max),
    ]),
  );
  out.prepend(strip);
  out.append(
    tab === "Advanced" ? table : disclosure("Median, spread & range", table),
  );
}
function hitTable(d, key, line, out, format) {
  const games = d.games.filter((g) => g.season_type === "REG");
  const rows = [];
  let partial = false;
  for (const size of new Set([5, 10, 15, 20, games.length])) {
    if (!size || size > games.length) continue;
    const { Over, Under, Push, n } = grades(games.slice(0, size), key, line);
    if (n < size) partial = true;
    rows.push([
      "Last " + size,
      n ? Over + "/" + n + " (" + ((100 * Over) / n).toFixed(1) + "%)" : "—",
      n ? Under + "/" + n : "—",
      n ? Push + "/" + n : "—",
    ]);
  }
  out.append(
    disclosure(
      "All windows · Last " + games.length,
      statTable(
        "Historical hit rates",
        ["Games", format ? "Yes" : "Over", format ? "No" : "Under", "Push"],
        rows,
      ),
    ),
  );
  if (partial)
    out.append(
      node(
        "small",
        "Some windows have incomplete metric coverage. Missing values excluded.",
      ),
    );
}
function gameRows(d, k, out) {
  const table = statTable(
    "Game log",
    ["Date", "Matchup", "Stat"],
    d.games.map((g) => [
      g.date,
      g.team +
        (g.venue_side === "away" ? " @ " : " vs ") +
        g.opponent +
        (g.season_type === "REG" ? "" : " · " + g.season_type),
      compactStat(g.stats[k]),
    ]),
  );
  for (const [i, row] of [...table.tBodies[0].rows].entries()) {
    const cell = row.cells[2],
      value = d.games[i].stats[k];
    if (cell.textContent.startsWith("≈")) {
      const toggle = node("button", cell.textContent, "exactStat");
      toggle.setAttribute(
        "aria-label",
        "Toggle exact value for " + d.games[i].date,
      );
      toggle.onclick = () => {
        toggle.textContent = toggle.textContent.startsWith("≈")
          ? String(value)
          : compactStat(value);
      };
      cell.replaceChildren(toggle);
    }
  }
  out.append(table);
}
function splitRows(d, k, out) {
  const rows = ["home", "away", "neutral"].map((side) => {
    const a = d.games
      .filter((g) => g.season_type === "REG" && g.venue_side === side)
      .map((g) => g.stats[k])
      .filter(Number.isFinite);
    return [side, a.length, a.length ? average(a).toFixed(2) : "—"];
  });
  out.append(statTable("Venue splits", ["Venue", "Recorded", "Avg"], rows));
  const games = d.games.filter((g) => g.season_type === "REG");
  const summaries = (groups) =>
    [...groups].map(([label, group]) => {
      const vals = group.map((g) => g.stats[k]).filter(Number.isFinite);
      return [
        label,
        vals.length + "/" + group.length,
        vals.length ? average(vals).toFixed(2) : "—",
      ];
    });
  const opponents = new Map();
  for (const game of games) {
    if (!opponents.has(game.opponent)) opponents.set(game.opponent, []);
    opponents.get(game.opponent).push(game);
  }
  out.append(
    disclosure(
      "By opponent",
      statTable(
        "Opponent averages",
        ["Opponent", "Recorded", "Avg"],
        summaries(opponents),
      ),
    ),
  );
  if (d.credit) {
    // Games between player appearances, independent of team scheduling or DNPs.
    const rest = new Map([
      ["Next day", []],
      ["1 day off", []],
      ["2+ days off", []],
    ]);
    for (let i = 0; i < games.length - 1; i++) {
      const days =
        (Date.parse(games[i].date) - Date.parse(games[i + 1].date)) / 86400000;
      if (!Number.isInteger(days) || days < 1 || days > 30) continue;
      rest
        .get(days === 1 ? "Next day" : days === 2 ? "1 day off" : "2+ days off")
        .push(games[i]);
    }
    out.append(
      disclosure(
        "Between appearances",
        statTable("Player rest", ["Gap", "Recorded", "Avg"], summaries(rest)),
        node("small", "Regular-season appearances up to 30 days apart."),
      ),
    );
  }
}
function matchup(d, out) {
  const { fixtures, defense } = d.context;
  const team = d.lastTeam || d.games[0].team;
  const dates = fixtures.filter(([, a, h]) => a === team || h === team);
  if (!dates.length) {
    out.append("Schedule unavailable");
    return;
  }
  const select = document.createElement("select");
  select.className = "search";
  select.setAttribute("aria-label", "Scheduled opponent");
  for (const [date, a, h] of dates)
    select.add(new Option(date + " · " + a + " at " + h + " · " + gameTime({league:d.credit ? "NBA" : "NFL",date,away:a,home:h}), a === team ? h : a));
  const today = new Date().toLocaleDateString("sv-SE", {
    timeZone: "America/New_York",
  });
  const next = dates.findIndex(([date]) => date >= today);
  select.selectedIndex = next < 0 ? dates.length - 1 : next;
  const info = document.createElement("div");
  select.onchange = () => {
    const opp = select.value;
    const rows = (d.credit ? ["Points"] : ["Pass yds (gross)", "Rush yds"]).map(
      (label, i) => {
        const means = Object.fromEntries(
          Object.entries(defense || {}).flatMap(([t, games]) => {
            const values = games.map((g) => g[i]);
            return values.length && values.every(Number.isFinite)
              ? [[t, average(values)]]
              : [];
          }),
        );
        if (!Number.isFinite(means[opp])) return [label, "—", "—"];
        const values = Object.values(means);
        return [
          label,
          means[opp].toFixed(1),
          "#" +
            (1 + values.filter((x) => x < means[opp]).length) +
            "/" +
            values.length,
        ];
      },
    );
    info.replaceChildren(
      statTable(opp + " defense", [opp + " allowed", "Per game", "Rank"], rows),
    );
    const note = document.createElement("small");
    note.textContent =
      (defense?.[opp]?.length || 0) +
      " games · season to date, including later results";
    info.append(note);
  };
  out.append("Matchup · " + team, select, info);
  select.onchange();
}
function researchActions(d, key, out, add, line) {
  out.append(disclosure("Walk-forward test","EHR compares pregame estimates against later games, the previous game, recent form and the season average. Historical hit counts describe past games only.",ehr.shortcut(selectedProfile.league,"Check model results",key)));
}
if (typeof module !== "undefined") module.exports = { summarize };

function sideLabel(q) {
  if (q.format === "binary" || q.format === "milestone")
    return q.side === "Under" ? "No" : "Yes";
  return q.side || "Over";
}
function thresholdLabel(q) {
  return q.format === "binary"
    ? "Yes / No"
    : q.format === "milestone"
      ? q.line + 0.5 + "+"
      : String(q.line);
}
function pickLabel(q) {
  if (q.format === "binary") return sideLabel(q);
  if (q.format === "milestone")
    return (q.side === "Under" ? "No · " : "") + thresholdLabel(q);
  return sideLabel(q) + " " + q.line;
}
function marketLabel(key) {
  const period = key.match(/_(q[1-4]|h[12])$/);
  if (period)
    return period[1].toUpperCase() + " · " + marketLabel(key.slice(0, -3));
  const names = {
    double_double: "Double-double",
    triple_double: "Triple-double",
    first_basket: "First basket",
    first_field_goal: "First field goal",
    most_pra: "Most points + rebounds + assists",
    anytime_td: "Anytime TD",
    "1st_td": "First TD",
    last_td: "Last TD",
    "2plus_td": "2+ TDs",
    "3plus_td": "3+ TDs",
    "4plus_td": "4+ TDs",
    passing_rushing_receiving_tds: "Passing + rushing + receiving TDs",
    passing_tds: "Pass TDs",
    rushing_tds: "Rush TDs",
    receiving_tds: "Receiving TDs",
    points_rebounds_assists: "Points + rebounds + assists",
    points_assists: "Points + assists",
    points_rebounds: "Points + rebounds",
    rebounds_assists: "Rebounds + assists",
    threes: "Three-pointers",
    steals_blocks: "Steals + blocks",
    def_tackles_solo: "Solo tackles",
    true_shooting_pct: "True shooting %",
    effective_fg_pct: "Effective FG %",
    passing_cpoe: "Passing CPOE",
  };
  if (names[key]) return names[key];
  const label = key
    .replace(/^def_/, "")
    .replaceAll("_", " ")
    .replace(/\b(epa|wopr|racr|pacr|tds|fg)\b/g, (s) => s.toUpperCase())
    .replace(/ pct$/, " %");
  return label[0].toUpperCase() + label.slice(1);
}
// Product order is independent of provider, price, model release and JSON order.
function commonMarkets(league, position = "") {
  if (league === "NBA") return ["points", "rebounds", "assists", "points_rebounds_assists", "threes"];
  const role = String(position || "").toUpperCase().split(/[ ·/,-]/)[0];
  if (role === "QB") return ["passing_yards", "rushing_yards", "passing_tds", "completions", "attempts", "anytime_td"];
  if (["RB", "FB", "HB"].includes(role)) return ["rushing_yards", "receiving_yards", "receptions", "anytime_td", "rushing_tds", "carries"];
  if (["WR", "TE"].includes(role)) return ["receiving_yards", "receptions", "anytime_td", "receiving_tds", "rushing_yards", "targets"];
  if (["DE", "DL", "DT", "NT", "EDGE"].includes(role)) return ["def_sacks", "def_tackles_solo", "def_tackle_assists", "def_qb_hits", "def_tackles_for_loss"];
  if (["S", "FS", "SS", "CB", "DB", "LB", "OLB", "ILB", "MLB"].includes(role)) return ["def_tackles_solo", "def_tackle_assists", "def_interceptions", "def_sacks", "def_pass_defended"];
  if (role === "K") return ["field_goals", "fg_made", "kicking_points", "pat_made", "st_snaps"];
  if (role === "P") return ["punts", "punting_yards", "st_snaps"];
  if (["C", "G", "T", "OL", "OT", "OG"].includes(role)) return ["offense_snaps", "offense_pct", "st_snaps"];
  return ["passing_yards", "rushing_yards", "receiving_yards", "receptions", "anytime_td", "passing_tds", "rushing_tds", "receiving_tds"];
}
function orderedMarkets(keys, league, position) {
  const unique = new Set(keys);
  const priority = commonMarkets(league, position).filter(k => unique.delete(k));
  return [...priority, ...[...unique].sort()];
}
function fillMarkets(select, keys, league = selectedProfile.league, position = selectedProfile?.position, featured) {
  const groups = new Map();
  const main = new Set(featured || commonMarkets(league, position));
  const ordered = orderedMarkets(keys, league, position);
  for (const k of ordered) {
    let label = "Box score";
    if (/^(passing|attempts|completions|sacks_suffered)/.test(k))
      label = "Passing";
    else if (/^(rushing|carries|red_zone_carries)/.test(k)) label = "Rushing";
    else if (/^(receiving|receptions|targets|red_zone_targets)/.test(k))
      label = "Receiving";
    else if (k.startsWith("def_")) label = "Defense";
    else if (/snaps|^(offense|defense|st)_pct/.test(k)) label = "Snaps";
    else if (/share|wopr|racr|pacr/.test(k)) label = "Usage";
    else if (/points_|steals_blocks/.test(k)) label = "Combos";
    else if (/field_goal|shooting|free_throw|three_attempt|fg_pct/.test(k))
      label = "Shooting";
    if (/_(q[1-4]|h[12])$/.test(k)) label = "Periods";
    if (main.has(k)) label = "Featured";
    if (!groups.has(label)) {
      const section = document.createElement("optgroup");
      section.label = label;
      groups.set(label, section);
      select.append(section);
    }
    groups.get(label).append(new Option(marketLabel(k), k));
  }
}

// Apply the split before the lookback. Unknown venues only belong to All.
function venueFilter(games, change) {
  const group = node("div", null, "splitFilter");
  group.setAttribute("role", "group");
  group.setAttribute("aria-label", "Game location");
  for (const side of ["All", "Home", "Away"]) {
    const sample = games.filter(
      (g) => side === "All" || g.venue_side === side.toLowerCase(),
    );
    const button = action(side, () => {
      for (const child of group.children)
        child.setAttribute("aria-pressed", String(child === button));
      change(sample);
    });
    button.disabled = !sample.length;
    button.setAttribute("aria-pressed", String(side === "All"));
    group.append(button);
  }
  return group;
}
function filteredLogs(d, k, out) {
  const rows = node("div");
  function draw(games) {
    rows.replaceChildren();
    rows.append(
      node(
        "small",
        games.filter((g) => Number.isFinite(g.stats[k])).length +
          " of " +
          games.length +
          " recorded",
        "muted",
      ),
    );
    gameRows({ ...d, games }, k, rows);
  }
  out.append(venueFilter(d.games, draw), rows);
  draw(d.games);
}

function edgeBreakdown(games, key, quote, windowName, venue) {
  const rows = games.filter((g) => Number.isFinite(g.stats[key]));
  const values = rows.map((g) => g.stats[key]).sort((a, b) => a - b);
  if (!values.length) return null;
  const n = values.length;
  const median =
    (values[Math.floor((n - 1) / 2)] + values[Math.floor(n / 2)]) / 2;
  const panel = disclosure("Edge breakdown");
  panel.classList.add("edgeBreakdown");
  panel.append(
    node(
      "p",
      windowName + " · " + venue + " · " + n + "/" + games.length + " recorded",
    ),
  );
  const tiles = node("div", null, "edgeTiles");
  for (const [label, value] of [
    ["Average", average(values)],
    ["Median", median],
    ["Low", values[0]],
    ["High", values[n - 1]],
  ]) {
    const tile = node("div");
    tile.append(node("small", label), node("strong", compactStat(value)));
    tiles.append(tile);
  }
  panel.append(tiles);
  if (quote) {
    const { Over, Under, Push } = grades(rows, key, quote.line);
    const hits = quote.side === "Under" ? Under : Over;
    panel.append(
      node(
        "p",
        quoteLabel(quote) +
          " · " +
          hits +
          "/" +
          n +
          " hits · " +
          Push +
          " pushes",
      ),
    );
    if (!quote.format) {
      const gap = median - quote.line;
      panel.append(
        node(
          "p",
          "Median vs line · " + (gap > 0 ? "+" : "") + compactStat(gap),
        ),
      );
    }
  } else panel.append(node("p", "No current line for comparison."));
  panel.append(
    node(
      "small",
      "Historical sample only. No predictive probability or injury adjustment. Pushes stay in the sample. Missing values are excluded.",
      "muted",
    ),
  );
  return panel;
}

// Preserve the market window and report each metric's own eligible sample.
function researchSample(games, key) {
  const values = games.map((g) => g.stats[key]).filter(Number.isFinite);
  return values.length
    ? average(values).toFixed(1) + " · " + values.length + "/" + games.length
    : "—";
}

function contextFixture(d) {
  const today = new Date().toLocaleDateString("sv-SE", {
    timeZone: "America/New_York",
  });
  const game = d.selectedGame || d.propEvent;
  if (d.priorOnly || !d.lastTeam) return;
  const fixture = d.context?.fixtures?.find(
    ([date, a, h]) =>
      date >= today &&
      [a, h].includes(d.lastTeam) &&
      (!game || (date === game.date && a === game.away && h === game.home)),
  );
  if (!fixture) return;
  const [date, away, home] = fixture;
  return { date, away, home, opponent: away === d.lastTeam ? home : away };
}

function contextStatus(d, league) {
  const fixture = contextFixture(d);
  const designationRow =
    league === "NFL" && fixture && designation(d.id, d.lastTeam, fixture);
  return designationRow
    ? designationRow.status + " · " + fixture.date
    : league === "NBA"
      ? "Check NBA report"
      : "Status unconfirmed";
}

function workloadContext(d, league, key, games, windowName) {
  const group = disclosure("Workload & matchup");
  group.classList.add("workload");
  const nba = league === "NBA";
  const metrics = nba
    ? [
        ["Shot attempts", "field_goal_attempts"],
        ["Three attempts", "three_attempts"],
        ["FT attempts", "free_throw_attempts"],
      ]
    : [
        ["Pass attempts", "attempts"],
        ["Carries", "carries"],
        ["Targets", "targets"],
        ["Red-zone carries", "red_zone_carries"],
      ];
  const rows = metrics
    .filter(([, k]) => games.some((g) => Number.isFinite(g.stats[k])))
    .map(([name, k]) => [name, researchSample(games, k)]);
  if (rows.length)
    group.append(
      statTable(
        "Workload",
        ["Per game · " + windowName, "Avg · recorded"],
        rows,
      ),
    );
  const fixture = contextFixture(d);
  const split = [
    ["Home", "home"],
    ["Away", "away"],
  ].map(([name, side]) => [
    name,
    researchSample(
      games.filter((g) => g.venue_side === side),
      key,
    ),
  ]);
  if (fixture) {
    const opp = fixture.opponent;
    split.push([
      "vs " + opp,
      researchSample(
        games.filter((g) => g.opponent === opp),
        key,
      ),
    ]);
    const defense = d.context.defense?.[opp] || [];
    const categories = nba ? ["Points"] : ["Gross pass yds", "Rush yds"];
    if (defense.length) {
      const data = categories.map((title, i) => [
        title,
        researchSample(
          defense.map((row) => ({ stats: row })),
          i,
        ),
      ]);
      group.append(
        statTable(
          opp + " season defense",
          [opp + " allowed", "Avg · season"],
          data,
        ),
      );
    }
    group.append(
      node(
        "small",
        opp +
          " · " +
          fixture.date + " · " + gameTime({ ...fixture, league }) +
          " · Team defense covers all opponents. It does not measure this player's matchup.",
        "muted",
      ),
    );
  }
  group.append(
    statTable("Player splits", [marketLabel(key), "Avg · recorded"], split),
  );
  const check = action(
    "Review injury report",
    () => {
      const reports = $("profileReports");
      reports.open = true;
      reports.querySelector("summary")?.focus();
      reports.scrollIntoView({ block: "center" });
    },
    "jump",
  );
  group.append(node("small", contextStatus(d, league), "contextStatus"), check);
  return group;
}

// Definitions live beside the selected market rather than in a separate route.
function readingGuide(key, quote) {
  const definitions = {
    passing_epa:
      "Expected points added sums the changes in expected points on pass plays. It is measured in points, not yards.",
    rushing_epa:
      "Expected points added sums the changes in expected points on runs.",
    passing_cpoe:
      "Completion percentage over expected compares actual completions with the source model’s expectation.",
    targets:
      "Recorded passes intended for the player, including incompletions.",
    carries: "Recorded rushing attempts. A target is not a carry.",
    receptions: "Completed passes caught by the player.",
    field_goal_attempts:
      "Two-point and three-point field goal attempts. Free throws are excluded.",
    threes: "Made three-point shots, not attempts.",
    true_shooting_pct:
      "Scoring efficiency using points, shot attempts and an estimate of free throw possessions.",
    points_rebounds_assists:
      "Points, rebounds and assists added within the same game.",
    points: "Points scored by the player, including made free throws.",
    passing_yards:
      "Gross yards from completed passes, including yards after the catch.",
    receiving_yards:
      "Yards gained on completed catches, including yards after the catch.",
    rushing_yards:
      "Net yards on rushing attempts. Negative values are possible.",
  };
  const guide = disclosure("How to read this");
  guide.classList.add("guide3");
  if (definitions[key])
    guide.append(node("p", marketLabel(key) + " · " + definitions[key]));
  guide.append(
    node(
      "p",
      "L5, L10 and L15 use the latest 5, 10 or 15 regular-season records after the location filter. Each average uses only recorded values. A dash means unavailable.",
    ),
  );
  if (quote)
    guide.append(
      node(
        "p",
        quote.format
          ? "Yes and No use this milestone’s threshold. Check the exact market and settlement rules at the book."
          : "Over means above the line. Under means below. A tie is a push and remains in the sample. The price is the book’s payout quote.",
      ),
    );
  guide.append(
    node(
      "p",
      "A historical hit is a past result at this threshold. It does not predict the next game. Alternate lines are different thresholds, not a timeline. Opening prices are unavailable here.",
    ),
  );
  return guide;
}
