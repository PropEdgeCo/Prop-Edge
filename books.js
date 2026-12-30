// Read the app's rendered comparison control. No provider requests in the browser.
let bookEvent,
  pendingBooks,
  nextFetch = 0,
  expiryWatch;
// Compare observed snapshots in memory. No old quote is eligible for a slip.
const observedPrices = new Map();
function trackPrices(events, now = Date.now()) {
  for (const [key, prior] of observedPrices) {
    if (prior.start <= now || now - prior.time > 86400000)
      observedPrices.delete(key);
  }
  const unique = new Map();
  for (const event of events) {
    const start = Date.parse(event.startsAt);
    if (!(start > now)) continue;
    for (const q of event.offers) {
      const time = Date.parse(q.updatedAt);
      if (
        !(time <= now && now < Date.parse(q.expiresAt)) ||
        q.event !== event.id
      )
        continue;
      const key = JSON.stringify([
        event.league,
        event.id,
        event.date,
        event.away,
        event.home,
        q.player,
        q.market,
        q.bookId,
        q.format || "",
        q.side,
        q.alternate ? q.line : null,
      ]);
      unique.set(key, unique.has(key) ? null : { q, time, start });
    }
  }
  for (const [key, item] of unique) {
    if (!item) {
      observedPrices.delete(key);
      continue;
    }
    const { q, time, start } = item;
    const prior = observedPrices.get(key);
    if (prior && prior.time >= time) {
      if (
        prior.time === time &&
        prior.line === q.line &&
        prior.price === q.price
      )
        q.previous = prior.previous;
      continue;
    }
    if (prior && (prior.line !== q.line || prior.price !== q.price)) {
      q.previous = { line: prior.line, price: prior.price, time: prior.time };
    }
    observedPrices.set(key, {
      line: q.line,
      price: q.price,
      time,
      start,
      previous: q.previous,
    });
  }
}
function movementLabel(q) {
  const p = q.previous;
  if (!p) return "";
  return (
    "Was " +
    (q.line === p.line ? "" : p.line + " at ") +
    priceText(p.price) +
    " · " +
    new Date(p.time).toLocaleTimeString("en-US", {
      hour: "numeric",
      minute: "2-digit",
    })
  );
}
async function loadBooks(force = false, browsing = false, shared = [], background = false) {
  if (force || !pendingBooks || Date.now() >= nextFetch) {
    if (force && !browsing && !background) recentIndexes.clear();
    nextFetch = Date.now() + 60000;
    const baseline = readRevision().catch(() => null);
    let failed = false;
    const request = Promise.all(
      ["NFL", "NBA"].map((league) =>
        readBooks(league).catch(() => {
          failed = true;
          return null;
        }),
      ),
    )
      .then(async (results) => {
        const primary = results.flatMap(result => bookEvents(result));
        const [first, ...additional] = await propLine.sync(primary, browsing, shared).catch(() => primary);
        if (
          !first ||
          new Set([first, ...additional].map((e) => e.id)).size !==
            1 + additional.length
        )
          return null;
        return { ...first, additional };
      })
      .catch(() => null)
      .then(async (event) => {
        const revision = await baseline;
        if (pendingBooks !== request) return pendingBooks;
        if (!failed && revision) lineRevision = revision;
        if (failed) lineRevision = null;
        trackPrices(bookEvents(event));
        bookEvent = event;
        refreshBooks();
        return event;
      });
    pendingBooks = request;
  }
  return pendingBooks;
}
async function readBooks(league = "NFL") {
  const response = await fetch(
    "./data/" + league.toLowerCase() + "-lines.html",
    {
      cache: "no-cache",
      signal: AbortSignal.timeout(15000),
    },
  );
  if (!response.ok) throw Error("Line snapshot unavailable");
  const cards = new DOMParser()
    .parseFromString(await response.text(), "text/html")
    .querySelectorAll("section[data-id]");
  if (
    ![...cards].some(
      (card) =>
        Date.parse(card.dataset.start) > Date.now() &&
        [...card.querySelectorAll("option")].some(
          (o) => Date.parse(o.dataset.updated) <= Date.now() && Date.parse(o.dataset.expires) > Date.parse(o.dataset.updated),
        ),
    )
  )
    return null;
  const [roster, context] =
    league === "NBA"
      ? await localJSON("nba/index").then((index) => [index, index])
      : await Promise.all([localJSON("nfl/roster"), localJSON("nfl/context")]);
  builderRoster.remember(league, roster);
  const events = Array.from(cards, (card) =>
    readBookCard(card, roster, context, league),
  ).filter(Boolean);
  if (!events.length || new Set(events.map((e) => e.id)).size !== events.length)
    return null;
  const [first, ...additional] = events;
  return { ...first, additional };
}
function bookEvents(first = bookEvent) {
  return first ? [first, ...(first.additional || [])] : [];
}
function quoteEvent(q) {
  return bookEvents().find((e) => e.id === q.event);
}
function readBookCard(card, roster, context, league) {
  if (card.dataset.league !== league) return null;
  const { id, start: startsAt, away, home, date } = card.dataset;
  if (
    !/^[0-9a-f]{32}$/.test(id) ||
    !(Date.parse(startsAt) > Date.now()) ||
    new Date(startsAt).toLocaleDateString("sv-SE", {
      timeZone: "America/New_York",
    }) !== date
  )
    return null;
  if (
    !context.fixtures.some(
      ([day, a, h]) => day === date && a === away && h === home,
    )
  )
    return null;
  const valid = new Map(
    roster.players
      .filter(
        (p) =>
          (league === "NBA"
            ? p.records > 0 &&
              p.last_date >= roster.season + "-10-01" &&
              p.last_date <= roster.asof
            : p.confirmed && p.week === roster.week) &&
          [away, home].includes(p.last_recorded_team),
      )
      .map((p) => [p.id, p]),
  );
  const offers = [];
  for (const { dataset: q } of card.querySelectorAll("option")) {
    const p = valid.get(q.player);
    if (
      !p ||
      p.name !== q.name ||
      p.last_recorded_team !== q.team ||
      !q.provider ||
      !q.line ||
      !q.price ||
      !(Date.parse(q.expires) <= Date.parse(q.updated) + 900000)
    )
      continue;
    let destination = null;
    if (q.links) {
      try {
        destination = fanDuelDestination(q.provider, JSON.parse(q.links));
      } catch {
        /* A malformed optional link never removes a valid quote. */
      }
    }
    offers.push({
      destination,
      league,
      event: id,
      player: q.player,
      playerName: p.name,
      team: q.team,
      market: q.market,
      book: q.book,
      bookId: q.provider,
      side: q.side,
      line: Number(q.line),
      price: Number(q.price),
      alternate: q.alt === "1",
      updatedAt: q.updated,
      expiresAt: q.expires,
    });
  }
  // Main and alternate rows can share a threshold but carry distinct FanDuel IDs.
  // Keep the exact selection the user taps, even if both prices also match.
  const thresholds = new Map();
  for (const q of offers) {
    if (
      q.destination?.kind !== "selection" ||
      Date.parse(q.expiresAt) <= Date.now()
    )
      continue;
    // Require a selection ID when a book publishes more than one selection
    // for this cut, even if the two offers are explicitly labeled variants.
    const key = JSON.stringify([q.player, q.market, q.format || "", q.line, q.side, q.bookId]);
    const rows = thresholds.get(key) || [];
    rows.push(q);
    thresholds.set(key, rows);
  }
  for (const rows of thresholds.values()) {
    if (new Set(rows.map((q) => q.destination.url)).size > 1)
      for (const q of rows) q.requiresSelection = true;
  }
  const event = { id, league, startsAt, date, away, home, offers };
  event.offers = [...new Set(offers.map((q) => q.player))].flatMap((id) =>
    currentOffers({ id, propEvent: event }, Date.now(), true, true),
  );
  return event;
}
// Only a synchronous slip paint may share this scan. Never reuse for activation.
let renderingOffers;
function liveBooks() {
  if (renderingOffers) return renderingOffers;
  const now = Date.now();
  return bookEvents().flatMap((e) =>
    Date.parse(e.startsAt) > now
      ? e.offers.filter(
          (q) =>
            q.event === e.id &&
            Date.parse(q.updatedAt) <= now &&
            Date.parse(q.expiresAt) > now &&
            !unavailableOffer(q, e),
        )
      : [],
  );
}
function refreshBooks() {
  if (propLine.enabled) drawLabQuotes();
  clearTimeout(expiryWatch);
  drawSchedule();
  refreshSpreads();
  const offers = liveBooks();
  for (const panel of document.querySelectorAll(".bookLab"))
    drawBooks(panel, offers, true);
  if (offers.length)
    expiryWatch = setTimeout(
      refreshBooks,
      Math.max(
        1,
        Math.min(
          ...offers.map((q) => Date.parse(quoteEvent(q).startsAt)),
          ...offers.map((q) => Date.parse(q.expiresAt)),
          ...offers.filter(q=>q.source==="PropLine")
            .map(q=>Date.parse(q.updatedAt)+300000).filter(t=>t>Date.now()),
        ) -
          Date.now() +
          1,
      ),
    );
  if (typeof renderLegs === "function") {
    renderLegs();
    renderSaved();
  }
}
function setupLab(panel) {
  const intro = node("small", null, "muted"),
    filters = node("div", null, "bookFilters"),
    input = node("input", null, "search"),
    rows = node("div", null, "bookRows");
  input.type = "search";
  input.placeholder = "Search quoted players";
  input.setAttribute("aria-label", input.placeholder);
  filters.append(input);
  for (const label of ["Game", "Team", "Sportsbook", "Common props"]) {
    const select = node("select", null, "search");
    select.setAttribute("aria-label", label);
    filters.append(select);
  }
  if (panel.id === "builderLab") {
    const toggle = action(
      "Filters",
      () => {
        const open = filters.classList.toggle("expanded");
        toggle.setAttribute("aria-expanded", String(open));
      },
      "jump filterToggle",
    );
    toggle.setAttribute("aria-expanded", "false");
    filters.append(toggle);
  }
  const quick = node("div", null, "commonProps");
  quick.setAttribute("role", "group");
  quick.setAttribute("aria-label", "Common props shortcuts");
  panel.append(intro, filters, quick, rows);
  filters.oninput = () => drawBooks(panel, liveBooks());
  panel.ontoggle = () => {
    if (panel.open) {
      loadBooks();
      if (panel.id === "lineLab") checkLineRevision();
    }
  };
  drawBooks(panel, liveBooks());
}
function groupKey(q) {
  return JSON.stringify([q.league || "NFL", q.event, q.team, q.player, q.market]);
}
function drawBooks(panel, offers, restoring = false) {
  const builder = panel.id === "builderLab";
  if (!builder) {
    panel.querySelector("summary").textContent = "Compare lines · " + sport;
    if (panel.dataset.league !== sport) {
      panel.dataset.league = sport;
      const input = panel.querySelector("input");
      if (input) input.value = "";
      for (const el of panel.querySelectorAll(".bookFilters select"))
        el.replaceChildren();
    }
  }
  offers = offers.filter((q) => (q.league || "NFL") === sport);
  panel.classList.toggle("gameSelected", builder && !!chosenGame);
  if (builder && chosenGame) {
    // Research board includes every verified threshold, even when only some prices are fresh.
    offers = bookEvents().filter(e => matchGame(e, chosenGame) && Date.parse(e.startsAt) > Date.now()).flatMap(e => e.offers.filter(q => !unavailableOffer(q,e) && Date.parse(q.updatedAt) <= Date.now()));
  }
  if (builder && !chosenGame) offers = [];
  const filters = panel.querySelector(".bookFilters");
  if (!filters) return;
  if (builder) {
    marketBoard.draw(chosenGame, offers);
    if (panel.hidden) {
      panel.querySelector(".bookRows").replaceChildren();
      panel.querySelector(".commonProps").replaceChildren();
      return;
    }
  }
  const [input, game, team, book, market] = filters.children;
  const list = panel.querySelector(".bookRows");
  const expanded = new Map();
  if (restoring) {
    for (const group of list.children) {
      if (group.open && group.view) expanded.set(group.offerKey, group.view());
    }
  }
  list.replaceChildren();
  panel.querySelector(".marketRail")?.remove();
  const quick = panel.querySelector(".commonProps");
  quick.replaceChildren();
  filters.hidden = !offers.length;
  const extra = builder && chosenGame ? propLine.players(chosenGame) : [];
  if (!builder) propLine.chooser(panel);
  panel.querySelector("small").textContent = offers.length
    ? [...new Set(offers.map(q => q.source || "The Odds API"))].join(" + ") + " · Check prices before use"
    : "No current player lines. Player history is still available.";
  if (!offers.length && (extra.length || panel.querySelector(".plPlayers"))) {
    panel.querySelector("small").textContent="Select a player to load PropLine prices.";
  }
  if (builder && chosenGame && propLine.coverage(sport).state === "rate limited")
    panel.querySelector("small").textContent = "PropLine temporarily limited. Retry in a minute.";
  if (!offers.length && !extra.length) {
    if (builder && !chosenGame) { list.append(node("small", "Choose a matchup above to start.")); return; }
    if (builder && chosenGame) {
      const now = Date.now();
      const prior = bookEvents().filter(e => matchGame(e, chosenGame) && Date.parse(e.startsAt) > now).flatMap(e => e.offers.filter(q => Date.parse(q.updatedAt) <= now && Date.parse(q.expiresAt) <= now && !unavailableOffer(q, e)));
      if (prior.length) {
        list.append(node("h3", "Last verified lines · expired", "muted"));
        list.append(node("small", "Research only. Select a previously verified threshold without sportsbook odds. Lines may have changed."));
        const groups = new Map();
        for (const q of prior) {
          const key = q.team + ":" + q.player;
          if (!groups.has(key)) {
            const section = node("section", null, "propPlayerGroup");
            section.append(node("h4", q.playerName + " · " + q.team));
            groups.set(key, section);
            list.append(section);
          }
          const b = action("", () => toggleResearchPick(q), "tapOffer");
          b.quote = q;
          b.researchOnly = true;
          b.append(node("strong"), node("small", marketLabel(q.market) + " · Last verified " + new Date(q.updatedAt).toLocaleString()));
          groups.get(key).append(b);
        }
        updateBookButtons();
        return;

      }
    }
    return;
  }
  function options(el, labels, first) {
    const before = el.value;
    const choices = (el === market ? orderedMarkets(labels, sport) : [...new Set(labels)].sort())
      .map((k) => new Option(el === market ? marketLabel(k) : k, k));
    if (first) choices.unshift(new Option(first, ""));
    el.replaceChildren(...choices);
    if ([...el.options].some((o) => o.value === before)) el.value = before;
  }
  const events = [...new Set(offers.map(quoteEvent))];
  options(
    game,
    events.map(eventLabel),
    events.length > 1 ? "All games" : undefined,
  );
  const displayNames = new Map(events.map(e => [eventLabel(e), timedEvent(e)]));
  for (const option of game.options) {
    if (displayNames.has(option.value)) option.text = displayNames.get(option.value);
  }
  game.hidden = builder;
  if (!builder && game.value)
    offers = offers.filter((q) => eventLabel(quoteEvent(q)) === game.value);
  options(
    team,
    offers.flatMap((q) => [quoteEvent(q).away, quoteEvent(q).home]),
    "All teams",
  );
  options(
    book,
    offers.map((q) => q.book),
    "All books",
  );
  if (!builder) {
    const keys = orderedMarkets(offers.map(q => q.market), sport);
    options(market, keys, "All props");
    builderRoster.shortcuts(panel, keys, market, "", () => drawBooks(panel, liveBooks()));
  }
  if (builder && chosenGame) {
    offers = builderRoster.draw({panel, quick, list, offers, extra, game: chosenGame, market, filters, options});
    if (!offers) return;
  }
  const findQuote = playerFinder(input.value);
  const groups = new Map();
  for (const q of offers) {
    if (
      (team.value && team.value !== q.team) ||
      (book.value && book.value !== q.book) ||
      (market.value && market.value !== q.market) ||
      !findQuote({ name: q.playerName, last_recorded_team: q.team })
    )
      continue;
    const key = groupKey(q);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(q);
  }
  if (!groups.size) list.append(node("p", "No matching lines."));
  const teamSections = new Map(), playerSections = new Map();
  const orderedGroups = [...groups.values()];
  if (!builder) {
    const priority = new Map();
    const ranks = new Map();
    for (const [q] of orderedGroups) {
      const id = q.team + ":" + q.player;
      if (!priority.has(id)) priority.set(id, commonMarkets(sport, builderRoster.role(q)));
      const rank = priority.get(id).indexOf(q.market);
      ranks.set(q, rank < 0 ? 99 : rank);
    }
    orderedGroups.sort(([a], [b]) => ranks.get(a) - ranks.get(b) ||
      a.market.localeCompare(b.market) || a.playerName.localeCompare(b.playerName));
  }
  if (builder && chosenGame) orderedGroups.sort((a, b) =>
    [chosenGame.away, chosenGame.home].indexOf(a[0].team) - [chosenGame.away, chosenGame.home].indexOf(b[0].team) || a[0].playerName.localeCompare(b[0].playerName));
  for (const qs of orderedGroups) {
    const first = qs[0],
      title =
        first.playerName +
        " · " +
        (events.length > 1 ? timedEvent(quoteEvent(first)) : first.team) +
        " · " +
        marketLabel(first.market);
    const warning = designation(first.player, first.team, quoteEvent(first));
    const offerTitle = title + (warning ? " · " + warning.status : "");
    if (builder && chosenGame) {
      const entry = node("article", null, "gameMarket");
      const heading = node("div", null, "tapHead");
      const view = builderRoster.current(chosenGame);
      const saved = view.lines?.get(groupKey(first));
      let current =
        (saved && qs.find(q => samePick(saved, q))) ||
        qs.find((q) => legs.some((p) => samePick(p, q))) ||
        qs.find(q => !q.alternate && q.bookId === "fanduel" && Date.parse(q.expiresAt)>Date.now()) ||
        qs.find(q => !q.alternate && Date.parse(q.expiresAt)>Date.now()) ||
        qs.find(q => Date.parse(q.expiresAt)>Date.now()) ||
        qs.find((q) => !q.alternate && q.bookId === "fanduel") ||
        qs.find((q) => !q.alternate) ||
        first;
      heading.append(node("strong", marketLabel(first.market) + (warning ? " · " + warning.status : "")));
      const recent = node("small", "Last 5 avg · —", "marketRecent");
      heading.append(recent);
      entry.append(heading, tapLines(qs, q => {
        current = q;
        view.activeKey = q.market;
        view.lines ??= new Map();
        view.lines.set(groupKey(q), bookedLeg(q));
      }, current, true));
      requestAnimationFrame(async () => {
        if (!recent.isConnected || !recent.offsetWidth || first.format === "binary") return;
        try {
          const values = await slipResearch.recentValues(bookedLeg(first));
          if (!recent.isConnected || !values.length) return;
          const mean = values.reduce((sum, v) => sum + v, 0) / values.length;
          recent.textContent = "Last 5 avg · " + lineModel.fmt(mean) + " (" + values.length + "/5)";
        } catch {
          // Unavailable or unmatched history stays blank.
        }
      });
      if (!teamSections.has(first.team)) {
        const section = node("section", null, "propTeamGroup");
        section.append(node("h3", teamNames[first.team] || first.team));
        teamSections.set(first.team, section);
        list.append(section);
      }
      const playerKey = first.team + ":" + first.player;
      if (!playerSections.has(playerKey)) {
        const section = node("section", null, "propPlayerGroup");
        const playerHead = node("div", null, "tapHead");
        const identity = node("div");
        identity.append(node("h4", first.playerName), node("small", teamNames[first.team] || first.team, "muted"));
        const profileLink = action("Profile ›", () => openOfferChart(current, profileLink, false), "jump");
        profileLink.setAttribute("aria-label", "View player profile for " + first.playerName);
        if (Object.hasOwn(photoYears, first.player)) playerHead.append(portrait(first.player, first.playerName));
        playerHead.append(identity, profileLink);
        section.append(playerHead);
        playerSections.set(playerKey, section);
        teamSections.get(first.team).append(section);
      }
      playerSections.get(playerKey).append(entry);
      continue;
    }
    const count = new Set(qs.map((q) => q.book)).size;
    const group = disclosure(
      offerTitle + " · " + count + (count === 1 ? " book" : " books"),
    );
    group.offerKey = JSON.stringify([first.event, first.player, first.market]);
    const previous = expanded.get(group.offerKey);
    group.ontoggle = () => {
      if (!group.open || group.children.length > 1) return;
      const distinct = new Set(qs.map((q) => q.line));
      if (distinct.size > 1)
        group.append(
          node(
            "small",
            "Different lines · prices compared at the same line and side",
          ),
        );
      const link = action(
        "Chart & compare",
        () => {
          const reference = qs.find(
            (q) =>
              (!side || q.side === side) &&
              (alt.hidden ||
                !alt.open ||
                !threshold ||
                (q.alternate && q.line === Number(threshold))),
          );
          if (reference) openOfferChart(reference, link, true);
        },
        "jump",
      );
      group.append(link);
      const alt = disclosure("Alternate lines");
      const sideFilter = node("div", null, "commonProps offerSides");
      const sides = new Set(qs.map((q) => q.side));
      let side =
          sides.size > 1 && sides.has(previous?.side) ? previous.side : "",
        threshold = "";
      group.view = () => ({ side, threshold, alternates: alt.open });
      function filterRows() {
        for (const row of group.querySelectorAll(".bookPick")) {
          const quote = row.querySelector(".bookToggle").quote;
          row.hidden = !!(
            (side && side !== quote.side) ||
            (quote.alternate && threshold && quote.line !== Number(threshold))
          );
        }
        for (const b of sideFilter.children)
          b.setAttribute("aria-pressed", String(b.value === side));
        alt.hidden = !qs.some((q) => q.alternate && (!side || q.side === side));
        if (
          alt.open &&
          !alt.hidden &&
          !alt.querySelector(".bookPick:not([hidden])")
        ) {
          alt.append(noLine);
          link.disabled = true;
        } else {
          noLine.remove();
          link.disabled = false;
        }
      }
      alt.ontoggle = filterRows;
      const noLine = node(
        "small",
        "No matching alternate. Choose another threshold.",
      );
      if (panel.id === "builderLab" && sides.size > 1) {
        for (const value of ["", "Over", "Under"]) {
          const b = action(value ? sideLabel({...first,side:value}) : "Both", () => {
            side = value;
            filterRows();
          });
          b.value = value;
          sideFilter.append(b);
        }
        group.append(sideFilter);
      }
      const thresholds = [
        ...new Set(qs.filter((q) => q.alternate).map((q) => q.line)),
      ].sort((a, b) => a - b);
      if (thresholds.length > 3) {
        const choose = node("select", null, "search");
        choose.setAttribute("aria-label", "Alternate threshold");
        choose.append(
          new Option("All alternate lines", ""),
          ...thresholds.map((n) => new Option(thresholdLabel(qs.find(q=>q.alternate && q.line===n)), String(n))),
        );
        if (
          previous?.threshold &&
          thresholds.includes(Number(previous.threshold))
        ) {
          choose.value = threshold = previous.threshold;
        }
        choose.onchange = () => {
          threshold = choose.value;
          filterRows();
        };
        alt.append(choose);
      }
      for (const q of qs
        .slice()
        .sort(
          (a, b) =>
            a.line - b.line ||
            a.side.localeCompare(b.side) ||
            b.price - a.price,
        )) {
        const row = node("div", null, "bookPick");
        const add = action("", () => toggleBookPick(q), "bookToggle");
        add.quote = q;
        const name = node("strong", quoteLabel(q));
        const time = node(
          "small",
          (bestPrice(q, qs) ? "Best price · " : "") +
            new Date(q.updatedAt).toLocaleTimeString(),
        );
        const info = action(
          "",
          () => openOfferChart(q, info, false),
          "bookChart",
        );
        info.offer = q;
        info.setAttribute(
          "aria-label",
          "Chart " +
            q.playerName +
            " " +
            marketLabel(q.market) +
            " " +
            quoteLabel(q),
        );
        info.append(name, time);
        if (q.previous) info.append(node("small", movementLabel(q), "accent"));
        info.append(node("span", "Chart ›"));
        const controls = node("div", null, "ehrBookActions");
        controls.append(add, ehr.selection(bookedLeg(q)));
        row.append(info, controls);
        (q.alternate ? alt : group).append(row);
      }
      if (alt.children.length > 1) {
        group.append(alt);
        alt.open = !!previous?.alternates;
      }
      filterRows();
      updateBookButtons();
    };
    list.append(group);
    if (previous) {
      group.open = true;
      group.ontoggle();
    }
  }
  if (builder && chosenGame) updateBookButtons();
}
function openOfferChart(quote, button, compare) {
  if (!quoteEvent(quote)?.offers.includes(quote) || Date.parse(quoteEvent(quote).startsAt) <= Date.now() || unavailableOffer(quote, quoteEvent(quote))) {
    refreshBooks();
    return;
  }
  const page = button.closest("#parlay") ? "parlay" : "research";
  const origin = {
    page,
    button,
    scroll: window.scrollY,
    top: button.getBoundingClientRect().top,
    quote,
    pick: bookedLeg(quote),
    compare,
    builderOpen: $("builderLab").open,
  };
  openRef({
    league: quote.league || "NFL",
    kind: "player",
    id: quote.player,
    origin,
  });
}
function eventLabel(event) {
  return event.away + " @ " + event.home + " · " + event.date;
}
function legMatch(p, q) {
  return (
    p.event === q.event &&
    p.playerId === (q.league || "NFL") + "-" + q.player &&
    p.market === q.market
  );
}
function quoteVariant(q) {
  return JSON.stringify([q.bookId || q.book, q.market, q.format || "", q.side, q.line, !!q.alternate]);
}
function sameOfferType(p, q) {
  return p.format === q.format &&
    (p.alternate === undefined || p.alternate === !!q.alternate);
}
function samePick(p, q) {
  return (
    legMatch(p, q) &&
    (!p.providerStart || p.providerStart === q.providerStart) &&
    sameOfferType(p, q) &&
    p.line === q.line &&
    p.side === q.side &&
    p.book === q.book &&
    p.price === q.price &&
    matchesSelection(p, q) &&
    (!p.bookId || p.bookId === q.bookId)
  );
}
function bookedLeg(q) {
  return {
    name: q.playerName + " · " + marketLabel(q.market),
    playerId: (q.league || "NFL") + "-" + q.player,
    market: q.market,
    side: q.side,
    format: q.format,
    line: q.line,
    mean: null,
    book: q.book,
    bookId: q.bookId,
    selectionKey: selectionKey(q),
    alternate: !!q.alternate,
    ...(q.providerStart ? {providerStart:q.providerStart} : {}),
    event: q.event,
    matchup: eventLabel(quoteEvent(q)),
    price: q.price,
    expiresAt: q.expiresAt,
  };
}
function toggleResearchPick(q) {
  const now = Date.now(), e = quoteEvent(q);
  if (!e || !e.offers.includes(q) || !(Date.parse(e.startsAt) > now && Date.parse(q.updatedAt) <= now && Date.parse(q.expiresAt) <= now) || unavailableOffer(q, e)) {
    refreshBooks();
    return;
  }
  const i = legs.findIndex(p => legMatch(p, q));
  if (i >= 0 && legs[i].line === q.line && legs[i].side === q.side && !legs[i].book) legs.splice(i, 1);
  else {
    const pick = { ...bookedLeg(q), book: null, bookId: null, selectionKey: null, price: null };
    if (i >= 0) legs[i] = pick;
    else legs.push(pick);
  }
  renderLegs();
}
function toggleBookPick(q) {
  if (!liveBooks().includes(q)) {
    refreshBooks();
    return;
  }
  const i = legs.findIndex((p) => legMatch(p, q));
  if (i >= 0 && samePick(legs[i], q)) legs.splice(i, 1);
  else {
    const pick = bookedLeg(q);
    if (i >= 0) legs[i] = pick;
    else legs.push(pick);
  }
  renderLegs();
}
function setProfileAction(b) {
  if (!b.quote) return;
  const prior = legs.find((p) => legMatch(p, b.quote));
  const verb = prior
    ? samePick(prior, b.quote)
      ? "Remove"
      : "Replace"
    : "Add";
  const label = verb + " " + b.pickLabel;
  b.querySelector("strong").textContent = label;
  b.setAttribute("aria-label", label);
}
function updateBookButtons() {
  for (const b of document.querySelectorAll(".pickButtons button"))
    setProfileAction(b);
  for (const b of document.querySelectorAll(".boardPick")) {
    const q = b.quote;
    const prior = legs.find(p => legMatch(p,q));
    const active = !!prior && samePick(prior,q);
    b.setAttribute("aria-pressed", String(active));
    b.setAttribute("aria-label", (active ? "Remove " : prior ? "Replace with " : "Add ") +
      [q.playerName, marketLabel(q.market), b.textContent, q.book].join(" · "));
  }
  for (const b of document.querySelectorAll(".bookToggle,.tapOffer")) {
    const q = b.quote;
    if (!q) continue;
    const prior = legs.find((p) => legMatch(p, q)),
      selected = prior && (b.researchOnly ? !prior.book && prior.line === q.line && prior.side === q.side : samePick(prior, q));
    const verb = selected ? "Remove" : prior ? "Replace" : "Add";
    if (b.classList.contains("tapOffer")) {
      // Keep visible labels separated in both the DOM and the accessible name.
      for (const child of [...b.children].slice(1))
        if (child.previousSibling?.nodeType === Node.ELEMENT_NODE) child.before(" ");
      b.querySelector("strong").textContent =
        (selected ? "✓ " : prior ? "↔ " : "+ ") + pickLabel(q);
    } else if (b.classList.contains("chartPick")) {
      b.textContent = verb + " " + pickLabel(q) + " · " + q.book + " " + priceText(q.price);
    } else b.textContent = verb;
    b.setAttribute("aria-pressed", String(!!selected));
    const label = b.classList.contains("tapOffer")
      ? b.textContent + " · " + q.book +
        (q.source === "PropLine" ? " · PropLine" : "")
      : quoteLabel(q);
    b.setAttribute("aria-label", [verb,q.playerName,marketLabel(q.market),label].join(" "));
  }
}
function priceText(price) {
  return Number.isFinite(price) ? (price > 0 ? "+" : "") + price : "";
}
function pregameClosed(p) {
  if (!["fanduel","draftkings"].includes(p.bookId)) return false;
  if (p.providerStart) return Date.parse(p.providerStart) <= Date.now();
  // Drafts saved before v60 have only a fixture label and event ID.
  const time = scheduleTimes.get(p.playerId?.split?.("-")[0])?.get(p.matchup);
  if (!/^\d{2}:\d{2}$/.test(time)) return false;
  const day = p.matchup.split(" · ").at(-1);
  const options = {timeZone:"America/New_York"};
  const now = new Date();
  const today = now.toLocaleDateString("sv-SE", options);
  return day < today || (day === today && time <= now.toLocaleTimeString("sv-SE", options));
}
function legStatus(p) {
  if (legReport(p)?.status === "Out") return "Reported out · review pick";
  if (!p.book) return "No verified sportsbook offer";
  if (pregameClosed(p)) return "Pregame closed · scheduled start reached";
  const expired = !(Date.parse(p.expiresAt) > Date.now());
  const offers = liveBooks().filter(
    (q) =>
      legMatch(p, q) &&
      q.book === p.book &&
      (!p.bookId || p.bookId === q.bookId) &&
      sameOfferType(p, q) &&
      q.side === p.side,
  );
  const atLine = offers.filter((q) => q.line === p.line);
  if (
    p.bookId === "fanduel" &&
    !p.selectionKey &&
    (atLine.length > 1 || atLine.some((q) => q.requiresSelection))
  )
    return "Choose the exact FanDuel offer in Edit pick";
  if (expired) {
    if (["fanduel","draftkings"].includes(p.bookId) && atLine.length === 1) {
      const [q] = atLine;
      if (q.source === "PropLine" && q.canLink && p.providerStart &&
          !q.requiresSelection && samePick(p, q) &&
          p.matchup === eventLabel(quoteEvent(q)) &&
          Date.parse(q.updatedAt) <= Date.now() &&
          Date.now() - Date.parse(q.updatedAt) < 300000)
        return "";
      if (q.price !== p.price && samePick({...p,price:q.price},q) &&
          p.matchup === eventLabel(quoteEvent(q)) && Date.parse(q.updatedAt) <= Date.now() &&
          Date.now()-Date.parse(q.updatedAt) < 300000)
        return "Price changed · review";
    }
    return "Stale · check book";
  }
  if (offers.some((q) => samePick(p, q))) return "";
  if (p.providerStart && atLine.length && !atLine.some(q =>
    p.providerStart === q.providerStart && p.alternate === q.alternate))
    return "Selection changed · review";
  if (
    p.selectionKey &&
    atLine.length &&
    !atLine.some((q) => matchesSelection(p, q))
  )
    return "Selection changed · review";
  if (offers.some((q) => q.line === p.line)) return "Price changed · review";
  return offers.length
    ? "Line unavailable · review alternatives"
    : "Offer unavailable · check book";
}

// Resolve the exact live record on every render and again at activation.
function pickDestination(p) {
  if (p.bookId !== "fanduel" || legStatus(p)) return null;
  const exact = liveBooks().filter((q) => samePick(p,q));
  if(exact.length === 1 && p.matchup === eventLabel(quoteEvent(exact[0])) && Date.parse(exact[0].updatedAt)<=Date.now()) return exact[0].destination;
  return null;
}
function sameBookOffers(p, offers = liveBooks()) {
  if (!p.bookId || !p.matchup || pregameClosed(p) || legReport(p)?.status === "Out")
    return [];
  const matches = offers.filter(q => {
    if (q.bookId !== p.bookId || q.market !== p.market ||
        (q.league || "NFL") + "-" + q.player !== p.playerId) return false;
    const event = quoteEvent(q);
    if (!event || eventLabel(event) !== p.matchup) return false;
    const before = Date.parse(p.providerStart);
    const after = Date.parse(q.providerStart || event.startsAt);
    return !Number.isFinite(before) || Math.abs(before - after) <= 900000;
  });
  return new Set(matches.map(q => q.event)).size === 1 ? matches : [];
}

function matchesRecheckedQuote(p, q) {
  return samePick({
    ...p, event: q.event, book: q.book, providerStart: q.providerStart,
  }, q);
}

const openPickEditors = new WeakSet();
function reviewActions(info, p, index) {
  researchShare.individual(info,p);
  const destination = pickDestination(p);
  if (destination) {
    const link = node(
      "a",
      destination.kind === "selection"
        ? "FanDuel · one pick ↗"
        : "FanDuel · event only ↗",
      "pickLink",
    );
    link.href = destination.url;
    link.rel = "noopener noreferrer";
    link.target = "_blank";
    link.onclick = (e) => {
      if (pickDestination(p)?.url !== destination.url || legs[index] !== p) {
        e.preventDefault();
        renderLegs();
      }
    };
    info.append(link);
  }
  const exact = liveBooks().find((q) => samePick(p, q));
  if (exact && !legStatus(p)) {
    const chart = action(
      "View chart",
      () => openOfferChart(exact, chart, false),
      "jump legChart",
    );
    chart.setAttribute("aria-label", "View chart for " + p.name);
    chart.pick = p;
    info.append(chart);
  }
  // A price-only change can be accepted without rebuilding a researched pick.
  // Different selections and thresholds still require the full editor.
  const offers = liveBooks(), bookOffers = sameBookOffers(p, offers);
  const rechecked = researchShare.usingBookReview(p);
  const duplicate = q => legs.some(other => other !== p && legMatch(other, q));
  const updates = bookOffers.filter(q =>
    q.price !== p.price && matchesRecheckedQuote({...p, price:q.price}, q),
  );
  if (updates.length === 1 && (rechecked || legStatus(p) === "Price changed · review")) {
    const q = updates[0],
      offeredPrice = q.price;
    const accept = action(
      "Accept " + priceText(p.price) + " → " + priceText(q.price),
      () => {
        if (
          legs[index] !== p ||
          q.price !== offeredPrice ||
          !sameBookOffers(p).includes(q) ||
          duplicate(q) ||
          !matchesRecheckedQuote({ ...p, price: q.price }, q)
        ) {
          renderLegs();
          return;
        }
        legs[index] = { ...p, ...bookedLeg(q), name: p.name, mean: p.mean };
        renderLegs();
        if (rechecked) researchShare.focusBookChoice();
      },
      "jump acceptPrice",
    );
    info.append(accept);
  }
  const status = legStatus(p);
  const alternatives = (rechecked
    ? bookOffers
    : [...new Set([...offers.filter(q => legMatch(p, q)), ...bookOffers])])
    .filter(q => !samePick(p, q) || status)
    .sort((a,b) => Number(b.side === p.side) - Number(a.side === p.side) ||
      Math.abs(a.line - p.line) - Math.abs(b.line - p.line));
  if (!alternatives.length) return;
  const edit = disclosure(rechecked ? "Choose " + p.book + " line" : "Edit pick");
  edit.className = "editPick";
  edit.open = openPickEditors.has(p);
  if (rechecked) edit.dataset.bookReview = "";
  edit.ontoggle = () => {
    if (!edit.isConnected) return;
    if (edit.open) openPickEditors.add(p);
    else openPickEditors.delete(p);
  };
  const select = node("select", null, "search");
  select.setAttribute("aria-label", "New offer for " + p.name);
  select.add(new Option("Choose posted line", ""));
  for (const alternate of [false, true]) {
    const group = node("optgroup");
    group.label = alternate ? "Alternate lines" : "Main lines";
    alternatives.forEach((q, i) => {
      if (!!q.alternate === alternate)
        group.append(new Option(pickLabel(q) + " · " + priceText(q.price) +
          (rechecked ? "" : " · " + q.book) +
          (rechecked && !q.canLink && q.destination?.kind !== "selection" ? " · No link" : "") +
          (q.source === "PropLine" && Date.now()-Date.parse(q.updatedAt)>=300000 ? " · Delayed" : ""),
          String(i)));
    });
    if (group.children.length) select.append(group);
  }
  const preview = node("small", null, "muted");
  const apply = action(
    "Replace pick",
    () => {
      const q = alternatives[select.value];
      if (!q || legs[index] !== p ||
          (rechecked ? !sameBookOffers(p).includes(q) : !liveBooks().includes(q))) {
        refreshBooks();
        $("copyStatus").textContent = "That line changed. Choose a current offer.";
        return;
      }
      if (duplicate(q)) {
        $("copyStatus").textContent = "This player and market are already in your slip.";
        return;
      }
      // A replacement has a different threshold or side. Do not carry over historical counts.
      legs[index] = bookedLeg(q);
      renderLegs();
      $("copyStatus").textContent = "Updated · " + quoteLabel(q);
      if (rechecked) researchShare.focusBookChoice();
    },
    "btn",
  );
  apply.disabled = true;
  select.onchange = () => {
    const q = alternatives[select.value];
    apply.disabled = !q;
    preview.textContent = q && !rechecked
      ? quoteLabel(q) + " · " + new Date(q.updatedAt).toLocaleTimeString()
      : "";
  };
  edit.append(select, preview, apply);
  info.append(edit);
}

// The schedule is independent of the much smaller set of published prices.
const slates = new Map();
const scheduleTimes = new Map();
// Schedule rows carry Eastern wall time. Keep it out of saved pick identity.
function gameTime(game) {
  const league = game.league || "NFL";
  const value = scheduleTimes.get(league)?.get(eventLabel(game));
  if (value !== undefined) return formatScheduleTime(value);
  const [day, time] = easternStart(game.startsAt).split(" · ");
  return day === game.date && time ? time : "Time TBD";
}
function formatScheduleTime(value) {
  if (typeof value === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(value)) {
    const hour = Number(value.slice(0, 2));
    return (hour % 12 || 12) + value.slice(2) + (hour < 12 ? " AM ET" : " PM ET");
  }
  return "Time TBD";
}
function timedEvent(event) {
  return eventLabel(event) + " · " + gameTime(event);
}
function slipMatchup(p) {
  const event = bookEvents().find(e => e.id === p.event && eventLabel(e) === p.matchup);
  if (event) return timedEvent(event);
  const league = p.playerId?.split?.("-")[0];
  const time = scheduleTimes.get(league)?.get(p.matchup);
  return time !== undefined ? p.matchup + " · " + formatScheduleTime(time) : p.matchup || p.event;
}
let chosenGame, slateDate, selectedDay;
function matchGame(e, g) {
  return (
    !!e &&
    (e.league || "NFL") === g.league &&
    e.date === g.date &&
    e.away === g.away &&
    e.home === g.home
  );
}
function selectMatch(game, date = game?.date) {
  $("parlay").classList.remove("reviewMode");
  chosenGame = game;
  if (game) builderRoster.current(game).byPlayer = false;
  selectedDay = date;
  slateDate = date;
  const lab = $("builderLab");
  lab.open = true;
  lab.querySelector(".bookFilters").classList.remove("expanded");
  lab.querySelector(".filterToggle").setAttribute("aria-expanded", "false");
  for (const field of lab.querySelectorAll(
    ".bookFilters input,.bookFilters select",
  ))
    field.value = "";
  drawSchedule();
  drawBooks(lab, liveBooks());
  if (game) $("parlayGames").scrollIntoView({block: "start"});
}
// Display-only published moneyline summaries; never create a selectable quote.
const matchupSnapshots = new Map();
const matchupRequests = new Map();
function matchupOdds(g) {
  const snapshot = matchupSnapshots.get(g.league);
  if (!snapshot || !(Date.now() - snapshot.stamp >= 0 && Date.now() - snapshot.stamp < 21600000)) return null;
  const names = [teamNames[g.away], teamNames[g.home]];
  if (names.some(n => !n)) return null;
  return snapshot.rows.find(r => r.date === g.date && names.every(n => r.teams.includes(n))) || null;
}
function refreshMatchupOdds(league) {
  if (!["NFL", "NBA"].includes(league) || Date.now() - (matchupRequests.get(league) || 0) < 60000) return;
  matchupRequests.set(league, Date.now());
  fetch("./data/" + league.toLowerCase() + "-odds.html", {cache:"no-store", signal:AbortSignal.timeout(8000)})
    .then(r => { if (!r.ok) throw Error(); return r.text(); })
    .then(html => {
      const doc = new DOMParser().parseFromString(html, "text/html");
      const stamp = Date.parse(doc.querySelector("section time")?.textContent);
      const rows = [];
      for (const p of doc.querySelectorAll("section p")) {
        const m = p.textContent.match(/^(\d{4}-\d{2}-\d{2} \d{2}:\d{2}) UTC · (.+?) ([+-]\d+) \(([^)]+)\) \/ (.+?) ([+-]\d+) \(([^)]+)\) · \d+ books$/);
        if (!m || ![m[3],m[6]].every(v => Math.abs(Number(v)) >= 100)) continue;
        const start = Date.parse(m[1].replace(" ", "T") + ":00Z");
        if (!(start > Date.now())) continue;
        rows.push({date:new Date(start).toLocaleDateString("sv-SE",{timeZone:"America/New_York"}),teams:[m[2],m[5]],label:m[2]+" "+m[3]+" ("+m[4]+") / "+m[5]+" "+m[6]+" ("+m[7]+")"});
      }
      matchupSnapshots.set(league,{stamp,rows});
    }).catch(() => matchupSnapshots.delete(league))
    .finally(() => {if (sport === league) drawSchedule();});
}
function drawSchedule() {
  const root = $("parlayGames");
  if (!root || !$("parlay").classList.contains("active")) return;
  refreshMatchupOdds(sport);
  if (chosenGame?.league !== sport) chosenGame = null;
  const today = new Date().toLocaleDateString("sv-SE", {
    timeZone: "America/New_York",
  });
  const games = (slates.get(sport) || [])
    .filter(([day]) => day >= today)
    .map(([date, away, home, a, h]) => ({
      date,
      away,
      home,
      league: sport,
      score: Number.isFinite(a) && Number.isFinite(h) ? a + "–" + h : null,
    }));
  const activeOffers = liveBooks().filter(q => (q.league || "NFL") === sport && Date.parse(q.updatedAt) <= Date.now());
  const live = new Set(activeOffers.map(quoteEvent));
  for (const e of live) {
    if (!games.some((g) => matchGame(e, g)))
      games.push({ date: e.date, away: e.away, home: e.home, league: sport, startsAt: e.startsAt });
  }
  games.sort((a, b) => a.date.localeCompare(b.date));
  const priced = (g) => [...live].some((e) => matchGame(e, g)) || propLine.players(g).length > 0;
  const days = [...new Set(games.map((g) => g.date))];
  slateDate = days.includes(selectedDay) ? selectedDay : days[0];
  if (chosenGame && !games.some((g) => matchGame(chosenGame, g) && g.date === slateDate)) chosenGame = null;
  showAvailability($("slipReports"), sport, {
    game: chosenGame,
    day: slateDate,
  });
  const head = node("div", null, "slateHead");
  const day = node("select", null, "search");
  day.setAttribute("aria-label", "Schedule date (Eastern)");
  for (const date of days) {
    const label = new Date(date + "T12:00:00Z").toLocaleDateString("en-US", {
      timeZone: "America/New_York",
      weekday: "short",
      month: "short",
      day: "numeric",
    });
    day.add(
      new Option(
        label +
          (games.some((g) => g.date === date && priced(g)) ? " · Props" : ""),
        date,
      ),
    );
  }
  day.value = slateDate;
  day.onchange = () => selectMatch(null, day.value);
  const all = action(
    "All games",
    () => selectMatch(null, day.value),
    "slateAll",
  );
  all.setAttribute("aria-pressed", String(!chosenGame));
  const reload = action(
    "↻",
    async () => {
      reload.disabled = true;
      await loadBooks(true);
    },
    "slateAll",
  );
  reload.setAttribute("aria-label", "Refresh published lines");
  head.append(node("strong", sport), day, all, reload);
  const list = node("div", null, "slateList");
  root.replaceChildren(head, list);
  if (!days.length) {
    day.hidden = true;
    list.append(
      node(
        "small",
        slates.has(sport) ? "No upcoming games listed." : "Checking schedule…",
      ),
    );
    return;
  }
  const slate = games.filter((g) => g.date === slateDate);
  const choices = node("select", null, "search slateChoices");
  choices.setAttribute("aria-label", "Choose any game on " + slateDate);
  choices.add(
    new Option(
      "All " +
        slate.length +
        (slate.length === 1 ? " game · " : " games · ") +
        slate.filter(priced).length +
        " with lines",
      "",
    ),
  );
  for (const [i, g] of slate.entries()) {
    const opt = new Option(
      (teamNames[g.away] || g.away) +
        " @ " +
        (teamNames[g.home] || g.home) + " · " + gameTime(g) +
        (priced(g) ? " · Props" : ""),
      String(i),
    );
    choices.add(opt);
    if (chosenGame && matchGame(chosenGame, g)) choices.value = String(i);
  }
  choices.onchange = () =>
    selectMatch(
      choices.value === "" ? null : slate[Number(choices.value)],
      slateDate,
    );
  list.before(choices);
  const shown = activeOffers.filter((q) =>
    chosenGame
      ? matchGame(quoteEvent(q), chosenGame)
      : quoteEvent(q).date === slateDate,
  );
  const status = node("div", null, "lineCoverage");
  if (shown.length) {
    const newest = shown.reduce(
      (latest, q) => Math.max(latest, Date.parse(q.updatedAt)),
      0,
    );
    const label = node("small", "Latest quote " +
      new Date(newest).toLocaleTimeString("en-US", {
        hour: "numeric",
        minute: "2-digit",
        timeZoneName: "short",
      }));
    const timed = shown.find(q => Date.parse(q.updatedAt) === newest && q.timing);
    if (timed) {
      const { snapshotAt, verifiedAt, receivedAt } = timed.timing;
      const utc = t => new Date(t).toISOString();
      label.title = [
        "Source " + utc(newest),
        "Snapshot " + utc(snapshotAt),
        verifiedAt !== undefined ? "Verified " + utc(verifiedAt) : "",
        "Received " + utc(receivedAt),
      ].filter(Boolean).join(" · ");
    }
    status.append(label);
  } else {
    status.append(
      node(
        "small",
        chosenGame && propLine.syncing(chosenGame) ? "Prices syncing" :
          (chosenGame ? propLine.players(chosenGame).length : slate.some(priced)) ? "Checking player prices…" : chosenGame?.score
          ? "Final · Player history available"
          : "No current lines · Player history available",
      ),
    );
    const available = games.find(priced);
    if (available && !(chosenGame ? priced(chosenGame) : slate.some(priced)))
      status.append(
        action(
          "See games with lines",
          () => selectMatch(null, available.date),
          "jump",
        ),
      );
  }
  list.after(status);
  const visible = slate;
  for (const g of visible) {
    const card = action(
      "",
      () => selectMatch(chosenGame && matchGame(chosenGame, g) ? null : g, g.date),
      "slateGame",
    );
    const selected = !!chosenGame && matchGame(chosenGame, g);
    card.setAttribute("aria-pressed", String(selected));
    const matchup = node("div",null,"guidedMatchup");
    for (const [team,role] of [[g.away,"Away"],[g.home,"Home"]]) {
      const side = node("div",null,"guidedTeam");
      side.append(node("span",teamInfo(team).code,"guidedTeamCode"),node("strong",teamNames[team]||team),node("small",role));
      matchup.append(side);
    }
    const count = new Set([...activeOffers.filter(q=>matchGame(quoteEvent(q),g)), ...propLine.players(g)].map(q=>q.player)).size;
    const footer = node("div",null,"guidedGameFooter");
    footer.append(node("small",selected?"Selected · Change game":priced(g)?"Props ›":g.score||"Research ›",priced(g)?"accent":"muted"),node("small",count?count+" listed players":g.score?"Player profiles available":"No player lines yet"));
    card.append(node("span", gameTime(g), "gameTime"), matchup,footer);
    if (!g.score) card.append(spreadLabel(g));
    list.append(card);
  }
  if (chosenGame) {
    const { league, away, home } = chosenGame;
    const links = builderRoster.teams(chosenGame);
    const title = node("h2", (teamNames[away] || away) + " @ " + (teamNames[home] || home));
    const back = action("‹ Games", () => selectMatch(null, slateDate), "jump");
    back.setAttribute("aria-label","Back to games");
    const roster = matchupPlayers(chosenGame);

    const bar = node("div", null, "boardGame");
    bar.append(back, title, node("span", gameTime(chosenGame), "gameTime"));
    if (!chosenGame.score) bar.append(spreadLabel(chosenGame));
    status.prepend(reload);
    root.replaceChildren(bar, status, links, roster);
  }
}
document.querySelectorAll(".tab").forEach((b) =>
  b.addEventListener("click", () => {
    $("parlay").classList.remove("reviewMode");
    chosenGame = null;
    updateReports();
    drawBooks($("lineLab"), liveBooks());
    selectedDay = slateDate = null;
    if ($("parlay").classList.contains("active")) selectMatch(null);
  }),
);

// Reuse the directory's identifiers so listing-only players stay accessible.
let rosterPanel;
function matchupPlayers(game) {
  if (rosterPanel && matchGame(rosterPanel.game, game)) return rosterPanel;
  const panel = disclosure("Browse full roster · player profiles");
  panel.game = game;
  panel.className = "matchPlayers";
  rosterPanel = panel;
  panel.ontoggle = async () => {
    if (!panel.open || panel.childElementCount > 1) return;
    const body = node("div", "Loading players…");
    panel.append(body);
    try {
      const { league, away, home } = game;
      const nba = league === "NBA";
      const index = await localJSON(nba ? "nba/index" : "nfl/profiles/index");
      const players = new Map(index.players.map((p) => [listingId(p), p]));
      if (!nba) {
        const roster = await localJSON("nfl/roster");
        if (roster.retrieved_at !== index.retrieved_at) throw Error();
        for (const p of roster.players)
          players.set(listingId(p), { ...players.get(listingId(p)), ...p });
      }
      const pool = [...players.values()].filter((p) =>
        [away, home].includes(p.last_recorded_team),
      );
      if (nba) lineupIndex(pool);
      pool.sort(
        (a, b) =>
          Number(!!firstTeam(b)) - Number(!!firstTeam(a)) ||
          Number(reserveRole(b)) - Number(reserveRole(a)) ||
          rankOrder(a) - rankOrder(b) ||
          a.name.localeCompare(b.name),
      );
      const filters = node("div", null, "filterRow");
      const side = node("select", null, "search"),
        role = node("select", null, "search");
      side.setAttribute("aria-label", "Matchup team");
      role.setAttribute("aria-label", "Matchup lineup");
      side.add(new Option("Both teams", ""));
      for (const id of [away, home])
        side.add(new Option(teamNames[id] || id, id));
      role.add(new Option("All players", ""));
      if (pool.some(firstTeam))
        role.add(new Option(nba ? "Starters" : "First team", "first"));
      if (pool.some((p) => reserveRole(p)))
        role.add(new Option(nba ? "Bench" : "Backups", "bench"));
      filters.append(side, role);
      const state = { unit: "", position: "" };
      const positions = builderRoster.controls(league, state, draw);
      side.value = builderRoster.current(game).team;
      panel.syncTeam = id => { side.value = id; draw(); };
      const input = node("input", null, "search");
      input.type = "search";
      input.placeholder = "Search both teams";
      input.setAttribute("aria-label", input.placeholder);
      const list = node("div", null, "matchPlayerList");
      const count = node("small");
      function draw() {
        list.replaceChildren();
        const find = playerFinder(input.value);
        const hits = pool.filter(
          (p) =>
            builderRoster.group(p, league, state) &&
            (!side.value || p.last_recorded_team === side.value) &&
            (!role.value ||
              (role.value === "first" ? firstTeam(p) : reserveRole(p))) &&
            find(p),
        );
        count.textContent = hits.length + " · Last listed team";
        const groups = new Map();
        for (const p of hits) {
          const position = builderRoster.group(p, league, state);
          if (!groups.has(position)) groups.set(position, []);
          groups.get(position).push(p);
        }
        for (const [position, people] of groups) {
          list.append(node("h4", position + " · " + people.length));
          for (const p of people) {
            const button = action(
              "",
              () =>
                openRef({
                  league,
                  kind: "player",
                  id: listingId(p),
                  origin: {
                    page: "parlay",
                    game,
                    button,
                    scroll: window.scrollY,
                    top: button.getBoundingClientRect().top,
                    builderOpen: $("builderLab").open,
                  },
                }),
              "matchPlayer",
            );
            button.append(
              node("strong", p.name),
              node(
                "small",
                [p.last_recorded_team, p.position, lineupLabel(p, league)]
                  .filter(Boolean)
                  .join(" · "),
              ),
            );
            list.append(button);
          }
        }
      }
      input.oninput = draw;
      side.onchange = () => builderRoster.switchTeam(game, side.value);
      role.onchange = draw;
      body.replaceChildren(input, filters, positions, count, list);
      draw();
    } catch {
      body.textContent = "Roster unavailable. Try again later.";
    }
  };
  return panel;
}

// Poll the published revision while Research, Props or the builder shows lines.
let lineRevision,
  checkingRevision = false;
async function readRevision() {
  const response = await fetch("./data/lines-version.json", {
    cache: "no-store",
    signal: AbortSignal.timeout(3000),
  });
  return response.ok ? (await response.text()).trim() : null;
}
async function checkLineRevision() {
  if (
    document.hidden || !navigator.onLine ||
    checkingRevision ||
    !document.querySelector(
      "#parlay.active,#profile.active,#research.active #lineLab[open]:not([hidden])",
    )
  )
    return;
  try {
    checkingRevision = true;
    const revision = await readRevision().catch(()=>null);
    // The Pages comparison file and Worker have independent publishers.
    if (!revision && !propLine.enabled) return;
    if (pendingBooks) await pendingBooks;
    if ((!revision || lineRevision === revision) && !(propLine.enabled && Date.now() >= nextFetch)) return;
    const events = bookEvents(await loadBooks(true, false, [], true));
    if (!document.querySelector("#profile.active .marketTitle")) return;
    const d = selectedProfile.nflData;
    const event = events.find(
      (e) =>
        (e.league || "NFL") === selectedProfile.league &&
        (!d.selectedGame || matchGame(e, d.selectedGame)) &&
        (!d.selectedEvent || d.selectedEvent === e.id) &&
        e.offers.some((q) => q.player === d.id && q.team === d.lastTeam),
    );
    if (JSON.stringify(event) !== JSON.stringify(d.propEvent)) {
      d.propEvent = event;
      redrawHistory();
    }
  } catch {
    /* Existing expiry timers remain authoritative offline. */
  } finally {
    checkingRevision = false;
  }
}
setInterval(checkLineRevision, 20000);
document.addEventListener("visibilitychange", checkLineRevision);
window.addEventListener("online", checkLineRevision);

// One display-only pregame reference per matchup. No player or price requests.
let spreadTimer, spreadWake = Infinity;
function spreadLabel(game) {
  const el = node("span", null, "matchSpread");
  el.game = game;
  paintSpread(el);
  return el;
}
function refreshSpreads() {
  document.querySelectorAll(".matchSpread").forEach(paintSpread);
}
function paintSpread(el) {
  const game = el.game;
  el.hidden = true;
  el.textContent = "";
  if (!game) return;
  const matches = propLine.board(game.league).filter(g => matchGame(g, game));
  if (matches.length !== 1) return;
  const [fixture] = matches;
  const q = fixture.spread;
  const books = {fanduel:"FanDuel", draftkings:"DraftKings", thescorebet:"theScore Bet"};
  if (!q || !Object.hasOwn(books,q.book) || !Number.isSafeInteger(q.at) ||
      !Number.isFinite(q.homePoint) || !Number.isSafeInteger(q.homePoint*2)) return;
  const age = Date.now() - q.at;
  if (age < 0 || age >= 600000) return;
  const team = q.homePoint < 0 ? game.home : game.away;
  const points = Math.abs(q.homePoint);
  const line = points ? teamInfo(team).code + " −" + points : "Pick’em";
  const delayed = age >= 300000 || propLine.coverage(game.league).state === "delayed";
  const description = points ? (teamNames[team] || team) + " favored by " + points +
    (points === 1 ? " point" : " points") : "Neither team favored";
  el.textContent = "Spread · " + line + " · " + books[q.book] + (delayed ? " · Delayed" : "");
  el.title = description + " · Updated " + new Date(q.at).toLocaleTimeString();
  el.hidden = false;
  const wake = Math.min(fixture.until, Date.parse(fixture.startsAt), q.at + (age < 300000 ? 300000 : 600000));
  if (wake < spreadWake) {
    clearTimeout(spreadTimer);
    spreadWake = wake;
    spreadTimer = setTimeout(() => {
      spreadWake = Infinity;
      refreshSpreads();
    }, Math.max(1,wake-Date.now()+1));
  }
}
document.addEventListener("visibilitychange", refreshSpreads);
