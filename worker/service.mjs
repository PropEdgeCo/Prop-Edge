import {validSlip} from "./handoff.mjs";
import { collect, indexRoster, processingReason } from "./provider.mjs";
import { books } from "./catalog.mjs";
export const origin = "https://propedgeco.github.io";
export const cadence = 300000;
// SQLite limits rows by bytes. Bound the UTF-8 conversion without copying the full blob.
export function cacheRow(value) {
  const text = JSON.stringify(value);
  const limit = 1_850_000;
  if (text.length > limit) throw Error("row size");
  if (text.length > limit / 3 && /[^\x00-\x7F]/.test(text)) {
    let size = 0;
    for (const char of text) {
      const code = char.codePointAt(0);
      size += code < 128 ? 1 : code < 2048 ? 2 : code < 65536 ? 3 : 4;
      if (size > limit) throw Error("row size");
    }
  }
  return text;
}
// Spread-only fixtures belong in the league summary. They need no per-player
// lookup row and must not consume the 30 detail writes per refresh.
export function storagePlan(games) {
  const summaries = [], details = [];
  for (const game of games) {
    const {players,...fixture} = game;
    const entries = Object.entries(players);
    if (entries.length) {
      if (details.length >= 30) throw Error("board size");
      details.push(game);
    }
    const expires = entries.map(([id,rows])=>[
      id, rows.reduce((t,row)=>Math.max(t,row[5]),0)+600000,
    ]);
    summaries.push({...fixture,expires:Object.fromEntries(expires)});
  }
  return {summaries, details};
}
// Split on player boundaries only. A single lookup must still see every
// alternate and private link reference for that player in exactly one row.
export function writeDetails(details, write) {
  const index = [];
  function save(game) {
    if (index.length >= 30) throw Error("board size");
    try {
      write(index.length, game);
    } catch (error) {
      if (error.message !== "row size") throw error;
      const entries = Object.entries(game.players);
      if (entries.length < 2) throw error;
      const mid = Math.floor(entries.length / 2);
      save({...game, players:Object.fromEntries(entries.slice(0,mid))});
      save({...game, players:Object.fromEntries(entries.slice(mid))});
      return;
    }
    index.push(Object.keys(game.players));
  }
  details.forEach(save);
  return index;
}
export function claim(prior, now) {
  const day = Math.floor(now / 86400000);
  const slot = Math.floor(now / cadence);
  const current = prior?.day === day ? prior : { day, count: 0 };
  if (current.blocked || current.slot >= slot || current.count + 2 > 576)
    return null;
  return { day, slot, count: current.count + 2, recoveries: current.recoveries ?? 0 };
}
async function published(path) {
  for (const base of [
    origin + "/Prop-Edge/data/",
    "https://raw.githubusercontent.com/PropEdgeCo/Prop-Edge/main/data/",
  ]) {
    try {
      const r = await fetch(base + path + ".json", {
        redirect: "manual",
        signal: AbortSignal.timeout(8000),
        headers: { "User-Agent": "PropEdge-Worker/1.0" },
      });
      if (r.ok) return await r.json();
    } catch {
      /* Only retry against the second fixed public origin. */
    }
  }
  throw Error("schedule");
}
export async function refresh(
  store,
  key,
  now = Date.now(),
  read = published,
  provider = fetch,
) {
  if (!key) throw Error("missing secret");
  // Synchronous durable reservation before any await. Failures also consume a slot.
  const began = Date.now();
  const budget = claim(store.budget(), now);
  if (!budget) return;
  store.reserve(budget);
  for (const league of ["NFL", "NBA"]) {
    if (budget.blocked) break;
    let state = "schedule";
    // Never combine a partial or previous response with a new snapshot.
    const last = store.lastRefresh?.(league);
    const compact = (
      last?.probeAt > now ||
      (last?.mode !== "priority" && ["processing","storage","checking"].includes(last?.state))
    );
    let mode = compact ? "priority" : "full";
    let probeAt = compact ? (last.probeAt > now ? last.probeAt : now + 3 * cadence) : 0;
    store.record?.(league, now, "checking", { mode, probeAt });
    try {
      const nfl = league === "NFL";
      const roster = await read(nfl ? "nfl/roster" : "nba/index");
      const fixtures = nfl
        ? (await read("nfl/context")).fixtures
        : roster.fixtures;
      const context = indexRoster(league, roster, fixtures);
      let remaining;
      const request = (priority, at) => {
        state = "connection";
        return collect(context,key,provider,at,meta=>{
          remaining = meta.remaining;
          state = meta.blocked ? "paused" : meta.status === 200 ? "processing" : "provider";
          if (meta.blocked) {
            budget.blocked = true;
            store.reserve(budget);
          }
        },priority);
      };
      let games;
      try {
        games = await request(compact,now);
      } catch (error) {
        // Only a confirmed oversized event qualifies. Try one smaller
        // response within this slot, reserving it before any network work.
        if (compact || state !== "processing" || processingReason(error)!=="event-size")
          throw error;
        probeAt = now + 12 * cadence;
        const retryAt = now + Math.max(0,Date.now()-began);
        const latest = store.budget();
        if (!latest || latest.slot!==budget.slot || latest.blocked ||
            Math.floor(retryAt/cadence)!==budget.slot || remaining<=101 ||
            !Number.isInteger(remaining) || budget.recoveries>=24) throw error;
        budget.recoveries++;
        store.reserve(budget);
        mode = "priority";
        store.record?.(league, now, "checking", {mode,probeAt});
        games = await request(true,retryAt);
      }
      state = "storage";
      store.publish(league, now, games);
      store.record?.(league, now, "ok", { mode, probeAt });
    } catch (error) {
      // Preserve the previous snapshot only through its original expiry.
      const reason = state === "processing" ? processingReason(error) : state;
      store.record?.(league, now, state, { mode, probeAt, reason });
      console.warn(league + " refresh unavailable");
    }
  }
}
export function select(snapshot, id, now = Date.now(), internal=false) {
  if (!snapshot) return { status: "unavailable", games: [] };
  const { at, games } = snapshot;
  if (!(at <= now && now - at < 600000)) return { status: "stale", games: [] };
  const result = [];
  for (const g of games) {
    if (!(Date.parse(g.startsAt) > now)) continue;
    const { players, expires, spread, ...fixture } = g;
    const valid = (r) => r[5] <= now && now - r[5] < 600000;
    if (!id) {
      const ids = expires
        ? Object.keys(expires).filter((p) => expires[p] > now)
        : Object.keys(players).filter((p) => players[p].some(valid));
      if (spread && spread.at <= now && now-spread.at < 600000)
        fixture.spread = { book:spread.book, homePoint:spread.homePoint, at:spread.at };
      if (ids.length || fixture.spread) result.push({ ...fixture, ids });
    } else {
      const offers = players[id]
        ?.filter(valid)
        .map(([market, bookId, side, line, price, t, alternate, format, privateId]) => ({
          ...(privateId ? internal ? {privateId} : {canLink:true} : {}),
          ...(format ? { format } : {}),
          market,
          bookId,
          book: books[bookId],
          side: format ? (side === "Over" ? "Yes" : "No") : side,
          line:
            format === "binary"
              ? null
              : format === "milestone"
                ? line + 0.5
                : line,
          price,
          updatedAt: new Date(t).toISOString(),
          alternate,
        }));
      if (offers?.length) result.push({ ...fixture, player: id, offers });
    }
  }
  return {
    at,
    status: !result.length
      ? "unavailable"
      : now - at >= cadence
        ? "delayed"
        : "current",
    games: result,
  };
}
export async function route(request, env) {
  const url = new URL(request.url);
  const headers = {
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
    Vary: "Origin",
    "Content-Security-Policy": "default-src 'none'",
  };
  const reply = (status, body) => Response.json(body, { headers, status });
  const handoff = request.method==="POST" && url.pathname==="/v1/slip" && !url.search;
  if (!handoff && request.method !== "GET") return reply(405, { error: "method" });
  if (url.pathname === "/health" && !url.search)
    return reply(200, { service: "propedge-api-sky-f722", version: 1 });
  const destination = request.headers.get("Sec-Fetch-Dest");
  if (
    request.headers.get("Origin") !== origin ||
    (destination && destination !== "empty")
  )
    return reply(403, { error: "origin" });
  headers["Access-Control-Allow-Origin"] = origin;
  const m = url.pathname.match(
    /^\/v1\/(NBA|NFL)(?:\/(\d{1,10}|\d{2}-\d{7}))?$/,
  );
  if (!handoff && (!m || url.search || (m[2] && (m[1] === "NFL") !== m[2].includes("-"))))
    return reply(400, { error: "input" });
  try {
    const ip = request.headers.get("CF-Connecting-IP");
    if (!ip || !(await env.LIMITER.limit({ key: ip })).success)
      return reply(429, { error: "limited" });
    const obj = env.BOARD.get(env.BOARD.idFromName("shared-v1"));
    if (handoff) {
      const length=Number(request.headers.get("Content-Length"));
      if (!(length>0 && length<=8192) || !request.headers.get("Content-Type")?.startsWith("text/plain")) return reply(400,{error:"input"});
      const rows=await request.json().catch(()=>null);
      if(!validSlip(rows))return reply(400,{error:"input"});
      const link=await obj.transfer(rows);
      return link ? reply(200,{link}) : reply(409,{error:"unavailable"});
    }
    return reply(200, await obj.lookup(m[1], m[2] || null));
  } catch {
    return reply(503, { status: "unavailable", games: [] });
  }
}
