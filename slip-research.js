// Research uses normalized pick thresholds, never the formatted display label.
const slipResearch = (() => {
  const pending = new Map();
  function identity(p) {
    return JSON.stringify([
      p.playerId,
      p.event,
      p.matchup,
      p.market,
      p.format,
      p.side,
      p.line,
      p.bookId,
      p.book,
      p.price,
      p.selectionKey,
    ]);
  }
  function listing(p) {
    const parts = /^(NBA)-(\d{1,10})$|^(NFL)-(\d{2}-\d{7})$/.exec(p.playerId);
    if (
      !parts ||
      !p.market ||
      !["Over", "Under"].includes(p.side) ||
      !Number.isFinite(p.line)
    )
      return;
    return [parts[1] || parts[3], parts[2] || parts[4]];
  }
  async function history(league, id) {
    const index = await localJSON(
      league === "NBA" ? "nba/index" : "nfl/profiles/index",
    );
    const matches = index.players.filter((x) => x.id === id);
    if (matches.length !== 1) throw Error();
    const profile = await profileHistory(matches[0], league, index);
    return {
      start: profile.context?.fixtures?.[0]?.[0] || profile.season + "-08-01",
      games: profile.games
        .filter((g) => g.season_type === "REG")
        .sort((a, b) => b.date.localeCompare(a.date)),
    };
  }
  // Only cache licensed player history. Prices and injury status are read fresh.
  const histories = new Map();
  function read(p) {
    const ref = listing(p);
    if (!ref) throw Error();
    const saved = histories.get(p.playerId);
    if (saved && saved.until > Date.now()) return Promise.resolve(saved.value);
    if (!pending.has(p.playerId))
      pending.set(
        p.playerId,
        history(...ref)
          .then((value) => {
            if (histories.size >= 16)
              histories.delete(histories.keys().next().value);
            histories.set(p.playerId, { value, until: Date.now() + 60000 });
            return value;
          })
          .finally(() => pending.delete(p.playerId)),
      );
    return pending.get(p.playerId);
  }
  function fixture(p) {
    const [league] = listing(p) || [];
    const matches = bookEvents().filter(
      (e) =>
        e.id === p.event &&
        (e.league || "NFL") === league &&
        (!p.matchup || p.matchup === eventLabel(e)),
    );
    if (matches.length === 1 && matches[0].date) return matches[0];
    const rows = slates
      .get(league)
      ?.filter(
        ([date, away, home]) => eventLabel({ date, away, home }) === p.matchup,
      );
    if (rows?.length === 1) {
      const [date, away, home] = rows[0];
      return { league, date, away, home };
    }
  }
  function prior(games, p) {
    const today = new Date().toLocaleDateString("sv-SE", {
      timeZone: "America/New_York",
    });
    const day = fixture(p)?.date;
    if (!day || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return [];
    return games.filter((g) => g.date < day && g.date < today);
  }
  function count(games, p) {
    const result = grades(games, p.market, p.line);
    return {
      hits: result[p.side],
      decisions: result.n - result.Push,
      pushes: result.Push,
      missing: games.length - result.n,
    };
  }
  function interval(hits, n) {
    if (!n) return "—";
    const z = 1.95996398454,
      f = hits / n,
      scale = 1 + (z * z) / n;
    const mid = (f + (z * z) / (2 * n)) / scale;
    const radius =
      (z * Math.sqrt((f * (1 - f) + (z * z) / (4 * n)) / n)) / scale;
    return (
      Math.round(100 * (mid - radius)) +
      "–" +
      Math.round(100 * (mid + radius)) +
      "%"
    );
  }
  function implied(price) {
    if (!Number.isInteger(price) || Math.abs(price) < 100) return;
    return price > 0 ? 100 / (100 + price) : -price / (100 - price);
  }
  function bookRate(p, event) {
    if (!event?.offers || !p.bookId || legStatus(p)) return;
    const live = new Set(liveBooks());
    const exact = event.offers.filter((q) => live.has(q) && samePick(p, q));
    const rate = implied(p.price);
    if (
      exact.length !== 1 ||
      !rate ||
      !(Date.parse(exact[0].updatedAt) <= Date.now())
    )
      return;
    const other = event.offers.filter(
      (q) =>
        live.has(q) &&
        legMatch(p, q) &&
        q.bookId === p.bookId &&
        q.book === p.book &&
        q.format === p.format &&
        q.line === p.line &&
        q.side === (p.side === "Over" ? "Under" : "Over") &&
        q.updatedAt === exact[0].updatedAt &&
        !q.requiresSelection,
    );
    const opposite = other.length === 1 && implied(other[0].price);
    return {
      rate,
      fair:
        opposite && !exact[0].requiresSelection
          ? rate / (rate + opposite)
          : null,
    };
  }
  function grid(items) {
    const dl = node("dl", null, "legSamples");
    for (const [name, value] of items) {
      const cell = node("div");
      cell.append(node("dt", name), node("dd", value));
      dl.append(cell);
    }
    return dl;
  }
  function historical(out, p, games, start) {
    const recent = games.slice(0, 20);
    const stats = count(recent, p);
    const sample = recent.filter((g) => Number.isFinite(g.stats[p.market]));
    const withheld = node(
      "small",
      "PE hit probability (EHR) withheld pending validation.",
      "muted",
    );
    out.replaceChildren();
    const status = legStatus(p);
    if (status) out.append(node("small", status, "muted"));
    const event = fixture(p);
    const book = bookRate(p, event);
    const projection =
      legReport(p)?.status === "Out"
        ? { reason: "Reported out · projection unavailable." }
        : lineModel.project(games, p.market, start, p.format,p);
    out.append(lineModel.card(projection, p, book, stats));
    if (!Number.isFinite(projection.estimate) && p.format !== "binary") {
      const recentValues = recent.slice(0,5).map(g=>g.stats[p.market]).filter(Number.isFinite);
      if (recentValues.length) out.append(node("p","Past average · "+lineModel.fmt(average(recentValues))+" in "+recentValues.length+" of the last 5 games"));
    }
    const season = count(
      games.filter((g) => g.date >= start),
      p,
    );
    const seasonText = season.decisions
      ? season.hits + "/" + season.decisions
      : "—";
    out.append(
      node(
        "p",
        "Season · " +
          seasonText +
          " historical hits · " +
          season.pushes +
          " pushes · " +
          season.missing +
          " missing",
      ),
    );
    if (!sample.length) {
      out.append(
        node("p", "No matched pregame records for this stat and fixture."),
        withheld,
      );
      return;
    }
    out.append(
      node("p", "Historical hits · " + pickLabel(p)),
      grid(
        [5, 10, 15].map((n) => {
          const r = count(recent.slice(0, n), p);
          return ["L" + n, r.decisions ? r.hits + "/" + r.decisions : "—"];
        }),
      ),
      node(
        "p",
        "Last " +
          recent.length +
          " games · " +
          stats.pushes +
          " pushes · " +
          stats.missing +
          " missing · through " +
          sample[0].date,
      ),
    );
    const offer = event?.offers?.find((q) => samePick(p, q));
    const team = offer?.team;
    if (team && [event.away, event.home].includes(team)) {
      const opp = event.away === team ? event.home : event.away;
      const vs = recent.filter((g) => g.opponent === opp);
      const h = count(vs, p);
      out.append(
        node(
          "p",
          "Against " +
            opp +
            " · " +
            (h.decisions
              ? h.hits + "/" + h.decisions + " decided"
              : "no decisions") +
            " in this sample",
        ),
      );
    }
    const workload = {
      passing_yards: "attempts",
      rushing_yards: "carries",
      receiving_yards: "targets",
      receptions: "targets",
      points: "field_goal_attempts",
      threes: "three_attempts",
    }[p.market];
    if (workload)
      out.append(
        node(
          "p",
          "Avg " +
            (workload === "field_goal_attempts" ? "shot attempts" : workload) +
            " · " +
            researchSample(recent, workload) +
            " recorded",
        ),
      );
    if (offer && Number.isFinite(Date.parse(offer.updatedAt)))
      out.append(
        node(
          "small",
          "Book update · " + new Date(offer.updatedAt).toLocaleString(),
          "muted",
        ),
      );
    out.append(withheld);
    if (stats.decisions) {
      const notes = disclosure(
        "Sample limits",
        node(
          "small",
          "Historical 95% Wilson interval " +
            interval(stats.hits, stats.decisions) +
            ". Based on up to 20 appearances. Assumes independent games. Excludes pushes and missing stats. Game logs do not establish sportsbook voids or forecast the next game.",
          "muted",
        ),
      );
      notes.className = "sampleLimits";
      out.append(notes);
    }
  }
  function panel(title, label, key, draw) {
    const body = node("div");
    body.setAttribute("role", "status");
    const el = disclosure(title, body);
    el.className = "legResearch";
    el.dataset.researchKey = key;
    el.querySelector("summary").setAttribute("aria-label", label);
    let request = 0;
    el.ontoggle = async () => {
      const token = ++request;
      if (!el.open || !el.isConnected) return;
      body.textContent = "Loading recorded games…";
      try {
        const paint = await draw();
        if (token === request && el.isConnected) paint(body);
      } catch {
        if (token === request)
          body.textContent = "History unavailable. Reopen to retry.";
      }
    };
    return el;
  }
  async function projected(p) {
    const { games, start } = await read(p);
    if (legReport(p)?.status === "Out") return { reason: "Reported out" };
    return lineModel.project(prior(games, p), p.market, start, p.format,p);
  }
  async function prepare(p) {
    const { games, start } = await read(p);
    const eligible = prior(games, p);
    return (out) => historical(out, p, eligible, start);
  }
  function breakdown(p) {
    return panel(
      "EHR · Compare projection",
      "Stat breakdown for " +
        p.name +
        " " +
        pickLabel(p) +
        " · Compare projection",
      identity(p),
      () => prepare(p),
    );
  }
  function joint(picks, logs) {
    const maps = logs.map((games) => {
      const map = new Map();
      for (const g of games) {
        if (!g.date || !g.team || !g.opponent || g.team === g.opponent)
          continue;
        const key = JSON.stringify([g.date, ...[g.team, g.opponent].sort()]);
        map.set(key, map.has(key) ? null : g);
      }
      return map;
    });
    let shared = 0,
      decided = 0,
      all = 0;
    for (const key of maps[0].keys()) {
      const games = maps.map((m) => m.get(key));
      if (games.some((g) => !g)) continue;
      shared++;
      const grades = games.map((g, i) =>
        grade(g.stats[picks[i].market], picks[i].line),
      );
      if (grades.some((side) => !side || side === "Push")) continue;
      decided++;
      if (grades.every((side, i) => side === picks[i].side)) all++;
    }
    return { shared, decided, all };
  }
  function overlap(picks) {
    return panel(
      "Shared games",
      "Shared games and selection dependence",
      JSON.stringify(picks.map(identity)),
      async () => {
        const reason = (text) => (body) =>
          (body.textContent = text + " No combined probability.");
        const fixtures = picks.map(fixture);
        if (
          picks.some((p, i) => !p.event || !listing(p) || !fixtures[i]) ||
          new Set(
            picks.map((p) =>
              JSON.stringify([listing(p)[0], p.event, p.matchup]),
            ),
          ).size !== 1
        )
          return reason(
            "Different or unverified events. A shared sample is unavailable.",
          );
        if (
          new Set(
            picks.map((p) =>
              JSON.stringify([p.playerId, p.market, p.format, p.line, p.side]),
            ),
          ).size !== picks.length
        )
          return reason("Remove duplicate selections to compare.");
        const logs = await Promise.all(
          picks.map(async (p) => prior((await read(p)).games, p)),
        );
        const { shared, decided, all } = joint(picks, logs);
        if (!decided)
          return reason("No shared games with all stats recorded and decided.");
        return (body) =>
          body.replaceChildren(
            node(
              "strong",
              all + " of " + decided + " shared games cleared every pick",
            ),
            node(
              "p",
              shared +
                " common regular-season games · " +
                (shared - decided) +
                " with pushes or missing stats.",
            ),
            node(
              "small",
              "Same game date and teams, using today’s thresholds. Roles and teammates may differ. Outcomes can move together. No combined probability.",
              "muted",
            ),
          );
      },
    );
  }
  return {
    bookRate,
    async workload(p, key) {
      const values = prior((await read(p)).games, p).slice(0,5)
        .map(g => g.stats[key]).filter(Number.isFinite);
      return values.length ? average(values) : null;
    },
    async recentValues(p) {
      return prior((await read(p)).games, p).slice(0, 5)
        .map(g => g.stats[p.market]).filter(Number.isFinite);
    },
    projected,
    prepare,
    breakdown,
    count,
    implied,
    interval,
    overlap,
    joint,
  };
})();
