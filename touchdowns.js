// NFL only. Rank fresh pre-kickoff games, never auto-add picks or manufacture odds.
(() => {
  const section = document.getElementById("tdDaily");
  const body = document.getElementById("tdBody");
  let data,
    fetched = 0,
    timer,
    pending,
    signature;
  function eastern(now) {
    const timeZone = "America/New_York";
    return [
      now.toLocaleDateString("sv-SE", { timeZone }),
      now.toLocaleTimeString("en-GB", {
        timeZone,
        hour: "2-digit",
        minute: "2-digit",
      }),
    ];
  }
  function render() {
    const [day, time] = eastern(new Date());
    const rows = data?.slates?.[day];
    const age = Date.now() - Date.parse(data?.at);
    if (!Array.isArray(rows) || !(age >= 0 && age < 36 * 3600000)) {
      body.textContent =
        data?.prior === null
          ? "Not enough recorded games for a ranking."
          : "Today's rankings are unavailable. Check back after the NFL update.";
      signature = null;
      return;
    }
    const picks = [];
    for (const p of rows) {
      if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(p.time) || p.time <= time) continue;
      const status = designation(p.id, p.team, { ...p, date: day })?.status;
      if (status === "Out" || status === "Doubtful") continue;
      picks.push({ ...p, status });
      if (picks.length === 15) break;
    }
    const report = parseReport(availability);
    const key = JSON.stringify([day, data.at, report?.published, picks]);
    if (signature === key) return;
    signature = key;
    const opened = new Set(
      [...body.querySelectorAll("details[open]")].map(
        (item) => item.dataset.id,
      ),
    );
    const stamp = new Date(data.at).toLocaleString("en-US", {
      timeZone: "America/New_York",
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
    });
    body.replaceChildren(
      node("small", "NFL · Updated " + stamp + " ET", "muted"),
    );
    if (!picks.length) {
      body.append(node("p", "No eligible matchups left today."));
      return;
    }
    body.append(node("p", "Rush + receiving · Check active lineups."));
    if (!report || !report.reports.some((r) => r.date === day))
      body.append(
        node("p", "Today's injury coverage is unconfirmed.", "accent"),
      );
    const method = disclosure(
      "How the ranking works",
      node(
        "p",
        "For rushing and receiving separately, we combine last-five carries or targets per game, season touchdowns per opportunity and the opponent’s touchdowns allowed per opportunity relative to the league. We add the two results and rank the highest first.",
      ),
      node(
        "p",
        "Rates are pulled toward league averages using " +
          data.prior +
          " games of typical volume. Passing, return and defensive scores are excluded. Red-zone usage is context only.",
      ),
      node(
        "p",
        "Requires five recent recorded games with the same team and a verified active roster listing. Reported out or doubtful players are removed. Availability and book lines can change.",
      ),
      node(
        "p",
        "On Nov 20–Dec 19, 2026, 60/191 graded picks scored vs 61/186 using scoring frequency. Missing outcomes excluded. Ranks do not estimate win probability or value at a price.",
      ),
      node("small", "Source · nflverse, regular season · CC BY 4.0"),
    );
    method.dataset.id = "method";
    method.open = opened.has("method");
    body.append(method);
    const list = node("ol");
    picks.forEach((p, i) => {
      const item = node("li"),
        panel = node("details"),
        summary = node("summary");
      panel.dataset.id = p.id;
      panel.open = opened.has(p.id);
      const name = node("span");
      name.append(
        node("strong", p.name),
        node(
          "small",
          p.position +
            " · " +
            p.team +
            (p.team === p.away ? " @ " : " vs ") +
            p.opp +
            " · " +
            formatScheduleTime(p.time),
        ),
      );
      if (p.status) name.append(node("small", p.status, "accent"));
      const rate = node("span", p.last + "/5", "tdHits");
      rate.append(node("small", "L5 TD games"));
      summary.append(node("b", String(i + 1)), name, rate);
      const [carries, , targets] = p.recent;
      const [rush, rt, targetsAgainst, rec] = p.allowed;
      const detail = node("div", null, "tdEvidence");
      const stats = node("dl");
      function metric(label, value, note) {
        const group = node("div");
        const amount = node("dd", value);
        amount.append(node("small", note));
        group.append(node("dt", label), amount);
        stats.append(group);
      }
      metric(
        "TD games · " + p.team,
        p.hits + "/" + p.n,
        "Season · " + p.season[1] + " rush, " + p.season[3] + " rec TDs",
      );
      metric(
        "Opportunities · L5",
        carries + targets,
        carries + " carries · " + targets + " targets",
      );
      for (const [j, label, td, volume] of [
        [0, "rush", rt, rush],
        [1, "receiving", rec, targetsAgainst],
      ]) {
        const rank = p.ranks?.[j];
        metric(
          p.opp + " " + label + " TD rate",
          rank ? "#" + rank + " of " + p.teams : "Unranked",
          td + " TDs / " + volume + (j ? " targets" : " carries"),
        );
      }
      detail.append(
        stats,
        node(
          "small",
          "Allowed in " + p.games + " games · #1 allows the highest rate",
        ),
        node(
          "p",
          p.redGames
            ? "Red zone · " +
                p.red +
                " carries + targets across " +
                p.redGames +
                "/5 tracked games"
            : "Red-zone usage unavailable",
        ),
        action(
          "Research " + p.name + " →",
          () => openRef({ league: "NFL", kind: "player", id: p.id }),
          "btn secondary",
        ),
      );
      panel.append(summary, detail);
      item.append(panel);
      list.append(item);
    });
    body.append(list);
  }
  async function update() {
    clearTimeout(timer);
    if (!section.open || document.hidden || sport !== "NFL" || pending) return;
    if (!data || Date.now() - fetched >= 300000) {
      if (!data) body.textContent = "Checking NFL matchups…";
      pending = Promise.all([localJSON("nfl/touchdowns"), checkReports()]);
      try {
        [data] = await pending;
        fetched = Date.now();
      } catch {
        data = null;
      } finally {
        pending = null;
      }
    }
    render();
    if (section.open)
      timer = setTimeout(update, 60000 - (Date.now() % 60000) + 50);
  }
  section.ontoggle = update;
  document.addEventListener("visibilitychange", update);
  new MutationObserver(update).observe(document.body, {
    attributes: true,
    attributeFilter: ["data-league"],
  });
})();
