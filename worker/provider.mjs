import { sports, markets, binary, books, teams, nbaCodes, oddsURL } from "./catalog.mjs";
const clean = (name) =>
  typeof name === "string"
    ? name
        .normalize("NFD")
        .replace(/\p{M}/gu, "")
        .toLowerCase()
        .replace(/['’.]/g, "")
        .replace(/\s+/g, " ")
        .trim()
    : "";
const eastern = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "America/New_York",
});
// Never infer a different team from a name. Only use a suffix-free alias
// with explicit team corroboration and a unique candidate on that team.
const baseName = (name) => clean(name).replace(/ (jr|sr|ii|iii|iv)$/, "");
function shape(o, m, stat) {
  const kind = o.line_type ?? m.line_type ?? "main";
  if (!["main", "alternate", "milestone"].includes(kind)) return;
  const fixed = /^points_(\d+)plus$/.exec(stat);
  const rung = /^(\d+)\+(?:\s|$)/.exec(o.name);
  const yesNo = ["Yes", "No"].includes(o.name);
  if (o.point === null || o.point === undefined) {
    if (rung && !binary.has(stat) && (!fixed || fixed[1] === rung[1])) {
      const n = Number(rung[1]);
      if (stat !== "sacks" && n > 0 && n <= 10000)
        return [o.description, "Over", n - 0.5, true, "milestone"];
    }
    if (rung || (!binary.has(stat) && !fixed)) return;
    const name = yesNo ? o.description : o.name;
    const side = o.name === "No" ? "Under" : "Over";
    if (fixed) return [name, side, Number(fixed[1]) - 0.5, true, "milestone"];
    return [name, side, 0.5, false, "binary"];
  }
  if (
    !binary.has(stat) &&
    !fixed &&
    kind !== "milestone" &&
    Number.isFinite(o.point) &&
    ["Over", "Under"].includes(o.name)
  )
    return [o.description, o.name, o.point, kind === "alternate", null];
}
export function indexRoster(league, roster, fixtures) {
  const players = new Map(),
    aliases = new Map(),
    inactive = new Set(),
    byId = new Map(),
    external = new Map();
  for (const p of roster.players) {
    if (!p.id) continue;
    const id =
      league === "NBA"
        ? "nba:" + p.id
        : /^\d+$/.test(p.espnId || "")
          ? "espn:" + p.espnId
          : null;
    if (!id) continue;
    // Duplicate IDs, including an inactive listing, cannot disambiguate.
    byId.set(id, byId.has(id) ? null : p);
    external.set(p, id);
  }
  for (const p of roster.players) {
    if (
      !p.id ||
      !(league === "NFL"
        ? p.confirmed && p.week === roster.week
        : Number.isInteger(p.records) &&
          p.records >= 0 &&
          p.last_date >= roster.season + "-10-01" &&
          p.last_date <= roster.asof)
    ) {
      inactive.add(clean(p.name));
      continue;
    }
    const k = clean(p.name);
    if (!players.has(k)) players.set(k, []);
    players.get(k).push(p);
    const base = baseName(p.name);
    if (!aliases.has(base)) aliases.set(base, []);
    aliases.get(base).push(p);
  }
  return { league, players, aliases, inactive, fixtures, byId, external };
}
// A spread must be one complete, opposing pair from the same book delivery.
// Keep only a display reference. Never expose raw outcomes or convert to a leg.
function mainSpread(e, now) {
  for (const book of ["fanduel", "draftkings", "thescorebet"]) {
    const matches = e.bookmakers.filter(b => b.key === book);
    if (matches.length !== 1) continue;
    const [b] = matches;
    if (b.fee_rule || b.same_prices_as || !Array.isArray(b.markets)) continue;
    const candidates = b.markets.filter(m => m.key === "spreads" &&
      m.period == null && (m.line_type ?? "main") === "main" && !m.suspended_at);
    if (candidates.length !== 1) continue;
    const [m] = candidates;
    const at = Date.parse(m.last_update);
    if (!(at <= now && now-at < 600000) || !Array.isArray(m.outcomes)) continue;
    const pair = m.outcomes.filter(o => o && (o.line_type ?? "main") === "main" &&
      Date.parse(o.last_seen_at) === at);
    if (pair.length !== 2 || !pair.every(o =>
      Number.isSafeInteger(o.price) && Math.abs(o.price) >= 100 &&
      !o.dfs_odds_type && o.payout_multiplier == null && o.allowed_wager_types == null &&
      Number.isFinite(o.point) && Number.isSafeInteger(o.point*2))) continue;
    const home = pair.find(o => o.name === e.home_team);
    const away = pair.find(o => o.name === e.away_team);
    if (home && away && home.point === -away.point)
      return {book, homePoint:home.point, at};
  }
}

export function normalize(e, ctx, now) {
  const note = (reason) => {
    if (ctx.audit) ctx.audit[reason] = (ctx.audit[reason] || 0) + 1;
  };
  const { league, players, fixtures } = ctx;
  const start = Date.parse(e.commence_time);
  if (
    e.sport_key !== sports[league] ||
    typeof e.id !== "string" ||
    !e.id ||
    e.live ||
    e.is_outright ||
    !(start > now)
  ) {
    note("liveOrInvalidEvents");
    return;
  }
  const date = eastern.format(start);
  const teamMatch = (name, id) =>
    league === "NFL" ? teams[id] === name : name?.endsWith(" " + id);
  const games = fixtures.filter(
    ([day, a, h]) =>
      day === date && teamMatch(e.away_team, a) && teamMatch(e.home_team, h),
  );
  if (games.length !== 1) {
    note("fixtureMismatchEvents");
    return;
  }
  const [, away, home] = games[0];
  const byPlayer = new Map();
  // The fixture still needs the full canonical names. A player's team can
  // also use an exact code AND nickname, never a nickname or code alone.
  const labels = new Map(
    [away, home].map((team) => {
      const full = team === away ? e.away_team : e.home_team;
      const names = new Set([full]);
      if (league === "NBA" && Object.hasOwn(nbaCodes, team)) {
        names.add(nbaCodes[team] + " " + team);
      }
      if (league === "NFL") {
        const mascot = teams[team].split(" ").at(-1);
        names.add(team + " " + mascot);
        if (team === "NYJ" || team === "NYG") names.add("NY " + mascot);
        if (team === "LAC") names.add("LA Chargers");
      }
      return [team, names];
    }),
  );
  for (const b of e.bookmakers) {
    if (!Object.hasOwn(books, b.key) || b.fee_rule || b.same_prices_as)
      continue;
    for (const m of b.markets) {
      const stat = m.key?.startsWith("player_") && m.key.slice(7);
      const t = Date.parse(m.last_update);
      if (
        !Object.hasOwn(markets[league], stat) ||
        (m.period != null && !/^(q[1-4]|h[12])$/.test(m.period)) ||
        m.suspended_at ||
        !(t <= now && now - t < 600000)
      ) {
        if (ctx.audit && stat) note(m.suspended_at ? "suspendedMarkets" :
          !Object.hasOwn(markets[league],stat) ? "unsupportedMarkets" :
          !(t <= now && now-t < 600000) ? "expiredOrInvalidMarkets" : "unsupportedPeriods");
        continue;
      }
      for (const o of m.outcomes) {
        const parsed = shape(o, m, stat);
        if (
          !parsed ||
          !Number.isSafeInteger(o.price) ||
          Math.abs(o.price) < 100 ||
          o.dfs_odds_type ||
          o.payout_multiplier != null ||
          o.allowed_wager_types != null ||
          Date.parse(o.last_seen_at) !== t
        ) {
          if (ctx.audit) note(!parsed ? "unsupportedShape" :
            Date.parse(o.last_seen_at)!==t ? "timestampMismatch" : "priceOrRestrictions");
          continue;
        }
        const [name, side, line, alt, format] = parsed;
        if (!clean(name)) continue;
        const market = markets[league][stat] + (m.period ? "_" + m.period : "");
        let candidates = players.get(clean(name));
        if (!candidates && o.player_team && !ctx.inactive.has(clean(name)))
          candidates = ctx.aliases
            .get(baseName(name))
            ?.filter(
              (p) =>
                clean(p.name) === baseName(name) ||
                clean(name) === baseName(p.name),
            );
        const knownId = ctx.byId.has(o.player_id);
        const identity = ctx.byId.get(o.player_id);
        const nameMissing = !candidates?.length;
        if (
          nameMissing &&
          identity &&
          o.player_team &&
          !ctx.inactive.has(clean(name)) &&
          players.get(clean(identity.name))?.includes(identity)
        )
          candidates = [identity];
        const matches = candidates?.filter((p) => {
          const team = p.last_recorded_team;
          return (
            [away, home].includes(team) &&
            (!knownId || p === identity) &&
            (!o.player_id ||
              !ctx.external.has(p) ||
              o.player_id === ctx.external.get(p)) &&
            (league !== "NBA" || p.records > 0 || !!o.player_team) &&
            (!o.player_team || labels.get(team).has(o.player_team) ||
              // A single component needs independent ID and exact name corroboration.
              (league === "NBA" && identity === p && clean(name) === clean(p.name) &&
                Object.hasOwn(nbaCodes, team) &&
                (o.player_team === team || o.player_team === nbaCodes[team])))
          );
        });
        if (matches?.length !== 1) {
          if (!candidates?.length)
            note(
              ctx.inactive.has(clean(name)) ? "inactiveOrOld" : "unmatchedName",
            );
          else if (matches.length) note("ambiguous");
          else if (
            !candidates.some((p) => [away, home].includes(p.last_recorded_team))
          )
            note("outsideFixture");
          else if (
            candidates.some(
              (p) =>
                labels.get(p.last_recorded_team)?.has(o.player_team) ||
                !o.player_team,
            )
          )
            note("identityConflict");
          else note("teamMismatch");
          continue;
        }
        if (ctx.audit) {
          if (nameMissing) note("idResolved");
          else if (!players.has(clean(name))) note("suffixResolved");
          if (
            o.player_team &&
            ![e.home_team, e.away_team].includes(o.player_team)
          )
            note("abbreviatedTeam");
        }
        if (matches[0].records === 0) note("noHistory");
        note("matched");
        const id = matches[0].id;
        if (!byPlayer.has(id)) byPlayer.set(id, new Map());
        const map = byPlayer.get(id);
        const key = [market, b.key, side, line, format].join("/");
        const previous = map.get(key);
        const linkId = ["fanduel","draftkings","fanatics"].includes(b.key) &&
          Number.isSafeInteger(o.outcome_id) && o.outcome_id>0 && e.id != null
          ? [String(o.outcome_id),String(e.id),m.key,m.period??null,o.name,o.description??null,o.point??null]
          : null;
        if (!previous || previous[5] < t)
          map.set(key, [market, b.key, side, line, o.price, t, alt, format, ...(linkId ? [linkId] : [])]);
        else if (previous[5] === t && previous[4] !== o.price)
          previous[4] = null;
        else if (previous[5] === t && JSON.stringify(previous[8]) !== JSON.stringify(linkId)) previous.splice(8);
      }
    }
  }
  const entries = [];
  for (const [id, rows] of byPlayer) {
    const values = [...rows.values()].filter((r) => r[4] != null);
    if (values.length) entries.push([id, values]);
  }
  const spread = mainSpread(e, now);
  if (entries.length || spread)
    return {
      ...(spread ? {spread} : {}),
      league,
      date,
      away,
      home,
      startsAt: new Date(start).toISOString(),
      players: Object.fromEntries(entries),
    };
}

// The bulk endpoint can exceed isolate memory. Frame only complete event objects.
export async function* events(stream) {
  let state = "start",
    depth = 0,
    quoted = false,
    escape = false,
    buf = "",
    total = 0;
  const decoder = new TextDecoder("utf-8", { fatal: true });
  for await (const bytes of stream) {
    total += bytes.length;
    if (total > 300_000_000) throw Error("oversize");
    const s = decoder.decode(bytes, { stream: true });
    let from = 0;
    for (let i = 0; i < s.length; i++) {
      const c = s[i];
      if (!depth) {
        if (/\s/.test(c)) continue;
        if (state === "start" && c === "[") {
          state = "first";
          continue;
        }
        if (state === "after" && c === ",") {
          state = "next";
          continue;
        }
        if ((state === "first" || state === "after") && c === "]") {
          state = "done";
          continue;
        }
        if ((state !== "first" && state !== "next") || c !== "{")
          throw Error("schema");
        from = i;
        depth = 1;
        continue;
      }
      if (escape) {
        escape = false;
        continue;
      }
      if (quoted && c === "\\") {
        escape = true;
        continue;
      }
      if (c === '"') {
        quoted = !quoted;
        continue;
      }
      if (quoted) continue;
      if (c === "{") depth++;
      if (c === "}" && !--depth) {
        buf += s.slice(from, i + 1);
        if (buf.length <= 16000000) {
          const event = JSON.parse(buf);
          buf = "";
          yield event;
        } else throw Error("large game");

        state = "after";
      }
    }
    if (depth) buf += s.slice(from);
    if (buf.length > 16000000) throw Error("large game");
  }
  if (decoder.decode() || state !== "done") throw Error("incomplete");
}
// Only these fixed categories can cross the Worker or Actions log boundary.
export function processingReason(error) {
  if (error?.name === "TimeoutError" || error?.name === "AbortError") return "timeout";
  if (error instanceof SyntaxError) return "invalid-json";
  switch (error?.message) {
    case "large game": return "event-size";
    case "oversize": return "response-size";
    case "incomplete": return "incomplete";
    case "schema": return "schema";
    default: return "processing";
  }
}

export async function collect(
  ctx,
  key,
  fetcher = fetch,
  now = Date.now(),
  observe = () => {},
  compact = false,
) {
  if (!key) throw Error("no key");
  const url = oddsURL(ctx.league, compact);
  const res = await fetcher(url, {
    headers: { "X-API-Key": key },
    redirect: "manual",
    signal: AbortSignal.timeout(25000),
  });
  const left = Number(res.headers.get("X-Daily-Remaining"));
  const blocked =
    res.status === 429 ||
    res.status === 401 ||
    res.status === 403 ||
    (res.ok &&
      (Number(res.headers.get("X-Daily-Limit")) !== 1000 ||
        !Number.isInteger(left) ||
        left <= 100));
  observe({ status: res.status, blocked, remaining: left });
  if (!res.ok || blocked) throw Error("provider");
  const games = new Map();
  for await (const e of events(res.body)) {
    const game = normalize(e, ctx, now);
    if (!game) continue;
    const k = [game.date, game.away, game.home].join("/");
    games.set(k, games.has(k) ? null : game);
  }
  return [...games.values()].filter(Boolean);
}
