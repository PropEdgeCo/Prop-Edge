// A projected stat is in the player's units. Never turn it into a win percentage.
const lineModel = (() => {
  function project(games, market, start, format) {
    if (
      format === "binary" ||
      ["double_double", "triple_double", "anytime_td"].includes(market)
    )
      return { reason: "Yes/no market · no numeric line to project." };
    if (!games.length || games[0].date < start)
      return { reason: "No current-season record for this matchup." };
    const values = games.map((g) => g.stats[market]);
    if (!values.some(Number.isFinite))
      return { reason: "No recorded values for this stat." };
    if (games.some((g, i) => i > 0 && games[i - 1].date <= g.date))
      return { reason: "Game dates could not be verified." };
    const model = backtest(values);
    if (!model)
      return { reason: "Needs five recent values and ten past tests." };
    if (model.mae >= model.benchmark)
      return {
        reason:
          "The five-game average did not beat the last game in past tests.",
        tests: model.count,
      };
    // Exact enumeration of historical forecast errors. No sampling noise.
    const replay = [];
    for (let i = 0; i + 5 < values.length; i++) {
      const window = values.slice(i, i + 6);
      if (!window.every(Number.isFinite)) continue;
      const result = model.estimate + window[0] - average(window.slice(1));
      const signed = /yards|epa|plus_minus|cpoe/.test(market);
      replay.push(signed ? result : Math.max(0, result));
    }
    replay.sort((a, b) => a - b);
    const season = games
      .filter((g) => g.date >= start)
      .map((g) => g.stats[market])
      .filter(Number.isFinite);
    const current = values.slice(0, 5);
    return {
      ...model,
      recent: current,
      season: average(season),
      seasonN: season.length,
      low: replay[Math.floor(replay.length * 0.1)],
      high: replay[Math.ceil(replay.length * 0.9) - 1],
    };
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
      tile("PropEdge", ok ? fmt(model.estimate) : "—", "Projected stat"),
      tile(
        book ? p.book : p?.book ? "Saved line" : "Book line",
        line || (p ? sideLabel(p) : "—"),
        p ? (p.format === "binary" ? "Yes / No" : sideLabel(p)) : "Unavailable",
      ),
    );
    root.append(pair);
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
          "We average the last five games. Across " +
            model.count +
            " past tests, the average miss was " +
            fmt(model.mae) +
            " vs " +
            fmt(model.benchmark) +
            " using the previous game alone.",
        ),
        node(
          "p",
          "Replaying past errors around this projection gives a middle 80% range of " +
            fmt(model.low) +
            " to " +
            fmt(model.high) +
            ". This describes model variation. Outcomes can fall outside it.",
        ),
        node(
          "small",
          "Experimental · No adjustment for injuries, minutes or opponent changes.",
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
  return { project, history, fmt, difference, card };
})();
