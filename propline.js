// Set only after verifying the existing Worker on its account's workers.dev host.
const propLineHost = "https://propedge-api-sky-f722.db59th5d46.workers.dev";
const propLine = (() => {
  const enabled =
    location.origin === "https://propedgeco.github.io" &&
    /^https:\/\/propedge-api-sky-f722\.[a-z0-9-]+\.workers\.dev$/.test(
      propLineHost,
    );
  const pilotEnabled = new URLSearchParams(location.search).get("nbaPipeline") === "1";
  const featuredBooks = new Set(["fanduel", "draftkings", "betmgm", "fanatics", "thescorebet"]);
  const states = new Map(),
    checkedAt = new Map();
  const pending = new Map(),
    asked = new Set(),
    boards = new Map();
  let generation = 0;
  // A player switch used to refetch both catalogs, recent players and
  // every slip leg. Reuse recent validated responses in this tab only.
  const recent = new Map();
  // Count network reads only. Leave headroom below the edge's 40/minute
  // for a profile, manual refresh or slip. Never charge cached/in-flight reads.
  const reads = [];
  let resumeTimer, limitedUntil = 0;
  function deferPreview(until) {
    clearTimeout(resumeTimer);
    resumeTimer = setTimeout(() => {
      if (document.hidden || !chosenGame || !$("parlay").classList.contains("active") ||
          builderRoster.current(chosenGame).byPlayer) return;
      loadBooks(true,true);
    }, Math.max(1,until-Date.now()+100));
  }
  function get(path, browsing, previewOnly = false, snapshotAt) {
    if (pending.has(path)) return pending.get(path);
    const entry = recent.get(path);
    const now = Date.now();
    if (browsing && entry && entry.loaded <= now && now < entry.until &&
        (snapshotAt === undefined || snapshotAt === entry.data.at))
      return Promise.resolve(entry.data);
    while (reads.length && reads[0]<=now-60000) reads.shift();
    if (previewOnly && (reads.length>=32 || now<limitedUntil)) {
      deferPreview(Math.max(limitedUntil, reads.length>=32 ? reads[0]+60000 : 0));
      return Promise.resolve({status:"rate limited",games:[]});
    }
    reads.push(now);
    recent.delete(path);
    pending.set(
      path,
      fetch(propLineHost + "/v1/" + path, {
        cache: "no-store",
        credentials: "omit",
        redirect: "error",
        signal: AbortSignal.timeout(4500),
      })
        .then(async (r) => {
          if (r.status === 429) {
            limitedUntil = Date.now()+60000;
            if (previewOnly || !path.includes("/")) deferPreview(limitedUntil);
            return { status: "rate limited", games: [] };
          }
          if (!r.ok) throw Error();
          const data = await r.json();
          const age = Date.now() - data.at;
          if (
            !["current", "delayed"].includes(data.status) ||
            !Number.isSafeInteger(data.at) ||
            !(age >= 0 && age < 600000) ||
            !Array.isArray(data.games)
          )
            return {
              games: [],
              status:
                data.status === "stale" || age >= 600000
                  ? "stale"
                  : "unavailable",
              at: Number.isFinite(data.at) && age >= 0 ? data.at : undefined,
            };
          // Do not extend the source window or keep a withdrawn quote
          // after an explicit refresh. Every read still revalidates offers.
          const loaded = Date.now();
          data.receivedAt = loaded;
          let until = Math.min(loaded + 45000, data.at + 600000);
          for (const game of data.games) {
            if (!Array.isArray(game.offers)) continue;
            for (const quote of game.offers)
              until = Math.min(until, Date.parse(quote.updatedAt) + 600000);
          }
          if (data.games.length && until > loaded) {
            recent.set(path, { data, loaded, until });
            if (recent.size > 36) recent.delete(recent.keys().next().value);
          }
          return data;
        })
        .catch(() => ({ status: "unavailable", games: [] }))
        .finally(() => pending.delete(path)),
    );
    return pending.get(path);
  }
  function want(league, id) {
    if (
      !enabled ||
      !/^(NBA\/\d{1,10}|NFL\/\d{2}-\d{7})$/.test(league + "/" + id)
    )
      return false;
    const key = league + "/" + id;
    asked.delete(key);
    asked.add(key);
    if (asked.size > 3) asked.delete(asked.values().next().value);
    return true;
  }
  function board(league) {
    return (boards.get(league) || []).filter(
      (g) => g.until > Date.now() && Date.parse(g.startsAt) > Date.now(),
    );
  }
  function players(game) {
    const g = board(game.league).find((g) => matchGame(g, game));
    return g?.players.filter((p) => !unavailableOffer(p, g)) || [];
  }
  // Bounded catalog expansion only on the visible game. Existing slip and
  // explicitly requested identities always have priority over the preview.
  let previewBatch;
  function previewStatus(game) {
    if (!previewBatch || !matchGame(game,previewBatch.game)) return "";
    const values = previewBatch.paths.map(path=>states.get(path));
    if (values.includes("rate limited")) return "limited";
    if (values.some(x=>!["current","delayed"].includes(x))) return "partial";
    return "";
  }
  function preview(game, ids, market, more = false) {
    if (!enabled || !ids.length || !$("parlay").classList.contains("active")) return false;
    const current = previewBatch && matchGame(previewBatch.game,game);
    const ranked = ids.slice(0,8).map(id=>game.league+"/"+id);
    if (current && previewBatch.market !== market &&
        ranked.some(path=>!previewBatch.paths.includes(path))) more="market";
    if (current && !more && (previewBatch.loading || !previewBatch.away))
      return previewBatch.loading;
    const offset = current && more === true ? previewBatch.offset % ids.length : 0;
    const paths = ids.slice(offset,offset+8).map(id=>game.league+"/"+id);
    const batch = {game, paths, market, offset:offset+paths.length, loading:true};
    previewBatch=batch;

    queueMicrotask(async()=>{
      if (previewBatch!==batch) return;
      if (!chosenGame || !matchGame(chosenGame,game) || !$("parlay").classList.contains("active")) {
        previewBatch = null;
        return;
      }
      try {
        await loadBooks(true,true);
      } finally {
        batch.loading=false;
        if (previewBatch===batch && chosenGame && matchGame(game,chosenGame))
          drawBooks($("builderLab"),liveBooks());
      }
    });
    return true;
  }
  async function sync(primary, browsing = false, shared = []) {
    if (!enabled) return primary;
    const serial = ++generation;
    const pilot = pilotEnabled && chosenGame?.league === "NBA" ? chosenGame : null;
    const wanted = new Set();
    for (const leg of legs) {
      const id = leg.playerId?.replace?.(/^([A-Z]{3})-/, "$1/");
      if (/^(NBA\/\d{1,10}|NFL\/\d{2}-\d{7})$/.test(id)) wanted.add(id);
    }
    for (const path of shared) wanted.add(path);
    for (const path of asked) wanted.add(path);
    const priority = new Set(wanted);
    if (previewBatch) {
      previewBatch.away = !chosenGame || !matchGame(previewBatch.game, chosenGame) ||
        !$("parlay").classList.contains("active") || builderRoster.current(chosenGame).byPlayer;
      if (!previewBatch.away)
        for (const path of previewBatch.paths) wanted.add(path);
    }
    const reports = new Map(),
      stamps = new Map();
    const next = new Map(),
      events = primary.map((e) => ({ ...e, offers: [...e.offers] }));
    const leagues = ["NBA", "NFL"];
    const outcomes = await Promise.allSettled(
      leagues.map(async (league) => {
        const paths = [...wanted]
          .filter((k) => k.startsWith(league + "/"))
          .slice(0, 16);
        let catalog, results, pilotFixture;
        if (pilot && league === "NBA") {
          // Read a selected matchup's generation before using cached player quotes.
          catalog = await get(league, browsing);
          const matches = catalog.games.filter(g => matchGame(g, pilot));
          if (matches.length === 1 && Array.isArray(matches[0].ids))
            pilotFixture = matches[0];
          const members = new Set(pilotFixture?.ids);
          results = await Promise.all(paths.map(path => get(
            path, browsing, !priority.has(path),
            members.has(path.split("/")[1]) ? catalog.at : undefined,
          )));
        } else {
          [catalog, ...results] = await Promise.all(
            [league, ...paths].map(path => get(path, browsing, path!==league && !priority.has(path))),
          );
        }
        reports.set(league, catalog.status);
        stamps.set(league, catalog.at);
        paths.forEach((path, i) => reports.set(path, results[i].status));
        if (!catalog.games.length) return;
        const nba = league === "NBA";
        // Both NFL files are required. Avoid a second serial round trip.
        const [roster, schedule] = await Promise.all(
          nba
            ? [localJSON("nba/index")]
            : [localJSON("nfl/roster"), localJSON("nfl/context")],
        );
        builderRoster.remember(league, roster);
        const fixtures = (nba ? roster : schedule).fixtures;
        const ids = new Map(roster.players.map((p) => [p.id, p]));
        const list = [];
        for (const g of catalog.games) {
          const start = Date.parse(g.startsAt);
          if (
            g.league !== league ||
            !Array.isArray(g.ids) ||
            !(start > Date.now()) ||
            new Date(start).toLocaleDateString("sv-SE", {
              timeZone: "America/New_York",
            }) !== g.date ||
            !fixtures.some(
              ([date, a, h]) => g.date === date && g.away === a && g.home === h,
            )
          )
            continue;
          const matches = primary.filter((e) => matchGame(e, g));
          if (
            matches.length > 1 ||
            (matches.length &&
              Math.abs(Date.parse(matches[0].startsAt) - start) > 900000)
          )
            continue;
          const id =
            matches[0]?.id || ["pl", league, g.date, g.away, g.home].join("-");
          const game = {
            id,
            league,
            date: g.date,
            away: g.away,
            home: g.home,
            startsAt: g.startsAt,
            until: catalog.at + 600000,
            spread: g.spread,
            players: [],
          };
          for (const player of new Set(g.ids)) {
            const p = ids.get(player);
            if (
              !p ||
              ![g.away, g.home].includes(p.last_recorded_team) ||
              !(nba
                ? Number.isInteger(p.records) &&
                  p.records >= 0 &&
                  p.last_date >= roster.season + "-10-01" &&
                  p.last_date <= roster.asof
                : p.confirmed && p.week === roster.week)
            )
              continue;
            const who = {
              player,
              team: p.last_recorded_team,
              playerName: p.name,
            };
            const pos = paths.indexOf(league + "/" + player);
            const data = results[pos];
            if (!data) {
              game.players.push(who);
              continue;
            }
            if (pilot && matchGame(g, pilot) &&
                (g !== pilotFixture || data.at !== catalog.at)) {
              if (data.games.length) {
                game.syncing = true;
                reports.set(paths[pos], "syncing");
              }
              game.players.push(who);
              continue;
            }
            const detail = data.games.find(
              (x) =>
                matchGame(x, g) &&
                x.player === player &&
                x.startsAt === g.startsAt,
            );
            // A temporary failure must not remove the player or the retry path.
            if (!Array.isArray(detail?.offers)) {
              game.players.push(who);
              continue;
            }
            const offers = [];
            for (const raw of detail.offers) {
              // Keep the book wording. Half steps are internal grading cuts for
              // integer events only, never a quoted line for Yes/No or N+.
              let q = raw;
              if (raw.format) {
                if (!["Yes", "No"].includes(raw.side)) continue;
                if (
                  raw.format === "binary"
                    ? raw.line !== null
                    : raw.format !== "milestone" ||
                      !Number.isSafeInteger(raw.line) ||
                      raw.line < 1
                )
                  continue;
                q = {
                  ...raw,
                  side: raw.side === "Yes" ? "Over" : "Under",
                  line: raw.format === "binary" ? 0.5 : raw.line - 0.5,
                };
              }
              const time = Date.parse(q.updatedAt);
              if (
                !(time <= Date.now() && Date.now() - time < 600000) ||
                !/^[a-z0-9_]+$/.test(q.market) ||
                !/^[a-z0-9_]+$/.test(q.bookId) ||
                !featuredBooks.has(q.bookId) ||
                typeof q.book !== "string" ||
                !q.book ||
                !["Over", "Under"].includes(q.side) ||
                !Number.isFinite(q.line) ||
                !Number.isSafeInteger(q.price) ||
                Math.abs(q.price) < 100 ||
                typeof q.alternate !== "boolean"
              )
                continue;
              offers.push({
                ...who,
                league,
                event: id,
                source: "PropLine",
                // The merged game may use a different feed's earlier start.
                providerStart: detail.startsAt,
                book: q.book,
                bookId: q.bookId,
                market: q.market,
                format: q.format,
                side: q.side,
                line: q.line,
                price: q.price,
                alternate: q.alternate,
                updatedAt: q.updatedAt,
                ...(g === pilotFixture ? { timing: {
                  snapshotAt: data.at,
                  ...(Number.isSafeInteger(data.verifiedAt) &&
                    data.at <= data.verifiedAt && data.verifiedAt <= data.receivedAt
                    ? { verifiedAt: data.verifiedAt } : {}),
                  receivedAt: data.receivedAt,
                } } : {}),
                expiresAt: new Date(time + 600000).toISOString(),
                destination: null,
                canLink: raw.canLink === true,
              });
            }
            game.players.push(who);
            if (!offers.length) continue;
            let event = events.find((e) => e.id === id);
            if (!event) {
              event = {
                id,
                league,
                date: g.date,
                away: g.away,
                home: g.home,
                startsAt: g.startsAt,
                offers: [],
              };
              events.push(event);
            }
            if (Date.parse(event.startsAt) > start) event.startsAt = g.startsAt;
            // Reconcile only offers that describe the same book, market,
            // format and side. A milestone can share a grading cut with O/U.
            const buckets = new Map();
            const bucket = (q) =>
              JSON.stringify([q.bookId, q.market, q.format, q.side]);
            const now = Date.now();
            const linkable = (q) =>
              q.destination?.kind === "selection" ||
              (q.source === "PropLine" && q.canLink &&
                now - Date.parse(q.updatedAt) < 300000);
            const other = [];
            for (const q of event.offers) {
              if (q.player !== player) {
                other.push(q);
                continue;
              }
              const key = bucket(q);
              if (!buckets.has(key)) buckets.set(key, []);
              buckets.get(key).push(q);
            }
            for (const q of offers) {
              const key = bucket(q), rows = buckets.get(key) || [];
              const conflict = (x) =>
                x.alternate === q.alternate &&
                (!q.alternate || x.line === q.line);
              const preferExisting = (x) => {
                if (!conflict(x) || Date.parse(x.expiresAt) <= now) return false;
                // A transferable quote can replace an equivalent comparison
                // price. Never upgrade a quote by substituting a line or price.
                if (x.line === q.line && x.price === q.price &&
                    linkable(x) !== linkable(q)) return linkable(x);
                return Date.parse(x.updatedAt) >= Date.parse(q.updatedAt);
              };
              if (!rows.some(preferExisting))
                buckets.set(key, [...rows.filter((x) => !conflict(x)), q]);
            }
            event.offers = other.concat(...buckets.values());
          }
          if (game.players.length || game.spread) list.push(game);
        }
        next.set(league, list);
      }),
    );
    outcomes.forEach((result,i)=>{
        if (result.status==="fulfilled") return;
        // A schedule or roster outage must not discard the other league.
        const league = leagues[i];
        reports.set(league,"unavailable");
        for (let j=events.length-1;j>=0;j--) {
          const event=events[j];
          if ((event.league||"NFL")!==league) continue;
          const original=primary.find(e=>e.id===event.id);
          if (original) events[j]={...original,offers:[...original.offers]};
          else events.splice(j,1);
        }
    });
    if (serial === generation) {
      states.clear();
      for (const [key, stamp] of stamps) checkedAt.set(key, stamp);
      for (const [k, v] of reports) states.set(k, v);
      boards.clear();
      for (const [k, v] of next) boards.set(k, v);
    }
    return events;
  }
  function chooser(panel) {
    panel.querySelector(".plPlayers")?.remove();
    const pool = board(sport).flatMap(players);
    if (!pool.length) return;
    const menu = node("select", null, "search plPlayers");
    menu.setAttribute("aria-label", "PropLine player");
    menu.add(new Option("PropLine · Choose a player", ""));
    for (const p of new Map(pool.map((p) => [p.player, p])).values())
      menu.add(new Option(p.playerName + " · " + p.team, p.player));
    menu.onchange = async () => {
      const player = menu.value,
        league = sport;
      if (!want(league, player)) return;
      menu.disabled = true;
      await loadBooks(true, true);
      if (sport !== league) return;
      const filters = panel.querySelector(".bookFilters");
      for (const el of filters.querySelectorAll("select,input")) el.value = "";
      filters.querySelector("input").value = pool.find(
        (p) => p.player === player,
      ).playerName;
      drawBooks(panel, liveBooks());
    };
    panel.querySelector(".bookFilters").before(menu);
  }
  function status(league, player) {
    if (!enabled) return "";
    const state =
      states.get(league) === "current"
        ? states.get(league + "/" + player) || "current"
        : states.get(league);
    return state && state !== "current" ? "PropLine · " + state : "";
  }
  function coverage(league) {
    const at = checkedAt.get(league);
    const age = Date.now() - at;
    const state = !enabled
      ? "disabled"
      : age >= 600000
        ? "stale"
        : states.get(league) || "unavailable";
    const games = board(league).filter(g=>g.players.length);
    return {
      state,
      at,
      fixtures: games.length,
      listings: games.reduce((n, g) => n + players(g).length, 0),
    };
  }
  const syncing = game => !!board(game.league).find(g => matchGame(g, game))?.syncing;
  return { enabled, preview, previewStatus, sync, want, board, players, chooser, status, coverage, syncing };
})();

// The lab uses a sportsbook threshold only as a reference for the user's sample.
// Keep the optional calculator independent of verified research and prices.
let labRequest = 0,
  labSelection = null;
async function openLabResearch() {
  const box = $("labResearch"),
    league = sport;
  if (box.dataset.league === league && box.querySelector("select")) {
    if (
      selectedProfile?.league === league &&
      selectedProfile.nflData?.id &&
      (selectedProfile.nflData.id !== labSelection?.id ||
        selectedProfile.market !== labSelection?.key)
    )
      loadLabPlayer(league, selectedProfile.nflData.id, selectedProfile.market);
    return;
  }
  box.dataset.league = league;
  labSelection = null;
  const request = ++labRequest;
  box.replaceChildren(node("small", "Loading player history…"));
  try {
    const index = await localJSON(
      league === "NBA" ? "nba/index" : "nfl/profiles/index",
    );
    if (request !== labRequest || sport !== league) return;
    const menu = node("select", null, "search");
    menu.setAttribute("aria-label", "Research player");
    menu.add(new Option("Choose a " + league + " player", ""));
    for (const p of index.players.filter((p) => p.records !== 0))
      menu.add(new Option(p.name + " · " + p.last_recorded_team, p.id));
    box.replaceChildren(menu);
    menu.onchange = () => {
      const p = index.players.find((p) => p.id === menu.value);
      if (p) loadLabPlayer(league, p.id);
      else {
        ++labRequest;
        labSelection = null;
        box.replaceChildren(menu);
        drawLabQuotes();
      }
    };
    if (selectedProfile?.league === league && selectedProfile.nflData?.id)
      loadLabPlayer(league, selectedProfile.nflData.id, selectedProfile.market);
  } catch {
    if (request === labRequest) {
      box.textContent = "Player history unavailable.";
      box.removeAttribute("data-league");
    }
  }
}
async function loadLabPlayer(league, id, market, quote) {
  const box = $("labResearch"),
    request = ++labRequest;
  const menu = box.querySelector('[aria-label="Research player"]');
  labSelection = { league, id, key: market, quote };
  drawLabQuotes();
  if (menu) menu.value = id;
  const report = node("div", "Loading verified games…");
  box.replaceChildren(...(menu ? [menu] : []), report);
  if (!quote && propLine.want(league, id)) loadBooks(true, true);
  try {
    await lineModel.load(league);
    const nba = league === "NBA";
    const index = await localJSON(nba ? "nba/index" : "nfl/profiles/index");
    const player = index.players.find((p) => p.id === id);
    if (!player) throw Error();
    const data = await localJSON(nba ? "nba/" + id : "nfl/profiles/" + id);
    let games;
    if (nba) {
      if (data.length !== player.records) throw Error();
      games = nbaGameLogs(index, data);
    } else {
      if (
        data.id !== id ||
        data.season !== index.season ||
        data.retrieved_at !== index.retrieved_at
      )
        throw Error();
      await expandNFL(data);
      games = data.games.filter((g) => g.season_type === "REG");
    }
    if (request !== labRequest || league !== sport) return;
    const keys = [
      ...new Set(
        games.flatMap((g) =>
          Object.keys(g.stats).filter((k) => Number.isFinite(g.stats[k])),
        ),
      ),
    ];
    if (!keys.length) throw Error();
    const select = node("select", null, "search"),
      summary = node("div");
    select.setAttribute("aria-label", "Research stat");
    fillMarkets(select, keys, league, player.position || "");
    if (keys.includes(market)) select.value = market;
    report.replaceChildren(node("strong", player.name), select, summary);
    select.onchange = () => {
      const key = select.value;
      const series = games.map((g) => g.stats[key]);
      const values = series.slice(0, 10).filter(Number.isFinite);
      const model=lineModel.project(lineModel.history(games),key,index.season+"-08-01",quote?.format,{playerId:league+"-"+id,matchup:quote && quoteEvent(quote)?eventLabel(quoteEvent(quote)):undefined});
      summary.replaceChildren(
        node(
          "p",
          values.length
            ? "Historical mean · " +
                average(values).toFixed(2) +
                " (" +
                values.length +
                " of last " +
                Math.min(10, series.length) +
                ")"
            : "No recent observations",
        ),
        node(
          "small",
          Number.isFinite(model.estimate)?"PE Projection · "+lineModel.fmt(model.estimate)+" · "+eventLabel(model):"Projection withheld · "+model.reason,
        ),
      );
      labSelection = { league, id, key, quote: key === market ? quote : null };
      drawLabQuotes();
    };
    if (market && !keys.includes(market)) {
      select.selectedIndex = -1;
      summary.textContent =
        "No verified history for " + marketLabel(market) + ".";
      labSelection = { league, id, key: market, quote };
      drawLabQuotes();
    } else select.onchange();
  } catch {
    if (request === labRequest) {
      report.textContent = "Verified player history unavailable.";
      labSelection = { league, id, key: market, quote };
      drawLabQuotes();
    }
  }
}

function drawLabQuotes() {
  const input = $("manualName");
  if (!input) return;
  let box = $("labQuotes");
  if (!box) {
    box = node("div");
    box.id = "labQuotes";
    input.closest("label").before(box);
  }
  box.replaceChildren();
  if (!$("projections").classList.contains("active")) return;
  const selection = labSelection?.league === sport ? labSelection : null;
  const offers = liveBooks().filter(
    (q) =>
      (q.league || "NFL") === sport &&
      (!selection ||
        (q.player === selection.id &&
          (!selection.key || q.market === selection.key))),
  );
  if (!offers.length) {
    box.textContent = "No current sportsbook lines.";
    return;
  }
  const order = orderedMarkets(offers.map(q => q.market), sport);
  const rank = new Map(order.map((key, index) => [key, index]));
  offers.sort((a,b) => rank.get(a.market) - rank.get(b.market) || Number(!!a.alternate) - Number(!!b.alternate));
  const pick = node("select", null, "search");
  pick.setAttribute("aria-label", "Sportsbook reference line");
  pick.add(new Option("Use a sportsbook line for comparison", ""));
  offers.forEach((q, i) =>
    pick.add(
      new Option(
        q.playerName + " · " + marketLabel(q.market) + " · " + quoteLabel(q),
        String(i),
      ),
    ),
  );
  pick.onchange = () => {
    const q = offers[pick.value];
    if (!q || !liveBooks().includes(q)) return;
    $("logs").value = "";
    input.value = q.playerName + " · " + marketLabel(q.market);
    $("line").value = q.format ? "" : q.line;
    loadLabPlayer(sport, q.player, q.market, q);
    $("line").dispatchEvent(new Event("input"));
  };
  const prior = selection?.quote;
  const match =
    prior &&
    offers.find(
      (q) =>
        q.event === prior.event &&
        q.bookId === prior.bookId &&
        q.line === prior.line &&
        q.side === prior.side &&
        q.price === prior.price,
    );
  if (match) pick.value = String(offers.indexOf(match));
  box.append(
    pick,
    node(
      "small",
      match
        ? "Sportsbook · " + quoteLabel(match)
        : prior
          ? "Line changed or expired · select again"
          : "Sportsbook comparison · select a line",
    ),
  );
}
