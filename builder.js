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
  // Session only. Revalidate the selected line against fresh offers on every draw.
  const views = new Map();
  function current(game) {
    const key = [game.league, game.date, game.away, game.home].join("/");
    if (!views.has(key)) {
      if (views.size >= 12) views.delete(views.keys().next().value);
      views.set(key, {
        key,
        team: "",
        position: "",
        unit: "",
        query: "",
        choice: "",
        category: "",
        fresh: false,
      });
    }
    return views.get(key);
  }
  function switchTeam(game, id) {
    const s = current(game);
    s.team = id;
    s.fanOnly = false;
    s.choice = "none";
    s.activeKey = "";
    s.category = "";
    s.query = "";
    s.unit = s.position = "";
    for (const b of document.querySelectorAll(".slateTeams button"))
      b.setAttribute("aria-pressed", String(b.dataset.team === id));
    rosterPanel?.syncTeam?.(id);
    drawBooks($("builderLab"), liveBooks());
    if (s.byPlayer && !$("builderLab").querySelector(".commonProps select"))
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
  function role(q) {
    const meta = rosters.get(q.league || "NFL")?.get(q.team + ":" + q.player);
    return positions(meta, q.league || "NFL")[0];
  }

  // Stick to the entire panel, rather than the short-lived filter form.
  function shortcuts(panel, keys, market, position, redraw) {
    if (!keys.length) return;
    const tray = node("div", null, "marketRail");
    const chips = node("div", null, "guidedStats");
    chips.setAttribute("role", "group");
    chips.setAttribute("aria-label", "Quick markets");
    const common = new Set(commonMarkets(sport, position));
    const priority = keys.filter(k => common.has(k));
    const featured = keys.length <= 5 ? keys : priority.length ? priority : keys.slice(0, 3);
    function select(key) {
      market.value = key;
      redraw();
      const active = panel.querySelector('.guidedStat[aria-pressed="true"]');
      active?.focus({preventScroll: true});
      if (active) active.parentElement.scrollLeft = Math.max(0, active.offsetLeft - 8);
    }
    const add = (key, list) => {
      const b = action(marketLabel(key), () => select(key), "guidedStat");
      b.dataset.builderMarket = key;
      b.setAttribute("aria-pressed", String(key === market.value));
      list.append(b);
    };
    for (const key of featured) add(key, chips);
    if (market.value && !featured.includes(market.value)) add(market.value, chips);
    const more = action("All props", () => {
      const current = tray.querySelector(".marketBrowse");
      if (current) {
        current.remove();
        more.setAttribute("aria-expanded", "false");
        more.focus({preventScroll:true});
        return;
      }
      const browse = node("div", null, "marketBrowse");
      const search = node("input", null, "search");
      search.type = "search";
      search.placeholder = "Search props";
      search.setAttribute("aria-label", "Search available props");
      const matches = node("div", null, "marketMatches");
      search.oninput = () => {
        const term = search.value.trim().toLowerCase();
        matches.replaceChildren();
        for (const k of keys)
          if ((marketLabel(k) + " " + k.split("_").join(" ") +
            (k === "points_rebounds_assists" ? " PRA" : "")).toLowerCase().includes(term)) add(k, matches);
        if (!matches.childElementCount) matches.append(node("small", "No matching props."));
      };
      search.oninput();
      browse.onkeydown = (e) => {
        if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); more.click(); }
      };
      more.setAttribute("aria-expanded", "true");
      browse.append(search, matches);
      tray.append(browse);
      search.focus({preventScroll:true});
    }, "browseMarkets");
    more.setAttribute("aria-expanded", "false");
    tray.append(chips, more);
    panel.querySelector(".bookRows").before(tray);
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
        panel.querySelector('.guidedStat[aria-pressed="true"]')?.focus({preventScroll:true});
      else if (label)
        [...quick.querySelectorAll("select")]
          .find((el) => el.getAttribute("aria-label") === label)
          ?.focus({ preventScroll: true });
    }
    function choose(id, retry = false) {
      s.choice = id || "none";
      s.activeKey = "";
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
    const position = positions(selected.meta, sport)[0];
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
          s.category = s.activeKey = market.value = "";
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
      ...new Set(orderedMarkets(offers.map(q => q.market), sport, position).map(k => category(k, sport))),
    ];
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
            s.activeKey = market.value = "";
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
    const keys = orderedMarkets(offers.map(q => q.market), sport, position);
    const requested = s.activeKey;
    options(market, keys, "All available stats");
    const live = new Set(offers.filter(q => Date.parse(q.expiresAt) > now).map(q => q.market));
    const liveKey = keys.find(key => live.has(key));
    market.value = keys.includes(requested) ? requested : liveKey || keys[0] || "";
    const statMenu = menu("Select stat", "Choose a stat", [], "", (key) => {
      s.activeKey = key;
      redraw();
    });
    fillMarkets(statMenu, keys, sport, position);
    statMenu.value = market.value;
    quick.append(statMenu);
    shortcuts(panel, keys, market, position, () => {
      s.activeKey = market.value;
      redraw();
    });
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
    metadata: (league, q) => rosters.get(league)?.get(q.team + ":" + q.player),
    remember,
    shortcuts,
    role,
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

// A market is the primary view. The player directory remains available for
// less common markets and players outside the bounded matchup preview.
const marketBoard = (() => {
  const featured = {
    NBA: {points:"Points", rebounds:"Rebounds", assists:"Assists", points_rebounds_assists:"PRA", threes:"3PM"},
    NFL: {passing_yards:"Passing", rushing_yards:"Rushing", receiving_yards:"Receiving", receptions:"Rec", anytime_td:"TD"},
  };
  const meta = (g,q) => builderRoster.metadata(g.league,q);
  function starter(g,q) {
    const p = meta(g,q);
    return Number(!!(p && (g.league === "NBA" ? p.started :
      p.confirmed && p.depth?.some(d => d[2] === 1))));
  }
  function priority(g,p,market) {
    if (g.league === "NBA") return 0;
    const unit = builderRoster.category(market,g.league);
    const roles = unit === "Individual defense" ? ["LB","CB","EDGE","S","DL","DB"] :
      unit === "Kicking" ? ["K","P"] : unit === "Passing" ? ["QB","RB","WR","TE"] :
      unit === "Rushing" ? ["RB","QB"] : ["WR","TE","RB","QB"];
    const i = roles.indexOf(builderRoster.positions(meta(g,p),g.league)[0]);
    return i < 0 ? 20 : i;
  }
  // Pull prices only for a small, balanced slice of this verified catalog.
  function shortlist(game, candidates, key) {
    const sides = [game.away,game.home].map(team => candidates.filter(p=>p.team===team)
      .sort((a,b)=>priority(game,a,key)-priority(game,b,key) ||
        starter(game,b)-starter(game,a) || (meta(game,b)?.records||0)-(meta(game,a)?.records||0)));
    const ids = [];
    for (let i=0; i<Math.max(...sides.map(s=>s.length)); i++)
      for (const side of sides) if (side[i]) ids.push(side[i].player);
    return ids;
  }
  function delayed(q) {
    return q.source === "PropLine" && Date.now()-Date.parse(q.updatedAt)>=300000;
  }
  function noTransfer(q) {
    return q.source === "PropLine" && ["fanduel","draftkings"].includes(q.bookId) &&
      (!q.canLink || q.requiresSelection);
  }
  function pick(q) {
    const b = action("",()=>toggleBookPick(q),"boardPick");
    b.quote = q;
    b.dataset.side = q.side;
    b.append(node("strong",pickLabel(q))," ",node("span",priceText(q.price)));
    if (delayed(q)) b.append(" ",node("small","Delayed"));
    else if (noTransfer(q)) b.append(" ",node("small","No link"));
    return b;
  }
  function bookOrder(q) {
    return ({fanduel:1, draftkings:2, thescorebet:3})[q.bookId] || 4;
  }
  function pair(quotes) {
    const groups = new Map();
    for (const q of quotes) {
      const key = JSON.stringify([q.event,q.bookId,q.book,q.line,q.format,q.alternate]);
      if (!groups.has(key)) groups.set(key,[]);
      const rows = groups.get(key);
      let row = rows.find(r=>!r.some(p=>p.side===q.side));
      if (!row) rows.push(row=[]);
      row.push(q);
    }
    const ready = group => group.every(q=>q.source==="PropLine" && q.canLink &&
      !q.requiresSelection && ["fanduel","draftkings"].includes(q.bookId));
    return [...groups.values()].flat().map(r=>r.sort((a,b)=>a.side.localeCompare(b.side)))
      .sort((a,b)=>Number(!!a[0].alternate)-Number(!!b[0].alternate) ||
        Number(a.some(delayed))-Number(b.some(delayed)) || b.length-a.length || Number(ready(b))-Number(ready(a)) || bookOrder(a[0])-bookOrder(b[0]) || a[0].book.localeCompare(b[0].book) || a[0].line-b[0].line);
  }
  function player(g, quotes, state) {
    const [first,...more] = pair(quotes);
    const q = first[0], row = node("article",null,"boardPlayer");
    row.dataset.player = q.player;
    let inspected, expanded;
    const name = action("",()=>{
      const picked = legs.find(leg=>legMatch(leg,q));
      const selected = picked && quotes.find(candidate=>samePick(picked,candidate));
      const visible = expanded?.open && inspected;
      const sameLine = visible && selected && selected.bookId===visible.bookId &&
        selected.line===visible.line && selected.alternate===visible.alternate && selected.format===visible.format;
      openOfferChart(sameLine ? selected : visible || selected || q,name,false);
    },"boardName");
    name.dataset.player = q.player;
    name.dataset.market = q.market;
    const pos = builderRoster.role(q);
    const bio = node("span");
    bio.append(node("strong",q.playerName)," ",node("small",[teamInfo(q.team).code || q.team,
      pos !== "Other" ? pos : "",boardBook ? "" : q.book,q.alternate ? "Alt" : ""].filter(Boolean).join(" · ")));
    if (Object.hasOwn(photoYears,q.player)) name.append(portrait(q.player,q.playerName));
    name.append(bio);
    name.setAttribute("aria-label","Research "+bio.textContent);
    row.append(name,...first.map(pick));
    let model;
    if (more.length) {
      const extra = expanded = disclosure("Lines & books");
      extra.firstChild.setAttribute("aria-label","Lines & books for "+q.playerName+" · alternate lines");
      extra.className = "boardAlts";
      const id = JSON.stringify([q.event,q.player,q.market]);
      extra.open = state.expanded === id;
      function populate() {
        if (extra.childElementCount > 1) return;
        const books = [...new Set(more.map(([p])=>p.book))];
        const menu = node("select",null,"search");
        menu.setAttribute("aria-label","More sportsbooks for "+q.playerName);
        for (const book of books) menu.add(new Option(book,book));
        const identity = p => JSON.stringify([id,p.bookId,p.format,p.line,p.alternate,p.providerStart,selectionKey(p)]);
        const saved = more.find(group=>group.some(p=>identity(p)===state.inspected));
        if (saved) menu.value=saved[0].book;
        else if (books.includes(q.book)) menu.value=q.book;
        const lines = node("div",null,"boardOptions");
        const drawLines = () => {
          const groups = more.filter(([p])=>p.book===menu.value);
          lines.replaceChildren();
          const cut = node("select",null,"search");
          cut.setAttribute("aria-label","Alternate line for "+q.playerName);
          for (const [i,[p]] of groups.entries())
            cut.add(new Option(thresholdLabel(p)+(p.alternate?" · Alt":" · Main"),String(i)));
          if (saved && groups.includes(saved)) cut.value=String(groups.indexOf(saved));
          const line = node("div",null,"boardPair");
          const update = () => {
            const group = groups[Number(cut.value)];
            const picked = legs.find(leg=>legMatch(leg,q));
            inspected = group.find(p=>picked && samePick(picked,p)) || group[0];
            state.inspected = identity(inspected);
            line.replaceChildren(node("span",group[0].book+(group[0].alternate?" · Alt":"")), ...group.map(pick));
            updateBookButtons();
            showModel();
          };
          cut.onchange=update;
          if (groups.length>1) lines.append(cut);
          lines.append(line);
          update();
        };
        menu.onchange=drawLines;
        if (books.length>1) extra.append(menu);
        extra.append(lines);
        drawLines();
      }
      if (extra.open) populate();
      extra.ontoggle = () => {
        if (!extra.isConnected) return;
        if (extra.open) {
          state.expanded = id;
          populate();
          updateBookButtons();
          for (const other of $("marketBoard").querySelectorAll(".boardAlts[open]"))
            if (other!==extra) other.open=false;
          showModel();
        } else if (state.expanded === id) state.expanded = "";
      };
      row.append(extra);
    }
    const leg = bookedLeg(q);
    function showModel() {
      if (!row.isConnected || !model) return;
      for (const b of row.querySelectorAll(".boardPick")) {
        const hit = lineModel.hit(model,b.quote);
        if (hit && !b.querySelector("small")) {
          b.append(" ",node("small","EHR "+hit));
          b.setAttribute("aria-label",b.getAttribute("aria-label")+" EHR "+hit);
        }
      }
    }
    slipResearch.projected(leg).then(result=>{
      model = result;
      if (Number.isFinite(result.estimate)) {
        bio.append(" ",node("small","PE projection "+lineModel.fmt(result.estimate),"accent"));
        name.setAttribute("aria-label","Research "+bio.textContent);
      }
      showModel();
    }).catch(()=>{});
    return row;
  }

  let boardBook = "";
  function draw(game, offers) {
    const root = $("marketBoard");
    const panel = $("builderLab");
    root.hidden = !game;
    root.replaceChildren();
    panel.hidden = true;
    if (!game) return;
    const s = builderRoster.current(game), league = game.league;
    panel.hidden = !s.byPlayer;
    const now = Date.now();
    const live = offers.filter(q=>Date.parse(q.expiresAt)>now &&
      q.event===quoteEvent(q)?.id && builderRoster.category(q.market,league)!=="Team defense");
    const keys = orderedMarkets(live.map(q=>q.market),league);
    const labels = featured[league];
    const defaults = Object.keys(labels);
    const catalog=propLine.players(game);
    const key = s.stat || (catalog.length ? defaults[0] : defaults.find(k=>keys.includes(k)) || keys[0] || defaults[0]);
    const tools = node("div",null,"boardTools");
    const toggle = action(s.byPlayer ? "‹ Markets" : "By player",()=>{
      s.byPlayer=!s.byPlayer;
      drawBooks(panel,liveBooks());
      root.querySelector(".byPlayer").focus({preventScroll:true});
    },"jump byPlayer");
    toggle.setAttribute("aria-pressed",String(!!s.byPlayer));
    if (s.byPlayer) {root.append(toggle);return;}
    const nav = node("div",null,"boardMarkets");
    function select(k) {
      s.stat=k;
      s.expanded="";
      drawBooks(panel,liveBooks());
      (root.querySelector('[data-stat="'+CSS.escape(k)+'"]') || root.querySelector("select"))?.focus({preventScroll:true});
    }
    for (const k of defaults) {
      const chip = action(labels[k],()=>select(k));
      chip.dataset.stat=k;
      chip.setAttribute("aria-pressed",String(k===key));
      chip.title=marketLabel(k);
      nav.append(chip);
    }
    root.append(nav);
    const menu = node("select",null,"boardMenu");
    menu.setAttribute("aria-label","All markets");
    menu.add(new Option("All markets",""));
    if (league === "NFL") {
      for (const [label,group,k] of [["Defense","Individual defense","def_tackles_solo"],["Special teams","Kicking","field_goals"]])
        menu.add(new Option(label, "@"+(keys.find(x=>builderRoster.category(x,league)===group)||k)));
    }
    fillMarkets(menu,keys.filter(k=>!defaults.includes(k)),league,"",defaults);
    if (!keys.includes(key) && !defaults.includes(key)) menu.add(new Option(marketLabel(key),key));
    menu.value=defaults.includes(key)?"":key;
    menu.onchange=()=>select(menu.value.replace(/^@/,"")||defaults[0]);
    const filters = disclosure("Filters");
    filters.className="boardFilters";
    filters.open=!!s.options;
    filters.ontoggle=()=>{if(filters.isConnected)s.options=filters.open;};
    const book=node("select",null,"search boardBook");
    book.setAttribute("aria-label","Filter sportsbook");
    book.add(new Option("All books",""));
    for (const label of new Set(["FanDuel","DraftKings", ...live.map(q=>q.book).sort(), boardBook].filter(Boolean)))
      book.add(new Option(label,label));
    book.value=boardBook;
    book.onchange=()=>{
      boardBook=book.value;
      drawBooks(panel,liveBooks());
      root.querySelector(".boardBook").focus({preventScroll:true});
    };
    filters.append(builderRoster.controls(league,s,()=>drawBooks(panel,liveBooks())));
    if (s.unit||s.position) filters.firstChild.textContent="Filters •";
    tools.append(book,menu,filters,toggle);
    const unit = builderRoster.category(key,league);
    root.append(tools);
    const list=node("div",null,"boardRows");
    root.append(list);
    const grouped = new Map();
    for (const q of live) {
      if (q.market!==key || (s.team && s.team!==q.team) || (boardBook && boardBook!==q.book) ||
          !builderRoster.group(meta(game,q),league,s)) continue;
      const id = groupKey(q);
      if (!grouped.has(id)) grouped.set(id,[]);
      grouped.get(id).push(q);
    }
    const rows=[...grouped.values()].sort(([a],[b])=>starter(game,b)-starter(game,a) ||
      priority(game,a,key)-priority(game,b,key));
    if (rows.length) lineModel.load(league).then(data=>{
      if (!list.isConnected) return;
      const market = data?.markets?.[key];
      if (!market?.released) {
        const reason = !data ? "data unavailable" : market?.n ?
          "model checks not met" : "insufficient data";
        list.before(node("small", "PE projection unavailable · " + reason, "muted"));
      }
    });
    const rendered = rows.map(group=>player(game,group,s));
    list.append(...rendered);
    updateBookButtons();
    // Reorder only before interaction, never move a target under a pointer.
    const work = unit==="Individual defense" ? "defense_snaps" : unit==="Kicking" ? "st_snaps" : league==="NBA" ? "field_goal_attempts" : key==="passing_yards" ? "attempts" :
      key==="rushing_yards" ? "carries" : ["receiving_yards","receptions"].includes(key) ? "targets" : "offense_snaps";
    let interacted = false;
    for (const e of ["pointerdown","focusin","pointermove"]) list.addEventListener(e,()=>{interacted=true;},{once:true});
    Promise.all(rows.map(([q])=>slipResearch.workload(bookedLeg(q),work).catch(()=>null))).then(values=>{
      if (interacted || !list.isConnected || !rows.length) return;
      const order = rows.map((_,i)=>i).sort((a,b)=>starter(game,rows[b][0])-starter(game,rows[a][0]) ||
        (values[b]??-1)-(values[a]??-1));
      if (order.some((n,i)=>n!==i)) list.append(...order.map(i=>rendered[i]));
    });
    const candidates=catalog.filter(p=>(!s.team || s.team===p.team) &&
      builderRoster.group(meta(game,p),league,s));
    const ids=shortlist(game,candidates,key);
    const scope=[key,s.team,s.unit,s.position].join("/");
    const pending=propLine.preview(game,ids,scope);
    const state=propLine.coverage(league).state;
    const progress=ids.length ? propLine.previewStatus(game) : "";
    const limited=progress==="limited" || state==="rate limited";
    const notice=limited ? "Price requests paused · automatic retry shortly." :
      propLine.syncing(game) ? "Prices syncing · check again shortly." :
      progress==="partial" ? "Some player prices could not load." :
      state==="stale" ? "Prices expired · refresh to check again." :
      state==="unavailable" ? "PropLine unavailable for this league." : "";
    if (!rows.length || (notice && !pending)) {
      const msg = node("p",pending ? "Checking prices…" : notice ||
        (ids.length>8 ? "No matching lines in this group." :
        "No current "+marketLabel(key).toLowerCase()+" lines"+(boardBook||s.unit||s.team||s.position?" with these filters.":".")),"muted");
      msg.setAttribute("role","status");
      list.append(msg);
    }
    if (!pending && !limited && (ids.length>8 || progress==="partial" || (!rows.length && ids.length))) {
      const next=ids.length>8 && progress!=="partial";
      root.append(action(next ? "Next players" : "Retry prices",
        ()=>next ? propLine.preview(game,ids,scope,true) : loadBooks(true),"jump boardMore"));
    }
  }
  return {draw, commonMarkets: league => Object.entries(featured[league])};
})();
