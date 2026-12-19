// Only use metadata already read by the feed adapters. Never join on display name.
const builderRoster = (() => {
  const rosters = new Map();
  function remember(league, roster) {
    const index = new Map();
    for (const p of roster.players) {
      const key = p.last_recorded_team + ":" + p.id;
      index.set(key, index.has(key) ? null : p);
    }
    rosters.set(league, index);
  }
  const units = {
    Offense: ["QB", "RB", "WR", "TE", "OL"],
    Defense: ["DL", "EDGE", "LB", "CB", "S", "DB"],
    "Special Teams": ["K", "P", "KR", "PR", "LS", "H"],
    Other: ["Other"],
  };
  const aliases = {
    FB: "RB",
    HB: "RB",
    C: "OL",
    G: "OL",
    T: "OL",
    OT: "OL",
    OG: "OL",
    LG: "OL",
    RG: "OL",
    LT: "OL",
    RT: "OL",
    NT: "DL",
    DT: "DL",
    LDT: "DL",
    RDT: "DL",
    LDE: "EDGE",
    RDE: "EDGE",
    DE: "EDGE",
    ILB: "LB",
    OLB: "LB",
    LILB: "LB",
    RILB: "LB",
    MLB: "LB",
    SLB: "LB",
    WLB: "LB",
    LCB: "CB",
    RCB: "CB",
    NB: "CB",
    SS: "S",
    FS: "S",
    PK: "K",
  };
  function positions(p, league) {
    const raw = (p?.position || "").toUpperCase().split(/\s*[\/-]\s*/);
    if (league === "NBA") {
      const groups = raw
        .map(
          (k) =>
            ({
              G: "Guard",
              GUARD: "Guard",
              PG: "Guard",
              SG: "Guard",
              F: "Forward",
              FORWARD: "Forward",
              PF: "Forward",
              SF: "Forward",
              C: "Center",
              CENTER: "Center",
            })[k],
        )
        .filter(Boolean);
      return groups.length ? [...new Set(groups)] : ["Other"];
    }
    const supported = Object.values(units).flat();
    const codes = [...raw, ...(p?.depth || []).map((r) => r[1])];
    const roles = new Set(
      codes.map((k) => aliases[k] || k).filter((k) => supported.includes(k)),
    );
    if (roles.has("CB") || roles.has("S")) roles.delete("DB");
    if (roles.has("EDGE")) roles.delete("DL");
    if (codes.some((k) => ["DE", "LDE", "RDE"].includes(k))) roles.add("DL");
    return roles.size ? [...roles] : ["Other"];
  }
  function category(market, league) {
    const key = market.replace(/_(q[1-4]|h[12])$/, "");
    if (league === "NBA") {
      if (/^(double_double|triple_double|first_|most_)/.test(key))
        return "Milestones";
      if (/^(points_|rebounds_)/.test(key)) return "Combinations";
      if (key.endsWith("rebounds")) return "Rebounds";
      if (key === "assists") return "Assists";
      if (/^(steals|blocks)/.test(key)) return "Defense";
      if (/^(points|three|two|free_throw|field_goal)/.test(key))
        return "Scoring";
      if (key === "turnovers") return "Turnovers";
    } else {
      if (/^(team_|dst|d_st)/.test(key)) return "Team defense";
      if (/^(def_|tackles)/.test(key)) return "Individual defense";
      if (/^(passing_rushing|rushing_receiving)/.test(key))
        return "Combinations";
      if (/_tds?$/.test(key)) return "Touchdowns";
      if (/^(passing|completions|attempts|longest_completion)/.test(key))
        return "Passing";
      if (/^(rushing|carries|longest_rush)/.test(key)) return "Rushing";
      if (/^(receiving|receptions|targets|longest_reception)/.test(key))
        return "Receiving";
      if (/^(kicking|field_goals|extra_points)/.test(key)) return "Kicking";
      if (key === "fumbles_lost") return "Turnovers";
    }
    return "Other";
  }
  function menu(label, first, keys, value, change) {
    const el = node("select", null, "search");
    el.setAttribute("aria-label", label);
    el.add(new Option(first, ""));
    for (const key of keys) el.add(new Option(key, key));
    el.value = value;
    el.onchange = () => change(el.value);
    return el;
  }
  function controls(league, state, draw) {
    const row = node("div", null, "rosterTools");
    const nba = league === "NBA";
    if (!nba)
      row.append(
        menu(
          "Player unit",
          "All units",
          Object.keys(units),
          state.unit,
          (id) => {
            state.unit = id;
            state.position = "";
            render();
            draw();
          },
        ),
      );
    function render() {
      row.querySelector('[aria-label="Player position"]')?.remove();
      row.append(
        menu(
          "Player position",
          "Position",
          nba
            ? ["Guard", "Forward", "Center", "Other"]
            : units[state.unit] || Object.values(units).flat(),
          state.position,
          (id) => {
            state.position = id;
            draw();
          },
        ),
      );
    }
    render();
    return row;
  }
  function group(p, league, state) {
    return positions(p, league).find(
      (k) =>
        (!state.position || state.position === k) &&
        (!state.unit || units[state.unit].includes(k)),
    );
  }
  let state = {};
  function current(game) {
    const key = [game.league, game.date, game.away, game.home].join("/");
    if (state.key !== key)
      state = {
        key,
        team: "",
        position: "",
        unit: "",
        query: "",
        choice: "",
        category: "",
        fresh: false,
      };
    return state;
  }
  function switchTeam(game, id) {
    const s = current(game);
    s.team = id;
    s.fanOnly = false;
    s.choice = "none";
    s.category = "";
    s.query = "";
    s.unit = s.position = "";
    for (const b of document.querySelectorAll(".slateTeams button"))
      b.setAttribute("aria-pressed", String(b.dataset.team === id));
    rosterPanel?.syncTeam?.(id);
    drawBooks($("builderLab"), liveBooks());
    if (!$("builderLab").querySelector(".commonProps select"))
      rosterPanel.open = true;
  }
  function teams(game) {
    const row = node("div", null, "slateTeams");
    const s = current(game);
    for (const id of [game.away, game.home]) {
      const { name, code } = teamInfo(id);
      const b = action(
        "",
        () => switchTeam(game, s.team === id ? "" : id),
        "jump",
      );
      b.dataset.team = id;
      b.setAttribute("aria-pressed", String(s.team === id));
      b.append(node("b", code, "clubCode"), node("span", name));
      row.append(b);
    }
    return row;
  }
  function draw({
    panel,
    quick,
    list,
    offers,
    extra,
    game,
    market,
    filters,
    options,
    restoring,
  }) {
    const s = current(game);
    filters.hidden = true;
    const players = new Map();
    const now = Date.now();
    for (const q of [...extra, ...offers]) {
      if (s.team && q.team !== s.team) continue;
      if (q.market && category(q.market, sport) === "Team defense") continue;
      if (!players.has(q.player))
        players.set(q.player, {
          ...q,
          meta: rosters.get(sport)?.get(q.team + ":" + q.player),
          lines: [],
          fresh: new Set(),
        });
      const p = players.get(q.player);
      if (q.market) {
        p.lines.push(q);
        if (Date.parse(q.expiresAt) > now) p.fresh.add(q.market);
      }
    }
    const pool = [...players.values()].sort((a, b) =>
      a.playerName.localeCompare(b.playerName),
    );
    function redraw() {
      const label = document.activeElement?.getAttribute("aria-label");
      const chip = document.activeElement?.classList.contains("guidedStat");
      drawBooks(panel, liveBooks());
      if (chip)
        quick.querySelector('.guidedStat[aria-pressed="true"]')?.focus();
      else if (label)
        [...quick.querySelectorAll("select")]
          .find((el) => el.getAttribute("aria-label") === label)
          ?.focus({ preventScroll: true });
    }
    function choose(id, retry = false) {
      s.choice = id || "none";
      s.fanOnly = false;
      s.category = "";
      market.value = "";
      if (
        extra.some((p) => p.player === id) &&
        !offers.some((q) => q.player === id && q.source === "PropLine") &&
        propLine.want(sport, id)
      ) {
        list.replaceChildren(node("small", "Checking lines…"));
        loadBooks(true, !retry);
        return;
      }
      redraw();
      const focus = id
        ? quick.querySelector(".jump")
        : list.querySelector(
            "[data-player='" + CSS.escape(selected?.player || "") + "']",
          );
      focus?.focus();
    }
    const selected =
      players.get(s.choice) ||
      (!s.choice && pool.length === 1 && !extra.length ? pool[0] : null);
    const playerMenu = menu("Select player", "Choose a player", [], "", choose);
    quick.append(playerMenu);
    const cards = node("div", null, "guidedPlayers");
    const count = node("small");
    count.setAttribute("role", "status");
    function render() {
      cards.replaceChildren();
      playerMenu.options.length = 1;
      const find = playerFinder(s.query);
      const groups = new Map();
      let total = 0;
      for (const p of pool) {
        const pos = group(p.meta, sport, s);
        if (
          !pos ||
          (s.fresh && !p.fresh.size) ||
          !find(p.meta || { name: p.playerName, last_recorded_team: p.team })
        )
          continue;
        const label = teamInfo(p.team).code + " · " + pos;
        if (!groups.has(label)) groups.set(label, []);
        groups.get(label).push(p);
        total++;
      }
      count.textContent =
        total +
        (total === 1 ? " player" : " players") +
        (s.fresh ? " · Loaded current lines only" : "");
      if (!total)
        cards.append(
          node(
            "small",
            "No matching players. Try another filter or browse the full roster.",
          ),
        );
      const order =
        sport === "NBA"
          ? ["Guard", "Forward", "Center", "Other"]
          : Object.values(units).flat();
      const rank = (label) => order.indexOf(label.split(" · ")[1]);
      let lastUnit;
      for (const [label, rows] of [...groups].sort(
        ([a], [b]) => rank(a) - rank(b) || a.localeCompare(b),
      )) {
        const section = node("optgroup");
        section.label = label;
        playerMenu.append(section);
        const unit = Object.keys(units).find((name) =>
          units[name].includes(label.split(" · ")[1]),
        );
        const prefix =
          unit && unit !== lastUnit && unit !== "Other" && !s.unit
            ? unit + " · "
            : "";
        cards.append(node("h4", prefix + label + " · " + rows.length));
        lastUnit = unit;
        for (const p of rows) {
          section.append(new Option(p.playerName, p.player));
          const b = action("", () => choose(p.player), "guidedPlayer");
          b.dataset.player = p.player;
          b.setAttribute("aria-expanded", "false");
          const caption = p.fresh.size
            ? p.fresh.size + " current market" + (p.fresh.size === 1 ? "" : "s")
            : p.lines.length
              ? "Expired · research only"
              : "Check lines";
          b.append(
            node("strong", p.playerName),
            node("small", caption),
            node("span", "›"),
          );
          cards.append(b);
        }
      }
      // A price may expire while the user is inspecting it. Keep the identity
      // visible in the detail view until they return to the filtered list.
      if (
        selected &&
        ![...playerMenu.options].some((o) => o.value === selected.player)
      )
        playerMenu.add(new Option(selected.playerName, selected.player));
      playerMenu.value = selected?.player || "";
    }
    render();
    if (!selected) {
      const search = node("input", null, "search");
      search.type = "search";
      search.placeholder = "Search players";
      search.setAttribute("aria-label", "Search matchup players");
      search.value = s.query;
      search.oninput = () => {
        s.query = search.value;
        render();
      };
      const label = node("label", null, "freshToggle"),
        box = node("input");
      box.type = "checkbox";
      box.checked = s.fresh;
      box.onchange = () => {
        s.fresh = box.checked;
        render();
      };
      label.append(box, "Current props only");
      quick.prepend(search, controls(sport, s, render), label);
      list.append(count, cards);
      return;
    }
    s.choice = selected.player;
    const back = action("‹ All players", () => choose(""), "jump");
    back.setAttribute("aria-expanded", "true");
    quick.prepend(back);
    offers = selected.lines;
    const feed = propLine.status(sport, selected.player);
    if (feed) quick.append(node("small", feed));
    if (!offers.length) {
      list.append(
        node("small", "No current prices."),
        action(
          "Retry player lines",
          () => choose(selected.player, true),
          "jump",
        ),
      );
      return;
    }
    // Show the entire player's current FanDuel inventory before the user
    // narrows by category. Never carry a book restriction to another player.
    const fd = offers.filter(
      (q) => q.bookId === "fanduel" && Date.parse(q.expiresAt) > now,
    );
    const fdCount = new Set(fd.map((q) => q.market)).size;
    if (!fdCount) {
      s.fanOnly = false;
      quick.append(node("small", "No current FanDuel lines in this feed"));
    } else {
      const toggle = action(
        "FanDuel · " + fdCount + (fdCount === 1 ? " market" : " markets"),
        () => {
          s.fanOnly = !s.fanOnly;
          s.category = market.value = "";
          redraw();
          quick.querySelector(".fdFilter")?.focus({ preventScroll: true });
        },
        "jump fdFilter",
      );
      toggle.setAttribute("aria-pressed", String(!!s.fanOnly));
      quick.append(toggle);
      if (s.fanOnly) offers = fd;
    }
    const categories = [
      ...new Set(offers.map((q) => category(q.market, sport))),
    ].sort();
    if (offers.some((q) => q.alternate)) categories.push("Alternate lines");
    if (!categories.includes(s.category)) s.category = "";
    if (categories.length > 1)
      quick.append(
        menu(
          "Market category",
          "All categories",
          categories,
          s.category,
          (k) => {
            s.category = k;
            market.value = "";
            redraw();
          },
        ),
      );
    if (s.category)
      offers = offers.filter((q) =>
        s.category === "Alternate lines"
          ? q.alternate
          : category(q.market, sport) === s.category,
      );
    const keys = [...new Set(offers.map((q) => q.market))].sort();
    options(market, keys, "All available stats");
    if (keys.length === 1) market.value = keys[0];
    else if (panel.dataset.autoMarket === "true" && restoring)
      market.value = "";
    panel.dataset.autoMarket = String(keys.length === 1);
    const statMenu = menu("Select stat", "Choose a stat", [], "", (key) => {
      market.value = key;
      redraw();
    });
    quick.append(statMenu);
    for (const name of categories) {
      const groupKeys = keys.filter((k) => category(k, sport) === name);
      if (!groupKeys.length) continue;
      const section = node("optgroup");
      section.label = name;
      statMenu.append(section);
      const chips = node("div", null, "guidedStats");
      for (const key of groupKeys) {
        section.append(new Option(marketLabel(key), key));
        const chip = action(
          marketLabel(key),
          () => {
            market.value = key;
            redraw();
          },
          "guidedStat",
        );
        chip.setAttribute("aria-pressed", String(key === market.value));
        chips.append(chip);
      }
      if (keys.length <= 6 || s.category)
        quick.append(node("small", name), chips);
    }
    statMenu.value = market.value;
    if (categories.includes("Individual defense"))
      quick.append(
        node("small", "Player defense only · Team D/ST unavailable"),
      );
    if (!market.value) {
      list.append(node("small", "Choose a stat to view its lines."));
      return;
    }
    return offers;
  }
  return {
    remember,
    teams,
    draw,
    current,
    switchTeam,
    group,
    controls,
    positions,
    category,
  };
})();
