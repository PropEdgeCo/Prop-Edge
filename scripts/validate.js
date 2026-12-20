// Replay each decision with only records strictly before its target date.
const { backtest } = require("./legacy-control");
const context = require("../data/nfl/context.json");
const nfl = require("../data/nfl/profiles/index.json");
const nba = require("../data/nba/index.json");
const groups = new Map();
function evaluate(market, records, start) {
  const values = records.map((x) => x[1]);
  for (let i = 0; i < records.length && records[i][0] >= start; i++) {
    const result = backtest(values.slice(i + 1));
    if (
      !result ||
      result.mae >= result.benchmark ||
      !Number.isFinite(values[i])
    )
      continue;
    if (!groups.has(market)) groups.set(market, []);
    groups
      .get(market)
      .push([
        Math.abs(values[i] - result.estimate),
        Math.abs(values[i] - values[i + 1]),
      ]);
  }
}
if (nfl.retrieved_at !== context.retrieved_at)
  throw Error("Mixed NFL versions");
function eachMarket(evaluate) {
  for (const p of nfl.players) {
    const games = require(
      "../data/nfl/profiles/" + p.id + ".json",
    ).games.filter((g) => g.season_type === "REG");
    for (const k of [
      "passing_yards",
      "rushing_yards",
      "receiving_yards",
      "carries",
      "targets",
      "receptions",
    ]) {
      if (!context.markets.includes(k)) throw Error("Unknown prior market");
      const current = games.map((g) => [g.date, g.stats[k]]);
      const prior = (context.history[p.id] || []).map((row) => [
        row[0],
        row[4 + context.markets.indexOf(k)],
      ]);
      evaluate(
        p.id,
        k,
        current.concat(prior.sort((a, b) => b[0].localeCompare(a[0]))),
        nfl.season + "-09-01",
      );
    }
  }
  for (const p of nba.players) {
    const rows = require("../data/nba/" + p.id + ".json");
    for (const k of [
      "points",
      "rebounds",
      "assists",
      "threes",
      "field_goal_attempts",
      "turnovers",
    ]) {
      if (!nba.keys.includes(k)) throw Error("Unknown NBA market");
      evaluate(
        p.id,
        k,
        rows.map((row) => [row[0], row[4 + nba.keys.indexOf(k)]]),
        nba.season + "-10-01",
      );
    }
  }
}
module.exports = { eachMarket };
if (require.main === module) {
  eachMarket((id, ...args) => evaluate(...args));
  for (const [market, errors] of groups) {
    const mae = (i) =>
      (errors.reduce((s, row) => s + row[i], 0) / errors.length).toFixed(3);
    console.log(market, errors.length, mae(0), mae(1));
  }
}
