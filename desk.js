// Device-only preferences. Only public directory identifiers and selected legs are stored.
function readList(key, valid) {
  try {
    const data = JSON.parse(localStorage.getItem("prop-edge." + key) || "[]");
    return Array.isArray(data) ? data.filter(valid) : [];
  } catch {
    return [];
  }
}
function persist(key, entries) {
  try {
    localStorage.setItem("prop-edge." + key, JSON.stringify(entries));
  } catch {
    $("storageStatus").textContent =
      "Storage unavailable · changes last this session";
  }
}
function node(tag, text, cls) {
  const el = document.createElement(tag);
  if (text != null) el.textContent = text;
  if (cls) el.className = cls;
  return el;
}
function action(text, fn, cls) {
  const b = node("button", text, cls);
  b.type = "button";
  b.onclick = fn;
  return b;
}
function validRef(item) {
  return (
    item &&
    ["NBA", "NFL"].includes(item.league) &&
    ["team", "player"].includes(item.kind) &&
    typeof item.name === "string" &&
    typeof item.id === "string"
  );
}
let favorites = readList("stars", validRef),
  recent = readList("recent", validRef);
function matchesRef(a, b) {
  return a.league === b.league && a.kind === b.kind && a.id === b.id;
}
function isFavorite(league, kind, id) {
  return favorites.some((item) => matchesRef(item, { league, kind, id }));
}
function bindStar(button, item) {
  const active = isFavorite(item.league, item.kind, item.id);
  button.hidden = false;
  button.textContent = active ? "★" : "☆";
  button.setAttribute("aria-label", "Favorite " + item.name);
  button.setAttribute("aria-pressed", String(active));
  button.onclick = () => {
    favorites = active
      ? favorites.filter((x) => !matchesRef(item, x))
      : [item, ...favorites];
    persist("stars", favorites);
    bindStar(button, item);
    drawBoard();
    if (item.kind === "team") renderBoard();
  };
}
function syncTeamStar(league, team) {
  if (!team) {
    $("starTeam").hidden = true;
    return;
  }
  bindStar($("starTeam"), { league, kind: "team", id: team, name: team });
}
// Two roster listings have no source ID. Keep their bookmarks distinct.
function listingId(p) {
  return p.id || JSON.stringify([p.name, p.last_recorded_team, p.position]);
}
function rememberPlayer(p, league) {
  const ref = { league, kind: "player", id: listingId(p), name: p.name };
  recent = [ref, ...recent.filter((x) => !matchesRef(x, ref))].filter(
    (x, i, list) =>
      list.slice(0, i).filter((y) => x.league === y.league).length < 6,
  );
  persist("recent", recent);
  bindStar($("starPlayer"), ref);
  drawBoard();
}
async function openRef(ref) {
  const league = ref.league;
  if (ref.kind === "player" && ref.origin?.page === "home" && !ref.origin.predictions) {
    const token = ++request;
    const button = ref.origin.button;
    const meta = button.querySelector("small, span") || node("small");
    try {
      const { index } = await readDirectoryIndex(league);
      if (token !== request || !$("home").classList.contains("active") || league !== sport) return;
      const player = index.players.find(p => listingId(p) === ref.id);
      if (!player) throw Error("Player listing unavailable");
      return openListedProfile(player, league, index, {
        b: button, meta, details: player.position, origin: ref.origin,
      });
    } catch {
      if (token === request) meta.textContent = "Listing unavailable · tap to retry";
      return;
    }
  }
  $("playerSearch").value = "";
  navigate("research");
  const pending = openDirectory(league),
    token = request;
  await pending;
  if (token !== request || directory?.league !== league) return;
  if (ref.kind === "team") {
    teamFilter.value = ref.id;
    if (teamFilter.value) {
      chooseTeam();
      return;
    }
  } else {
    const p = directory.index.players.find((p) => listingId(p) === ref.id);
    if (p) {
      $("playerSearch").value = p.name;
      drawDirectory();
      const link = [...results.children].find((b) => b.dataset.id === ref.id);
      if (link) {
        if (ref.origin) link.chartOrigin = ref.origin;
        link.click();
        return;
      }
    }
  }
  $("nflStatus").textContent = "Listing unavailable · showing all players";
}
function drawBoard() {
  const board = $("myBoard");
  const pinned = favorites.filter((x) => x.league === sport);
  const history = recent.filter(
    (x) => x.league === sport && !isFavorite(sport, x.kind, x.id),
  );
  const shortcuts = $("shortcuts");
  shortcuts.replaceChildren();
  const resume = recent.find((x) => x.league === sport);
  const refs = resume ? [resume, ...pinned.filter(x => !matchesRef(x, resume))] : pinned;
  shortcuts.hidden = !refs.length;
  for (const ref of refs.slice(0, 3)) {
    const link = action("", () => openRef(ref));
    link.append(node("small", ref === resume ? "Resume" : "★ " + ref.kind), node("span", ref.name));
    shortcuts.append(link);
  }
  board.replaceChildren();
  board.hidden = !pinned.length && !history.length;
  if (board.hidden) return;
  const head = node("div", null, "trendsHead"),
    rail = node("div", null, "watchRail");
  head.append(node("h2", "Favorites & recent"));
  if (recent.some((x) => x.league === sport))
    head.append(
      action(
        "Clear recent",
        (event) => {
          event.stopPropagation();
          recent = recent.filter((x) => x.league !== sport);
          persist("recent", recent);
          drawBoard();
        },
        "jump",
      ),
    );
  for (const ref of [...pinned, ...history]) {
    const card = action("", () => openRef(ref), "watchCard");

    const label = node("span");
    label.append(
      node(
        "small",
        isFavorite(sport, ref.kind, ref.id)
          ? ref.kind === "team"
            ? "★ Team"
            : "★ Favorite"
          : "Recent",
      ),
      node("strong", ref.name),
    );
    card.append(label);
    rail.append(card);
  }
  board.append(head, rail);
}

function allPlayers() {
  $("playerSearch").value = "";
  navigate("research");
  openDirectory(sport);
  research();
}
let slipTimer;
function offerActions(d, key, out, quote, games, windowName) {
  const values = games.map((g) => g.stats[key]);
  const threshold = quote.line,
    n = values.length;
  if (n && values.every(Number.isFinite)) {
    const actions = node("div", null, "pickButtons");
    const pushes = values.filter((v) => v === threshold).length;
    for (const side of [quote.side]) {
      const hits = values.filter((v) =>
        side === "Over" ? v > threshold : v < threshold,
      ).length;
      const title = pickLabel(quote);
      const b = action(
        "",
        () => {
          if (!currentOffers(d).includes(quote)) {
            renderProfile("Props");
            return;
          }
          const playerId = selectedProfile.league + "-" + d.id;
          const leg = {
            name: d.name + " · " + marketLabel(key) + " · " + windowName,
            side,
            format: quote.format,
            line: threshold,
            mean: average(values),
            through: games[0].date,
            hits,
            n,
            pushes,
            playerId,
            market: key,
            book: quote.book,
            event: quote.event,
            price: quote.price,
            bookId: quote.bookId,
            selectionKey: selectionKey(quote),
            alternate: !!quote.alternate,
            ...(quote.providerStart ? {providerStart:quote.providerStart} : {}),
            expiresAt: quote.expiresAt,
            matchup: d.propEvent.away ? eventLabel(d.propEvent) : undefined,
          };
          const prior = legs.findIndex((x) => legMatch(x, quote));
          if (prior >= 0 && samePick(legs[prior], quote)) {
            legs.splice(prior, 1);
            renderLegs();
            return;
          }
          if (prior >= 0) legs[prior] = leg;
          else legs.push(leg);
          renderLegs();
          $("toggleSlip").textContent =
            (prior >= 0 ? "Updated" : "Added") +
            " · Parlay (" +
            legs.length +
            ") ↑";
          slipTimer = setTimeout(() => {
            $("toggleSlip").textContent = "View parlay · " + legs.length;
          }, 1800);
        },
        side,
      );
      b.quote = quote;
      b.pickLabel = title;
      b.append(
        node("strong", title),
        node(
          "span",
          hits + "/" + n + " · " + ((100 * hits) / n).toFixed(1) + "%",
        ),
      );
      setProfileAction(b);
      actions.append(b);
    }
    out.append(
      actions,
      node(
        "small",
        "Historical · " +
          pushes +
          " push" +
          (pushes === 1 ? "" : "es") +
          " · one pick per player stat",
      ),
    );
  }
}
function validLeg(p) {
  return (
    p &&
    typeof p.name === "string" &&
    Number.isFinite(p.line) &&
    (Number.isFinite(p.mean) ||
      (p.mean === null && p.event && (p.book ? Number.isFinite(p.price) : p.price === null))) &&
    (!p.side || ["Over", "Under"].includes(p.side)) &&
    (p.n === undefined ||
      ([p.n, p.hits, p.pushes].every(Number.isInteger) &&
        p.n > 0 &&
        p.hits >= 0 &&
        p.pushes >= 0 &&
        p.hits + p.pushes <= p.n))
  );
}
const outcomes = ["Pending", "Won", "Lost", "Push", "Void"];
let saved = readList(
  "saved",
  (s) =>
    s &&
    Array.isArray(s.picks) &&
    s.picks.length &&
    s.picks.every(validLeg) &&
    outcomes.includes(s.outcome),
);
// Older drafts may contain repeated rows. Keep the latest choice for a player,
// market and fixture. Manual entries are only duplicates when the pick matches.
function uniquePicks(picks) {
  const latest = new Map();
  for (const p of picks) {
    const key = JSON.stringify(p.playerId && p.market
      ? [p.event, p.playerId, p.market]
      : [p.name, p.side, p.line, p.mean]);
    latest.set(key, p);
  }
  return [...latest.values()];
}
legs = uniquePicks(readList("draft", validLeg));
$("selectionHead").append($("clearSlip"));
const slipDrawer = $("miniSlip");
const previewSlip = action("Preview", openSlipDrawer, "jump");
previewSlip.id = "previewSlip";
const slipControls = node("div", null, "slipControls");
$("reviewPicks").before(slipControls);
slipControls.append($("reviewPicks"), previewSlip);
// Outside the floating trigger so this also works inside the builder.
document.body.append(slipDrawer);
const slipHeader = node("header", null, "slipHeader");
const slipTitle = node("h2", "Your parlay");
slipTitle.id = "slipTitle";
const closeSlip = action("Close", () => collapseSlip(), "jump");
closeSlip.autofocus = true;
slipHeader.append(slipTitle, closeSlip);
slipDrawer.prepend(slipHeader);
let slipOrigin;
function collapseSlip(restore = true) {
  if (!slipDrawer.open) return;
  slipDrawer.close();
  slipOrigin.button.setAttribute("aria-expanded", "false");
  if (restore) {
    const focus = legs.length ? slipOrigin.button : document.querySelector(".slip");
    focus.focus({ preventScroll: true });
    window.scrollTo({top: slipOrigin.y, behavior: "instant"});
  }
  slipOrigin = null;
}
function openSlipDrawer(event) {
  if (!legs.length || slipDrawer.open) return;
  slipOrigin = {button: event.currentTarget, y: window.scrollY};
  slipOrigin.button.setAttribute("aria-expanded", "true");
  slipDrawer.showModal();
  // Refresh stale/unavailable labels without requesting any new prices.
  fillLegs($("miniLegs"), legs, true);
  $("miniLegs").scrollTop = 0;
}
for (const button of [$("toggleSlip"), previewSlip]) {
  button.setAttribute("aria-haspopup", "dialog");
  button.setAttribute("aria-controls", "miniSlip");
  button.setAttribute("aria-expanded", "false");
  button.onclick = openSlipDrawer;
}
slipDrawer.oncancel = event => {
  event.preventDefault();
  collapseSlip();
};
slipDrawer.onclick = event => {
  if (event.target !== slipDrawer) return;
  const rect = slipDrawer.getBoundingClientRect();
  if (event.clientX < rect.left || event.clientX > rect.right ||
      event.clientY < rect.top || event.clientY > rect.bottom) collapseSlip();
};
slipDrawer.querySelector(".btn").onclick = () => {
  collapseSlip(false);
  if (!$("parlay").classList.contains("active")) switchTab("parlay");
  $("reviewPicks").click();
};
function fillLegs(target, picks, editable) {
  const focusedRemove = target.id === "miniLegs" && slipDrawer.open
    ? Array.from(target.querySelectorAll(".remove")).indexOf(document.activeElement)
    : -1;
  const expanded = new Set(Array.from(target.querySelectorAll(".legResearch[open]"),
    panel => panel.dataset.researchKey));
  const focusKey = target.contains(document.activeElement)
    ? document.activeElement.closest(".legResearch")?.dataset.researchKey
    : null;
  target.replaceChildren();
  if (!picks.length) {
    if (target.id === "legs") {
      const empty = node("div", null, "emptyParlay");
      empty.append(
        node("h3", "Build your first pick"),
        node("p", "Choose a game, player and stat to add a pick.", "muted"),
        action("Browse games", () => { selectMatch(null, slateDate); $("parlayGames").scrollIntoView({block:"start"}); }, "btn"),
      );
      target.append(empty);
    }
    return;
  }
  if (target.id === "legs" && picks.length > 1) target.append(slipResearch.overlap(picks));
  const ids = picks.map((x) => x.playerId).filter(Boolean);
  if (new Set(ids).size < ids.length)
    target.append(
      node("small", "Same player · outcomes may be related", "accent"),
    );
  const games = picks.map((p) => p.event).filter(Boolean);
  if (new Set(games).size < games.length)
    target.append(
      node("small", "Same game · combination unverified", "accent"),
    );
  if (new Set(picks.map((p) => p.book).filter(Boolean)).size > 1)
    target.append(
      node("small", "Multiple books · review separately", "accent"),
    );
  if (
    new Set(
      picks.map((p) =>
        JSON.stringify([
          p.event,
          p.playerId || p.name,
          p.market,
          p.line,
          p.side,
        ]),
      ),
    ).size < picks.length
  )
    target.append(node("small", "Duplicate picks · check slip", "accent"));
  picks.forEach((p, i) => {
    const row = node("div", null, "leg"),
      info = node("div", null, "leginfo");
    info.append(
      node("strong", p.name),
      node(
        "div",
        pickLabel(p) +
          (target.id !== "legs" && Number.isFinite(p.mean) ? " · Avg " + p.mean.toFixed(2) : ""),
        "slipThreshold",
      ),
    );
    if (p.book)
      info.append(
        node(
          "small",
          [slipMatchup(p), p.book, priceText(p.price)]
            .filter(Boolean)
            .join(" · "),
          "muted",
        ),
      );
    const report = legReport(p);
    if (report && report.status !== "Out")
      info.append(node("small", report.status + " · check injuries", "accent"));
    const status = legStatus(p);
    if(status)row.dataset.needsReview="true";
    if (status) info.append(node("small", status, "accent"));
    if (p.n && target.id !== "legs" && target.id !== "miniLegs")
      info.append(
        node(
          "small",
          p.hits +
            "/" +
            p.n +
            " historical · " +
            p.pushes +
            " push" +
            (p.pushes === 1 ? "" : "es") +
            (p.through ? " · through " + p.through : ""),
          "accent",
        ),
      );
    if (target.id === "legs" && p.playerId && p.market) info.append(slipResearch.breakdown(p));
    if (target.id !== "legs" && (target.id !== "miniLegs" || slipDrawer.open) && p.playerId && p.market)
      info.append(ehr.selection(p));
    if (editable && target.id === "legs" && p.book) reviewActions(info, p, i);
    if (target.id === "legs" && !p.book && p.event) info.append(node("small","Research line · verify current price","muted"));
    row.append(info);
    if (editable) {
      const remove = action(
        "×",
        () => {
          const [removed] = legs.splice(i, 1);
          renderLegs();
          const remaining = legs.slice();
          const undo = action("Undo removal", () => {
            if (remaining.length !== legs.length || remaining.some((leg,j)=>leg!==legs[j])) return;
            legs.splice(i,0,removed);
            renderLegs();
            $("legs").querySelector('[data-remove="'+i+'"]')?.focus();
          }, "jump");
          const message = node("div",null,"undoPick");
          message.append(node("span",removed.name+" removed"),undo);
          $("undoSlot").replaceChildren(message);
          if (target.id==="legs") undo.focus();
        },
        "remove",
      );
      remove.setAttribute("aria-label", "Remove " + p.name);
      if (target.id === "legs") remove.dataset.remove = i;
      row.append(remove);
    }
    target.append(row);
  });
  if (focusedRemove >= 0)
    target.querySelectorAll(".remove")[Math.min(focusedRemove, picks.length - 1)]?.focus({preventScroll:true});
  for (const panel of target.querySelectorAll(".legResearch")) {
    if (expanded.has(panel.dataset.researchKey)) panel.open = true;
    if (focusKey === panel.dataset.researchKey)
      panel.querySelector("summary").focus({preventScroll: true});
  }
}
function renderLegs() {
  if (renderingOffers || !legs.length) return paintLegs();
  renderingOffers = liveBooks();
  try { return paintLegs(); }
  finally { renderingOffers = undefined; }
}
function paintLegs() {
  $("undoSlot").replaceChildren();
  clearTimeout(slipTimer);
  $("legCount").textContent =
    legs.length + (legs.length === 1 ? " LEG" : " LEGS");
  $("slipSize").textContent = legs.length;
  slipControls.hidden = $("floatingSlip").hidden = !legs.length;
  slipTitle.textContent = "Your parlay · " + legs.length;
  $("clearSlip").hidden = $("selectionHead").hidden = !legs.length;
  $("savedSlips").hidden = !legs.length && !saved.length;
  $("saveSlip").hidden = $("saveSlip").disabled = !legs.length;
  if (!legs.length) collapseSlip();
  $("toggleSlip").textContent = "View parlay · " + legs.length;
  fillLegs($("legs"), legs, true);
  fillLegs($("miniLegs"), legs, true);
  const checks=$("legs").querySelectorAll("[data-needs-review]").length;
  $("reviewCount").textContent=checks ? checks+" of "+legs.length+" picks need review" : "";
  persist("draft", legs);
  resetHandoff();
  updateBookButtons();
  $("slipTools").hidden =
    $("copyPicks").hidden =
    $("reviewPicks").hidden =
      !legs.length;
  $("reviewPicks").textContent = "Review picks · " + legs.length;
  $("slipSize").parentElement.setAttribute(
    "aria-label",
    "Parlay " + legs.length + (legs.length === 1 ? " pick" : " picks") + " · Open parlay builder",
  );
  $("copyText").hidden = true;
  $("copyStatus").textContent = "";
}
function renderSaved() {
  $("savedSlips").hidden = !legs.length && !saved.length;
  const list = $("savedList");
  list.replaceChildren();
  saved.forEach((s, i) => {
    const body = node("div");
    fillLegs(body, s.picks, false);
    const status = node("select", null, "search");
    status.setAttribute("aria-label", "Manual parlay result");
    for (const value of outcomes) status.add(new Option(value, value));
    status.value = s.outcome;
    const name = node("input",null,"search");
    name.type="text";
    name.maxLength=48;
    name.placeholder="Name this slip";
    name.setAttribute("aria-label","Saved slip name");
    name.value=typeof s.label==="string"?s.label.slice(0,48):"";
    const details = disclosure("", name, node("small", (s.modelVersion===lineModel.version?"Saved under "+lineModel.version:"Earlier slip")+" · EHR checks current projections when reopened."), body, status);
    function title(){
      details.firstChild.textContent=(name.value.trim() || s.picks[0].name) + " · " + s.picks.length +
         (s.picks.length===1?" pick · ":" picks · ") + s.outcome;
    }
    title();
    name.oninput=status.onchange=()=>{
      s.label=name.value.trim();
      s.outcome=status.value;
      persist("saved",saved);
      title();
    };
    const load = action(
      "Load picks",
      () => {
        if (legs.length && !confirm("Replace current picks?")) return;
        legs = uniquePicks(s.picks);
        renderLegs();
        switchTab("parlay");
      },
      "btn secondary",
    );
    const del = action(
      "Delete",
      () => {
        if (!confirm("Delete this saved parlay?")) return;
        saved.splice(i, 1);
        persist("saved", saved);
        renderSaved();
      },
      "btn ghost",
    );
    details.append(load, del);
    list.append(details);
  });
}
$("saveSlip").onclick = () => {
  if (!legs.length) return;
  saved.unshift({ modelVersion:lineModel.version,picks: legs.slice(), outcome: "Pending" });
  persist("saved", saved);
  renderSaved();
  $("saveSlip").disabled = true;
};
for (const panel of document.querySelectorAll(".bookLab")) setupLab(panel);
$("reviewPicks").onclick = () => {
  $("builderLab").open = false;
  $("parlay").classList.add("reviewMode");
  $("selectionHead").scrollIntoView({ block: "center" });
  ["makeParlay","transferBook","refreshFD","copyPicks"].map(id=>$(id)).find(b=>!b.hidden)?.focus({
    preventScroll: true,
  });
};
function pickText() {
  return legs
    .map((p) =>
      [
        slipMatchup(p),
        p.name,
        pickLabel(p),
        p.book,
        priceText(p.price),
        legStatus(p) || legReport(p)?.status,
      ]
        .filter(Boolean)
        .join(" · "),
    )
    .join("\n");
}
$("copyPicks").onclick = async () => {
  if ($("copyPicks").dataset.mode === "link") {
    // Safari requires the clipboard request to begin inside the tap gesture.
    const pending = prepareHandoff();
    let copied = false;
    try {
      if (navigator.clipboard?.write && typeof ClipboardItem === "function") {
        const blob = pending.then((url) => {
          if (!url || url !== checkedHandoff()) throw Error("Slip changed");
          return new Blob([url], { type: "text/plain" });
        });
        blob.catch(() => {}); // Some browsers reject the item before consuming it.
        await navigator.clipboard.write([
          new ClipboardItem({ "text/plain": blob }),
        ]);
        copied = true;
      }
    } catch {
      /* Use the selectable link if clipboard access is denied. */
    }
    const url = await pending;
    if (!url || checkedHandoff() !== url) return;
    if (!copied) return $("copyFD").onclick();
    $("copyStatus").textContent = "FanDuel link copied";
    return;
  }
  const text = pickText();
  try {
    await navigator.clipboard.writeText(text);
    $("copyStatus").textContent = "Picks copied · check lines with each book";
  } catch {
    const area = $("copyText");
    area.value = text;
    area.hidden = false;
    area.select();
    $("copyStatus").textContent = "Select and copy picks";
  }
};
function currentHandoff() {
  return legs.length >= 2 && !legs.some((p) => legReport(p)?.status === "Out")
    ? fanDuelParlay(legs, liveBooks())
    : null;
}
let handoffExpiry;
function resetHandoff() {
  clearTimeout(handoffExpiry);
  $("fdActions").hidden = true;
  $("openFD").removeAttribute("href");
  $("fdText").hidden = true;
  $("fdText").value = "";
  $("copyStatus").textContent = "";
  researchShare.update();
  const ready = $("transferBook").hidden && currentHandoff();
  if (ready) {
    const expiry = Math.min(...legs.map((p) => Date.parse(p.expiresAt)));
    handoffExpiry = setTimeout(
      renderLegs,
      Math.max(1, expiry - Date.now() + 1),
    );
  }
  $("makeParlay").hidden = !ready;
  const recheckBook = researchShare.recheckBook();
  if (!$("refreshFD").disabled && recheckBook)
    $("refreshFD").textContent = "Recheck " + recheckBook + " picks";
  $("refreshFD").hidden = ready || !$("transferBook").hidden || !propLine.enabled ||
    !recheckBook ||
    legs.every(p=>pregameClosed(p));
  $("copyPicks").dataset.mode = ready ? "link" : "text";
  $("copyPicks").textContent = ready
    ? "Copy FanDuel link"
    : "Copy picks as text";
  const shareOptions = $("slipTools").querySelector(".slipShare");
  const hideCopy = !ready && (!$("refreshFD").hidden || !$("transferBook").hidden);
  const copy = $("copyPicks");
  if (hideCopy && copy.parentElement !== shareOptions)
    shareOptions.querySelector("summary").after(copy);
  else if (!hideCopy && copy.parentElement === shareOptions)
    $("slipTools").prepend(copy);
  shareOptions.querySelector("summary").textContent = hideCopy ? "Share & copy" : "Share research";
  const hint = ready
    ? "Experimental FanDuel link · App transfer unverified. Check every pick before placing a bet."
    : !$("transferBook").hidden
      ? "Check every pick at the book. App transfer unverified."
      : legs.length === 1 && pickDestination(legs[0])
      ? "Use the available FanDuel link or share your research."
      : researchShare.unavailableHint(legs);
  const warning = $("parlayHint");
  if (hint.split(" • ").length > 2) {
    const open = warning.querySelector("details")?.open;
    const details = disclosure("Why a link is unavailable", node("p", hint));
    details.open = !!open;
    warning.replaceChildren(details);
  } else warning.textContent = hint;
}
$("makeParlay").onclick = () => prepareHandoff();
async function prepareHandoff() {
  const before = currentHandoff();
  if (!before) return resetHandoff();
  const button = $("makeParlay");
  button.disabled = true;
  $("copyPicks").disabled = true;
  button.textContent = "Checking lines…";
  try {
    await Promise.all([loadBooks(true), checkReports(true)]);
    const url = currentHandoff();
    if (!url || before !== url) {
      resetHandoff();
      $("copyStatus").textContent = "Slip or lines changed. Review your picks.";
      return;
    }
    button.hidden = true;
    $("openFD").href = url;
    $("shareFD").hidden = typeof navigator.share !== "function";
    $("fdActions").hidden = false;
    $("parlayHint").textContent =
      "Experimental · Confirm all " +
      legs.length +
      " picks in FanDuel. Lines can change.";
    $("copyPicks").hidden = true;
    $("openFD").focus({ preventScroll: true });
    return url;
  } finally {
    button.disabled = false;
    $("copyPicks").disabled = false;
    button.textContent = "Make Parlay";
  }
}
function checkedHandoff() {
  const url = currentHandoff();
  if (url && url === $("openFD").getAttribute("href")) return url;
  renderLegs();
  $("copyStatus").textContent = "Link expired or changed. Review picks.";
  return null;
}
$("openFD").onclick = (event) => {
  if (!checkedHandoff()) event.preventDefault();
};
$("copyFD").onclick = async () => {
  const url = checkedHandoff();
  if (!url) return;
  try {
    await navigator.clipboard.writeText(url);
    if ($("openFD").href === url)
      $("copyStatus").textContent = "FanDuel link copied";
  } catch {
    if ($("openFD").href !== url || !checkedHandoff()) return;
    const field = $("fdText");
    field.hidden = false;
    field.value = url;
    field.select();
    $("copyStatus").textContent = "Select and copy the link";
  }
};
$("shareFD").onclick = async () => {
  const url = checkedHandoff();
  if (!url) return;
  try {
    await navigator.share({ url });
  } catch (error) {
    if (error.name !== "AbortError")
      $("copyStatus").textContent = "Sharing unavailable. Use Copy link.";
  }
};
renderLegs();
renderSaved();
const startSport = $("startSport");
startSport.value =
  readList("startSport", (s) => s === "NBA" || s === "NFL")[0] || "NFL";
startSport.onchange = () => persist("startSport", [startSport.value]);
if (startSport.value === "NBA") $("nbaLoad").click();
else {
  renderBoard();
  updatePulse();
}

let installPrompt;
function installed() {
  installPrompt = null;
  $("installApp").hidden = true;
  $("installHelp").textContent =
    "Installed · current lines and statistics require a connection.";
}
if (navigator.standalone || matchMedia("(display-mode: standalone)").matches)
  installed();
window.addEventListener("appinstalled", installed);
window.addEventListener("beforeinstallprompt", (event) => {
  event.preventDefault();
  installPrompt = event;
  $("installApp").hidden = false;
});
$("installApp").onclick = async () => {
  if (!installPrompt) return;
  const event = installPrompt;
  installPrompt = null;
  $("installApp").hidden = true;
  try {
    await event.prompt();
  } catch {
    $("installHelp").focus();
  }
};

updateReports();
checkReports();
document.addEventListener("visibilitychange", () => {
  if (!document.hidden) checkReports();
});
setInterval(() => {
  if (!document.hidden) checkReports();
}, 60000);

for (const key of ["startRange", "startPage"]) {
  const control = $(key);
  const saved = readList(key, (value) =>
    [...control.options].some((o) => o.value === value),
  );
  if (saved.length) control.value = saved[0];
  control.onchange = () => persist(key, [control.value]);
}
if ($("startPage").value !== "home" && !location.hash)
  switchTab($("startPage").value);
