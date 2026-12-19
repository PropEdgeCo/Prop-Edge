// Public, aggregate model evaluation only. No validated line-level model exists.
const ehr = (() => {
  let report,
    serial = 0;
  let modal, title, close, content, expiry;
  function initialize() {
    modal = document.createElement("dialog");
    modal.id = "ehrDialog";
    modal.setAttribute("aria-labelledby", "ehrTitle");
    const header = node("div", null, "ehrHead");
    title = node("h2");
    title.id = "ehrTitle";
    close = action("Close", () => modal.close(), "jump");
    header.append(title, close);
    content = node("div", null, "ehrContent");
    modal.append(header, content);
    document.body.append(modal);
    modal.addEventListener("close", () => {
      clearTimeout(expiry);
      serial++;
      content.replaceChildren();
    });
    modal.addEventListener("keydown", (e) => e.stopPropagation());
    modal.addEventListener("click", (e) => e.stopPropagation());
  }
  function open(label) {
    if (!modal) initialize();
    clearTimeout(expiry);
    title.textContent = label;
    content.replaceChildren();
    if (!modal.open) modal.showModal();
    modal.scrollTop = 0;
    close.focus({ preventScroll: true });
    return ++serial;
  }
  function shortcut(league, label = "EHR · Model results", key) {
    const b = action(label, () => dashboard(league, key), "jump ehrLink");
    b.setAttribute("aria-haspopup", "dialog");
    return b;
  }
  function selection(p) {
    const b = action("EHR —", () => inspect(p), "ehrPick");
    b.setAttribute("aria-haspopup", "dialog");
    b.setAttribute(
      "aria-label",
      "EHR unavailable · Research " +
        p.name +
        " " +
        pickLabel(p) +
        " " +
        (p.book || ""),
    );
    return b;
  }
  async function inspect(p) {
    const token = open("Expected hit rate");
    const league = p.playerId?.split("-")[0];
    const body = node("div", "Loading history…", "ehrHistory");
    body.setAttribute("role", "status");
    content.append(
      node("strong", p.name),
      node("p", [p.book, pickLabel(p), p.matchup].filter(Boolean).join(" · ")),
      node("div", "EHR — Unavailable", "ehrStatus"),
      node(
        "p",
        "No model has passed validation at sportsbook lines. Historical results below describe past games only.",
      ),
      body,
      shortcut(league, "Accuracy & calibration →", p.market),
    );
    try {
      const paint = await slipResearch.prepare(p);
      if (token !== serial || !modal.open) return;
      paint(body);
      const remaining = Date.parse(p.expiresAt) - Date.now();
      if (remaining > 0 && remaining < 2147483646)
        expiry = setTimeout(() => {
          if (token === serial && modal.open) paint(body);
        }, remaining + 1);
    } catch {
      if (token === serial)
        body.textContent = "History unavailable for this selection.";
    }
  }
  const fmt = (n) => n.toFixed(4);
  const pct = (n) => (100 * n).toFixed(1) + "%";
  function metrics(r) {
    const section = node("div", null, "ehrReport");
    const model = {
      normal: "Normal distribution",
      logistic: "Logistic regression",
      frequency: "Smoothed frequency",
      boost: "Gradient boosting",
    }[r.model];
    section.append(
      node("h3", model),
      node(
        "p",
        r.n.toLocaleString("en-US") +
          " test samples · " +
          r.players +
          " players · " +
          r.dates +
          " dates",
      ),
      node(
        "small",
        r.start +
          " – " +
          r.end +
          " · " +
          r.train +
          " training · " +
          r.validation +
          " validation",
      ),
    );
    const grid = node("dl", null, "ehrMetrics");
    for (const [key, value] of [
      ["Brier score", r.brier],
      ["Baseline Brier", r.baseline],
      ["Log loss", r.loss],
      ["Calibration error", r.gap],
    ]) {
      const item = node("div");
      item.append(node("dt", key), node("dd", fmt(value)));
      grid.append(item);
    }
    section.append(
      grid,
      node(
        "p",
        "Lower scores are better. The baseline uses smoothed hit frequency over ten appearances.",
      ),
      node(
        "small",
        "Brier difference vs baseline · 95% interval " +
          r.delta.map(fmt).join(" to ") +
          ". " +
          (r.delta[0] <= 0 && r.delta[1] >= 0
            ? "Includes zero. The advantage is uncertain."
            : "This comparison applies only to the research cutoff."),
      ),
    );
    const table = node("table", null, "ehrBins");
    table.createCaption().textContent = "Calibration on held-out games";
    const head = table.createTHead().insertRow();
    for (const label of ["Band", "N", "Model avg", "Observed"]) {
      const th = node("th", label);
      th.scope = "col";
      head.append(th);
    }
    const body = table.createTBody();
    for (const [band, n, mean, actual] of r.bins) {
      const row = body.insertRow();
      for (const value of [
        band * 10 + "–" + (band + 1) * 10 + "%",
        n,
        pct(mean),
        pct(actual),
      ])
        row.insertCell().textContent = value;
    }
    section.append(
      table,
      node(
        "small",
        "Each row compares the average model estimate with the observed over rate. N counts test cases. Empty bands are omitted.",
      ),
      node("h3", "Forward tracking"),
      node(
        "p",
        r.pending +
          " pending · 0 settled at the Dec 19, 2026 snapshot. No prospective result yet.",
      ),
      disclosure(
        "How the experiment works",
        node(
          "p",
          "The cutoff is the fifth lowest stat in ten prior games plus 0.5. It is never a sportsbook quote. The test uses strict overs and requires positive workload in at least five games.",
        ),
        node(
          "p",
          r.model === "normal"
            ? "This model uses the average and variation of the prior ten results. When variation is zero it uses smoothed frequency."
            : "The regression uses distance from the cutoff, game-to-game variation, workload change across two five-game windows, time since the last appearance and venue.",
        ),
        node(
          "p",
          "Historical injury and lineup timing, complete odds histories and verified settlement rules are missing. A player can appear repeatedly. The interval resamples dates and cannot measure uncertainty for one pick.",
        ),
      ),
      disclosure(
        "Reading the scores",
        node(
          "p",
          "Brier averages squared probability errors. Log loss penalizes confident mistakes. Calibration error averages the absolute model-to-observed gap across bands, weighted by sample count.",
        ),
      ),
    );
    return section;
  }
  async function dashboard(league, key) {
    const token = open("EHR research");
    const state = node("div", "Loading model results…");
    state.setAttribute("role", "status");
    content.append(
      node("div", "Expected hit rate · Experimental", "ehrStatus"),
      node(
        "p",
        "Accuracy & calibration at research cutoffs. No validated forecasts for sportsbook lines.",
      ),
      state,
    );
    try {
      report ??= localJSON("ehr-validation");
      const data = await report;
      if (token !== serial || !modal.open) return;
      const menu = node("select", null, "search");
      menu.setAttribute("aria-label", "EHR sport and market");
      for (const [id] of Object.entries(data)) {
        const [sport, key] = id.split("/");
        menu.add(
          new Option(sport.toUpperCase() + " · " + marketLabel(key), id),
        );
      }
      const prefix = league.toLowerCase() + "/";
      const exact = prefix + key;
      if (key && !data[exact])
        content.insertBefore(
          node(
            "small",
            "No experiment for " +
              marketLabel(key) +
              ". Showing another market.",
          ),
          state,
        );
      menu.value = data[exact]
        ? exact
        : Object.keys(data).find((id) => id.startsWith(prefix));
      const results = node("div");
      menu.onchange = () => results.replaceChildren(metrics(data[menu.value]));
      menu.onchange();
      state.replaceChildren(menu, results);
    } catch {
      report = undefined;
      if (token === serial)
        state.textContent = "Model report unavailable. Reopen to retry.";
    }
  }
  return { selection, shortcut, dashboard };
})();
