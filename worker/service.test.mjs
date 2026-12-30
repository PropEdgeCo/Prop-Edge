import { test } from "node:test";
import assert from "node:assert/strict";
import { cacheRow, storagePlan, writeDetails, claim, refresh, select, route, origin } from "./service.mjs";
import { collect, events, indexRoster, normalize } from "./provider.mjs";
const now = Date.parse("2026-12-17T18:00Z"),
  stamp = new Date(now).toISOString();
const player = {
  name: "Luka Doncic",
  id: "1629029",
  last_recorded_team: "Lakers",
  records: 5,
  last_date: "2026-12-16",
};
const roster = {
  season: 2026,
  asof: "2026-12-16",
  players: [player],
  fixtures: [["2026-12-17", "Celtics", "Lakers"]],
};
const ctx = indexRoster("NBA", roster, roster.fixtures);
const outcome = {
  description: "Luka Dončić",
  name: "Over",
  point: 24.5,
  price: -112,
  last_seen_at: stamp,
  player_team: "Los Angeles Lakers",
};
function event(outcomes = [outcome], market = {}, book = {}) {
  return {
    sport_key: "basketball_nba",
    id: "42",
    home_team: "Los Angeles Lakers",
    away_team: "Boston Celtics",
    commence_time: "2026-12-17T22:00:00Z",
    bookmakers: [
      {
        key: "draftkings",
        markets: [
          { key: "player_points", last_update: stamp, outcomes, ...market },
        ],
        ...book,
      },
    ],
  };
}
const ok = () =>
  Response.json([event()], {
    headers: { "X-Daily-Limit": 1000, "X-Daily-Remaining": 990 },
  });
test("API key confined to header on a fixed host, no redirects", async () => {
  let calls = 0;
  const result = await collect(
    ctx,
    "private",
    async (url, opts) => {
      calls++;
      assert.equal(url.origin, "https://api.prop-line.com");
      assert.equal(url.pathname, "/v1/sports/basketball_nba/odds");
      assert.ok(["spreads","player_points"].every(k=>url.searchParams.get("markets").split(",").includes(k)));
      assert.equal(opts.headers["X-API-Key"], "private");
      assert.equal(opts.redirect, "manual");
      assert.ok(opts.signal);
      assert.ok(!url.href.includes("private"));
      return ok();
    },
    now,
  );
  assert.equal(result.length, 1);
  await assert.rejects(
    collect(
      ctx,
      "",
      () => {
        calls++;
      },
      now,
    ),
  );
  assert.equal(calls, 1);
});
test("framed JSON across byte boundaries rejects partial data", async () => {
  const rows = [{ name: '}a"b\\c', value: "č" }, event()];
  const bytes = new TextEncoder().encode(JSON.stringify(rows));
  const stream = Array.from(bytes, (b) => Uint8Array.of(b));
  const read = async (s) => {
    const data = [];
    for await (const e of events(s)) data.push(e);
    return data;
  };
  assert.deepEqual(await read(stream), rows);
  await assert.rejects(read(stream.slice(0, -1)));
});
test("match accent, deduplicate and preserve alternate thresholds", () => {
  const game = normalize(
    event([
      outcome,
      outcome,
      { ...outcome, point: 25.5, line_type: "alternate" },
    ]),
    ctx,
    now,
  );
  assert.deepEqual(
    game.players[player.id].map((q) => [q[0], q[3], q[6]]),
    [
      ["points", 24.5, false],
      ["points", 25.5, true],
    ],
  );
  assert.equal(
    normalize(event([outcome, { ...outcome, price: -111 }]), ctx, now),
    undefined,
  );
});
test("exclude paid books, DFS, ambiguous, stale, withdrawn and suspended data", () => {
  for (const key of ["caesars", "circa", "bet365", "prizepicks", "unknown"])
    assert.equal(normalize(event(undefined, {}, { key }), ctx, now), undefined);
  for (const m of [
    { suspended_at: stamp },
    { period: "q5" },
    { line_type: "milestone" },
    { key: "unknown" },
  ])
    assert.equal(normalize(event(undefined, m), ctx, now), undefined);
  for (const o of [
    { last_seen_at: null },
    { last_seen_at: new Date(now - 1000).toISOString() },
    { price: null },
    { player_team: "Boston Celtics" },
  ])
    assert.equal(normalize(event([{ ...outcome, ...o }]), ctx, now), undefined);
  assert.equal(normalize(event(), ctx, now + 600000), undefined);
  assert.equal(
    normalize(
      event(),
      indexRoster(
        "NBA",
        { ...roster, players: [player, player] },
        roster.fixtures,
      ),
      now,
    ),
    undefined,
  );
});
test("cache index hides prices and delayed quotes expire on time", () => {
  const data = { at: now, games: [normalize(event(), ctx, now)] };
  assert.ok(!JSON.stringify(select(data, null, now)).includes("price"));
  assert.equal(select(data, player.id, now + 300000).status, "delayed");
  assert.equal(select(data, player.id, now + 600000).status, "stale");
  assert.equal(select(data, "999", now).games.length, 0);
});
test("simultaneous cron invocations share one slot and stop on quota failure", async () => {
  let state,
    calls = 0;
  const store = {
    budget: () => state,
    reserve: (v) => (state = v),
    publish: () => assert.fail(),
  };
  const run = (t) =>
    refresh(
      store,
      "fixture",
      t,
      async () => roster,
      async () => {
        calls++;
        return new Response("", { status: 429 });
      },
    );
  await Promise.all([run(now), run(now)]);
  await run(now + 300000);
  assert.equal(calls, 1);
  assert.equal(state.blocked, true);
  assert.equal(claim(state, now + 86400000).count, 2);
  assert.equal(
    claim({ ...state, blocked: false, count: 576 }, now + 300000),
    null,
  );
});
test("failure does not publish partial data or prevent independent NBA refresh", async () => {
  const stored = [];
  await refresh(
    {
      budget: () => null,
      reserve: () => {},
      publish: (league) => stored.push(league),
    },
    "fixture",
    now,
    async () => roster,
    async (url) => {
      if (url.pathname.includes("football")) throw Error();
      return ok();
    },
  );
  assert.deepEqual(stored, ["NBA"]);
});
test("CORS, fixed input, edge rate limits and redacted failure", async () => {
  const env = {
    BOARD: {
      idFromName: (n) => n,
      get: () => ({
        lookup: () => {
          throw Error("sensitive");
        },
      }),
    },
    LIMITER: { limit: () => ({ success: true }) },
  };
  const call = (path, site = origin, method = "GET") =>
    route(
      new Request("https://example.test" + path, {
        method,
        headers: { Origin: site, "CF-Connecting-IP": "192.0.2.1" },
      }),
      env,
    );
  assert.equal((await call("/v1/NFL", "https://example.test")).status, 403);
  assert.equal((await call("/v1/NBA", origin, "POST")).status, 405);
  for (const path of ["/v1/NFL/123", "/v1/NBA?url=a", "/v1/MLB"])
    assert.equal((await call(path)).status, 400);
  const result = await call("/v1/NBA/123");
  assert.equal(result.status, 503);
  assert.equal(result.headers.get("Access-Control-Allow-Origin"), origin);
  assert.ok(!(await result.text()).includes("sensitive"));
  env.LIMITER.limit = () => ({ success: false });
  assert.equal((await call("/v1/NBA")).status, 429);
});

const featuredScope = "fanduel,draftkings,betmgm,fanatics,thescorebet";
test("period keys remain distinct and milestone thresholds survive public selection", () => {
  const q = {
    ...outcome,
    point: null,
    name: "25+ Points",
    line_type: "milestone",
  };
  const game = normalize(event([q], { period: "q1" }), ctx, now);
  const result = select({ at: now, games: [game] }, player.id, now).games[0]
    .offers[0];
  assert.deepEqual(
    [result.market, result.format, result.side, result.line, result.alternate],
    ["points_q1", "milestone", "Yes", 25, true],
  );
  assert.equal(normalize(event([q], { period: "h4" }), ctx, now), undefined);
  assert.equal(normalize({ ...event(), live: true }, ctx, now), undefined);
});
test("one-sided scorer, yes/no, combos and listings without game history", () => {
  const rookie = { ...player, records: 0 };
  const c = indexRoster(
    "NBA",
    { ...roster, players: [rookie] },
    roster.fixtures,
  );
  const price = (name, key) =>
    normalize(
      event([{ ...outcome, point: null, name }], { key: "player_" + key }),
      c,
      now,
    );
  for (const [name, market, side] of [
    ["No", "double_double", "No"],
    ["Yes", "triple_double", "Yes"],
    [player.name, "first_basket", "Yes"],
  ]) {
    const q = select({ at: now, games: [price(name, market)] }, player.id, now)
      .games[0].offers[0];
    assert.equal(q.line, null);
    assert.equal(q.side, side);
    assert.equal(q.market, market);
  }
  assert.equal(
    normalize(event([{ ...outcome, player_team: null }]), c, now),
    undefined,
  );
  assert.equal(
    normalize(event([outcome], { key: "player_points_assists" }), c, now)
      .players[player.id][0][0],
    "points_assists",
  );
});
test("suffix reconciliation needs a confirmed team and unique candidate", () => {
  const alternate = { ...player, name: player.name + " Jr." };
  const rosterFor = (players) =>
    indexRoster("NBA", { ...roster, players }, roster.fixtures);
  const c = rosterFor([alternate]);
  assert.ok(normalize(event(), c, now));
  assert.equal(
    normalize(event([{ ...outcome, player_team: null }]), c, now),
    undefined,
  );
  assert.equal(
    normalize(
      event(),
      rosterFor([
        alternate,
        { ...player, id: "99", name: player.name + " Sr." },
      ]),
      now,
    ),
    undefined,
  );
  assert.equal(
    normalize(
      event(),
      rosterFor([alternate, { ...player, id: "99", last_date: "2025-01-01" }]),
      now,
    ),
    undefined,
  );
});
test("NFL touchdown keys retain their precise identity", () => {
  const p = {
    ...player,
    id: "00-0000001",
    confirmed: true,
    week: 15,
    last_recorded_team: "BUF",
  };
  const c = indexRoster("NFL", { week: 15, players: [p] }, [
    ["2026-12-17", "CHI", "BUF"],
  ]);
  for (const key of [
    "anytime_td",
    "1st_td",
    "2plus_td",
    "3plus_td",
    "4plus_td",
    "last_td",
  ]) {
    const e = event(
      [
        {
          ...outcome,
          point: null,
          name: player.name,
          player_team: "Buffalo Bills",
        },
      ],
      { key: "player_" + key },
    );
    Object.assign(e, {
      sport_key: "football_nfl",
      home_team: "Buffalo Bills",
      away_team: "Chicago Bears",
    });
    const q = normalize(e, c, now).players[p.id][0];
    assert.equal(q[0], key);
    assert.equal(q[7], "binary");
  }
});
test("expiry-only board omits storage metadata and expired ids", () => {
  const g = normalize(event(), ctx, now);
  const { players, ...fixture } = g;
  const snapshot = {
    at: now,
    games: [{ ...fixture, expires: { [player.id]: now + 1, expired: now } }],
  };
  assert.deepEqual(select(snapshot, null, now).games, [
    { ...fixture, ids: [player.id] },
  ]);
  assert.equal(select(snapshot, null, now + 1).status, "unavailable");
});

test("agree on both NFL team components and verify external IDs", () => {
  const p = {
    ...player,
    id: "00-0000001",
    name: "Example Player",
    confirmed: true,
    week: 15,
    last_recorded_team: "NYJ",
    espnId: "123",
  };
  const c = indexRoster("NFL", { week: 15, players: [p] }, [
    ["2026-12-17", "BUF", "NYJ"],
  ]);
  function match(team, description = p.name, player_id = "espn:123") {
    const e = event(
      [{ ...outcome, description, player_team: team, player_id }],
      { key: "player_receptions" },
    );
    Object.assign(e, {
      sport_key: "football_nfl",
      home_team: "New York Jets",
      away_team: "Buffalo Bills",
    });
    return normalize(e, c, now);
  }
  for (const label of ["NY Jets", "NYJ Jets", "New York Jets"])
    assert.ok(match(label));
  for (const label of [
    "NY Giants",
    "BUF Jets",
    "NY Bills",
    "Jets",
    "NYJ",
    "BUF Bills",
  ])
    assert.equal(match(label), undefined);
  assert.ok(match("NY Jets", "E. Player"));
  assert.equal(match("NY Jets", p.name, "espn:222"), undefined);
  assert.equal(match(null, "E. Player"), undefined);
});
test("NBA IDs need a unique active listing and matching team for aliases", () => {
  const o = {
    ...outcome,
    description: "Alternate spelling",
    player_id: "nba:" + player.id,
  };
  assert.ok(normalize(event([o]), ctx, now));
  for (const player_team of ["Boston Celtics", null])
    assert.equal(
      normalize(event([{ ...o, player_team }]), ctx, now),
      undefined,
    );
  assert.equal(
    normalize(
      event([o]),
      indexRoster(
        "NBA",
        { ...roster, players: [player, player] },
        roster.fixtures,
      ),
      now,
    ),
    undefined,
  );
  assert.equal(
    normalize(event([{ ...outcome, player_id: "nba:999" }]), ctx, now),
    undefined,
  );
});

test("an ID cannot substitute for a missing name, a retired player, or a different active name", () => {
  const other = { ...player, name: "Other Athlete", id: "2345" };
  const o = { ...outcome, player_id: "nba:2345" };
  const c = indexRoster(
    "NBA",
    { ...roster, players: [player, other] },
    roster.fixtures,
  );
  assert.equal(normalize(event([o]), c, now), undefined);
  assert.equal(
    normalize(event([{ ...o, description: "" }]), c, now),
    undefined,
  );
  const stale = indexRoster(
    "NBA",
    { ...roster, players: [player, { ...other, last_date: "2024-01-01" }] },
    roster.fixtures,
  );
  assert.equal(
    normalize(
      event([{ ...o, description: "Alternative Spelling" }]),
      stale,
      now,
    ),
    undefined,
  );
});

test("serialized cache row is bounded by UTF-8 bytes, including multibyte names", () => {
  let calls = 0;
  const value = {
    toJSON() {
      calls++;
      return "Łukasz";
    },
  };
  assert.equal(JSON.parse(cacheRow(value)), "Łukasz");
  assert.equal(calls, 1);
  assert.equal(cacheRow("a".repeat(1849998)).length, 1850000);
  assert.throws(() => cacheRow("a".repeat(1849999)), /row size/);
  assert.throws(() => cacheRow("€".repeat(620000)), /row size/);
});

import {transfer,validSlip} from "./handoff.mjs";
test("private exact two-leg transfer, quota and provider failures",async()=>{
 const e=event([{...outcome,outcome_id:681234}])
 e.bookmakers[0].markets.push({...e.bookmakers[0].markets[0],key:"player_assists",outcomes:[{...outcome,point:4.5,outcome_id:681235}]})
 const game=normalize(e,ctx,now),snapshot={at:now,games:[game]}
 const publicData=select(snapshot,player.id,now)
 assert.ok(!JSON.stringify(publicData).includes("68123"))
 assert.equal(publicData.games[0].offers[0].canLink,true)
 const rows=publicData.games[0].offers.map(q=>["NBA",player.id,"Celtics @ Lakers · 2026-12-17",game.startsAt,q.market,"draftkings","Over",q.line,q.price,"",stamp])
 assert.equal(rows.length,2)
 assert.ok(!validSlip([rows[0],rows[0]]))
 assert.ok(!validSlip([rows[0],rows[1].map(x=>x==="draftkings"?"fanduel":x)]))
 let usage,calls=0
 const reasons=[]
 const store={lookup:(l,id)=>select(snapshot,id,now,true),budget:()=>({}),read:()=>usage,write:(k,v)=>usage=v}
 const link="https://sportsbook.draftkings.com/example"
 const result={book:"draftkings",bet_link:link,legs:e.bookmakers[0].markets.map(m=>{
 const o=m.outcomes[0]
 return {outcome_id:String(o.outcome_id),event_id:e.id,market_key:m.key,name:o.name,description:o.description,point:o.point}
 })}
 const submit=(patch={},clock=()=>now,status=200)=>transfer(store,rows,"private",async(url,opts)=>{
 calls++
 assert.equal(url.searchParams.get("outcome_ids"),"681234,681235")
 assert.equal(opts.headers["X-API-Key"],"private")
 assert.equal(opts.redirect,"manual")
 return Response.json({...result,...patch},{status,headers:{"X-Daily-Limit":"1000","X-Daily-Remaining":"800"}})
 },clock,reason=>reasons.push(reason))
 assert.equal(await submit(),link)
 assert.deepEqual(reasons,[])
 assert.equal(await submit(),null)
 assert.equal(reasons.at(-1),"cooldown")
 assert.equal(calls,1)
 usage={...usage,next:0,count:144}
 assert.equal(await submit(),null)
 assert.equal(reasons.at(-1),"budget_guard")
 for (const status of [404,422]) {
 usage=null
 assert.equal(await submit({},()=>now,status),null)
 assert.equal(reasons.at(-1),"provider_http_"+status)
 }
 for(const patch of [...["point","market_key","event_id","period","description","name"].map(k=>({legs:[{...result.legs[0],[k]:k==="point"?25.5:"changed"},result.legs[1]]})),{legs:result.legs.slice(1)},{legs:result.legs.slice().reverse()},{book:"fanduel"},{bet_link:link.replace(".com/",".com.invalid/")}]){
 usage=null;assert.equal(await submit(patch),null)
 assert.equal(reasons.at(-1),patch.bet_link?"provider_url_invalid":"provider_selection_mismatch")
 }
 usage=null
 let time=now
 assert.equal(await submit({},()=>{const t=time;time+=300001;return t}),null)
 assert.equal(reasons.at(-1),"selection_changed_during_transfer")
 usage=null
 const count=calls
 rows[0][7]++
 assert.equal(await submit(),null)
 assert.equal(reasons.at(-1),"no_exact_current_selection")
 assert.equal(calls,count)
})

test("transfer POST enforces origin, length, schema, rate limit and private routing",async()=>{
 const rows=[["NBA","1629029","Celtics @ Lakers · 2026-12-17",stamp,"points","fanduel","Over",24.5,-112,"",stamp]]
 const post=(body=JSON.stringify(rows),headers={})=>route(new Request("https://example.test/v1/slip",{
 method:"POST",body,headers:{Origin:origin,"CF-Connecting-IP":"192.0.2.1","Content-Length":String(body.length),...headers}
 }),env)
 let allowed=true,calls=0
 const env={LIMITER:{limit:()=>({success:allowed})},BOARD:{idFromName:n=>n,get:()=>({transfer:async data=>{
 calls++
 assert.deepEqual(data,rows)
 return null
 }})}}
 assert.equal((await post(undefined,{Origin:"https://other.test"})).status,403)
 assert.equal((await post(undefined,{"Content-Length":"9000"})).status,400)
 assert.equal((await post('["private_id"]')).status,400)
 allowed=false
 assert.equal((await post()).status,429)
 allowed=true
 const refused=await post()
 assert.equal(refused.status,409)
 assert.deepEqual(await refused.json(),{error:"unavailable"})
 assert.equal(calls,1)
})

test("NBA processing failure recovers in reserved slots and restores full scope", async () => {
  const last = {}, published = [], requests = [];
  let budget;
  const store = {
    budget: () => budget,
    reserve: value => { budget = value; },
    lastRefresh: league => last[league],
    record(league, at, state, details) { last[league] = { at, state, ...details }; },
    publish(league, at, games) { published.push({ league, at, games }); },
  };
  const tick = slot => {
    const time = now + slot * 300000;
    return refresh(store, "test-only", time, async () => roster, async url => {
      const nba = url.pathname.includes("basketball");
      requests.push([nba, url.searchParams.get("bookmakers")]);
      assert.equal(url.searchParams.get("max_age"), "600");
      assert.equal(url.searchParams.get("period"), "all");
      const headers = ok().headers;
      if (!nba) return Response.json([], { headers });
      const updated = new Date(time - 1000).toISOString();
      const game = event([{ ...outcome, last_seen_at:updated }], { last_update:updated });
      // Even a valid first event must be discarded if the response is truncated.
      if (!slot) return new Response("[" + JSON.stringify(game) + ",", { headers });
      return Response.json([game], { headers });
    });
  };
  await tick(0);
  assert.equal(last.NBA.reason, "incomplete");
  assert.equal(last.NBA.state, "processing");
  assert.deepEqual(published.map(x=>x.league), ["NFL"]);
  await tick(0);
  assert.equal(requests.length,2);
  for (const slot of [1,2,3,4]) {
    await tick(slot);
    assert.equal(last.NBA.state,"ok");
    assert.equal(last.NBA.mode,slot===4 ? "full" : "priority");
    const snapshot = published.at(-1);
    assert.equal(snapshot.league, "NBA");
    assert.equal(select(snapshot, player.id, snapshot.at).games.length, 1);
    assert.equal(select(snapshot, player.id, snapshot.at+600000).status,"stale");
  }
  assert.equal(requests.length,10);
  assert.equal(budget.count,10);
  assert.deepEqual(requests.filter(([nba])=>nba).map(([,books])=>books),
    [featuredScope,...Array(3).fill("fanduel,draftkings,thescorebet"),featuredScope]);
  assert.ok(requests.filter(([nba])=>!nba).every(([,books])=>books===featuredScope));
});

test("stream size limit stays closed and diagnostics never echo provider text", async () => {
  const { processingReason } = await import("./provider.mjs");
  const bytes = new TextEncoder().encode('[{"padding":"'+"x".repeat(16000001)+'"}]');
  await assert.rejects(async () => {
    for await (const _ of events([bytes])) assert.fail("unexpected oversized event");
  }, error => processingReason(error)==="event-size");
  assert.equal(processingReason(new SyntaxError("private body")), "invalid-json");
  assert.equal(processingReason(new Error("private body")), "processing");
  assert.equal(processingReason(new DOMException("private", "TimeoutError")), "timeout");
});

test("priority failure cannot trap future NBA refreshes or bypass provider stops", async () => {
  let budget, last = {state:"processing", mode:"priority", probeAt:now};
  const calls = [];
  const tick = t => refresh({
    budget:()=>budget,
    reserve:b=>{budget=b;},
    lastRefresh:()=>last,
    record(league,at,state,details) {
      if (league==="NBA") last={at,state,...details};
    },
    publish(league) { assert.equal(league,"NFL"); },
  }, "test-only", t, async()=>roster, async url=>{
    calls.push(url);
    return url.pathname.includes("football") ? ok() : new Response("",{status:429});
  });
  await tick(now);
  assert.equal(calls.length,2);
  assert.equal(calls[1].searchParams.get("bookmakers"),featuredScope);
  assert.equal(last.state,"paused");
  await tick(now+300000);
  assert.equal(calls.length,2);
});

test("main spread stays separate from player listings and expires independently", () => {
  const at = now - 450000;
  const last_update = new Date(at).toISOString();
  function spread(point) {
    return event(["Los Angeles Lakers","Boston Celtics"].map((name,i) => ({
      name, price:-110, point:i ? -point : point, last_seen_at:last_update,
    })),{key:"spreads",last_update});
  }
  for (const homePoint of [-3.5,0,2]) {
    const game = normalize(spread(homePoint),ctx,now);
    const snapshot = {at:now,games:[game]};
    const [summary] = select(snapshot,null,now).games;
    assert.deepEqual(summary.spread,{homePoint,at,book:"draftkings"});
    assert.deepEqual(summary.ids,[]);
    assert.deepEqual(select(snapshot,null,now+150000).games,[]);
  }
  const e = event();
  e.bookmakers[0].markets.push(spread(-4).bookmakers[0].markets[0]);
  e.bookmakers.push({...spread(1).bookmakers[0],key:"fanduel"});
  const games = [normalize(e,ctx,now)];
  assert.equal(games[0].spread.book,"fanduel");
  assert.equal(games[0].spread.homePoint,1);
  const [detail] = select({at:now,games},player.id,now).games;
  assert.equal(detail.offers.length,1);
  assert.ok(!("spread" in detail));
  for (const change of [
    m=>m.period="q1", m=>m.line_type="alternate", m=>m.suspended_at=stamp,
    m=>m.outcomes.pop(), m=>m.outcomes[0].name="Other", m=>m.outcomes[1].point=1,
    m=>m.outcomes[0].last_seen_at=stamp, m=>m.outcomes[0].price=null,
    m=>m.outcomes[0].line_type="alternate",
  ]) {
    const bad = spread(3);
    change(bad.bookmakers[0].markets[0]);
    assert.equal(normalize(bad,ctx,now),undefined);
  }
});

test("an oversized NBA probe can recover in-slot once without replacing quota or size guards", async()=>{
  let budget;
  const last={}, calls=[], saved=[];
  const store={
    budget:()=>budget, reserve:value=>{budget={...value}},
    lastRefresh:league=>last[league],
    record:(league,at,state,info)=>{last[league]={state,...info}},
    publish:(league,at,games)=>saved.push({league,at,games})
  };
  const tick = at=>refresh(store,"test-only",at,async()=>roster,async url=>{
    const scope=url.searchParams.get("bookmakers");
    calls.push(scope);
    if(url.pathname.includes("football")) return Response.json([],{headers:ok().headers});
    if(scope===featuredScope)return new Response('[{"padding":"'+"x".repeat(16000001)+'"}]',{headers:ok().headers});
    assert.equal(scope,"fanduel,draftkings,thescorebet");
    assert.equal(budget.recoveries,1);
    return ok();
  });
  await Promise.all([tick(now),tick(now)]);
  assert.equal(calls.length,3);
  assert.equal(saved.at(-1).games[0].players[player.id].length,1);
  assert.equal(last.NBA.state,"ok");
  assert.equal(last.NBA.mode,"priority");
  assert.equal(last.NBA.probeAt,now+3600000);
  await tick(now+300000);
  assert.equal(calls.length,5);
  assert.equal(budget.count,4);
  assert.equal(budget.recoveries,1);
  budget.recoveries=24;
  await tick(now+3600000);
  assert.equal(calls.length,7);
  assert.equal(last.NBA.reason,"event-size");
  assert.equal(saved.at(-1).league,"NFL");
  assert.equal(claim(budget,now+86400000).recoveries,0);
});

test("spread-only fixtures cannot crowd player games out of storage",()=>{
  const detailed=normalize(event(),ctx,now);
  const only={...detailed,players:{},spread:{book:"fanduel",homePoint:3,at:now}};
  const games=[...Array(31).fill(only),detailed,only];
  const {details,summaries}=storagePlan(games);
  assert.deepEqual(details,[detailed]);
  assert.equal(summaries.length,games.length);
  assert.equal(summaries[31].expires[player.id],now+600000);
  assert.ok(summaries.every(s=>!("players" in s)));
  assert.deepEqual(select({at:now,games:summaries},null,now),
                   select({at:now,games},null,now));
  assert.throws(()=>storagePlan(Array(31).fill(detailed)),/board size/);
});

test("oversized NFL response recovers exactly once without losing NBA or widening filters",async()=>{
  let budget;
  const last={},calls=[],saved=[];
  const store={budget:()=>budget,reserve:value=>{budget={...value}},
    lastRefresh:league=>last[league],
    record:(league,at,state,info)=>{last[league]={state,...info}},
    publish:(league,at,games)=>saved.push({league,at,games})};
  const nfl={week:15,players:[{...player,id:"00-0000001",confirmed:true,week:15,last_recorded_team:"BUF"}],
    fixtures:[["2026-12-17","CHI","BUF"]]};
  const game=event([{...outcome,player_team:"Buffalo Bills"}],{key:"player_pass_yds"});
  Object.assign(game,{sport_key:"football_nfl",home_team:"Buffalo Bills",away_team:"Chicago Bears"});
  const tick=at=>refresh(store,"test",at,async path=>path.startsWith("nfl")?nfl:roster,async url=>{
    const scope=url.searchParams.get("bookmakers");
    calls.push(scope);
    if(url.pathname.includes("basketball")) return ok();
    if(scope===featuredScope)return new Response('[{"padding":"'+"x".repeat(16000001)+'"}]',{headers:ok().headers});
    assert.equal(scope,"fanduel,draftkings");
    assert.equal(budget.recoveries,1);
    return Response.json([game],{headers:ok().headers});
  });
  await Promise.all([tick(now),tick(now)]);
  assert.deepEqual(calls,[featuredScope,"fanduel,draftkings",featuredScope]);
  assert.equal(last.NFL.state,"ok");
  assert.equal(last.NBA.state,"ok");
  assert.equal(select(saved[0],"00-0000001",now).games[0].offers[0].bookId,"draftkings");
  await tick(now+300000);
  assert.deepEqual(calls.slice(3),["fanduel,draftkings",featuredScope]);
  assert.equal(budget.recoveries,1);
  assert.equal(budget.count,4);
});

test("large fixtures split without losing either player's transfer references",()=>{
  const game=normalize(event(),ctx,now);
  const row=game.players[player.id][0];
  const players={};
  for(const id of ["111","222"]) players[id]=[[...row.slice(0,8),id.repeat(320000)]];
  const large={...game,players};
  const chunks=[];
  const index=writeDetails([large],(i,g)=>chunks[i]=JSON.parse(cacheRow(g)));
  assert.deepEqual(index,[["111"],["222"]]);
  for(const [i,[id]] of index.entries()) {
    assert.equal(chunks[i].players[id][0][8].length,960000);
    assert.equal(select({at:now,games:[chunks[i]]},id,now).games[0].offers[0].privateId,undefined);
  }
  assert.throws(()=>writeDetails([game],()=>{throw Error("row size")}),/row size/);
  assert.throws(()=>writeDetails(Array(31).fill(game),()=>{}),/board size/);
  assert.throws(()=>writeDetails([large],()=>{throw Error("database")}),/database/);
});

test("operator diagnostics distinguish suspended, expired and mismatched timestamps without exposing prices",()=>{
  const audit={};
  const context={...ctx,audit};
  for(const market of [{suspended_at:stamp},{last_update:new Date(now-610000).toISOString()},{last_update:new Date(now-100).toISOString()}])
    assert.equal(normalize(event([outcome],market),context,now),undefined);
  assert.deepEqual(audit,{suspendedMarkets:1,expiredOrInvalidMarkets:1,timestampMismatch:1});
});

test("NBA franchise abbreviations agree with both the fixture and roster",async()=>{
  const {nbaCodes}=await import("./catalog.mjs");
  const {readFileSync}=await import("node:fs");
  const directory=readFileSync(new URL("../directory.js",import.meta.url),"utf8")
    .split("const basketballTeams = {")[1].split("};")[0];
  assert.equal(Object.keys(nbaCodes).length,30);
  assert.equal(new Set(Object.values(nbaCodes)).size,30);
  for(const [team,code] of Object.entries(nbaCodes)){
    const city=directory.split('"'+code+' ')[1].split('"')[0];
    assert.ok(directory.replaceAll('"','').includes(team+': '+code+' '+city+','));
    const away=team==="Celtics"?"Lakers":"Celtics";
    const c=indexRoster("NBA",{...roster,players:[{...player,last_recorded_team:team}]},[["2026-12-17",away,team]]);
    function read(player_team,player_id="nba:"+player.id,description=outcome.description){
      const e=event([{...outcome,player_team,player_id,description}]);
      e.home_team=city+" "+team;
      e.away_team=away==="Celtics"?"Boston Celtics":"Los Angeles Lakers";
      return normalize(e,c,now);
    }
    for(const label of [city+" "+team,code+" "+team,team,code]){
      assert.equal(read(label).players[player.id].length,1);
      assert.equal(read(label,"nba:777777"),undefined);
    }
    for(const label of [nbaCodes[away]+" "+team,code+" "+away,away,nbaCodes[away],"Other "+team])
      assert.equal(read(label),undefined);
    assert.equal(read(code,null),undefined);
    assert.equal(read(team,null),undefined);
    assert.equal(read(code,"nba:"+player.id,"Different Name"),undefined);
    assert.equal(read(code+" "+team,null).players[player.id].length,1);
  }
});
