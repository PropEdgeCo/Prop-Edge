import { bookmakers, selectedBooks } from "./books-catalog.mjs";
import { readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

const now = new Date();
const easternTimeZone = "America/New_York";
// Query adjacent dates in one call to cover UTC starts and late finishes.
const eastern = (date) =>
  date.toLocaleDateString("sv-SE", { timeZone: easternTimeZone });
const easternHour = new Intl.DateTimeFormat("en-GB", {
  timeZone: easternTimeZone,
  hour: "2-digit",
  hourCycle: "h23",
});
export function scheduledWindow(at) {
  const hour = easternHour.format(at);
  if (["12", "16", "20"].includes(hour)) return "moneylines";
  return ["00", "06"].includes(hour) ? "props" : "scores";
}
export function shouldRefreshMoneylines(at, env) {
  return env.SCORES_ONLY !== "true" &&
    env.PREGAME_ONLY !== "true" &&
    (env.GITHUB_EVENT_NAME !== "schedule" || scheduledWindow(at) === "moneylines");
}
export function scoreDates(at) {
  const day = eastern(at);
  const noon = Date.parse(day + "T12:00:00Z");
  return [-1, 0, 1].map((n) =>
    new Date(noon + n * 86400000).toISOString().slice(0, 10),
  );
}
export function gameDay(game) {
  if (/^\d{4}-\d{2}-\d{2}$/.test(game.date)) return game.date;
  const start = Date.parse(game.datetime || game.date);
  return Number.isFinite(start) ? eastern(new Date(start)) : null;
}
export function activeGames(payload, at) {
  if (!Array.isArray(payload.data) || payload.meta?.next_cursor != null)
    throw Error();
  const days = scoreDates(at);
  return payload.data.filter(
    (g) =>
      gameDay(g) === days[1] ||
      (gameDay(g) === days[0] && g.status_state === "in_progress"),
  );
}

const name = (s) => typeof s === "string" && s.length > 0 && s.length <= 90;
const escapeText = (s) =>
  s.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
export function scores(payload) {
  if (!Array.isArray(payload.data)) throw Error();
  return payload.data.flatMap((g) => {
    const home = g.home_team?.full_name,
      away = g.visitor_team?.full_name;
    if (
      !name(home) ||
      !name(away) ||
      !["final", "in_progress"].includes(g.status_state)
    )
      return [];
    const pair = [g.visitor_team_score, g.home_team_score];
    if (!pair.every((x) => Number.isInteger(x) && x >= 0)) return [];
    const stamp = g.datetime || g.date;
    const time = typeof stamp === "string" && /(?:Z|[+-]\d\d:\d\d)$/.test(stamp) &&
      Number.isFinite(Date.parse(stamp)) && eastern(new Date(stamp)) === gameDay(g)
      ? new Date(stamp).toLocaleTimeString("en-US", {
          timeZone: easternTimeZone, hour: "numeric", minute: "2-digit",
        }) + " ET · "
      : "";
    return [
      away +
        " " +
        pair[0] +
        " at " +
        home +
        " " +
        pair[1] +
        " · " +
        time +
        (g.status_state === "final" ? "Final" : "In progress at retrieval"),
    ];
  });
}
export function comparisons(events, time) {
  if (!Array.isArray(events)) throw Error();
  return events.flatMap((e) => {
    const start = Date.parse(e.commence_time);
    if (!Number.isFinite(start) || start <= time || start > time + 7 * 86400000)
      return [];
    const teams = [e.away_team, e.home_team];
    if (!teams.every(name) || teams[0] === teams[1]) return [];
    const books = [];
    for (const b of e.bookmakers || []) {
      const m = b.markets?.find((x) => x.key === "h2h");
      const stamp = Date.parse(m?.last_update || b.last_update);
      if (
        !m ||
        !name(b.title) ||
        !Number.isFinite(stamp) ||
        stamp > time + 60000 ||
        stamp < time - 3600000
      )
        continue;
      const pair = teams.map(
        (t) => m.outcomes.find((o) => o.name === t)?.price,
      );
      if (pair.every((x) => Number.isInteger(x) && Math.abs(x) >= 100))
        books.push({ pair, title: b.title });
    }
    if (books.length < 2) return [];
    const best = teams.map((t, i) => {
      const b = books.reduce((a, b) => (a.pair[i] >= b.pair[i] ? a : b));
      return (
        t + " " + (b.pair[i] > 0 ? "+" : "") + b.pair[i] + " (" + b.title + ")"
      );
    });
    return [
      new Date(start).toISOString().slice(0, 16).replace("T", " ") +
        " UTC · " +
        best.join(" / ") +
        " · " +
        books.length +
        " books",
    ];
  });
}
// The provider's sports catalog is a zero-credit endpoint. Never spend
// on game odds if remaining credits cannot be established.
export function oddsAllowance(headers) {
  const raw = headers.get("x-requests-remaining");
  return raw !== null && /^\d+$/.test(raw) && Number.isSafeInteger(Number(raw)) ? Number(raw) : null;
}
export function canRefreshOdds(remaining, cost = 1) {
  // Reserve 150 credits for player props and 50 for contingencies.
  return Number.isSafeInteger(remaining) && remaining - cost >= 200;
}
async function readOddsAllowance(key) {
  const r = await fetch("https://api.the-odds-api.com/v4/sports/?apiKey=" + encodeURIComponent(key), {
    redirect: "error", signal: AbortSignal.timeout(15000),
  });
  if (!r.ok) throw Error();
  return oddsAllowance(r.headers);
}
async function refresh(kind, key) {
  if (!key) {
    console.log(kind + " skipped. Secret unavailable.");
    return;
  }
  let remaining = null;
  if (kind === "odds") {
    try { remaining = await readOddsAllowance(key); }
    catch { console.log("Odds skipped: quota unavailable."); return; }
  }
  for (const sport of ["NFL", "NBA"]) {
    if (kind === "odds" && !canRefreshOdds(remaining)) {
      console.log("Odds skipped: quota reserve or unknown balance.");
      break;
    }
    const nba = sport === "NBA",
      odds = kind === "odds";
    const url = odds
      ? "https://api.the-odds-api.com/v4/sports/" +
        (nba ? "basketball_nba" : "americanfootball_nfl") +
        "/odds/?bookmakers=" +
        bookmakers +
        "&markets=h2h&oddsFormat=american&apiKey=" +
        encodeURIComponent(key)
      : "https://api.balldontlie.io/" +
        (nba ? "" : "nfl/") +
        "v1/games?per_page=100&dates[]=" +
        scoreDates(now).join("&dates[]=");
    try {
      const r = await fetch(url, {
        redirect: "error",
        signal: AbortSignal.timeout(20000),
        headers: odds ? {} : { Authorization: key },
      });
      if (odds) remaining = oddsAllowance(r.headers);
      if (!r.ok) throw Error();
      const data = await r.json();
      const rows = odds
        ? comparisons(data.map(selectedBooks), now.getTime())
        : scores({ data: activeGames(data, now) });
      const html =
        "<section><time>" +
        now.toISOString() +
        "</time>" +
        rows.map((s) => "<p>" + escapeText(s) + "</p>").join("") +
        "</section>";
      if (
        [process.env.BALLDONTLIE_API_KEY, process.env.ODDS_API_KEY].some(
          (v) =>
            v && (html.includes(v) || html.includes(encodeURIComponent(v))),
        )
      )
        throw Error();
      const file = "data/" + sport.toLowerCase() + "-" + kind + ".html";
      if (
        !odds &&
        process.env.PREGAME_ONLY === "true" &&
        !rows.some((row) => row.endsWith("In progress at retrieval"))
      ) {
        const previous = readFileSync(file, "utf8");
        if (previous.split("</time>")[1] === html.split("</time>")[1]) continue;
      }
      writeFileSync(file, html);
      console.log(sport + " " + kind + " updated.");
    } catch {
      if (odds) remaining = null;
      console.error(
        sport + " " + kind + " unavailable. Check account and quota.",
      );
      process.exitCode = 1;
    }
  }
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  if (process.argv[2] === "--scheduled-window") {
    console.log(scheduledWindow(now));
  } else {
    await refresh("score", process.env.BALLDONTLIE_API_KEY);
    if (shouldRefreshMoneylines(now, process.env))
      await refresh("odds", process.env.ODDS_API_KEY);
  }
}
