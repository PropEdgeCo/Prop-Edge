// Outcome IDs stay in the Durable Object. Never accept them or URLs from a client.
const hosts = new Map([
  ["fanduel", "sportsbook.fanduel.com"],
  ["draftkings", "sportsbook.draftkings.com"],
  ["fanatics", "sportsbook.fanatics.com"],
]);
export function validSlip(rows) {
  return (
    Array.isArray(rows) &&
    rows.length >= 1 &&
    rows.length <= 12 &&
    rows.every(
      (r) =>
        Array.isArray(r) &&
        r.length === 11 &&
        r.every(
          (x) =>
            typeof x === "number" || (typeof x === "string" && x.length <= 100),
        ) &&
        (r[0] === "NBA"
          ? /^\d{1,10}$/.test(r[1])
          : r[0] === "NFL" && /^\d{2}-\d{7}$/.test(r[1])) &&
        hosts.has(r[5]) &&
        r[5] === rows[0][5] &&
        ["Over", "Under"].includes(r[6]) &&
        Number.isFinite(r[7]) &&
        Number.isSafeInteger(r[8]),
    ) &&
    new Set(rows.map((r) => JSON.stringify(r.slice(0, 5)))).size === rows.length
  );
}
export function resolveSlip(store, rows, now) {
  const ids = [];
  for (const [
    league,
    id,
    fixture,
    start,
    market,
    book,
    side,
    line,
    price,
    format,
    updated,
  ] of rows) {
    const snapshot = store.lookup(league, id, true);
    if (snapshot.status !== "current") return;
    const offers = snapshot.games
      .filter(
        (g) =>
          g.startsAt === start &&
          Date.parse(start) > now &&
          g.away + " @ " + g.home + " · " + g.date === fixture,
      )
      .flatMap((g) => g.offers)
      .filter(
        (q) =>
          q.market === market &&
          q.bookId === book &&
          (q.format || "") === format &&
          (format ? (q.side === "Yes" ? "Over" : "Under") : q.side) === side &&
          (format === "binary"
            ? 0.5
            : format === "milestone"
              ? q.line - 0.5
              : q.line) === line,
      );
    const q = offers[0];
    if (
      offers.length !== 1 ||
      q.price !== price ||
      q.updatedAt !== updated ||
      !Array.isArray(q.privateId) ||
      q.privateId.length !== 7 ||
      !(Date.parse(updated) <= now && now - Date.parse(updated) < 300000)
    )
      return;
    ids.push(q.privateId);
  }
  if (new Set(ids.map((r) => r[0])).size === rows.length) return ids;
}
export async function transfer(
  store,
  rows,
  key,
  provider = fetch,
  clock = Date.now,
  report = () => {},
) {
  const fail = (reason) => {
    report(reason);
    return null;
  };
  if (!key) return fail("config_missing");
  if (!validSlip(rows)) return fail("invalid_slip");
  const now = clock(),
    day = Math.floor(now / 86400000);
  const prior = store.read("links");
  const usage = prior?.day === day ? prior : { day, count: 0 };
  if (usage.blocked || usage.count >= 144) return fail("budget_guard");
  if (usage.next > now) return fail("cooldown");
  if (store.budget()?.blocked) return fail("budget_guard");
  const ids = resolveSlip(store, rows, now);
  if (!ids) return fail("no_exact_current_selection");
  store.write("links", { day, count: usage.count + 1, next: now + 5000 });
  const url = new URL("https://api.prop-line.com/v1/bet-links/parlay");
  url.searchParams.set("outcome_ids", ids.map((r) => r[0]).join(","));
  const response = await provider(url, {
    headers: { "X-API-Key": key },
    redirect: "manual",
    signal: AbortSignal.timeout(5000),
  });
  const left = Number(response.headers.get("X-Daily-Remaining"));
  if (
    [401, 403, 429].includes(response.status) ||
    (response.ok &&
      (Number(response.headers.get("X-Daily-Limit")) !== 1000 ||
        !Number.isInteger(left) ||
        left <= 100))
  ) {
    if (store.read("links")?.day === day)
      store.write("links", { day, blocked: true });
    return fail(response.ok ? "provider_quota_guard" : "provider_http_" + response.status);
  }
  if (!response.ok) return fail("provider_http_" + response.status);
  const { book, legs, bet_link } = await response.json();
  if (
    book !== rows[0][5] ||
    !Array.isArray(legs) ||
    legs.length !== ids.length ||
    // IDs can survive line movement. Require the provider to echo the full tuple.
    !legs.every(
      (leg, i) =>
        leg &&
        [
          leg.outcome_id,
          leg.event_id,
          leg.market_key,
          leg.period ?? null,
          leg.name,
          leg.description ?? null,
          leg.point ?? null,
        ].every((value, j) => value === ids[i][j]),
    )
  )
    return fail("provider_selection_mismatch");
  if (
    typeof bet_link !== "string" ||
    bet_link.length > 4096 ||
    !bet_link.startsWith("https://" + hosts.get(book) + "/") ||
    /[\\\s#]/.test(bet_link) ||
    bet_link.includes(key)
  )
    return fail("provider_url_invalid");
  const dest = new URL(bet_link);
  if (
    dest.hostname !== hosts.get(book) ||
    dest.href !== bet_link ||
    (dest.pathname === "/" && !dest.search)
  )
    return fail("provider_url_invalid");
  if (JSON.stringify(resolveSlip(store, rows, clock())) !== JSON.stringify(ids))
    return fail("selection_changed_during_transfer");
  return bet_link;
}
