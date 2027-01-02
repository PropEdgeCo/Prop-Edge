const matchday = (() => {
  const overview = $("matchdayOverview");
  const panel = $("matchdayGame");
  const slate = $("gamePreview");
  const title = $("matchdaySlateTitle");
  const dateLabel = new Intl.DateTimeFormat("en-US", {
    timeZone: "UTC", weekday: "short", month: "short", day: "numeric",
  });
  const shortDate = day => dateLabel.format(new Date(day + "T12:00:00Z"));
  const teamName = id => teamNames[id] || id;
  const initialRows = 6;
  let selected;

  function close(restore = false) {
    if (!selected) return;
    const previous = selected;
    selected = undefined;
    request++;
    panel.hidden = true;
    panel.replaceChildren();
    overview.hidden = false;
    if (restore) {
      const target = previous.button.isConnected ? previous.button : slate.querySelector("button");
      target?.focus({preventScroll:true});
      scrollTo({top:previous.scroll,behavior:"instant"});
    }
  }

  function render(league, games, today) {
    const date = $("matchdayDate");
    date.dateTime = today;
    date.textContent = shortDate(today);
    const next = games.find(([day, , , awayScore, homeScore]) =>
      day > today && awayScore === null && homeScore === null)?.[0];
    const hasToday = games.some(([day]) => day === today);
    const day = hasToday ? today : next;
    title.textContent = hasToday || !day ? "Today’s games" : "Next games · " + shortDate(day);
    const fragment = document.createDocumentFragment();
    if (!day) fragment.append(node("p","No games listed today.","muted"));
    for (const [date, away, home, awayScore, homeScore] of games) {
      if (date !== day) continue;
      if (date !== today && (awayScore !== null || homeScore !== null)) continue;
      const game = {league, date, away, home};
      const tile = action("", () => appHistory.transition(() => open(game,tile)), "previewGame");
      const final = [awayScore, homeScore].every(score => Number.isInteger(score) && score >= 0);
      const meta = node("span",null,"matchdayMeta");
      meta.append(node("span",gameTime(game),"gameTime"));
      if (final) meta.append(node("small","Final"));
      const teams = node("span",null,"matchdayTeams");
      for (const [id, score] of [[away, awayScore], [home, homeScore]]) {
        const team = node("span",null,"matchdayTeam");
        team.append(node("b",teamInfo(id).code,"clubCode"),node("strong",teamName(id)));
        if (final) team.append(node("b",String(score),"matchdayScore"));
        teams.append(team);
      }
      const chevron = node("span","›","matchdayChevron");
      chevron.setAttribute("aria-hidden","true");
      tile.append(meta,teams,chevron);
      if (!final) tile.append(spreadLabel(game));
      fragment.append(tile);
    }
    slate.replaceChildren(fragment);
    return !!next || games.some(([date,,,a,h]) => date === today && a === null && h === null);
  }

  function open(game, button) {
    const {league, away, home} = game;
    const view = {game, button, scroll:scrollY};
    selected = view;
    overview.hidden = true;
    panel.hidden = false;
    const back = action("‹ Matchday", () => {
      if (!appHistory.back(state => state.page === "home" && !state.matchday?.view))
        appHistory.transition(() => close(true));
    }, "jump matchdayBack");
    const heading = node("h1",teamName(away) + " at " + teamName(home));
    heading.id = "matchdayGameTitle";
    heading.tabIndex = -1;
    const meta = node("p",shortDate(game.date) + " · " + gameTime(game),"muted");
    const marketHead = node("h2","Common markets");
    const markets = node("div", null, "matchdayMarkets");
    markets.setAttribute("role","group");
    markets.setAttribute("aria-label","Common markets");
    let key = "";
    for (const [market, label] of marketBoard.commonMarkets(league)) {
      const chip = action(label, () => {
        key = key === market ? "" : market;
        for (const b of markets.children) b.setAttribute("aria-pressed", String(b === chip && !!key));
        filter();
      });
      const stat = marketLabel(market);
      if (label !== stat) chip.setAttribute("aria-label", label + " · " + stat);
      chip.setAttribute("aria-pressed","false");
      markets.append(chip);
    }
    const builder = action("Game props & prices", () => {
      switchTab("parlay");
      if (!matchGame(chosenGame, game)) selectMatch(game);
      else {
        $("parlay").classList.remove("reviewMode");
        $("parlayGames").scrollIntoView({block:"start"});
      }
    }, "jump matchdayBuilder");
    const head = node("div",null,"matchdayGameHead");
    head.append(back,builder,heading,meta,spreadLabel(game));
    const input = node("input",null,"search");
    input.type = "search";
    input.placeholder = "Find a player";
    input.setAttribute("aria-label","Search matchup players");
    const team = node("select",null,"search");
    team.setAttribute("aria-label","Matchup team");
    team.add(new Option("Both teams",""));
    for (const id of [away,home]) team.add(new Option(teamName(id),id));
    const filters = node("div",null,"matchdayFilters");
    filters.append(input,team);
    const moreFilters = disclosure("Player filters");
    const position = node("select", null, "search");
    position.setAttribute("aria-label", "Matchup position");
    position.add(new Option("All positions", ""));
    const quoted = node("input");
    quoted.type = "checkbox";
    const quotedLabel = node("label");
    quotedLabel.append(quoted, " With current lines");
    moreFilters.append(position, quotedLabel);
    const recent = node("input");
    recent.type = "checkbox";
    if (league === "NBA") {
      const recentLabel = node("label");
      recentLabel.append(recent, " Played in last team listing");
      moreFilters.append(recentLabel);
    }
    const results = node("div",null,"matchdayPlayers");
    const status = node("small",null,"muted");
    status.setAttribute("role","status");
    const more = action("", () => {
      const next = limit;
      limit += 20;
      draw();
      results.children[next]?.focus();
    }, "jump matchdayMore");
    more.hidden = true;
    let pool = [], index, limit = initialRows;
    function draw() {
      if (!index) return;
      const find = playerFinder(input.value);
      const quotedPlayers = quoted.checked ? new Set(liveBooks().filter(offer =>
        (!key || offer.market === key) && matchGame(quoteEvent(offer), game)
      ).map(offer => offer.team + "/" + offer.player)) : null;
      const matches = pool.filter(p => (!team.value || p.last_recorded_team === team.value) &&
        (!position.value || (p.position || "Other") === position.value) &&
        (!quotedPlayers || quotedPlayers.has(p.last_recorded_team + "/" + p.id)) &&
        (!recent.checked || p.playedLastListing === true) && find(p));
      const visible = matches.slice(0, limit);
      const signature = visible.map(p => p.id).join(",");
      status.textContent = matches.length ? matches.length + " players · Last listed team" :
        quotedPlayers ? "No current lines in this view" : "No matching players";
      more.hidden = matches.length <= limit;
      more.textContent = "Show more players (" + (matches.length - limit) + ")";
      if (results.dataset.players === signature) return;
      results.dataset.players = signature;
      results.replaceChildren();
      for (const p of visible) {
        const label = node("small",[teamInfo(p.last_recorded_team).code,p.position].filter(Boolean).join(" · "));
        const b = action("", () => openListedProfile(p,league,index,{
          b, meta:label, details:p.position, team:"",
          origin:{page:"home", matchday:true, game, key, button:b, scroll:scrollY},
        }), "matchdayPlayer");
        b.dataset.player = p.id;
        b.dataset.team = p.last_recorded_team;
        b.append(node("span",p.name),label);
        injuryTag(b, designation(p.id, p.last_recorded_team, game));
        decoratePlayer(b,p.id,p.name);
        results.append(b);
      }
    }
    function filter() {
      limit = initialRows;
      draw();
    }
    input.oninput = team.onchange = position.onchange = quoted.onchange = recent.onchange = filter;
    view.refreshLines = () => { if (quoted.checked && panel.contains(results)) draw(); };
    panel.replaceChildren(head,gameInjuries(game),marketHead,markets,node("h2","Players"),filters,moreFilters,status,results,more);
    scrollTo({top:0,behavior:"instant"});
    heading.focus({preventScroll:true});
    async function load() {
      status.textContent = "Loading players…";
      try {
        const listing = await readDirectoryIndex(league);
        if (selected !== view) return;
        index = listing.index;
        const starter = p => Number(!!firstTeam(p) && (league === "NFL" || p.confirmed));
        const compare = (a,b) => starter(b) - starter(a) ||
          (league === "NFL" ? rankOrder(a) - rankOrder(b) : 0) ||
          (b.records ?? 0) - (a.records ?? 0) || a.name.localeCompare(b.name);
        const sides = [away,home].map(id => index.players.filter(p => p.last_recorded_team === id).sort(compare));
        pool = Array.from({length:Math.max(...sides.map(list=>list.length))},(_,i) =>
          sides.flatMap(list=>list[i] ? [list[i]] : [])).flat();
        for (const value of [...new Set(pool.map(p => p.position || "Other"))].sort())
          position.add(new Option(value, value));
        draw();
      } catch {
        if (selected === view)
          status.replaceChildren("Players unavailable. ",action("Retry",load,"jump"));
      }
    }
    load();
    if (league === "NFL") checkReports();
  }

  for (const button of document.querySelectorAll(".tab"))
    button.addEventListener("click", () => { if (selected && selected.game.league !== sport) close(); });
  return {
    close, render,
    refreshLines: () => selected?.refreshLines(),
    capture: () => ({ view: selected, children: [...panel.childNodes] }),
    restore({ view, children }) {
      selected = view;
      panel.replaceChildren(...children);
      panel.hidden = !view;
      overview.hidden = !!view;
      if (view) {
        const reports = panel.querySelector(".matchupReports");
        showAvailability(reports, view.game.league, { game: view.game });
        showMatchdayInjuries();
        view.refreshLines();
      }
    },
  };
})();
