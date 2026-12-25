// Operator only. Print aggregate counts and validated market keys, never provider bodies.
import { readFileSync } from "node:fs";
import { indexRoster, normalize, events, processingReason } from "../worker/provider.mjs";
import { sports, books, oddsURL } from "../worker/catalog.mjs";
const key = process.env.PROPLINE_API_KEY;
const read = (name) => JSON.parse(readFileSync("data/" + name + ".json"));
async function request(url) {
  if (!key) throw Error();
  const response = await fetch(url, {
    headers: { "X-API-Key": key },
    redirect: "manual",
    signal: AbortSignal.timeout(35000),
  });
  const left = Number(response.headers.get("X-Daily-Remaining"));
  console.log({ status: response.status, remaining: left });
  if (
    !response.ok ||
    response.headers.get("X-Daily-Limit") !== "1000" ||
    !Number.isInteger(left) ||
    left <= 100
  )
    throw Error();
  return response;
}
for (const [league, sport] of Object.entries(sports)) {
  try {
    const nba = league === "NBA";
    const roster = read(nba ? "nba/index" : "nfl/roster");
    const ctx = indexRoster(
      league,
      roster,
      nba ? roster.fixtures : read("nfl/context").fixtures,
    );
    ctx.audit = {};
    // Fixed QA cohort. Emit counts only, never names, IDs, lines or provider text.
    const sample = league === "NFL"
      ? ["Saquon Barkley", "Patrick Mahomes", "Josh Allen"]
      : ["Luka Doncic", "Nikola Jokic"];
    const checks = sample.map(() => ({}));
    const sampleRows = sample.map(name => roster.players.find(p => p.name === name));
    const coverage = await (
      await request(
        "https://api.prop-line.com/v1/coverage/markets?sport=" +
          sport +
          "&days=7&periods=true",
      )
    ).json();
    const keys = new Set(),
      periods = new Set();
    for (const b of coverage.bookmakers)
      for (const p of b.props) {
        if (!/^[a-z0-9_]{1,64}$/.test(p.market)) continue;
        keys.add(p.market);
        if (/^[qh][1-4]$/.test(p.period)) periods.add(p.period);
      }
    console.log(
      league,
      "coverage",
      [...keys].sort().join(","),
      [...periods].sort().join(","),
    );
    // Exercise the recovery scope within the existing four-request ceiling.
    const url = oddsURL(league, true);
    console.log(league, "priority sample", url.searchParams.get("bookmakers"));
    const query = [...keys].filter(
      (k) => k.startsWith("player_") && !k.includes("fantasy"),
    );
    if (!query.length) continue;
    console.log("requested", url.searchParams.get("markets"));
    const res = await request(url);
    let maxBytes = 0,
      totalBytes = 0,
      alts = 0,
      milestones = 0,
      binary = 0;

    const gameIds = new Set();
    let gameCount = 0,
      players = 0,
      largest = 0;
    const counts = {},
      accepted = {},
      byBook = {},
      shapes = {},
      now = Date.now();
    const add = (obj, k) => (obj[k] = (obj[k] || 0) + 1);
    for await (const e of events(res.body)) {
      for (const b of e.bookmakers)
        for (const m of b.markets) {
          if (!keys.has(m.key)) continue;
          for (const o of m.outcomes) {
            if (b.key === "fanduel" && !e.live) {
              const i = sample.findIndex(name => name === o.description || name === o.name);
              const p = sampleRows[i];
              if (p) {
                const stats = checks[i];
                add(stats, "seen");
                if (o.player_id === ctx.external.get(p)) add(stats, "idMatch");
                else if (o.player_id) add(stats, ctx.byId.has(o.player_id) ? "otherKnownId" : "unknownId");
                if (o.player_team === e.away_team || o.player_team === e.home_team) add(stats,"fixtureTeam");
                if (o.player_team && (o.player_team === p.last_recorded_team || o.player_team.startsWith(p.last_recorded_team+" "))) add(stats,"teamCode");
                if (o.player_team && !e.home_team.endsWith(o.player_team.split(" ").at(-1)) && !e.away_team.endsWith(o.player_team.split(" ").at(-1))) add(stats,"outsideTeams");
                if (Date.parse(o.last_seen_at) !== Date.parse(m.last_update)) add(stats,"old");
                if (m.suspended_at) add(stats,"suspended");
              }
            }
            const k = m.key.slice(7);
            add(counts, k);
            const shape = e.live
              ? "live"
              : !Object.hasOwn(books, b.key)
                ? "book"
                : m.period
                  ? "period"
                  : o.point != null
                    ? "numeric"
                    : /^[0-9]+\+/.test(o.name)
                      ? "milestone"
                      : ["Yes", "No"].includes(o.name)
                        ? "yesno"
                        : "list";
            add(shapes, shape);
            if (!["live", "book", "numeric", "period"].includes(shape))
              add(shapes, k + "_" + shape);
          }
        }
      const game = normalize(e, ctx, now);
      if (game) {
        sampleRows.forEach((p,i) => {
          for (const row of game.players[p?.id] || []) if (row[1] === "fanduel") add(checks[i],"accepted");
        });
        const bytes = JSON.stringify(game).length;
        totalBytes += bytes;
        maxBytes = Math.max(maxBytes, bytes);
      }
      if (game) {
        const identifier = JSON.stringify([game.date, game.away, game.home]);
        if (gameIds.has(identifier)) throw Error();
        gameIds.add(identifier);
        gameCount++;
        for (const rows of Object.values(game.players)) {
          players++;
          largest = Math.max(largest, rows.length);
          for (const q of rows) {
            add(accepted, q[0]);
            add(byBook, q[1]);
            if (q[6]) alts++;
            if (q[7] === "milestone") milestones++;
            if (q[7] === "binary") binary++;
          }
        }
      }
    }
    console.log("QA", league, JSON.stringify(checks));
    console.log(
      league,
      JSON.stringify({
        counts,
        shapes,
        accepted,
        byBook,
        maxBytes,
        totalBytes,
        alts,
        milestones,
        binary,
        gameCount,
        players,
        largest,
        audit: ctx.audit,
      }),
    );
  } catch (error) {
    console.error("No verified results for " + league, processingReason(error));
    process.exitCode = 1;
    // A local size failure must not suppress the other sport. Stop on
    // authentication, quota, connection and unexpected provider failures.
    if (processingReason(error) !== "event-size") break;
  }
}
