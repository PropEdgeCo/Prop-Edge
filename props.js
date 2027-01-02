// The directory is still the authority for player IDs and profile navigation.
function prepareSearch(league, index) {
  const input = $("homeSearch"),
    box = $("homeMatches");
  box.replaceChildren();
  const other = league === "NBA" ? "NFL" : "NBA";
  let secondary;
  function load(name, promise) {
    return promise
      .then(({ players }) => {
        if (name === "NBA") lineupIndex(players);
        return players;
      })
      .catch(() => null);
  }
  const primary = load(league, index);
  function show(name, players, q) {
    if (!players) {
      box.append(node("p", name + " search unavailable"));
      return;
    }
    const find = playerFinder(q);
    const hits = players
      .map((p) => [p, find(p)])
      .filter(([, score]) => score > 0)
      .sort(([a, x], [b, y]) => y - x || a.name.localeCompare(b.name));
    const teams = teamHits(players, q).slice(0, 3);
    if (!teams.length && !hits.length) return;
    const go = (fn) => {
      if (sport !== name) $(name.toLowerCase() + "Load").click();
      fn();
    };
    for (const id of teams)
      box.append(
        action(
          (teamNames[id] || id) + " roster → " + name,
          () => go(() => openRef({ league: name, kind: "team", id })),
          "jump",
        ),
      );
    for (const [p] of hits.slice(0, 6)) {
      const b = action(
        "",
        () =>
          go(() =>
            openRef({
              league: name,
              kind: "player",
              name: p.name,
              id: listingId(p),
              origin: {page:"home", button:b, scroll:scrollY},
            }),
          ),
        "playerLink",
      );
      b.append(
        node("strong", p.name),
        node(
          "span",
          [name, p.last_recorded_team, p.position, lineupLabel(p, name)]
            .filter(Boolean)
            .join(" · "),
        ),
      );
      box.append(b);
    }
    if (hits.length > 6)
      box.append(
        action(
          "View all " + hits.length + " · " + name,
          () =>
            go(() => {
              $("playerSearch").value = q;
              navigate("research");
              openDirectory(name);
            }),
          "jump",
        ),
      );
  }
  let revision = 0;
  const search = async () => {
    const token = ++revision;
    const q = normalize(input.value.trim());
    box.replaceChildren();
    if (!q) return;
    box.textContent = "Searching…";
    secondary ??= load(
      other,
      localJSON(other === "NBA" ? "nba/index" : "nfl/roster"),
    );
    const current = () => input.oninput === search && revision === token;
    // A slow second index must not hold up search or steal keyboard focus.
    const first = await primary;
    if (!current()) return;
    box.replaceChildren();
    show(league, first, q);
    const pending = node("small", "Searching " + other + "…", "muted");
    box.append(pending);
    const second = await secondary;
    if (!current()) return;
    pending.remove();
    show(other, second, q);
    if (!box.children.length)
      box.textContent = "No matches · try a surname or team";
  };
  input.oninput = search;
  if (input.value) search();
  input.onkeydown = (e) => {
    if (e.isComposing) return;
    if (e.key === "Enter") box.querySelector("button")?.click();
    if (e.key === "ArrowDown") {
      e.preventDefault();
      box.querySelector("button")?.focus();
    }
  };
  box.parentElement.onkeydown = (e) => {
    if (e.key === "Escape") {
      input.value = "";
      search();
      input.focus();
    }
    if (e.target === input) return;
    if (["ArrowDown", "ArrowUp"].includes(e.key)) {
      e.preventDefault();
      const buttons = [input, ...box.querySelectorAll("button")];
      buttons[
        buttons.indexOf(e.target) + (e.key === "ArrowDown" ? 1 : -1)
      ]?.focus();
    }
  };
}
function nextMatchup(d) {
  if (d.propEvent && currentOffers(d).length) return timedEvent(d.propEvent);
  if (d.selectedGame) {
    const { away, home, date } = d.selectedGame;
    return (away === d.lastTeam ? "at " + home : "vs " + away) + " · " + date + " · " + gameTime(d.selectedGame);
  }
  const today = new Date().toLocaleDateString("sv-SE", {
    timeZone: "America/New_York",
  });
  const fixture = d.context?.fixtures?.find(
    ([date, a, h]) => date >= today && (a === d.lastTeam || h === d.lastTeam),
  );
  if (!fixture || d.priorOnly) return "Historical records";
  const [date, a, h] = fixture;
  return (a === d.lastTeam ? "at " + h : "vs " + a) + " · " + date + " · " + gameTime({league: d.credit ? "NBA" : "NFL", date, away:a, home:h});
}
function profileTabs(t) {
  const tabs = $("profileTabs");
  const focused = tabs.contains(document.activeElement) && document.activeElement.textContent;
  tabs.replaceChildren();
  const extra = ["Overview", "Splits", "Advanced"];
  const button = (label) => {
    const b = action(label, () => renderProfile(label));
    b.classList.toggle("active", label === t);
    b.setAttribute("aria-pressed", String(label === t));
    return b;
  };
  const more = action("More", () => {
    options.hidden = !options.hidden;
    more.setAttribute("aria-expanded", String(!options.hidden));
  });
  more.classList.toggle("active", extra.includes(t));
  more.setAttribute("aria-expanded", String(extra.includes(t)));
  const options = node("div", null, "moreOptions");
  options.hidden = !extra.includes(t);
  options.append(...extra.map(button));
  tabs.append(button("Props"), button("Game Log"), more, options);
  if (focused) {
    const replacement = [...tabs.querySelectorAll("button")].find(b => b.textContent === focused);
    (replacement?.closest("[hidden]") ? more : replacement)?.focus({ preventScroll: true });
  }
}
function grade(value, line) {
  if (!Number.isFinite(value) || !Number.isFinite(line)) return null;
  return value === line ? "Push" : value > line ? "Over" : "Under";
}
function grades(games, key, line) {
  const counts = { Over: 0, Under: 0, Push: 0, n: 0 };
  for (const g of games) {
    const outcome = grade(g.stats[key], line);
    if (outcome) {
      counts[outcome]++;
      counts.n++;
    }
  }
  return counts;
}
// Player offers are separate from the game moneylines.
// A provider adapter must normalize player, event, market and expiration upstream.
function currentOffers(d, now = Date.now(), ingest = false, research = false) {
  const event = d.propEvent;
  if (
    !event?.id ||
    !Array.isArray(event.offers) ||
    !(Date.parse(event.startsAt) > now)
  )
    return [];
  const offers = new Map();
  for (const q of event.offers) {
    if (
      !q ||
      q.event !== event.id ||
      q.player !== d.id ||
      (!ingest && unavailableOffer(q, event)) ||
      !q.book ||
      typeof q.book !== "string" ||
      !/^[a-z0-9_]+$/.test(q.market || "") ||
      !["Under", "Over"].includes(q.side) ||
      !Number.isFinite(q.line) ||
      !Number.isInteger(q.price) ||
      Math.abs(q.price) < 100 ||
      !(
        Date.parse(q.updatedAt) <= now &&
        (now < Date.parse(q.expiresAt) ||
          (research && Date.parse(q.expiresAt) > Date.parse(q.updatedAt)))
      )
    )
      continue;
    const key = JSON.stringify([quoteVariant(q), q.requiresSelection ? selectionKey(q) : ""]);
    if (
      !offers.has(key) ||
      Date.parse(offers.get(key).updatedAt) < Date.parse(q.updatedAt)
    )
      offers.set(key, q);
  }
  return [...offers.values()].sort(
    (a, b) =>
      Number(!!a.alternate) - Number(!!b.alternate) ||
      Number(b.bookId === "fanduel") - Number(a.bookId === "fanduel") ||
      Number(a.side === "Under") - Number(b.side === "Under"),
  );
}
let expiryTimer;
let researchMode;
function modeControl(root) {
  researchMode ??=
    readList("mode", (x) => ["Simple", "Advanced"].includes(x))[0] || "Simple";
  const label = node("label", null, "mode3");
  const select = node("select", null, "search");
  for (const item of ["Simple", "Advanced"]) select.add(new Option(item, item));
  select.value = researchMode;
  root.classList.toggle("simplePropGrid", researchMode === "Simple");
  select.onchange = () => {
    researchMode = select.value;
    persist("mode", [researchMode]);
    root.classList.toggle("simplePropGrid", researchMode === "Simple");
    for (const panel of root.querySelectorAll(
      ".workload,.edgeBreakdown,.historyTest",
    ))
      panel.open = researchMode === "Advanced";
  };
  select.setAttribute("aria-label", "Research mode");
  label.append(select);
  return label;
}
function renderMarkets(profile, root) {
  clearTimeout(expiryTimer);
  const d = profile.nflData;
  const logs = d.games.filter((g) => g.season_type === "REG");
  const now = Date.now();
  const quotes = currentOffers(d, now, false, true).sort(
    (a, b) =>
      Number(Date.parse(a.expiresAt) <= now) -
      Number(Date.parse(b.expiresAt) <= now),
  );
  if (quotes.length) {
    const deadline = Math.min(
      Date.parse(d.propEvent.startsAt),
      ...quotes
        .map((q) => Date.parse(q.expiresAt))
        .filter((t) => t > Date.now()),
    );
    expiryTimer = setTimeout(
      () => {
        if (selectedProfile === profile && root.querySelector(".marketTitle"))
          redrawHistory();
      },
      Math.min(2147483647, Math.max(1, deadline - Date.now() + 1)),
    );
  }
  const prior = lineModel.history(logs,d.propEvent?.date);
  const seasonStart = d.context?.fixtures?.[0]?.[0] || d.season + "-08-01";
  const keys = [
    ...new Set([
      ...quotes.map((q) => q.market),
      ...Object.keys(d.regular_season_summaries || {}),
    ]),
  ];
  if (!keys.length) {
    root.append(
      ehr.shortcut(profile.league),
      "No verified regular-season games.",
    );
    return;
  }
  const position = profile.position || "";
  const priority = commonMarkets(profile.league, position);
  const order = orderedMarkets(keys, profile.league, position);
  const priced = new Map();
  for (const q of quotes) {
    if (!priced.has(q.market)) priced.set(q.market, []);
    priced.get(q.market).push(q);
  }
  // Historical NFL files include zeroes for unrelated positions. Keep those
  // metrics searchable without letting them displace a player's main stats.
  const relevant = k => priced.has(k) || logs.slice(0, 15).some(g =>
    Number.isFinite(g.stats[k]) && g.stats[k] !== 0);
  const primary = order.filter(k => priority.includes(k) &&
    (profile.league === "NBA" || k === priority[0] || relevant(k)));
  const featuredKeys = primary.length ? primary.slice(0, 5) : order.filter(relevant).slice(0, 5);
  const groups = node("select");
  fillMarkets(groups, order, profile.league, position, featuredKeys);
  const rows = new Map();
  let opened = null;
  const filters = profile.propFilters ??= { all: !featuredKeys.length, query: "", picks: new Map() };
  const feature = node("div", null, "featureLinks");
  feature.setAttribute("role", "group");
  feature.setAttribute("aria-label", "Featured props");
  const toggle = action("All props", () => {
    filters.all = !filters.all || !featuredKeys.length;
    filters.query = "";
    filter();
    if (filters.all) search.focus();
  });
  const field = node("div", null, "propFinder");
  let search;
  const searchable = text => normalize(text).replace(/[^a-z0-9]+/g, " ").trim();
  function filter() {
    toggle.setAttribute("aria-expanded", String(filters.all));
    if (filters.all && !search) {
      search = node("input", null, "search");
      search.type = "search";
      search.placeholder = "Search all props";
      search.setAttribute("aria-label", "Search all props");
      search.oninput = () => {
        filters.query = search.value;
        filter();
      };
      field.append(search);
    }
    field.hidden = !filters.all;
    if (search && search.value !== filters.query) search.value = filters.query;
    const term = searchable(filters.query);
    const exact = /^".+"$/.test(filters.query.trim());
    let count = 0;
    for (const [key, state] of rows) {
      const match = exact ? searchable(key) === term || searchable(marketLabel(key)) === term : state.terms.includes(term);
      const wasHidden = state.card.hidden;
      state.card.hidden = filters.all ? !match : !featuredKeys.includes(key);
      if (!state.card.hidden) {
        count++;
        if (wasHidden) {
          for (const button of state.card.querySelectorAll(".ehrPick")) button.preview?.();
        }
      }
      state.header.hidden = true;
    }
    for (const state of rows.values()) if (!state.card.hidden) state.header.hidden = false;
    empty.hidden = count > 0;
  }
  const empty = node("p", "No matching props. Try another stat.", "muted");
  empty.setAttribute("role", "status");
  const stage = node("section", null, "researchStage");
  stage.setAttribute("aria-label", "Selected market research");
  root.append(stage, field, empty);
  const head = node("div", null, "marketTitle");
  head.append(
    modeControl(root),
    node(
      "small",
      quotes.length
        ? quotes.every((q) => Date.parse(q.expiresAt) <= now)
          ? "Last verified lines · historical hits"
          : "Book lines · historical hits"
        : "Averages · no book lines",
    ),
  );
  const refresh = action(
    "Refresh",
    async () => {
      refresh.disabled = true;
      refresh.textContent = "Checking…";
      propLine.want(profile.league, d.id);
      const [books] = await Promise.all([loadBooks(true), refreshHistory(profile)]);
      const events = bookEvents(books);
      if (selectedProfile !== profile || !head.isConnected) return;
      d.propEvent = events.find(
        (e) =>
          (e.league || "NFL") === profile.league &&
          (!d.selectedGame || matchGame(e, d.selectedGame)) &&
          (!d.selectedEvent || d.selectedEvent === e.id) &&
          e.offers.some((q) => q.player === d.id && q.team === d.lastTeam),
      );
      redrawHistory();
      $("profileBody").querySelector(".refreshLines")?.focus({preventScroll:true});
    },
    "jump refreshLines",
  );
  head.append(refresh);
  root.append(head);
  const feedStatus = propLine.status(profile.league, d.id);
  const activeMarkets = new Set(
    quotes.filter((q) => Date.parse(q.expiresAt) > now).map((q) => q.market),
  );
  if (activeMarkets.size) {
    const menu = node("select", null, "search");
    menu.setAttribute("aria-label", "Available prop markets");
    menu.add(
      new Option(
        activeMarkets.size +
          " priced " +
          (activeMarkets.size === 1 ? "market" : "markets") +
          " · Jump to stat",
        "",
      ),
    );
    for (const key of order.filter(k => activeMarkets.has(k)))
      menu.add(new Option(marketLabel(key), key));
    menu.onchange = () => {
      const key = menu.value;
      if (!key) return;
      filters.all = true;
      filters.query = "";
      filter();
      rows.get(key)?.row.scrollIntoView({ block: "center" });
      menu.value = "";
    };
    root.append(menu);
  }
  if (feedStatus) root.append(node("small", feedStatus, "muted"));
  for (const group of groups.children) {
    const header = node("div", null, "propColumns groupLabel");
    header.append(
      ...[group.label, "Line", "L5", "L10", "L15"].map((x) => node("span", x)),
    );
    root.append(header);
    for (const option of group.children) {
      const key = option.value,
        offers = priced.get(key) || [];
      const row = action("", () => expand(key), "propColumns marketRow");
      row.dataset.market = key;
      row.setAttribute("aria-expanded", "false");
      const estimate = d.historyReady ? { reason: "Loading verified projection data." } :
        profile.league === "NFL" && designation(d.id,d.lastTeam,d.propEvent || d.selectedGame)?.status === "Out"
        ? {reason:"Reported out · projection unavailable."}
        : lineModel.project(prior,key,seasonStart,offers[0]?.format,lineModel.context(d,profile.league));
      function paint(quote) {
        const name = node("span", option.textContent);
        if (quote)
          name.append(
            node(
              "small",
              (Date.parse(quote.expiresAt) <= Date.now()
                ? "Last verified"
                : quote.book) +
                " · " +
                sideLabel(quote) +
                (quote.alternate ? " · Alt" : ""),
            ),
          );
        row.replaceChildren(
          name,
          node(
            "span",
            quote
              ? quote.format === "binary"
                ? sideLabel(quote)
                : thresholdLabel(quote)
              : "—",
          ),
        );
        for (const n of [5, 10, 15]) {
          const games = logs.slice(0, n);
          if (quote) {
            const c = grades(games, key, quote.line);
            row.append(node("strong", c.n ? c[quote.side] + "/" + c.n : "—"));
          } else {
            const values = games
              .map((g) => g.stats[key])
              .filter(Number.isFinite);
            const cell = node(
              "span",
              values.length ? String(+average(values).toFixed(1)) : "—",
            );
            if (values.length && values.length < n)
              cell.append(node("small", values.length + " g"));
            row.append(cell);
          }
        }
        if(Number.isFinite(estimate.estimate))
          name.append(node("small", "PE Projection "+lineModel.fmt(estimate.estimate),"accent"));
        if (quote) {
          const hit = lineModel.hit(estimate, quote);
          name.append(node("small", "PE EHR " + (hit || "—"), hit ? "" : "unavailableHit"));
        }
        if (!quote) name.append(node("small", "Avg · no line"));
        else if (
          [5, 10, 15].some(
            (n) => grades(logs.slice(0, n), key, quote.line).Push,
          )
        )
          name.append(node("small", "All games incl. pushes"));
      }
      const remembered = filters.picks.get(key);
      const initial =
        offers.find(q => remembered &&
          ["event", "player", "market", "format", "bookId", "book", "side", "line", "price", "providerStart", "alternate"]
            .every(field => q[field] === remembered[field]) &&
          selectionKey(q) === selectionKey(remembered)) ||
        offers.find((q) => legs.some((p) => samePick(p, q))) || offers[0];
      paint(initial);
      const card = node("div", null, "propTile");
      const aliases = key === "points_rebounds_assists" ? " PRA" : key === "threes" ? " threes 3PM" : "";
      const terms = searchable(option.textContent + " " + group.label + aliases +
        (key.includes("td") ? " touchdowns" : "") + (offers.some(q => q.alternate) ? " alternate lines" : ""));
      const state = { row, offers, paint, preferred: initial, card, header, terms };
      rows.set(key, state);
      root.append(card);
      card.append(row);
      if (offers.length) {
        const compare = action(
          "Compare Books",
          () => {
            expand(key, true);
            root.querySelector(".marketDetail details").open = true;
          },
          "jump compareAction",
        );
        compare.setAttribute(
          "aria-label",
          "Compare books for " + option.textContent,
        );
        if (offers.some((q) => q.bookId && q.playerName)) {
          const buttons = tapLines(
            offers,
            (quote) => {
              state.preferred = quote;
              filters.picks.set(key, quote);
              paint(quote);
              if (opened === key) {
                row.referenceOffer = quote;
                expand(key, false);
              }
            },
            initial,
          );
          card.append(buttons);
          state.buttons = buttons;
        }
        const alternate = [
          ...new Set(offers.filter((q) => q.alternate).map((q) => q.line)),
        ].sort((a, b) => a - b);
        if (alternate.length) {
          const menu = node("select", null, "search");
          menu.setAttribute(
            "aria-label",
            "Alternate lines for " + option.textContent,
          );
          menu.add(new Option("Alt lines · " + alternate.length, ""));
          for (const line of alternate)
            menu.add(
              new Option(
                thresholdLabel(
                  offers.find((q) => q.alternate && q.line === line),
                ),
                String(line),
              ),
            );
          menu.onchange = () => {
            if (!menu.value) return;
            const matches = offers.filter(
              (q) => q.alternate && q.line === Number(menu.value),
            );
            const current = matches.filter(
              (q) => Date.parse(q.expiresAt) > Date.now(),
            );
            const pool = current.length ? current : matches;
            const quote =
              pool.find(
                (q) =>
                  q.book === state.preferred?.book &&
                  q.side === state.preferred?.side,
              ) ||
              pool.find((q) => q.side === state.preferred?.side) ||
              pool[0];
            if (!quote) return;
            state.preferred = quote;
            filters.picks.set(key, quote);
            paint(quote);
            row.referenceOffer = quote;
            expand(key, true);
          };
          card.append(menu);
        }
        card.append(compare);
      }
    }
  }
  updateBookButtons();
  function expand(key, reveal = true) {
    const { row, offers, paint, preferred } = rows.get(key);
    if (opened !== key || row.referenceOffer) {
      if (opened) rows.get(opened).row.setAttribute("aria-expanded", "false");
      for (const chip of feature.querySelectorAll("[data-stat]"))
        chip.setAttribute("aria-pressed", String(chip.dataset.stat === key));
      opened = profile.market = key;
      row.setAttribute("aria-expanded", "true");
      const detail = node("div", null, "marketDetail");
      const focusedMarket = feature.contains(document.activeElement) ? document.activeElement : null;
      stage.replaceChildren(detail);
      marketDetail(
        d, key, logs, offers, detail,
        (quote) => {
          paint(quote);
          if (quote) {
            const state = rows.get(key);
            state.preferred = quote;
            filters.picks.set(key, quote);
            state.buttons?.showQuote(quote);
          }
        },
        row.referenceOffer || preferred,
        filters, feature,
      );
      focusedMarket?.focus({preventScroll:true});
      delete row.referenceOffer;
    }
    if (reveal && stage.getBoundingClientRect().top < 80)
      stage.scrollIntoView({block:"start"});
  }
  const short = {
    points_rebounds_assists: "PRA", threes: "3PM", passing_yards: "Pass yds",
    rushing_yards: "Rush yds", receiving_yards: "Rec yds", receptions: "Catches",
    receiving_tds: "Rec TDs", def_tackles_solo: "Tackles", def_tackle_assists: "Assists",
  };
  for (const key of featuredKeys) {
    const label = marketLabel(key);
    const chip = action(short[key] || label, () => {
      filters.query = "";
      filter();
      expand(key, true);
    });
    chip.dataset.stat = key;
    chip.setAttribute("aria-pressed", "false");
    if (short[key]) chip.setAttribute("aria-label", short[key] + " · " + label);
    feature.append(chip);
  }
  root.append(ehr.shortcut(profile.league, "Projection guide →"));
  feature.append(toggle);
  filter();
  expand(rows.has(profile.market) ? profile.market : featuredKeys[0] || order[0], false);
}
function quoteLabel(q) {
  return (
    (Date.parse(q.expiresAt) <= Date.now()
      ? q.book + " · last verified"
      : q.book) +
    (q.source === "PropLine" ? " · PropLine · " : " · ") +
    pickLabel(q) +
    (Date.parse(q.expiresAt) <= Date.now()
      ? ""
      : " (" + (q.price > 0 ? "+" : "") + q.price + ")")
  );
}
function marketDetail(d, key, logs, offers, detail, paint, reference, filters, feature) {
  const controls = node("div", null, "ranges");
  const lead = node("div", null, "researchLead");
  const line = node("small", null, "researchReference");
  lead.append(node("h2", marketLabel(key)), line);
  const metrics = node("div", null, "researchPlot");
  const notes = node("div", null, "researchNotes");
  const cutoff = d.context?.fixtures?.[0]?.[0] || d.season + "-08-01";
  const season = logs.filter((g) => g.date >= cutoff);
  const windows = [5, 10, 15].map((n) => ["L" + n, logs.slice(0, n)]);
  windows.push(["Season", season]);
  let active = filters.window ?? Math.max(0, $("startRange").selectedIndex);
  if (!windows[active][1].length) active = 0;
  const selectors = [];
  const comparison = (filters.comparisons ??= new Map()).get(key) || {
    quotes: [], query: "", open: false,
  };
  filters.comparisons.set(key, comparison);
  const origin = lastPlayer?.page === "parlay" && lastPlayer.quote ? lastPlayer : null;
  let chartPick;
  if (origin) {
    const actions = node("div", null, "chartActions");
    const back = action("← Back to parlay", () => $("profileBack").click(), "jump returnToBuilder");
    chartPick = action("", () => toggleBookPick(chartPick.quote), "btn bookToggle chartPick");
    chartPick.hidden = true;
    actions.append(back, chartPick);
    const available = liveBooks();
    if (key === origin.quote.market && !available.some(q => samePick(origin.pick, q))) {
      const notice = node("small", "The original quote changed or expired.", "muted");
      notice.setAttribute("role", "status");
      actions.append(notice);
    }
    detail.append(actions);
  }
  detail.append(lead, controls, metrics, feature);
  if (offers.length) {
    const now = Date.now();
    const count = new Set(offers.filter(q => Date.parse(q.updatedAt) <= now &&
      now < Date.parse(q.expiresAt)).map(q => q.bookId || q.book)).size;
    const books = disclosure("Compare books · " +
      (count ? count + " current" : "last verified only"));
    books.dataset.researchPanel = "compare-books";
    const field = node("input", null, "search");
    field.type = "search";
    field.placeholder = "Search books or lines";
    field.setAttribute("aria-label", field.placeholder);
    const results = node("small", null, "muted quoteSearchStatus");
    results.setAttribute("role", "status");
    books.append(field, results);
    for (const title of ["Reference line", "Compare with", "Third line"]) {
      const select = node("select", null, "search");
      select.setAttribute("aria-label", title);
      select.onchange = () => {
        draw();
        comparison.quotes = selectors.map(s => s.value === "" ? null : offers[s.value]);
      };
      selectors.push(select);
      const label = node("label", title);
      label.append(select);
      books.append(label);
    }
    const entries = offers.map((q, i) => {
      const label = quoteLabel(q);
      return {q, value:String(i), terms:normalize(label),
        text:label + (bestPrice(q, offers) ? " · Best price" : "")};
    });
    function filterQuotes(term, selections) {
      const matching = entries.filter(({terms}) => terms.includes(term));
      results.textContent = term ? matching.length + " matching offers" : "";
      selectors.forEach((select, index) => {
        const selected = selections[index];
        const visible = entries.filter(({terms, value}) =>
          value === selected || terms.includes(term),
        );
        select.replaceChildren();
        if (index) select.add(new Option("No comparison", ""));
        for (const alt of [false, true]) {
          const group = node("optgroup");
          group.label = alt ? "Alternate lines" : "Main lines";
          for (const {q, value, text} of visible) {
            if (!!q.alternate === alt) group.append(new Option(text, value));
          }
          if (group.children.length) select.append(group);
        }
        if (selected != null) select.value = selected;
      });
    }
    const initialIndex = reference ? offers.indexOf(reference) : 0;
    const recalled = comparison.quotes.map(quote => {
      const index = quote ? offers.findIndex(q => q.event === quote.event &&
        q.player === quote.player && q.providerStart === quote.providerStart &&
        q.price === quote.price && quoteVariant(q) === quoteVariant(quote) &&
        selectionKey(q) === selectionKey(quote)) : -1;
      return index < 0 ? "" : String(index);
    });
    books.open = comparison.open;
    books.ontoggle = () => { comparison.open = books.open; };
    field.value = comparison.query;
    filterQuotes(normalize(field.value.trim()), [
      recalled[0] || String(Math.max(0, initialIndex)), recalled[1] || "", recalled[2] || "",
    ]);
    field.oninput = () => {
      comparison.query = field.value;
      filterQuotes(normalize(field.value.trim()), selectors.map(s => s.value));
      draw();
    };
    if (d.propEvent.away)
      books.append(
        node(
          "small",
          timedEvent(d.propEvent) +
            " · " +
            [
              ...new Set(
                offers.map((q) =>
                  q.source === "PropLine" ? "PropLine" : "The Odds API",
                ),
              ),
            ].join(" / "),
        ),
      );
    detail.append(books);
  }
  windows.forEach(([label], i) => {
    const b = action(label, () => {
      filters.window = active = i;
      draw();
    });
    b.disabled = !windows[i][1].length;
    controls.append(b);
  });
  let filteredLogsForMarket = logs;
  const split = venueFilter(logs, (sample) => {
    filteredLogsForMarket = sample;
    for (const [i, pair] of windows.entries()) {
      pair[1] =
        i === 3
          ? sample.filter((g) => g.date >= cutoff)
          : sample.slice(0, (i + 1) * 5);
      controls.children[i].disabled = !pair[1].length;
    }
    if (!windows[active][1].length) active = 0;
    draw();
  });
  detail.append(split, notes);
  function draw() {
    const [windowName, games] = windows[active];
    const used = new Set();
    for (const select of selectors) {
      if (used.has(select.value)) select.value = "";
      for (const opt of select.options) opt.disabled = used.has(opt.value);
      if (select.value) used.add(select.value);
    }
    const picked = selectors.map((s) => offers[s.value]).filter(Boolean);
    const [ref, ...others] = picked;
    const live = currentOffers(d, Date.now(), false, true);
    if (picked.some((q) => q && !live.includes(q))) {
      renderProfile("Props");
      return;
    }
    if (chartPick) {
      chartPick.quote = ref;
      chartPick.hidden = !ref || !liveBooks().includes(ref);
      if (chartPick.hidden) chartPick.removeAttribute("aria-pressed");
      updateBookButtons();
    }
    paint(ref);
    [...controls.children].forEach((b, i) =>
      b.setAttribute("aria-pressed", String(active === i)),
    );
    const eligible = games.filter((g) => Number.isFinite(g.stats[key]));
    line.textContent = ref ? quoteLabel(ref) : "Recorded games · no book line";
    if (d.historyReady && selectedProfile.league === "NFL")
      line.textContent += " · Loading matchup context";
    metrics.replaceChildren();
    notes.replaceChildren();
    const projected = d.historyReady ? { reason: "Loading verified projection data." } :
      lineModel.project(lineModel.history(logs),key,cutoff,ref?.format,lineModel.context(d,selectedProfile.league));
    const projectionNotes = document.createDocumentFragment();
    if (!picked.length || Number.isFinite(projected.estimate))
      projectionNotes.append(lineModel.card(projected, ref));
    if (Number.isFinite(projected.estimate))
      projectionNotes.append(lineModel.distribution(projected));
    if (projectionNotes.childNodes.length) {
      const forecast = Number.isFinite(projected.estimate)
        ? "PE Projection · " + lineModel.fmt(projected.estimate)
        : "PE Projection details";
      const explanation = disclosure(forecast, projectionNotes);
      explanation.dataset.researchPanel = "projection";
      notes.append(explanation);
    }
    for (const q of picked) {
      if (quoteEvent(q) && q.player && q.playerName) {
        const link = ehr.selection(bookedLeg(q));
        link.textContent += " · " + q.book + " " + pickLabel(q);
        notes.append(link);
      }
    }
    if (!eligible.length) {
      metrics.append(node("p", "No recorded values in this window."));
      return;
    }
    const caption = node("div", null, "sampleSummary");
    caption.append(
      node("span", eligible.length + " of " + games.length + " recorded"),
      node(
        "strong",
        "Avg " + average(eligible.map((g) => g.stats[key])).toFixed(2),
      ),
    );
    plotHistory(d, key, metrics, ref?.line, games, ...others.map((q) => q.line));
    if (ref) {
      const counts = node("div", null, "researchCounts");
      counts.setAttribute("role", "group");
      const side = ref.format ? sideLabel(ref) : ref.side;
      counts.setAttribute("aria-label", "Historical " + side + " counts, including pushes in the sample");
      for (const [label, sample] of windows.slice(0, 3)) {
        const result = grades(sample, key, ref.line);
        const value = result.n ? result[ref.side] + "/" + result.n : "—";
        const item = node("div");
        item.append(node("span", label), node("strong", value));
        counts.append(item);
      }
      metrics.append(counts);
    } else metrics.append(node("small", "No sportsbook line · hit rates unavailable", "muted"));
    metrics.append(caption);
    const last = eligible[0].date;
    if (last) notes.prepend(node("small", "Last recorded game · " + last, "muted lastRecorded"));
    for (const q of picked) {
      const c = grades(games, key, q.line);
      const label = node("div", null, "gradeLine");
      label.append(
        node(
          "strong",
          quoteLabel(q) + (bestPrice(q, offers) ? " · Best price" : ""),
        ),
        node(
          "span",
          (q.format ? "Yes " : "Over ") +
            c.Over +
            " · Push " +
            c.Push +
            (q.format ? " · No " : " · Under ") +
            c.Under +
            " / " +
            c.n,
        ),
        node("small", "Updated " + new Date(q.updatedAt).toLocaleString()),
      );
      if (q !== ref) {
        const use = action(
          "Use this line",
          () => {
            const source = selectors.find((s) => offers[s.value] === q);
            const prior = selectors[0].value;
            selectors[0].value = source.value;
            source.value = prior;
            draw();
          },
          "jump useOffer",
        );
        use.setAttribute(
          "aria-label",
          "Use " + quoteLabel(q) + " as reference",
        );
        label.append(use);
      }
      notes.append(label);
    }
    for (const other of others) {
      const changed = eligible.filter(
        (g) =>
          grade(g.stats[key], ref.line) !== grade(g.stats[key], other.line),
      ).length;
      notes.append(
        node(
          "p",
          quoteLabel(other) +
            " · " +
            (ref.line === other.line
              ? "Same line · no grade changes"
              : "Different line · " +
                changed +
                " of " +
                eligible.length +
                " changed"),
          "changeNote",
        ),
      );
    }
    const venue = split.querySelector('[aria-pressed="true"]').textContent;
    const workload = workloadContext(
      d,
      selectedProfile.league,
      key,
      games,
      windowName,
    );
    if (
      windowName !== "Season" &&
      games.length &&
      filteredLogsForMarket.length > games.length
    ) {
      const previous = filteredLogsForMarket.slice(
        games.length,
        2 * games.length,
      );
      workload.append(
        node(
          "small",
          "Previous " +
            previous.length +
            " matching games · " +
            marketLabel(key) +
            " avg · " +
            researchSample(previous, key),
          "muted",
        ),
      );
    }
    workload.dataset.researchPanel = "workload";
    notes.append(workload);
    notes.append(edgeBreakdown(games, key, ref, windowName, venue));
    if (ref) {
      offerActions(
        d,
        key,
        notes,
        ref,
        eligible,
        venue === "All" ? windowName : venue + " " + windowName,
      );
      hitTable(
        { ...d, games: filteredLogsForMarket },
        key,
        ref.line,
        notes,
        ref.format,
      );
    }
    const tests = node("div");
    researchActions(d, key, tests, (text) => tests.append(node("p", text)));
    const history = disclosure(
      "Historical tests",
      node(
        "small",
        "Uses all regular-season records across venues, independent of the chart filter.",
        "muted",
      ),
      tests,
    );
    history.classList.add("historyTest");
    notes.append(history);
    notes.append(readingGuide(key, ref));
    if (researchMode === "Advanced")
      for (const item of [
        history,
        workload,
        notes.querySelector(".edgeBreakdown"),
      ])
        item.open = true;
  }
  draw();
}

function bestPrice(q, offers) {
  const now = Date.now();
  if (!(Date.parse(q.updatedAt) <= now && now < Date.parse(q.expiresAt)))
    return false;
  const peers = offers.filter(
    (x) =>
      Date.parse(x.updatedAt) <= now &&
      now < Date.parse(x.expiresAt) &&
      x.format === q.format &&
      x.event === q.event &&
      x.player === q.player &&
      x.market === q.market &&
      x.side === q.side &&
      x.line === q.line,
  );
  return (
    new Set(peers.map((x) => x.bookId || x.book)).size > 1 &&
    peers.every((x) => x.price <= q.price)
  );
}
// Use only published offers. Each button carries its own exact side, book and price.
function tapLines(offers, choose, initial = offers[0], compact = false) {
  const box = node("div", null, "tapLines");
  const books = [...new Set(offers.map((q) => q.book))];
  const head = node("div", null, "tapHead");
  const listing = node("div");
  const stamp = node("small");
  const select = node("select");
  select.setAttribute(
    "aria-label",
    "Sportsbook for " + marketLabel(offers[0].market),
  );
  // Use the same event and market quotes as the line picker. A book may
  // only have a different threshold, or only an expired research price.
  const now = Date.now();
  const current = new Set(
    offers.filter((q) => Date.parse(q.expiresAt) > now).map((q) => q.book),
  );
  const priority = ["FanDuel", "DraftKings", "theScore Bet"];
  const rank = (name) =>
    priority.includes(name) ? priority.indexOf(name) : priority.length;
  books.sort(
    (a, b) =>
      Number(current.has(b)) - Number(current.has(a)) ||
      rank(a) - rank(b) ||
      a.localeCompare(b),
  );
  const label = (name) => (current.has(name) ? name : name + " · expired");
  for (const book of books) select.add(new Option(label(book), book));
  select.value = initial.book;
  const shortcuts = node("div", null, "bookShortcuts");
  if (books.length > 1) {
    const summary = node("div", null, "bookSummary");
    const count =
      current.size + (current.size === 1 ? " current book" : " current books");
    summary.append(
      node(
        "strong",
        count +
          (books.length > current.size
            ? " · " + (books.length - current.size) + " expired"
            : ""),
      ),
    );
    if (books.length > 3) {
      const all = node("label", "All books");
      all.append(select);
      summary.append(all);
    }
    box.append(summary, shortcuts);
    for (const name of books.slice(0, 3)) {
      const button = action(
        label(name),
        () => {
          select.value = name;
          select.onchange();
        },
        "switchBook",
      );
      button.dataset.book = name;
      shortcuts.append(button);
    }
  } else {
    head.append(
      node("strong", label(books[0]) + (current.size ? " · Only book" : "")),
    );
  }
  head.append(stamp);
  box.append(head, listing);
  let threshold = initial.line;
  function draw() {
    for (const button of shortcuts.children)
      button.setAttribute(
        "aria-pressed",
        String(button.dataset.book === select.value),
      );
    const quotes = offers.filter((q) => q.book === select.value);
    const pl = quotes.filter((q) => q.source === "PropLine");
    stamp.textContent =
      (pl.length
        ? (pl.length === quotes.length ? "PropLine" : "Mixed sources") +
          (pl.some((q) => Date.now() - Date.parse(q.updatedAt) >= 300000)
            ? " · delayed · "
            : " · ")
        : "") +
      "Updated " +
      new Date(
        Math.min(...quotes.map((q) => Date.parse(q.updatedAt))),
      ).toLocaleString([], {
        month: "short",
        day: "numeric",
        hour: "numeric",
        minute: "2-digit",
      });
    listing.replaceChildren();
    if (compact) {
      const lines = [...new Set(quotes.map((q) => q.line))].sort(
        (a, b) => a - b,
      );
      if (!lines.includes(threshold))
        threshold = (quotes.find((q) => !q.alternate) || quotes[0]).line;
      const menu = node("select", null, "search");
      menu.setAttribute(
        "aria-label",
        "Line for " + marketLabel(offers[0].market),
      );
      for (const line of lines)
        menu.add(
          new Option(
            thresholdLabel(quotes.find((q) => q.line === line)),
            String(line),
          ),
        );
      menu.value = String(threshold);
      menu.onchange = () => {
        threshold = Number(menu.value);
        draw();
        choose(quotes.find((q) => q.line === threshold));
      };
      listing.append(menu);
    }
    for (const alt of [false, true]) {
      const subset = quotes
        .filter((q) =>
          compact ? !alt && q.line === threshold : !!q.alternate === alt,
        )
        .sort(
          (a, b) =>
            a.line - b.line ||
            Number(a.side === "Under") - Number(b.side === "Under"),
        );
      if (!subset.length) continue;
      const grid = node("div", null, "tapGrid");
      const fill = () => {
        if (grid.childElementCount) return;
        for (const q of subset) {
          const button = action(
            "",
            () => {
              const live = liveBooks().find(
                (x) =>
                  x.event === q.event &&
                  x.player === q.player &&
                  x.market === q.market &&
                  x.bookId === q.bookId &&
                  x.book === q.book &&
                  x.side === q.side &&
                  x.line === q.line &&
                  x.format === q.format &&
                  x.price === q.price &&
                  selectionKey(x) === selectionKey(q) &&
                  !!x.alternate === !!q.alternate,
              );
              if (Date.parse(q.expiresAt) <= Date.now()) {
                toggleResearchPick(q);
                choose(q);
                return;
              }
              if (!live || !(Date.parse(q.expiresAt) > Date.now())) {
                stamp.textContent = "Offer changed · refresh";
                button.disabled = true;
                return;
              }
              toggleBookPick(live);
              choose(q);
            },
            "tapOffer",
          );
          button.quote = q;
          button.researchOnly = Date.parse(q.expiresAt) <= Date.now();
          button.append(
            node("strong"),
            node(
              "small",
              button.researchOnly ? "Last verified" : priceText(q.price),
            ),
          );
          if (q.previous)
            button.append(node("small", movementLabel(q), "accent"));
          const card = node("div", null, "ehrQuote");
          card.append(button);
          if (quoteEvent(q) && q.player && q.playerName)
            card.append(ehr.selection(bookedLeg(q)));
          grid.append(card);
        }
        if (grid.isConnected) updateBookButtons();
      };
      if (alt) {
        const more = disclosure(
          "Alt lines · " + new Set(subset.map((q) => q.line)).size,
          grid,
        );
        more.ontoggle = () => {
          if (more.open) fill();
        };
        listing.append(more);
        if (!quotes.some((q) => !q.alternate)) {
          more.open = true;
          fill();
        }
      } else {
        listing.append(grid);
        fill();
      }
    }
  }
  // The chart can select a different book or an alternate directly.
  // Keep the visible pick and EHR controls on that same reference.
  box.showQuote = (quote) => {
    if (!offers.includes(quote)) return;
    if (select.value !== quote.book) {
      select.value = quote.book;
      draw();
    }
    threshold = quote.line;
    const alternate = listing.querySelector("details");
    if (alternate && quote.alternate) {
      alternate.open = true;
      alternate.ontoggle();
    }
  };
  select.onchange = () => {
    draw();
    // draw() retains a matching threshold or falls back to this book's main line.
    const selected = offers.filter((q) => q.book === select.value);
    choose(
      selected.find((q) => q.line === threshold) ||
        selected.find((q) => !q.alternate) ||
        selected[0],
    );
  };
  draw();
  return box;
}
