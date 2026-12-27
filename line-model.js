// A projected stat is in the player's units. Never turn it into a win percentage.
const lineModel = (() => {
  const version = "pe2.0",
    snapshots = new Map();
  const matchupTimers = new WeakMap();
  async function load(league) {
    if (!["NBA", "NFL"].includes(league)) return;
    const old = snapshots.get(league);
    if (old?.until > Date.now()) return old.pending;
    const entry = { until: Date.now() + 300000 };
    snapshots.set(league, entry);
    entry.pending = localJSON("ehr-v2/" + league.toLowerCase())
      .then((data) => {
        if (
          data.version !== version ||
          data.league !== league.toLowerCase() ||
          !Array.isArray(data.rows) ||
          !data.markets
        )
          throw Error();
        entry.data = data;
        return data;
      })
      .catch(() => {
        entry.until = Date.now() + 15000;
      });
    return entry.pending;
  }
  // The schedule has no per-player logs. A roster listing can include a DNP.
  // Older indexes only confirm the last played date for players who appeared.
  function historyIndex(index) {
    const players = new Map();
    for (const p of index.players) {
      players.set(p.id, players.has(p.id) ? null : p);
    }
    return players;
  }
  function currentRecord(r, index) {
    if (!index) return true;
    const player = index.get(r.id);
    if (!player || !player.records || player.last_recorded_team !== r.team) return false;
    const last = player.lastPlayedDate || (player.playedLastListing && player.last_date);
    return !last || last === r.through;
  }
  function eligible(r, league, data, index) {
    const now = Date.now(),
      start = Date.parse(r.start),
      issued = Date.parse(r.issued);
    return (
      r.version === version &&
      currentRecord(r, index) &&
      r.league === league.toLowerCase() &&
      data.markets[r.market]?.released === true &&
      issued <= now &&
      now < start &&
      start - issued <= 86400000 &&
      !("actual" in r) &&
      r.through < r.date &&
      r.date > data.markets[r.market].through &&
      r.home !== r.away &&
      [r.home, r.away].includes(r.team) &&
      r.opp === (r.team === r.away ? r.home : r.away) &&
      [r.estimate, r.low, r.high, r.median, r.variance].every(
        Number.isFinite,
      ) &&
      r.low <= r.median &&
      r.median <= r.high &&
      (league !== "NFL" || designation(r.id, r.team, { league, date:r.date, away:r.away, home:r.home })?.status !== "Out")
    );
  }
  function context(d, league) {
    const event = d.propEvent || d.selectedGame;
    return {
      playerId: league + "-" + d.id,
      matchup: event ? eventLabel(event) : undefined,
    };
  }
  function project(games, market, start, format, ref = {}) {
    const league = ref.playerId?.split("-")[0],
      entry = snapshots.get(league);
    const data = entry?.until > Date.now() ? entry.data : null;
    if (
      format === "binary" ||
      ["double_double", "triple_double", "anytime_td"].includes(market)
    )
      return { reason: "Yes/no market · no numeric line to project." };
    if (!data) return { reason: "EHR data unavailable." };
    const test = data.markets[market];
    if (test?.released !== true)
      return {
        reason: test?.n
          ? "Projection withheld · model checks did not pass."
          : "Insufficient data for this market.",
      };
    if (games.length < 10)
      return { reason: "Fewer than 10 prior regular-season games." };
    const rows = data.rows.filter(
      (r) =>
        r.market === market &&
        league + "-" + r.id === ref.playerId &&
        (ref.matchup === undefined || ref.matchup === eventLabel(r)) &&
        eligible(r, league, data),
    );
    const r = rows[0];
    if (
      rows.length !== 1 ||
      (ref.event && !ref.matchup) ||
      games.length < 10 ||
      games[0].date !== r.through ||
      games[0].date < start ||
      games[0].team !== r.team ||
      games
        .slice(0, 10)
        .some(
          (g, i) =>
            !Number.isFinite(g.stats[market]) ||
            (i > 0 && games[i - 1].date <= g.date),
        )
    )
      return {
        reason:
          "No matching pregame projection · check the game and latest records.",
      };
    const season = games
      .filter((g) => g.date >= start)
      .map((g) => g.stats[market])
      .filter(Number.isFinite);
    return {
      ...r,
      count: test.n,
      mae: test.mae,
      recent: games.slice(0, 5).map((g) => g.stats[market]),
      season: average(season),
      seasonN: season.length,
    };
  }
  function rates(bins, line) {
    if (!Array.isArray(bins) || !Number.isFinite(line)) return;
    let Over = 0,
      Under = 0,
      Push = 0;
    for (const pair of bins) {
      if (!Array.isArray(pair) || pair.length !== 2) return;
      const [v, n] = pair;
      if (!Number.isSafeInteger(v) || !Number.isSafeInteger(n) || n < 1) return;
      if (v > line) Over += n;
      else if (v < line) Under += n;
      else Push += n;
    }
    if (Over + Under + Push !== 200) return;
    return { Over: Over / 200, Under: Under / 200, Push: Push / 200 };
  }
  function hit(model, p) {
    if (!p || !Number.isFinite(model?.estimate)) return;
    const mass = rates(model.bins, p.line);
    const test = snapshots.get(model.league.toUpperCase())?.data?.markets[
      model.market
    ];
    if (
      !mass ||
      test?.probabilityReleased !== true ||
      !test.validatedLines?.includes(p.line) ||
      !["Over", "Under"].includes(p.side)
    )
      return;
    return (100 * mass[p.side]).toFixed(1) + "%";
  }
  function distribution(model) {
    const plot = disclosure("PE Projection · Outcome distribution");
    plot.append(
      node(
        "p",
        "Model outcomes · 200 equally weighted scenarios. Longest bar marks the most frequent result.",
      ),
    );
    for (const [value, count] of model.bins) {
      const bar = node("meter");
      bar.style.width = "100%";
      bar.max = Math.max(...model.bins.map((pair) => pair[1]));
      bar.value = count;
      bar.setAttribute("aria-label", value + " · " + count + " of 200");
      const row = node("div", null, "linePair");
      row.append(node("span", value + " · " + count + "/200"), bar);
      plot.append(row);
    }
    return plot;
  }
  // Published forecasts already passed the historical sample checks. This
  // schedule view has no individual game log. Recheck eligibility at display.
  async function matchup(panel, league, date, teams) {
    const [data, index] = await Promise.all([
      load(league),
      league === "NBA" ? localJSON("nba/index").then(historyIndex).catch(() => new Map()) : null,
    ]);
    if (!panel.isConnected || !panel.open) return;
    const existing = panel.querySelector(":scope > .matchProjections");
    const rows = (data?.rows || []).filter(r =>
      r.date === date && teams.includes(r.away) && teams.includes(r.home) &&
      eligible(r, league, data, index)
    );
    if (existing) clearTimeout(matchupTimers.get(existing));
    if (!rows.length) {
      existing?.remove();
      return;
    }
    const list = existing || disclosure("");
    list.classList.add("matchProjections");
    const summary = list.firstElementChild;
    const paint = () => {
      clearTimeout(matchupTimers.get(list));
      if (!panel.open || !panel.isConnected) return;
      const current = rows.filter(r => eligible(r, league, data, index));
      summary.textContent = "PE Projections (" + current.length + ")";
      list.replaceChildren(summary);
      if (!current.length) return list.remove();
      // Eligibility changes at kickoff even while the user leaves the sheet open.
      const deadline = Math.min(...current.map(r => Date.parse(r.start)));
      matchupTimers.set(list, setTimeout(paint, Math.max(1, deadline - Date.now())));
      if (!list.open) return;
      const fragment = document.createDocumentFragment();
      for (const r of current)
        fragment.append(node("p", r.team + " · " + r.name + " · " +
          marketLabel(r.market) + " " + fmt(r.estimate)));
      list.append(fragment);
    };
    list.ontoggle = paint;
    if (!existing) panel.append(list);
    paint();
  }
  function history(games, day) {
    const today = new Date().toLocaleDateString("sv-SE", {
      timeZone: "America/New_York",
    });
    return games.filter((g) => g.date < today && (!day || g.date < day));
  }
  function fmt(n) {
    return String(+n.toFixed(2));
  }
  function difference(estimate, line) {
    const d = +(estimate - line).toFixed(2);
    return d === 0
      ? "At the line"
      : Math.abs(d) + (d > 0 ? " above" : " below") + " the line";
  }
  function tile(label, value, note) {
    const item = node("div");
    item.append(node("span", label), node("b", value), node("small", note));
    return item;
  }
  function card(model, p, book, stats) {
    const root = node("section", null, "lineMatch");
    root.setAttribute(
      "aria-label",
      "PropEdge projection and sportsbook comparison",
    );
    const pair = node("div", null, "linePair");
    const ok = Number.isFinite(model.estimate);
    const line = p && p.format !== "binary" ? thresholdLabel(p) : null;
    pair.append(
      tile(
        "PE Projection",
        ok ? fmt(model.estimate) : "—",
        "PropEdge · stat units",
      ),
      tile(
        book
          ? p.book
          : !p?.book
            ? "Book line"
            : stats
              ? "Saved line"
              : Date.parse(p.expiresAt) > Date.now()
                ? p.book
                : p.book + " · Last verified",
        line || (p ? sideLabel(p) : "—"),
        p ? (p.format === "binary" ? "Yes / No" : sideLabel(p)) : "Unavailable",
      ),
    );
    root.append(pair);
    if (p)
      root.append(
        node(
          "small",
          "PE EHR · " +
            (hit(model, p) || "Unavailable · line probabilities unvalidated"),
        ),
      );
    if (ok) {
      if (line)
        root.append(
          node(
            "b",
            difference(
              model.estimate,
              p.format === "milestone" ? p.line + 0.5 : p.line,
            ),
            "lineGap",
          ),
        );
      root.append(
        node("p", "Last 5 · " + model.recent.map(fmt).join(" / ")),
        node(
          "small",
          "Season avg " + fmt(model.season) + " · " + model.seasonN + " games",
        ),
      );
      const detail = disclosure(
        "How we projected it",
        node(
          "p",
          "PE Projection " +
            version +
            " · " +
            eventLabel(model) +
            (model.method === "baseline/L20"
              ? " · Calibrated recent average (20 games, 10 if incomplete)"
              : " · Regularized regression") +
            " · records through " +
            model.through +
            ". We estimate the stat independently of the book line. The spread reflects recent variability. Average miss " +
            fmt(model.mae) +
            " across " +
            model.count +
            " later player games in this market.",
        ),
        node(
          "p",
          "Middle 80% range " +
            fmt(model.low) +
            " to " +
            fmt(model.high) +
            " · median " +
            fmt(model.median) +
            " · variance " +
            fmt(model.variance) +
            ". Results can fall outside this range.",
        ),
        node(
          "small",
          "Experimental · Gains over season averages may be chance. Assumes participation. Starting role and playing time unconfirmed. Frozen " +
            new Date(model.issued).toLocaleString(),
        ),
      );
      root.append(detail);
    } else root.append(node("small", model.reason));
    if (stats) {
      const comparison = node("div", null, "linePair");
      const pct = (n) => (n * 100).toFixed(1) + "%";
      comparison.append(
        tile(
          "Past hit rate",
          stats.decisions ? pct(stats.hits / stats.decisions) : "—",
          stats.decisions
            ? stats.hits + "/" + stats.decisions + " decided · L20"
            : "No decisions",
        ),
        tile(
          book ? "Book implied at " + priceText(p.price) : "Book price",
          book ? pct(book.rate) : "—",
          book ? "Includes margin" : "Unavailable",
        ),
      );
      root.append(comparison);
      if (book?.fair != null)
        root.append(
          node(
            "small",
            "With margin removed · " +
              pct(book.fair) +
              " for " +
              pickLabel(p) +
              " from both prices at this line.",
          ),
        );
      root.append(
        node(
          "small",
          "Past hits exclude ties. Book odds show the break-even rate.",
        ),
      );
    }
    return root;
  }
  return {
    version,
    eligible,
    historyIndex,
    rates,
    hit,
    load,
    context,
    distribution,
    matchup,
    project,
    history,
    fmt,
    difference,
    card,
  };
})();
