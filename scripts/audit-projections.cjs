const fs = require("node:fs"),
  vm = require("node:vm");
const read = (p) => JSON.parse(fs.readFileSync("data/" + p + ".json", "utf8"));
const src = (p) => fs.readFileSync(p + ".js", "utf8");
const d = src("directory");
const { project, combo, nba } = vm.runInNewContext(
  src("research").split("let supplement;")[0] +
    d.slice(
      d.indexOf("function nbaGameLogs"),
      d.indexOf("// Share only concurrent directory"),
    ) +
    src("line-model") +
    ";({project:lineModel.project,combo:nflCombinations,nba:nbaGameLogs})",
);
(async () => {
  const { markets, binary } = await import(
    process.cwd() + "/worker/catalog.mjs"
  );
  for (const league of ["NBA", "NFL"]) {
    const nfl = league === "NFL",
      idx = read(nfl ? "nfl/profiles/index" : "nba/index"),
      ctx = nfl ? read("nfl/context") : idx;
    const counts = {
        players: 0,
        withProjection: 0,
        playerMarkets: 0,
        projected: 0,
      },
      reasons = {};
    for (const p of idx.players) {
      const id = p.id;
      const rows = nfl
        ? [
            ...read("nfl/profiles/" + id).games.filter(
              (g) => g.season_type === "REG",
            ),
            ...(ctx.history[id] || []).map(([date, t, o, v, ...vals]) => ({
              date,
              stats: Object.fromEntries(
                ctx.markets.map((k, i) => [k, vals[i]]),
              ),
            })),
          ]
        : nba(idx, read("nba/" + id));
      rows.sort((a, b) => b.date.localeCompare(a.date));
      if (nfl) rows.forEach((g) => combo(g.stats));
      let seen = false;
      for (const key of new Set(Object.values(markets[league]))) {
        if (binary.has(key)) continue;
        counts.playerMarkets++;
        const result = project(rows, key, ctx.fixtures[0][0]);
        if (result.reason) {
          reasons[result.reason] = (reasons[result.reason] || 0) + 1;
          continue;
        }
        if (
          !Number.isFinite(result.estimate) ||
          result.count < 10 ||
          result.mae >= result.benchmark
        )
          throw Error("unsupported estimate");
        counts.projected++;
        seen = true;
      }
      counts.players++;
      if (seen) counts.withProjection++;
    }
    console.log(league, counts, reasons);
  }
})();
