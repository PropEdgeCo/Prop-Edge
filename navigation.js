// Keep UI state in memory. Browser history contains only an opaque entry ID,
// so saved slips, selected quotes, and private inputs never enter the URL.
const appHistory = (() => {
  const entries = new Map();
  const timeline = [0];
  const selectPage = switchTab;
  const navigateDirect = navigate;
  const displayProfile = showProfile;
  let entry = 0, next = 0, changing = false, sportSource;

  function snapshot() {
    const page = document.querySelector(".content.active").id;
    const state = { page, sport, top: scrollY, focus: document.activeElement };
    if (page === "home") {
      state.matchday = matchday.capture();
      state.query = $("homeSearch").value;
    }
    if (page === "research") {
      state.roster = {
        directory, browseAll, defaultNbaGroup, group, unit, limit,
        team: teamFilter.value, teams: [...teamFilter.options],
        position: positionFilter.value, sort: sortBy.value,
        recent: $("recentOnly").checked, query: $("playerSearch").value,
      };
    }
    if (page === "profile") {
      state.profile = selectedProfile;
      state.origin = lastPlayer;
      state.back = $("profileBack").textContent;
      state.tab = $("profileTabs").querySelector('[aria-pressed="true"]')?.textContent;
    }
    if (page === "games") state.day = $("seasonBoard").querySelector("select")?.value;
    if (page === "parlay") {
      state.builder = { chosenGame, selectedDay, slateDate,
        review: $("parlay").classList.contains("reviewMode") };
    }
    return state;
  }

  function push(state) {
    for (const discarded of timeline.splice(timeline.indexOf(entry) + 1))
      entries.delete(discarded);
    entry = ++next;
    timeline.push(entry);
    entries.set(entry, state);
    history.pushState({ propEdgeEntry: entry }, "");
  }

  function transition(change) {
    if (changing) return change();
    const previous = snapshot();
    changing = true;
    try {
      const result = change();
      const current = snapshot();
      if (previous.page !== current.page || previous.sport !== current.sport ||
          previous.matchday?.view !== current.matchday?.view ||
          previous.profile !== current.profile) {
        entries.set(entry, previous);
        push(current);
      }
      return result;
    } finally {
      changing = false;
    }
  }

  async function restore(state) {
    const target = entry;
    const leagueChanged = sport !== state.sport;
    if (drawer.classList.contains("open")) menu(false);
    if ($("pair").open) $("pair").close();
    request++;
    if (leagueChanged) {
      // Reuse the sport switch's schedule, profile, and quote invalidation.
      document.querySelector('.tab[data-sport="' + state.sport + '"]').click();
    }
    if (state.builder) {
      ({ chosenGame, selectedDay, slateDate } = state.builder);
    }
    if (state.profile) {
      lastPlayer = state.origin;
      displayProfile(state.profile);
      if (state.tab && state.tab !== "Props") renderProfile(state.tab);
      $("profileBack").textContent = state.back;
    } else {
      selectPage(state.page);
    }
    if (state.matchday) {
      matchday.restore(state.matchday);
      $("homeSearch").value = state.query;
      $("homeSearch").dispatchEvent(new Event("input"));
    }
    if (state.builder) $("parlay").classList.toggle("reviewMode", state.builder.review);
    if (state.roster?.directory) {
      const saved = state.roster;
      request++;
      ({ directory, browseAll, defaultNbaGroup, group, unit, limit } = saved);
      teamFilter.replaceChildren(...saved.teams);
      teamFilter.value = saved.team;
      $("playerSearch").value = saved.query;
      $("recentOnly").checked = saved.recent;
      sortBy.value = saved.sort;
      positionFilter.value = saved.position;
      drawDirectory();
      if (positionFilter.value !== saved.position) {
        positionFilter.value = saved.position;
        drawDirectory();
      }
    }
    if (state.day) {
      if (leagueChanged) await boardLoad;
      if (entry !== target) return;
      const day = $("seasonBoard").querySelector("select");
      if (day && [...day.options].some(option => option.value === state.day)) {
        day.value = state.day;
        day.dispatchEvent(new Event("change"));
      }
    }
    let focus = state.focus;
    if (!focus?.isConnected && focus?.matches("#nflResults button, button.playerLink"))
      focus = [...$(state.page).querySelectorAll("#nflResults button, button.playerLink")]
        .find(button => button.textContent === state.focus.textContent);
    if (focus?.isConnected && !focus.closest("[hidden]"))
      focus.focus({ preventScroll: true });
    window.scrollTo({ top: state.top, behavior: "instant" });
  }

  entries.set(entry, snapshot());
  history.replaceState({ propEdgeEntry: entry }, "");
  history.scrollRestoration = "manual";
  window.addEventListener("popstate", event => {
    const id = event.state?.propEdgeEntry;
    if (!entries.has(id) || id === entry) return;
    entries.set(entry, snapshot());
    entry = id;
    changing = true;
    try {
      void restore(entries.get(id));
    } finally {
      changing = false;
    }
  });

  switchTab = page => transition(() => selectPage(page));
  navigate = page => transition(() => navigateDirect(page));
  showProfile = profile => transition(() => displayProfile(profile));

  // A sport click has several existing listeners. Keep their updates together
  // as one entry, including an automatic return from a player profile.
  for (const button of document.querySelectorAll(".tab")) {
    button.addEventListener("click", () => {
      if (changing || sport === button.dataset.sport) return;
      sportSource = snapshot();
      changing = true;
    }, true);
    button.addEventListener("click", () => {
      if (!sportSource) return;
      entries.set(entry, sportSource);
      sportSource = undefined;
      changing = false;
      push(snapshot());
    });
  }

  return { transition, back(from, origin) {
    const previous = entries.get(timeline[timeline.indexOf(entry) - 1]);
    if (!previous || !from(previous)) return false;
    if (origin) {
      previous.focus = origin.button;
      previous.top = origin.scroll;
    }
    history.back();
    return true;
  } };
})();
