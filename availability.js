// Game designations are dated reports. They cannot establish live participation.
const reportSites = {
  NFL: ["https://www.nfl.com/injuries/", "https://www.nfl.com/news/"],
  NBA: [
    "https://www.nba.com/players/injury-report",
    "https://www.nba.com/news",
  ],
};
let availability = null,
  reportRequest,
  lastAttempt = 0;
const reportLifetime = 36 * 3600000;

function parseReport(data, now = Date.now()) {
  const age = now - Date.parse(data?.published);
  if (
    data?.league !== "NFL" ||
    !(age >= 0 && age < reportLifetime) ||
    !Number.isInteger(data.week) ||
    data.week < 1 ||
    data.week > 18 ||
    !Array.isArray(data.reports)
  )
    return null;
  const ids = new Set();
  for (const r of data.reports) {
    if (
      !r ||
      !/^\d{2}-\d+$/.test(r.id) ||
      ids.has(r.id) ||
      !Object.hasOwn(teamNames, r.away) ||
      !Object.hasOwn(teamNames, r.home) ||
      r.away === r.home ||
      ![r.away, r.home].includes(r.team) ||
      !/^\d{4}-\d{2}-\d{2}$/.test(r.date) ||
      !Number.isFinite(Date.parse(r.date)) ||
      typeof r.name !== "string" ||
      !r.name.trim() ||
      !["Out", "Doubtful", "Questionable"].includes(r.status)
    )
      return null;
    ids.add(r.id);
  }
  return data;
}
function designation(id, team, event) {
  if (
    !availability ||
    Date.now() >= Date.parse(availability.published) + reportLifetime
  )
    return;
  return availability.reports.find(
    (r) =>
      r.id === id &&
      r.team === team &&
      (!event ||
        ((event.league || "NFL") === "NFL" &&
          r.date === event.date &&
          r.away === event.away &&
          r.home === event.home)),
  );
}
function unavailableOffer(q, event) {
  return event && designation(q.player, q.team, event)?.status === "Out";
}
function legReport(p) {
  if (!p.playerId?.startsWith("NFL-")) return;
  const id = p.playerId.slice(4);
  const event = bookEvents().find((e) => e.id === p.event);
  const q = event?.offers.find((x) => x.player === id && x.event === p.event);
  if (q) return designation(id, q.team, event);
  const saved = availability?.reports.find(
    (r) => r.id === id && p.matchup === eventLabel(r),
  );
  if (saved) return designation(id, saved.team, saved);
}
function reportLink(label, href) {
  const a = node("a", label + " ↗");
  a.href = href;
  a.target = "_blank";
  a.rel = "noopener noreferrer";
  return a;
}
function showAvailability(el, league, { team, player, game, day } = {}) {
  if (!el || !reportSites[league]) return;
  const [official, news] = reportSites[league];
  const summary = node("summary", "Injuries & news");
  const links = node("div", null, "reportLinks");
  links.append(
    reportLink(league + " injury report", official),
    reportLink(league + " news", news),
  );
  if (player)
    links.append(
      reportLink(
        "Player news",
        "https://news.google.com/search?" +
          new URLSearchParams({
            q: '"' + player.name + '" ' + league + " injury when:7d",
          }),
      ),
    );
  const today = new Date().toLocaleDateString("sv-SE", {
    timeZone: "America/New_York",
  });
  const list =
    league === "NFL" && availability
      ? availability.reports.filter(
          (r) =>
            r.date >= today &&
            (!day || day === r.date) &&
            (!team || r.team === team) &&
            (!player || player.id === r.id) &&
            designation(r.id, r.team, game),
        )
      : [];
  if (list.length)
    summary.append(
      node(
        "span",
        player
          ? list[0].status + " · " + list[0].date
          : String(list.length) + " reported",
        "accent",
      ),
    );
  el.replaceChildren(summary);
  if (list.length) {
    const rows = node("div", null, "reportRows");
    if (list.length > 1) {
      rows.tabIndex = 0;
      rows.setAttribute("role", "region");
      rows.setAttribute("aria-label", "NFL injury designations");
    }
    for (const r of list) {
      const row = node("div");
      row.append(
        node("strong", r.name),
        node("span", r.team + " · " + r.date),
        node("b", r.status),
      );
      rows.append(row);
    }
    const source = reportLink(
      "nflverse",
      "https://github.com/nflverse/nflverse-data/releases/tag/injuries",
    );
    const caption = node(
      "small",
      "Pregame · Week " +
        availability.week +
        " · " +
        new Date(availability.published).toLocaleString() +
        " · ",
    );
    caption.append(source);
    el.append(rows, caption);
  }
  el.append(
    node(
      "small",
      list.length
        ? "In-game changes may be missing. Check the league before betting."
        : "Availability unverified. Check the league for pregame and in-game updates.",
    ),
    links,
  );
}
function showRosterAlerts() {
  const today = new Date().toLocaleDateString("sv-SE", {
    timeZone: "America/New_York",
  });
  for (const b of document.querySelectorAll("#nflResults .playerLink")) {
    b.querySelector(".injuryTag")?.remove();
    if (directory?.league !== "NFL") continue;
    const r = designation(b.dataset.id, b.dataset.team);
    if (r && r.date >= today)
      b.querySelector("strong").parentElement.append(
        node("small", r.status + " · " + r.date, "accent injuryTag"),
      );
  }
}
function updateReports() {
  for (const panel of document.querySelectorAll("#seasonBoard .formSheet[open]"))
    panel.refreshProjections?.();
  showRosterAlerts();
  showAvailability($("gameReports"), sport);
  showAvailability($("teamReports"), sport, { team: teamFilter.value });
  showAvailability($("slipReports"), sport, {
    game: chosenGame,
    day: slateDate,
  });
  const p = selectedProfile,
    d = p?.nflData;
  const context=$("profileBody").querySelector(".contextStatus");
  if (d && context) context.textContent=contextStatus(d,p.league);
  if (d)
    showAvailability($("profileReports"), p.league, {
      team: d.lastTeam,
      player: d,
      game: d.selectedGame || d.propEvent,
    });
}
async function checkReports(force = false) {
  if (reportRequest) return reportRequest;
  const now = Date.now();
  if (
    !force &&
    now - lastAttempt < 60000 &&
    (!availability || now < Date.parse(availability.published) + reportLifetime)
  )
    return;
  lastAttempt = now;
  reportRequest = (async () => {
    let next;
    try {
      const res = await fetch("./data/nfl/injuries.json", {
        cache: "no-store",
        signal: AbortSignal.timeout(6000),
      });
      if (!res.ok) throw Error();
      next = parseReport(await res.json());
    } catch {
      next = parseReport(availability);
    }
    const previous = parseReport(availability);
    if (previous && (!next || Date.parse(next.published) < Date.parse(previous.published)))
      next = previous;
    if (JSON.stringify(next) === JSON.stringify(availability)) return;
    availability = next;
    updateReports();
    refreshBooks();
    if (
      document.querySelector("#profile.active .marketTitle") &&
      selectedProfile?.league === "NFL"
    )
      renderProfile("Props");
  })().finally(() => {
    reportRequest = null;
  });
  return reportRequest;
}
