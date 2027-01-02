const photoYears = {
  "00-0033873": 2023,
  "00-0034796": 2024,
  "00-0036389": 2025,
  "00-0036442": 2025,
  "00-0035700": 2025,
  "00-0032764": 2023,
  "00-0033280": 2026,
  "00-0036900": 2025,
  "00-0030506": 2023,
  "00-0036358": 2023,
  "00-0036963": 2023,
  "00-0038542": 2023,
  2544: 2026,
  203999: 2023,
  203507: 2022,
  1628369: 2024,
  201142: 2024,
  1630162: 2026,
  1641705: 2024,
  1628973: 2023,
  1628378: 2023,
  1626164: 2024,
  203076: 2026,
  1630178: 2026,
  "00-0034857": 2025,
  201939: 2024,
  1628983: 2023,
  "00-0036322": 2025,
  "00-0034844": 2024,
  1629029: 2026,
};
function portrait(id, name) {
  const pic = document.createElement("img");
  pic.src = "assets/" + id + ".webp";
  pic.alt = "";
  pic.title = name + " · " + photoYears[id];
  pic.className = "portrait photo" + id;
  pic.loading = "lazy";
  return pic;
}
function decoratePlayer(element, id, name) {
  if (!Object.hasOwn(photoYears, id)) return;
  element.prepend(portrait(id, name));
  element.classList.add("pictured");
}
const featured = {
  NFL: [
    ["00-0034857", "passing_yards"],
    ["00-0034844", "rushing_yards"],
    ["00-0036322", "receiving_yards"],
  ],
  NBA: [
    ["1629029", "points"],
    ["201939", "threes"],
    ["1628983", "assists"],
  ],
};
let pulseVersion = 0;
let pulseChecked = 0;
async function updatePulse() {
  pulseChecked = Date.now();
  const league = sport,
    version = ++pulseVersion;
  document.body.dataset.league = league;
  $("intelSport").textContent = league;
  drawBoard();
  const target = $("pulse");
  target.replaceChildren();
  const nfl = league === "NFL";
  const pending = localJSON(nfl ? "nfl/profiles/index" : "nba/index").catch(
    () => null,
  );
  prepareSearch(league, nfl ? localJSON("nfl/roster") : pending);
  const index = await pending;
  if (version !== pulseVersion) return;
  if (!index) {
    target.textContent = "Trends unavailable";
    return;
  }
  // Fetch the three independent histories after the directory. Never render
  // a trend until its listing and game data agree.
  const histories = new Map(featured[league].map(([id]) => [
    id, localJSON((nfl ? "nfl/profiles/" : "nba/") + id).catch(() => null)
  ]));
  for (const [id, k] of featured[league]) {
    const card = document.createElement("button");
    card.className = "pulseCard";
    const p = index.players.find((p) => p.id === id);
    if (!p) continue;
    card.disabled = true;
    const preview = node("div", null, "pulseTitle");
    const labels = node("div");
    labels.append(node("strong", p.name), node("small", "Loading trend…"));
    preview.append(portrait(id, p.name), labels);
    card.append(preview);
    target.append(card);
    (async () => {
      const data = await histories.get(id);
      if (version !== pulseVersion) return;
      if (!data) throw Error();
      if (nfl ? data.retrieved_at !== index.retrieved_at || data.id !== id
              : data.length !== p.records || data[0]?.[0] > index.asof) throw Error();
      const games = nfl
        ? data.games.filter((g) => g.season_type === "REG")
        : data;
      const v = games
        .slice(0, 5)
        .map((g) => (nfl ? g.stats[k] : g[4 + index.keys.indexOf(k)]))
        .reverse();
      if (!p || v.length !== 5 || !v.every(Number.isFinite)) throw Error();
      const lo = Math.min(...v),
        span = Math.max(...v) - lo || 1;
      const pts = v.map((n, i) => [4 + 32 * i, 41 - (34 * (n - lo)) / span]);
      const path = "M" + pts.join(" L");
      const name = p.name
        .split(" ")
        .map((x) => x[0])
        .slice(0, 2)
        .join("");
      card.innerHTML =
        '<div class="pulseTitle"><i>' +
        esc(name) +
        "</i><div><strong>" +
        esc(p.name) +
        "</strong><small>" +
        esc(p.last_recorded_team) +
        " · " +
        k.replaceAll("_", " ") +
        '</small></div><span>⟶</span></div><div class="pulseStats"><div>' +
        average(v).toFixed(1) +
        '<small>AVG</small></div><svg viewBox="0 0 136 50" role="img" aria-label="Oldest first, ' +
        v.join(", ") +
        '"><defs><linearGradient id="g' +
        id +
        '" x2="0" y2="1"><stop stop-color="#ffc864" stop-opacity=".4"/><stop offset="1" stop-color="#ffc864" stop-opacity="0"/></linearGradient></defs><path fill="url(#g' +
        id +
        ')" d="' +
        path +
        ' V50 H4Z"/><path stroke="#ffd17a" stroke-width="2" fill="none" d="' +
        path +
        '"/>' +
        pts
          .map(
            ([x, y], i) =>
              '<circle fill="#ffda86" cx="' +
              x +
              '" cy="' +
              y +
              '" r="2.6"><title>' +
              v[i] +
              "</title></circle>",
          )
          .join("") +
        "</svg></div>";
      card.querySelector("i").replaceWith(portrait(id, p.name));
      card.disabled = false;
      card.onclick = () => openRef({
        league, kind:"player", id,
        origin:{page:"home", button:card, key:k, scroll:scrollY},
      });
    })().catch(() => {
      card.textContent = "Five-game trend unavailable";
      card.disabled = true;
    });
  }
}
function plotHistory(d, k, out, limit, games, ...lines) {
  const sample = games
    ? games.slice().reverse()
    : d.games
        .filter((g) => g.season_type === "REG")
        .slice(0, 20)
        .reverse();
  const v = sample.map((g) => g.stats[k]);
  const valid = v.filter(Number.isFinite);
  if (!valid.length) return;
  const chart = document.createElement("div"),
    label = document.createElement("small"),
    bars = document.createElement("div");
  chart.className = "history";
  bars.className = "bars";
  if (!games) bars.classList.add("overviewSeries");
  const has = Number.isFinite(limit),
    comparisons = lines.filter(Number.isFinite);
  if (v.length > 20) bars.classList.add("seasonBars");
  const lo = Math.min(0, ...valid, has ? limit : 0, ...comparisons),
    hi = Math.max(0, ...valid, has ? limit : 0, ...comparisons),
    span = hi - lo || 1;
  const y = (x) => (100 * (x - lo)) / span;
  label.textContent =
    "Last " +
    v.length +
    " · oldest first" +
    (valid.length < v.length ? " · " + valid.length + " recorded" : "");
  const workloadMetrics = [["minutes", "min"]];
  if (k.includes("passing")) workloadMetrics.push(["attempts", "pass attempts"]);
  if (k.includes("rushing")) workloadMetrics.push(["carries", "carries"]);
  if (k.includes("receiving") || /^(receptions|targets)$/.test(k))
    workloadMetrics.push(["targets", "targets"]);
  if (/^def_/.test(k)) workloadMetrics.push(["defense_snaps", "defensive snaps"]);
  if (k === "threes") workloadMetrics.push(["three_attempts", "three attempts"]);
  else if (k.includes("points")) workloadMetrics.push(["field_goal_attempts", "shot attempts"]);
  for (const [i, g] of sample.entries()) {
    const b = document.createElement("button"),
      value = v[i];
    const workload = workloadMetrics.flatMap(([stat, label]) => Number.isFinite(g.stats[stat]) ?
      [compactStat(g.stats[stat]) + " " + label] : []);
    const opponent = g.opponent ? (g.venue_side === "away" ? "at " : "vs ") + g.opponent : null;
    const note = [g.date, opponent,
      Number.isFinite(value) ? compactStat(value) : "Unavailable", ...workload,
    ].filter(Boolean).join(" · ");
    b.setAttribute("aria-label", note);
    b.onclick = b.onfocus = b.onmouseenter = () => (label.textContent = note);
    const bar = document.createElement("i");
    if (Number.isFinite(value)) {
      bar.style.height = Math.max(1, Math.abs(y(value) - y(0))) + "%";
      bar.style.bottom = Math.min(y(0), y(value)) + "%";
      if (has) {
        const status = grade(value, limit),
          results = comparisons.map((line) => grade(value, line));
        bar.className = status;
        const changed = results.some((result) => result !== status);
        b.classList.toggle("changed", changed);
        const result =
          note + " · " + status + results.map((r) => " → " + r).join("");
        b.setAttribute("aria-label", result);
        b.onclick =
          b.onfocus =
          b.onmouseenter =
            () => (label.textContent = result);
      }
    }
    b.append(bar);
    bars.append(b);
  }
  if (has) {
    const ref = document.createElement("div");
    ref.style.bottom = y(limit) + "%";
    bars.append(ref);
    for (const other of new Set(comparisons)) {
      if (other === limit) continue;
      const alt = node("div", null, "otherLine");
      if (other === comparisons[1]) alt.classList.add("thirdLine");
      alt.style.bottom = y(other) + "%";
      bars.append(alt);
    }
  }
  const scroll = node("div", null, "barScroll");
  scroll.append(bars);
  chart.append(label, scroll);
  out.append(chart);
  scroll.scrollLeft = scroll.scrollWidth;
}
document.querySelectorAll(".tab").forEach((t) =>
  t.addEventListener("click", () => {
    for (const tab of document.querySelectorAll(".tab"))
      tab.setAttribute("aria-pressed", String(tab === t));
    if (directory?.league !== sport) {
      $("playerSearch").value = "";
      research();
    }
    if ($("research").classList.contains("active")) openDirectory(sport);
    else if ($("profile").classList.contains("active")) switchTab("home");
    if (document.body.dataset.league !== sport || !$("pulse").querySelector(".pulseCard")) updatePulse();
  }),
);

// Both feeds store measurements in inches and pounds. Suppress source sentinels.
function playerFacts(p, league) {
  const [height, weight, school, number, year, pick, country] = p.bio || [];
  const numeric = (x, min, max) => /^\d+$/.test(x) && +x >= min && +x <= max;
  const text = (s) =>
    s && !/^(NA|N\/A|unknown|none|null|-1|0)$/i.test(s.trim());
  const fields = [];
  if (numeric(number, 0, 99)) fields.push(["Listed jersey", "#" + number]);
  if (numeric(height, 55, 100))
    fields.push([
      "Height",
      Math.floor(height / 12) + "′ " + (height % 12) + "″",
    ]);
  if (numeric(weight, 100, 500)) fields.push(["Weight", weight + " lb"]);
  if (text(school)) fields.push(["School", school]);
  if (text(country)) fields.push(["Country", country]);
  if (numeric(year, 1950, new Date().getFullYear()))
    fields.push([league === "NFL" ? "Entry year" : "Draft year", year]);
  if (numeric(pick, 1, 400)) fields.push(["Draft pick", "#" + pick]);
  return fields;
}
function emptyListing(p, league, d) {
  if (!d.games.length && !d.propEvent?.offers?.some(q=>q.player===d.id)) {
    $("profileTabs").replaceChildren();
    const msg = document.createElement("p");
    msg.textContent = "No verified regular-season games.";
    msg.className = "panel";
    const credit = document.createElement("small");
    credit.textContent =
      league === "NFL"
        ? "nflverse roster · " + d.season + " · week " + p.week
        : "Eoin A Moore / Kaggle · last listed " + p.last_date;
    $("profileBody").replaceChildren(msg, credit);
  }
}
