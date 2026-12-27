// Public, aggregate model evaluation only. No validated line-level model exists.
const ehr = (() => {
  let report,
    serial = 0;
  let modal, title, close, content, expiry;
  function initialize() {
    modal = document.createElement("dialog");
    modal.id = "ehrDialog";
    modal.setAttribute("aria-labelledby", "ehrTitle");
    const header = node("div", null, "ehrHead");
    title = node("h2");
    title.id = "ehrTitle";
    close = action("Close", () => modal.close(), "jump");
    header.append(title, close);
    content = node("div", null, "ehrContent");
    modal.append(header, content);
    document.body.append(modal);
    modal.addEventListener("close", () => {
      clearTimeout(expiry);
      serial++;
      content.replaceChildren();
    });
    modal.addEventListener("keydown", (e) => e.stopPropagation());
    modal.addEventListener("click", (e) => e.stopPropagation());
  }
  function open(label) {
    if (!modal) initialize();
    clearTimeout(expiry);
    title.textContent = label;
    content.replaceChildren();
    if (!modal.open) modal.showModal();
    modal.scrollTop = 0;
    close.focus({ preventScroll: true });
    return ++serial;
  }
  function shortcut(league, label = "EHR · Model results", key) {
    const b = action(label, () => dashboard(league, key), "jump ehrLink");
    b.setAttribute("aria-haspopup", "dialog");
    return b;
  }
  function selection(p) {
    const b = action("PE EHR · Compare", () => inspect(p), "ehrPick");
    b.setAttribute("aria-haspopup", "dialog");
    b.setAttribute(
      "aria-label",
      "Compare projected line for " +
        p.name +
        " " +
        pickLabel(p) +
        " " +
        (p.book || ""),
    );
    // Only load a preview for a rendered selection. The full panel rechecks the price.
    b.preview = () => requestAnimationFrame(async () => {
      if (
        !b.preview || !b.isConnected ||
        !b.offsetWidth ||
        p.format === "binary" ||
        !b.closest(".ehrQuote,.ehrBookActions")
      )
        return;
      try {
        delete b.preview;
        const result = await slipResearch.projected(p);
        if (!b.isConnected || !Number.isFinite(result.estimate)) return;
        const label =
          "PE Projection · " +
          lineModel.fmt(result.estimate) +
          " · PE EHR " +
          (lineModel.hit(result, p) || "—");
        b.textContent = label;
        b.setAttribute(
          "aria-label",
          label + " projected · " + p.name + " " + pickLabel(p) + " " + p.book,
        );
      } catch {
        /* Keep comparison available to retry. */
      }
    });
    b.preview();
    return b;
  }
  async function inspect(p) {
    const token = open("Projection vs line");
    const league = p.playerId?.split("-")[0];
    const body = node("div", "Loading history…", "ehrHistory");
    body.setAttribute("role", "status");
    content.append(
      node("strong", p.name),
      node("p", [p.book, pickLabel(p), p.matchup].filter(Boolean).join(" · ")),
      body,
      disclosure(
        "Can I see a predicted hit rate?",
        node(
          "small",
          "PE EHR — Unavailable. We need more verified pregame lines and results to estimate hit probability. PE Projection is the predicted stat.",
        ),
      ),
      shortcut(league, "How projections are tested →", p.market),
    );
    try {
      const paint = await slipResearch.prepare(p);
      if (token !== serial || !modal.open) return;
      paint(body);
      const remaining = Date.parse(p.expiresAt) - Date.now();
      if (remaining > 0 && remaining < 2147483646)
        expiry = setTimeout(() => {
          if (token === serial && modal.open) paint(body);
        }, remaining + 1);
    } catch {
      if (token === serial)
        body.textContent = "History unavailable for this selection.";
    }
  }
  const fmt = (n) => n.toFixed(4);
  const pct = (n) => (100 * n).toFixed(1) + "%";
  function metrics(r) {
    const section = disclosure("Advanced model scores");
    section.classList.add("ehrReport");
    const model = {
      normal: "Normal distribution",
      logistic: "Logistic regression",
      frequency: "Smoothed frequency",
      boost: "Gradient boosting",
    }[r.model];
    section.append(
      node("h3", model),
      node(
        "p",
        r.n.toLocaleString("en-US") +
          " test samples · " +
          r.players +
          " players · " +
          r.dates +
          " dates",
      ),
      node(
        "small",
        r.start +
          " – " +
          r.end +
          " · " +
          r.train +
          " training · " +
          r.validation +
          " validation",
      ),
    );
    const grid = node("dl", null, "ehrMetrics");
    for (const [key, value] of [
      ["Brier score", r.brier],
      ["Baseline Brier", r.baseline],
      ["Log loss", r.loss],
      ["Calibration error", r.gap],
    ]) {
      const item = node("div");
      item.append(node("dt", key), node("dd", fmt(value)));
      grid.append(item);
    }
    section.append(
      grid,
      node(
        "p",
        "Lower scores are better. The baseline uses smoothed hit frequency over ten appearances.",
      ),
      node(
        "small",
        "Brier difference vs baseline · 95% interval " +
          r.delta.map(fmt).join(" to ") +
          ". " +
          (r.delta[0] <= 0 && r.delta[1] >= 0
            ? "Includes zero. The advantage is uncertain."
            : "This comparison applies only to the research cutoff."),
      ),
    );
    const table = node("table", null, "ehrBins");
    table.createCaption().textContent = "Calibration on held-out games";
    const head = table.createTHead().insertRow();
    for (const label of ["Band", "N", "Model avg", "Observed"]) {
      const th = node("th", label);
      th.scope = "col";
      head.append(th);
    }
    const body = table.createTBody();
    for (const [band, n, mean, actual] of r.bins) {
      const row = body.insertRow();
      for (const value of [
        band * 10 + "–" + (band + 1) * 10 + "%",
        n,
        pct(mean),
        pct(actual),
      ])
        row.insertCell().textContent = value;
    }
    section.append(
      table,
      node(
        "small",
        "Each row compares the average model estimate with the observed over rate. N counts test cases. Empty bands are omitted.",
      ),
      node("h3", "Forward tracking"),
      node(
        "p",
        r.pending +
          " pending · 0 settled at the Dec 19, 2026 snapshot. No prospective result yet.",
      ),
      disclosure(
        "How the experiment works",
        node(
          "p",
          "The cutoff is the fifth lowest stat in ten prior games plus 0.5. It is never a sportsbook quote. The test uses strict overs and requires positive workload in at least five games.",
        ),
        node(
          "p",
          r.model === "normal"
            ? "This model uses the average and variation of the prior ten results. When variation is zero it uses smoothed frequency."
            : "The regression uses distance from the cutoff, game-to-game variation, workload change across two five-game windows, time since the last appearance and venue.",
        ),
        node(
          "p",
          "Historical injury and lineup timing, complete odds histories and verified settlement rules are missing. A player can appear repeatedly. The interval resamples dates and cannot measure uncertainty for one pick.",
        ),
      ),
      disclosure(
        "Reading the scores",
        node(
          "p",
          "Brier measures how far the chances we gave were from the results. Zero is perfect. Log loss penalizes confident mistakes. Calibration error averages the absolute model-to-observed gap across bands, weighted by sample count.",
        ),
      ),
    );
    const summary = node("div");
    const expected =
      r.bins.reduce((total, [, n, avg]) => total + n * avg, 0) / r.n;
    const hits = r.bins.reduce(
      (total, [, n, , actual]) => total + Math.round(n * actual),
      0,
    );
    summary.append(
      node("p", "Historical model test · Over"),
      node(
        "b",
        "Model average " + pct(expected) + " · Actual hits " + pct(hits / r.n),
      ),
      node(
        "p",
        hits.toLocaleString("en-US") +
          " of " +
          r.n.toLocaleString("en-US") +
          " results cleared a research line. The test line comes from past games. These results do not measure sportsbook picks.",
      ),
      section,
    );
    return summary;
  }
  async function players(league, saved = {}) {
    const token = open("EHR research");
    const choices = saved.choices || new Map();
    const active = () => modal.open && serial === token;
    const tools = node("div", null, "peTools");
    for (const l of ["NFL", "NBA"]) {
      const b = action(l, () => players(l), "jump");
      b.setAttribute("aria-pressed", String(l === league));
      tools.append(b);
    }
    tools.append(action("Accuracy", () => dashboard(league), "jump"));
    const box = node("div", "Loading upcoming games…");
    box.setAttribute("role", "status");
    content.append(tools, box);
    const nba = league === "NBA",
      sportKey = league.toLowerCase();
    const prices = loadBooks().catch(() => null);
    try {
      const [board, roster, data] = await Promise.all([
        localJSON(sportKey + "/board"),
        localJSON(nba ? "nba/index" : "nfl/roster"),
        lineModel.load(league),
      ]);
      if (!nba)
        Object.assign(
          roster,
          await localJSON("nfl/profiles/index").then(
            ({ season, retrieved_at }) => ({ season, retrieved_at }),
          ),
        );
      if (!active()) return;
      const wall = () =>
        new Date()
          .toLocaleString("sv-SE", {
            timeZone: "America/New_York",
            hour12: false,
          })
          .slice(0, 16);
      const slate = board
        .filter(
          ([day, , , a, h, time]) =>
            a == null && h == null && time && day + " " + time > wall(),
        )
        .map(([date, away, home, , , time]) => ({
          league,
          date,
          away,
          home,
          time,
        }))
        .sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
      if (!slate.length) {
        box.textContent = "No upcoming games with confirmed times.";
        return;
      }
      const control = (name, opts, old) => {
        const el = node("select", null, "search");
        el.setAttribute("aria-label", name);
        for (const [id, text] of opts) el.add(new Option(text, id));
        if (old && opts.some(([id]) => id === old)) el.value = old;
        return el;
      };
      const selectGame = control(
        "Matchup",
        slate.map((g) => [
          eventLabel(g),
          g.away + " @ " + g.home + " · " + g.date.slice(5).replace("-", "/"),
        ]),
        saved.game,
      );
      const find = node("input", null, "search");
      find.type = "search";
      find.placeholder = "Find a player";
      find.value = saved.search || "";
      find.setAttribute("aria-label", "Find a player");
      const filters = node("div", null, "peFilters"),
        feed = node("div", null, "peList");
      const status = node("small");
      status.setAttribute("role", "status");
      const more = disclosure("Team, position & stat", filters);
      more.open = !!(saved.team || saved.pos || saved.stat);
      const line = node("div", null, "peSearch");
      line.append(find, more);
      box.removeAttribute("role");
      box.replaceChildren(
        selectGame,
        line,
        status,
        node(
          "small",
          "PE EHR · Hit probability awaits line validation.",
          "peNote",
        ),
        feed,
      );
      let revision = 0,
        page = saved.page || 0;
      const loaded = new Set();
      const historyIndex = nba ? lineModel.historyIndex(roster) : null;
      function gameChanged(initial = false) {
        const g = slate.find((x) => eventLabel(x) === selectGame.value);
        const teams = [g.away, g.home];
        const pool = roster.players.filter(
          (p) =>
            p.id &&
            teams.includes(p.last_recorded_team) &&
            (nba
              ? p.last_date >= roster.season + "-10-01" && p.records > 0
              : p.confirmed && p.week === roster.week),
        );
        const positions = [
          ...new Set(pool.map((p) => p.position || "Other")),
        ].sort();
        const team = control(
          "Team",
          [["", "Both teams"], ...teams.map((t) => [t, t])],
          initial && saved.team,
        );
        const pos = control(
          "Position",
          [["", "All positions"], ...positions.map((k) => [k, k])],
          initial && saved.pos,
        );
        const keys = nba
          ? "points rebounds assists threes points_rebounds_assists points_rebounds points_assists rebounds_assists steals blocks turnovers"
          : "passing_yards attempts completions passing_tds receiving_yards receptions targets rushing_yards carries rushing_tds receiving_tds passing_rushing_receiving_tds";
        const markets = orderedMarkets(
          [...keys.split(" "), ...Object.keys(data?.markets || {})], league,
        );
        const stat = control(
          "Statistical category",
          [
            ["", "Player’s main stat"],
            ...markets.map((k) => [k, marketLabel(k)]),
          ],
          initial && saved.stat,
        );
        filters.replaceChildren(team, pos, stat);
        if (!initial) {
          page = 0;
          find.value = "";
        }
        const predictions = (data?.rows || []).filter(
          (r) =>
            eventLabel(r) === eventLabel(g) &&
            lineModel.eligible(r, league, data, historyIndex),
        );
        const main = (p) =>
          nba
            ? "points"
            : p.position === "QB"
              ? "attempts"
              : p.position === "RB"
                ? "carries"
                : {
                    WR: "receiving_yards",
                    TE: "receptions",
                    CB: "def_tackles_solo",
                    S: "def_tackles_solo",
                    LB: "def_tackles_solo",
                    DL: "def_sacks",
                    EDGE: "def_sacks",
                  }[p.position] || "";
        const fold = (t) =>
          t
            .normalize("NFD")
            .replace(/\p{M}/gu, "")
            .toLowerCase()
            .replace(/[^a-z0-9]/g, "");
        const state = () => ({
          choices,
          game: eventLabel(g),
          team: team.value,
          pos: pos.value,
          stat: stat.value,
          search: find.value,
          page,
        });
        const redraw = () => {
          page = 0;
          draw();
        };
        for (const s of [team, pos, stat]) s.onchange = redraw;
        find.oninput = () => {
          // Invalidate pending history loads and retire old targets before the debounce.
          ++revision;
          feed.replaceChildren();
          status.textContent = "Filtering players…";
          clearTimeout(expiry);
          expiry = setTimeout(redraw, 180);
        };
        async function draw() {
          if (!active()) return;
          const request = ++revision;
          clearTimeout(expiry);
          if (g.date + " " + g.time <= wall()) {
            players(league);
            return;
          }
          const current = () => active() && revision === request;
          await prices;
          if (!current()) return;
          const listed = new Set(propLine.players(g).map((p) => p.player));
          for (const q of liveBooks())
            if (matchGame(quoteEvent(q), g)) listed.add(q.player);
          const candidates = pool.filter(
            (p) =>
              (!team.value || p.last_recorded_team === team.value) &&
              (!pos.value || (p.position || "Other") === pos.value) &&
              fold(p.name).includes(fold(find.value)),
          );
          const rank = (p) =>
            (predictions.some(
              (r) =>
                r.id === p.id &&
                r.team === p.last_recorded_team &&
                (!stat.value || r.market === stat.value),
            )
              ? 100
              : 0) +
            (listed.has(p.id) ? 40 : 0) +
            (Object.hasOwn(photoYears, p.id) ? 20 : 0) +
            (main(p) === stat.value && stat.value ? 10 : 0) +
            (main(p) ? 3 : 0) +
            (p.status === "ACT" ? 1 : 0);
          candidates.sort(
            (a, b) => rank(b) - rank(a) || a.name.localeCompare(b.name),
          );
          if (page * 5 >= candidates.length) page = 0;
          const visible = candidates.slice(page * 5, page * 5 + 5);
          feed.replaceChildren();
          status.textContent = visible.length
            ? "Loading lines…"
            : "No matching players. Try another filter.";
          const slots = visible.map((p) => {
            const item = node("article", null, "peCard"),
              header = node("div", null, "pePlayer"),
              name = node("div");
            if (Object.hasOwn(photoYears, p.id))
              header.append(portrait(p.id, p.name));
            name.append(
              node("strong", p.name),
              node(
                "small",
                [
                  p.last_recorded_team,
                  p.position || "Other",
                  p.last_recorded_team === g.home
                    ? "vs " + g.away
                    : "at " + g.home,
                ].join(" · "),
              ),
            );
            header.append(name);
            const body = node("div", "Checking records…");
            item.append(header, body);
            feed.append(item);
            return { p, body };
          });
          if (!visible.length) return;
          const pager = node("div", null, "peTools");
          for (const [step, label] of [
            [-1, "Previous"],
            [1, "Next"],
          ]) {
            const b = action(
              label,
              () => {
                page += step;
                draw();
                modal.scrollTop = 0;
                selectGame.focus({ preventScroll: true });
              },
              "jump",
            );
            b.disabled =
              step < 0 ? page === 0 : (page + 1) * 5 >= candidates.length;
            pager.append(b);
          }
          if (candidates.length > 5) feed.append(pager);
          const histories = slots.map(({ p }) =>
            profileHistory(p, league, roster).catch(() => null),
          );

          const available = new Set(propLine.players(g).map((p) => p.player));
          const paths = visible
            .filter((p) => available.has(p.id) && !loaded.has(p.id))
            .map((p) => league + "/" + p.id);
          if (paths.length) {
            await loadBooks(true, true, paths).catch(() => null);
            for (const path of paths) loaded.add(path.slice(4));
          }
          const logs = await Promise.all(histories);
          if (!current()) return;
          const offers = liveBooks().filter((q) => matchGame(quoteEvent(q), g));
          const end = () => {
            if (current()) {
              loaded.clear();
              draw();
            }
          };
          let deadline = Date.now() + 60000;
          status.textContent =
            page * 5 +
            1 +
            "–" +
            (page * 5 + visible.length) +
            " of " +
            candidates.length +
            " · " +
            formatScheduleTime(g.time) +
            " · " +
            (nba ? "Last recorded teams" : "Weekly roster");
          for (const [i, { p, body }] of slots.entries()) {
            const byPlayer = offers
              .filter(
                (q) => q.player === p.id && q.team === p.last_recorded_team,
              )
              .sort(
                (a, b) =>
                  Number(a.alternate) - Number(b.alternate) ||
                  Number(b.bookId === "fanduel") -
                    Number(a.bookId === "fanduel"),
              );
            const history = lineModel.history(
              (logs[i]?.games || []).filter((x) => x.season_type === "REG"),
              g.date,
            );
            const ref = {
              playerId: league + "-" + p.id,
              matchup: eventLabel(g),
            };
            const forecasts = new Set(predictions.filter(r => r.id === p.id).map(r => r.market));
            const offered = new Set(byPlayer.map(q => q.market));
            const order = orderedMarkets([...forecasts, ...offered], league, p.position);
            const k = stat.value ||
              order.find(key => forecasts.has(key) && offered.has(key)) ||
              (forecasts.has(main(p)) && main(p)) ||
              order.find(key => forecasts.has(key)) ||
              order.find(key => offered.has(key)) ||
              main(p);
            const quotes = byPlayer.filter((q) => q.market === k);
            const model = k
              ? lineModel.project(
                  history,
                  k,
                  roster.season + "-08-01",
                  quotes[0]?.format,
                  ref,
                )
              : { reason: "No matching stat for this role." };
            const values = history
              .filter((x) => x.date >= roster.season + "-08-01")
              .map((x) => x.stats[k])
              .filter(Number.isFinite);
            const pick = control(
              p.name + " sportsbook line",
              quotes.map((q, i) => [
                String(i),
                q.book +
                  " · " +
                  pickLabel(q) +
                  " (" +
                  priceText(q.price) +
                  ")" +
                  (q.alternate ? " · Alt" : ""),
              ]),
            );
            const result = node("div");
            body.replaceChildren(
              node("b", k ? marketLabel(k) : "Other", "peMarket"),
              result,
            );
            if (quotes.length) body.append(pick);
            const foot = node("div", null, "peFoot");
            body.append(foot);
            for (const q of quotes)
              deadline = Math.min(deadline, Date.parse(q.expiresAt));
            const lookup = JSON.stringify([eventLabel(g), p.id, k]);
            const signature = (q) =>
              JSON.stringify([q.bookId, q.side, q.line, q.alternate, q.format]);
            if (choices.has(lookup)) {
              const match = quotes.findIndex((q) => signature(q) === choices.get(lookup));
              if (match < 0 && quotes.length) {
                pick.prepend(new Option("Line expired · choose again", ""));
                pick.value = "";
              } else pick.selectedIndex = match;
            }
            pick.onchange = (event) => {
              const q = quotes[pick.value],
                valid = q && liveBooks().includes(q);
              if (q && !valid) {
                end();
                return;
              }
              if (event && valid) choices.set(lookup, signature(q));
              const ok = Number.isFinite(model.estimate);
              const grid = node("div", null, "peValues");
              for (const [label, value] of [
                ["PE Projection", ok ? lineModel.fmt(model.estimate) : "—"],
                ["Book line", q ? pickLabel(q) : "—"],
                ["PE EHR", lineModel.hit(model, q) || "—"],
              ]) {
                const cell = node("div");
                cell.append(node("small", label), node("b", value));
                grid.append(cell);
              }
              result.replaceChildren(grid);
              const info = [];
              if (ok)
                info.push(
                  q && q.format !== "binary"
                    ? lineModel.difference(
                        model.estimate,
                        q.line + (q.format === "milestone" ? 0.5 : 0),
                      )
                    : "Range " + model.low + "–" + model.high,
                );
              else
                info.push(
                  !logs[i]
                    ? "History unavailable."
                    : !nba &&
                        designation(p.id, p.last_recorded_team, g)?.status ===
                          "Out"
                      ? "Reported out."
                      : model.reason.replace(/\.$/, ""),
                );
              if (values.length)
                info.push(
                  "Season avg " +
                    average(values).toFixed(1) +
                    " (" +
                    values.length +
                    " games)",
                );
              if (!q) info.push(quotes.length ? "Selected line unavailable" : "No current book line");
              result.append(node("small", info.join(" · ")));
              foot.replaceChildren(
                action(
                  "Player chart",
                  () => {
                    modal.close();
                    openRef({
                      kind: "player",
                      id: p.id,
                      league,
                      name: p.name,
                      origin: {
                        game: g,
                        page: "home",
                        predictions: state(),
                        key: k,
                        quote: q,
                        pick: q && bookedLeg(q),
                      },
                    });
                  },
                  "jump",
                ),
              );
              if (q) {
                const add = action(
                  "",
                  () => {
                    if (!liveBooks().includes(q)) {
                      end();
                      return;
                    }
                    toggleBookPick(q);
                    label();
                  },
                  "jump",
                );
                const label = () => {
                  const on = legs.some((x) => samePick(x, q));
                  add.textContent = on ? "Remove pick" : "+ Add pick";
                  add.setAttribute("aria-pressed", String(on));
                };
                label();
                foot.append(add);
              }
            };
            pick.onchange();
          }
          expiry = setTimeout(end, Math.max(200, deadline - Date.now() + 50));
        }
        draw();
      }
      selectGame.onchange = () => gameChanged();
      gameChanged(true);
    } catch {
      if (active())
        box.textContent = "Couldn’t load the schedule. Reopen to retry.";
    }
  }
  async function dashboard(league, key) {
    const token = open("Accuracy");
    const state = node("div", "Loading model results…");
    state.setAttribute("role", "status");
    content.append(
      node("div", "Projection accuracy", "ehrStatus"),
      node(
        "p",
        "No validated forecasts for hit percentages yet. Historical tests use research thresholds. Book lines are tracked separately.",
      ),
      action(
        "Find a player",
        () => {
          modal.close();
          allPlayers();
        },
        "btn",
      ),
      node("h3", "EHR · Pregame model tests"),
      disclosure("Archived v1 · research thresholds", state),
    );
    const latest = node("div", "Loading projections…");
    content.insertBefore(latest, state.parentElement);
    Promise.all([
      lineModel.load(league),
      localJSON("ehr-v2/line-study").catch(() => null),
    ]).then(([data, lines]) => {
      if (token !== serial) return;
      if (!data) {
        latest.textContent = "Projection results unavailable.";
        return;
      }
      const menu = node("select", null, "search"),
        result = node("div");
      menu.setAttribute("aria-label", "Projection market");
      for (const k of orderedMarkets(Object.keys(data.markets), league))
        menu.add(new Option(marketLabel(k), k));
      if (key && !data.markets[key])
        latest.before(
          node(
            "small",
            marketLabel(key) +
              " has no validated forecast. Explore another market below.",
          ),
        );
      menu.value = data.markets[key]
        ? key
        : league === "NBA"
          ? "points"
          : "attempts";
      menu.onchange = () => {
        const m = data.markets[menu.value];
        const audit = lines?.[league.toLowerCase()];
        const sample = audit?.markets?.[menu.value];
        const frozen = data.rows.filter(
          (r) => r.market === menu.value && r.version === lineModel.version,
        );
        const graded = frozen.filter((r) => Number.isFinite(r.error));
        const past = data.archived?.[menu.value] || {n:0, graded:0, error:0};
        const resolved = graded.length + past.graded;
        result.replaceChildren(
          node(
            "p",
            audit
              ? "Sportsbook tracking · " +
                  (sample?.selections || 0) +
                  " lines · " +
                  (sample?.graded || 0) +
                  " decided · " +
                  (sample?.pushes || 0) +
                  " pushes · " +
                  (sample?.gradedPlayerGames || 0) + " of " +
                  (sample?.playerGames || 0) + " player games resolved. Alternate lines share outcomes."
              : "Sportsbook tracking unavailable",
          ),
          node(
            "strong",
            m.method === "ridge/season-role"
              ? "PE Projection · season and recent workload"
              : m.released ? "Experimental projection" : "Projection withheld",
          ),
          node(
            "p",
            m.n
              ? "Average miss " +
                  m.mae.toFixed(3) +
                  " vs " +
                  m.season.toFixed(3) +
                  " using season averages · " +
                  m.n +
                  " later player games through " +
                  m.through +
                  "."
              : "Too little history for an independent test.",
          ),
          node(
            "small",
            "We compare against the last game, last five and season. Small differences may be due to chance.",
          ),
          node(
            "p",
            frozen.length + past.n +
              " frozen before play · " +
              resolved +
              " resolved" +
              (resolved
                ? " · average miss " +
                  (graded.reduce((sum,r)=>sum+r.error,past.error)/resolved).toFixed(2)
                : ""),
          ),
        );
      };
      menu.onchange();
      latest.replaceChildren(menu, result);
    });
    const picks = legs.filter(
      (p) => p.playerId?.startsWith(league + "-") && p.market && p.book,
    );
    if (picks.length) {
      const list = node("div");
      list.append(node("strong", "Your slip"));
      for (const p of picks)
        list.append(
          action(
            p.name + " · " + pickLabel(p) + " · " + p.book,
            () => inspect(p),
            "jump",
          ),
        );
      content.insertBefore(list, content.querySelector(".btn"));
    }
    try {
      report ??= localJSON("ehr-validation");
      const data = await report;
      if (token !== serial || !modal.open) return;
      const menu = node("select", null, "search");
      menu.setAttribute("aria-label", "EHR sport and market");
      for (const [id] of Object.entries(data)) {
        const [sport, key] = id.split("/");
        menu.add(
          new Option(sport.toUpperCase() + " · " + marketLabel(key), id),
        );
      }
      const prefix = league.toLowerCase() + "/";
      const exact = prefix + key;
      if (key && !data[exact])
        state.parentElement.insertBefore(
          node(
            "small",
            "No experiment for " +
              marketLabel(key) +
              ". Showing another market.",
          ),
          state,
        );
      menu.value = data[exact]
        ? exact
        : Object.keys(data).find((id) => id.startsWith(prefix));
      const results = node("div");
      menu.onchange = () => results.replaceChildren(metrics(data[menu.value]));
      menu.onchange();
      state.replaceChildren(menu, results);
    } catch {
      report = undefined;
      if (token === serial)
        state.textContent = "Model report unavailable. Reopen to retry.";
    }
  }
  return { selection, shortcut, dashboard, players };
})();
