function easternStart(value) {
  if (typeof value !== "string" || !/(Z|[+-]\d\d:\d\d)$/.test(value)) return "";
  const start = new Date(value);
  if (!Number.isFinite(start.getTime())) return "";
  const zone = {timeZone: "America/New_York"};
  return start.toLocaleDateString("sv-SE", zone) + " · " +
    start.toLocaleTimeString("en-US", {...zone, hour:"numeric",minute:"2-digit"}) + " ET";
}

(() => {
  const output = $("snapshotOutput"),
    key = $("providerKey"),
    provider = $("provider");
  let requestId = 0;
  function reset() {
    requestId++;
    key.value = "";
    output.replaceChildren();
    $("snapshotLoad").disabled = false;
    $("snapshots").hidden = !["NFL", "NBA"].includes(sport);
    $("providerLink").href =
      provider.value === "odds"
        ? "https://the-odds-api.com/"
        : "https://www.balldontlie.io/";
  }
  provider.onchange = reset;
  document
    .querySelectorAll(".tab")
    .forEach((t) => t.addEventListener("click", reset));
  window.addEventListener("pagehide", reset);
  $("snapshots").ontoggle = () => {
    if (!$("snapshots").open) reset();
  };
  const line = (root, text) => {
    const p = document.createElement("p");
    p.className = "panel";
    p.textContent = text;
    root.append(p);
  };
  function scores(payload) {
    if (!Array.isArray(payload.data)) throw Error();
    return payload.data.map((g) => {
      const a = g.visitor_team?.full_name,
        h = g.home_team?.full_name;
      if (!a || !h || !g.status_state) throw Error();
      const values = [g.visitor_team_score, g.home_team_score];
      const valid =
        ["in_progress", "final"].includes(g.status_state) &&
        values.every((v) => Number.isInteger(v) && v >= 0);
      return [
        a + " at " + h,
        easternStart(g.datetime || g.date),
        g.status_state.replaceAll("_", " "),
        valid ? values.join(" – ") : "Score unavailable",
        g.time,
      ]
        .filter(Boolean)
        .join(" · ");
    });
  }
  function prices(events) {
    if (!Array.isArray(events)) throw Error();
    const rows = [];
    for (const e of events) {
      if (!e.away_team || !e.home_team) continue;
      for (const b of e.bookmakers || []) {
        const market = b.markets?.find((m) => m.key === "h2h");
        if (!market || !b.title) continue;
        const timestamp = Date.parse(market.last_update || b.last_update);
        if (!Number.isFinite(timestamp)) continue;
        const offers = market.outcomes.filter(
          (o) =>
            o.name && Number.isInteger(o.price) && Math.abs(o.price) >= 100,
        );
        if (
          ![e.away_team, e.home_team].every((t) =>
            offers.some((o) => o.name === t),
          )
        )
          continue;
        rows.push(
          [
            b.title,
            easternStart(e.commence_time),
            offers
              .map((o) => o.name + " " + (o.price > 0 ? "+" : "") + o.price)
              .join(" / "),
            "Updated " + new Date(timestamp).toLocaleString(),
          ].filter(Boolean).join(" · "),
        );
      }
    }
    return rows;
  }
  $("snapshotLoad").onclick = async () => {
    const secret = key.value.trim();
    key.value = "";
    if (!secret) {
      output.textContent = "Enter a free API key for this provider.";
      return;
    }
    const id = ++requestId;
    const nba = sport === "NBA",
      odds = provider.value === "odds";
    const day = new Date().toLocaleDateString("sv-SE", {
      timeZone: "America/New_York",
    });
    const url = odds
      ? "https://api.the-odds-api.com/v4/sports/" +
        (nba ? "basketball_nba" : "americanfootball_nfl") +
        "/odds/?bookmakers=fanduel,draftkings,espnbet&markets=h2h&oddsFormat=american&apiKey=" +
        encodeURIComponent(secret)
      : "https://api.balldontlie.io/" +
        (nba ? "" : "nfl/") +
        "v1/games?per_page=100&dates[]=" +
        day;
    output.textContent = "Fetching snapshot…";
    $("snapshotLoad").disabled = true;
    try {
      const r = await fetch(url, {
        headers: odds ? {} : { Authorization: secret },
        signal: AbortSignal.timeout(15000),
        redirect: "error",
        cache: "no-store",
        credentials: "omit",
        referrerPolicy: "no-referrer",
      });
      if (!r.ok) throw Error();
      const rows = (odds ? prices : scores)(await r.json());
      if (id !== requestId) return;
      output.textContent =
        sport +
        " · " +
        (odds ? "The Odds API · moneyline" : "BALLDONTLIE · " + day + " ET") +
        " · retrieved " +
        new Date().toLocaleString();
      if (!rows.length) line(output, "No supported records returned.");
      for (const row of rows) line(output, row);
    } catch {
      if (id === requestId)
        output.textContent =
          "Unavailable. Check the provider, free key and quota.";
    } finally {
      if (id === requestId) $("snapshotLoad").disabled = false;
    }
  };
  $("validation").ontoggle = async () => {
    if (!$("validation").open) return;
    const root = $("forwardResults");
    root.textContent = "Loading frozen estimates…";
    try {
      const { day, summary } = await localJSON("performance");
      if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || !Object.keys(summary).length)
        throw Error();
      root.replaceChildren(
        ehr.shortcut(sport,"Accuracy · Pregame tests and frozen outcomes →"),
        node("strong", "Through " + day + " UTC"),
        node(
          "p",
          "Archived v1 · Estimates frozen before the next recorded regular-season game. Same-day results and late backfills excluded.",
        ),
        node(
          "p",
          "MAE is the average absolute miss in each stat’s units. Lower is better. Baseline repeats the last game. Selected players can appear repeatedly. Small samples cannot establish an advantage or predict bet outcomes.",
          "muted",
        ),
      );
      for (const [name, r] of Object.entries(summary)) {
        const label = r.league || (name.includes("yards") ? "NFL" : "NBA");
        const card = node("section", null, "resultCard");
        root.append(card);
        card.append(node("h3", label + " · " + name.replaceAll("_", " ")));
        if (
          ![r.pending, r.excluded, r.n].every(
            (v) => Number.isSafeInteger(v) && v >= 0,
          )
        ) {
          card.append("Sample unavailable");
          continue;
        }
        card.append(
          node(
            "small",
            r.n +
              " scored · " +
              r.pending +
              " pending · " +
              r.excluded +
              " excluded",
          ),
        );
        if (!r.n) {
          card.append(node("p", "Awaiting results"));
          continue;
        }
        if (
          ![r.error, r.benchmark].every((v) => Number.isFinite(v) && v >= 0)
        ) {
          card.append("Error metrics unavailable");
          continue;
        }
        const metrics = node("dl");
        const delta = (r.error - r.benchmark) / r.n;
        for (const [title, value] of [
          ["Model MAE", r.error / r.n],
          ["Baseline MAE", r.benchmark / r.n],
          ["Difference", delta],
        ]) {
          const group = node("div");
          group.append(node("dt", title), node("dd", value.toFixed(2)));
          metrics.append(group);
        }
        card.append(
          metrics,
          node(
            "small",
            "Difference = model minus baseline. Negative favors the model.",
          ),
        );
        if (Number.isFinite(r.signed))
          card.append(
            node(
              "p",
              "Bias " +
                (r.signed / r.n).toFixed(2) +
                " · positive means overestimation",
            ),
          );
        if (
          [r.closer, r.tied, r.players].every(
            (v) => Number.isInteger(v) && v >= 0 && v <= r.n,
          ) &&
          r.closer + r.tied <= r.n
        )
          card.append(
            node(
              "p",
              r.players +
                " players · model closer " +
                r.closer +
                " · tied " +
                r.tied +
                " · baseline closer " +
                (r.n - r.closer - r.tied),
            ),
          );
        if (r.lastScored)
          card.append(node("small", "Latest game " + r.lastScored));
      }
    } catch {
      root.textContent = "Forward results unavailable.";
    }
  };
})();

(() => {
  let version = 0;
  async function scheduledCards() {
    const node = $("scheduledCards"),
      current = ++version,
      league = sport.toLowerCase();
    node.replaceChildren();
    if (!$("snapshots").open || !["nba", "nfl"].includes(league)) return;
    for (const type of ["score", "odds"]) {
      const card = document.createElement("div");
      card.className = "panel";
      const title = document.createElement("strong");
      title.textContent =
        type === "score"
          ? "BALLDONTLIE · game scores"
          : "The Odds API · selected US moneylines";
      const status = document.createElement("p");
      status.textContent = "Loading…";
      card.append(title, status);
      node.append(card);
      try {
        const r = await fetch("./data/" + league + "-" + type + ".html", {
          cache: "no-store",
          signal: AbortSignal.timeout(8000),
        });
        if (!r.ok) throw Error();
        const doc = new DOMParser().parseFromString(
          await r.text(),
          "text/html",
        );
        if (current !== version) return;
        const stamp = Date.parse(
          doc.querySelector("section time")?.textContent,
        );
        const age = Date.now() - stamp;
        if (!Number.isFinite(age) || age < 0 || age > 6 * 3600000)
          throw Error();
        const lines = doc.querySelectorAll("section p");
        status.textContent =
          "Snapshot · " +
          new Date(stamp).toLocaleString() +
          (lines.length ? " · verify before use" : " · no eligible results");
        for (const line of lines) {
          const row = document.createElement("p");
          row.textContent = line.textContent.replace(
            /^(\d{4}-\d{2}-\d{2} \d{2}:\d{2}) UTC · /,
            (prefix, stamp) => {
              const label = easternStart(stamp.replace(" ", "T") + ":00Z");
              return label ? label + " · " : prefix;
            },
          );
          card.append(row);
        }
      } catch {
        status.textContent = "No recent automatic snapshot available.";
      }
    }
  }
  $("snapshots").addEventListener("toggle", scheduledCards);
  document
    .querySelectorAll(".tab")
    .forEach((t) => t.addEventListener("click", scheduledCards));
})();

// Public snapshots only. No personal key, odds request or continuous data claim.
let trackerRequest = 0,
  trackerExpiry;
async function updateGameTracker() {
  if (document.hidden || !$("games").classList.contains("active")) return;
  const league = sport;
  const nba = league === "NBA";
  const link = $("officialGames"),
    out = $("currentScores");
  const token = ++trackerRequest;
  link.href = nba ? "https://www.nba.com/games" : "https://www.nfl.com/scores";
  link.textContent = league + " scores & box scores ↗";
  if (out.dataset.sport !== league) {
    out.dataset.sport = league;
    out.textContent = "Checking scores…";
  }
  const unavailable = () => {
    if (token === trackerRequest)
      out.textContent = "No recent scores · Check the league site";
  };
  try {
    const response = await fetch(
      "./data/" + league.toLowerCase() + "-score.html",
      { cache: "no-store", signal: AbortSignal.timeout(8000) },
    );
    if (!response.ok) throw Error();
    const doc = new DOMParser().parseFromString(
      await response.text(),
      "text/html",
    );
    if (token !== trackerRequest || league !== sport) return;
    const stamp = Date.parse(doc.querySelector("section time")?.textContent),
      age = Date.now() - stamp;
    const rows = Array.from(doc.querySelectorAll("section p"), (el) =>
      el.textContent.trim(),
    ).filter(Boolean);
    if (!rows.length || !(age >= 0 && age < 900000)) return unavailable();
    const offset = out.querySelector(".scoreRail")?.scrollLeft || 0;
    clearTimeout(trackerExpiry);
    out.replaceChildren(
      node(
        "small",
        "BALLDONTLIE · As of " +
          new Date(stamp).toLocaleTimeString("en-US", {
            hour: "numeric",
            minute: "2-digit",
            timeZoneName: "short",
          }),
      ),
    );
    const rail = node("div", null, "scoreRail");
    for (const row of rows) rail.append(node("p", row));
    out.append(rail);
    rail.scrollLeft = offset;
    trackerExpiry = setTimeout(unavailable, 900000 - age);
  } catch {
    unavailable();
  }
}
setInterval(updateGameTracker, 60000);
document.addEventListener("visibilitychange", updateGameTracker);
document
  .querySelectorAll(".tab")
  .forEach((b) => b.addEventListener("click", updateGameTracker));

// Read the same verified inventories as the app, with no extra provider polling.
function sourceAge(value, now = Date.now()) {
  const stamp = typeof value === "number" ? value : Date.parse(value);
  if (!Number.isFinite(stamp) || stamp > now) return "unknown time";
  const minutes = Math.floor((now - stamp) / 60000);
  if (minutes < 1) return "under 1 min ago";
  if (minutes < 60) return minutes + " min ago";
  return minutes < 1440
    ? Math.floor(minutes / 60) + " h ago"
    : Math.floor(minutes / 1440) + " d ago";
}
let coverageRun = 0;
async function showCoverage() {
  const panel = $("coverage"),
    league = sport,
    token = ++coverageRun;
  if (
    !panel.open ||
    !$("games").classList.contains("active") ||
    document.hidden
  )
    return;
  const grid = $("sourceGrid");
  if (grid.dataset.league !== league)
    grid.textContent = "Checking " + league + "…";
  grid.dataset.league = league;
  const path = league === "NFL" ? "nfl/profiles/index" : "nba/index";
  await Promise.all([
    Date.now() - historyChecked.get(path) < historyTTL ? null : localJSON(path).catch(() => null),
    loadBooks().catch(() => null),
    checkReports().catch(() => null),
  ]);
  if (token !== coverageRun || sport !== league || !panel.open) return;
  const feed = propLine.coverage(league);
  const fragment = document.createDocumentFragment();
  function row(title, value) {
    const item = node("div");
    item.append(node("strong", title), node("span", value));
    if (title === "Scores") item.lastChild.dataset.scores = "";
    fragment.append(item);
  }
  row(
    league + " · PropLine",
    feed.state +
      " · " +
      sourceAge(feed.at) +
      " · " +
      feed.fixtures +
      " games · " +
      feed.listings +
      " player listings",
  );
  const loaded = liveBooks().filter(
    (q) =>
      (q.league || "NFL") === league && Date.parse(q.updatedAt) <= Date.now(),
  );
  for (const source of ["PropLine", "The Odds API"]) {
    const prices = loaded.filter(
      (q) => (q.source || "The Odds API") === source,
    );
    row(
      source + " · loaded",
      prices.length
        ? new Set(prices.map((q) => q.market)).size +
            " markets · " +
            new Set(prices.map((q) => q.book)).size +
            " books · latest " +
            sourceAge(
              prices.reduce(
                (at, q) => Math.max(at, Date.parse(q.updatedAt)),
                0,
              ),
            )
        : "No current quotes loaded",
    );
  }
  const timestamp = historyDates.get(path);
  row(
    "Player stats",
    timestamp && Number.isFinite(Date.parse(timestamp))
      ? (league === "NFL" ? "Retrieved " : "Games through ") +
          timestamp.slice(0, 10) + (Date.now() - historyChecked.get(path) >= historyTTL ? " · Update unavailable" : "")
      : "Unavailable",
  );
  row("Scores", scoreSummary(league));
  const report = parseReport(availability);
  row(
    "Injuries",
    league === "NBA"
      ? "Official link only"
      : report
        ? "Week " + report.week + " · " + sourceAge(report.published)
        : "No recent report",
  );
  grid.replaceChildren(fragment);
}
$("coverage").ontoggle = showCoverage;
$("seeResults").onclick = () => {
  switchTab("projections");
  $("validation").open = true;
  $("validation").querySelector("summary").focus();
};
document
  .querySelectorAll(".tab")
  .forEach((button) => button.addEventListener("click", showCoverage));
document.addEventListener("visibilitychange", showCoverage);
setInterval(showCoverage, 60000);

function scoreSummary(league) {
  const scores = $("currentScores");
  return scores.dataset.sport === league && scores.querySelector(".scoreRail")
    ? scores.querySelector("small").textContent
    : "No recent scores loaded";
}
new MutationObserver(() => {
  const status = $("sourceGrid").querySelector("[data-scores]");
  if (status && $("coverage").open) status.textContent = scoreSummary(sport);
}).observe($("currentScores"), { childList: true });
