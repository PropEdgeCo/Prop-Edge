// Audit every released forecast against the actual browser lookup at issue time.
const fs = require("node:fs"),
  vm = require("node:vm"),
  assert = require("node:assert/strict");
const read = (k) => JSON.parse(fs.readFileSync("data/" + k + ".json", "utf8"));
// Optional second pass uses the same checked-out snapshot and the latest logs.
// Pass an ISO instant during the slate. Do not backtest today's data as older data.
const asOf = process.argv.find(arg => arg.startsWith("--as-of="))?.slice(8);
let now = Date.parse(asOf);
if (asOf) assert.ok(Number.isFinite(now) && /Z$/.test(asOf), "Expected an ISO UTC instant");
const day = asOf && new Date(now).toLocaleDateString("sv-SE", {timeZone:"America/New_York"});
const combine=vm.runInNewContext(fs.readFileSync("research.js","utf8").split("let supplement;")[0]+";nflCombinations");
// Extract the top-level function without relying on the next section's prose.
const nbaSource = fs.readFileSync("directory.js", "utf8")
  .match(/^function nbaGameLogs\([^)]*\)\s*\{[\s\S]*?^\}/m);
assert.ok(nbaSource, "Missing browser NBA log converter");
const nbaLogs = vm.runInNewContext("(" + nbaSource[0] + ")");
const context = {
  Date: class extends Date {
    static now() {
      return now;
    }
  },
  localJSON: async (k) => read(k),
  designation: () => undefined,
  eventLabel: (r) => r.away + " @ " + r.home + " · " + r.date,
  average: (v) => v.reduce((a, b) => a + b, 0) / v.length,
};
if (asOf) {
  const teamNames = fs.readFileSync("directory.js", "utf8").match(/^const teamNames = \{[\s\S]*?^\};/m);
  assert.ok(teamNames);
  context.designation = vm.runInNewContext(
    teamNames[0] + "\n" + fs.readFileSync("availability.js","utf8") +
      ";availability = parseReport(report); designation",
    {Date:context.Date, report:read("nfl/injuries")},
  );
}
const model = vm.runInNewContext(
  fs.readFileSync("line-model.js", "utf8") + ";lineModel",
  context,
);
(async () => {
  for (const league of ["NBA", "NFL"]) {
    const snapshot = read("ehr-v2/" + league.toLowerCase());
    const idx = read(league === "NBA" ? "nba/index" : "nfl/context");
    const index = league === "NBA" ? model.historyIndex(idx) : null;
    const seen = new Set(), players = new Set(), fixtures = new Set();
    let withheld = 0;
    let checked = 0,
      prior = 0;
    for (const r of snapshot.rows) {
      if (asOf && (r.date !== day || Date.parse(r.start) <= now)) continue;
      if (!asOf) now = Date.parse(r.issued);
      await model.load(league);
      const identity = [league, r.id, r.market, r.date, r.away, r.home].join(
        "/",
      );
      assert.ok(!seen.has(identity));
      seen.add(identity);
      if ("actual" in r || r.version !== model.version) {
        prior++;
        continue;
      }
      const rows =
        league === "NBA" ? read("nba/" + r.id) : idx.history[r.id] || [];
      const games = league==="NBA" ? nbaLogs(idx,rows) : rows.map(([date, team, , , ...v]) => ({
        date,
        team,
        stats: Object.fromEntries(
          (idx.keys || idx.markets).map((k, i) => [k, v[i]]),
        ),
      }));
      if (league === "NFL")
        games.push(
          ...read("nfl/profiles/" + r.id).games.filter(
            (g) => g.season_type === "REG",
          ),
        );
      if(league==="NFL")games.forEach(g=>combine(g.stats));
      const logs = games
        .filter((g) => asOf ? g.date < day : g.date <= r.through)
        .sort((a, b) => b.date.localeCompare(a.date));
      const ref = {
        playerId: league + "-" + r.id,
        matchup: context.eventLabel(r),
      };
      const project = () => model.project(logs, r.market, r.through, null, ref);
      const valid = project();
      if (asOf && !model.eligible(r, league, snapshot, index)) {
        assert.equal(valid.estimate, undefined, identity + " hidden in matchup only");
        withheld++;
        continue;
      }
      assert.equal(valid.estimate, r.estimate, identity + " " + valid.reason);
      players.add(r.id);
      fixtures.add(ref.matchup);
      ref.matchup += " changed";
      assert.equal(project().estimate, undefined);
      checked++;
    }
    if (asOf) {
      console.log(day, league, {checked, players:players.size, games:fixtures.size, withheld});
      continue;
    }
    console.log(
      league,
      checked,
      "matched at issue time,",
      prior,
      "graded or archived",
    );
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
