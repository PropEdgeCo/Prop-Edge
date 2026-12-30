const { test, expect } = require("@playwright/test");
test.use({ serviceWorkers: "block" });
// Synthetic offers only. No request leaves the local test app.
for (const same of [false, true])
  test(
    "FanDuel handoff · " + (same ? "same game" : "multi-game"),
    async ({ page }) => {
      const { renderCard } = await import("../scripts/prop-pilot.mjs");
      const stamp = (ms) => new Date(Date.now() + ms).toISOString();
      const startsAt = stamp(3600000);
      const date = new Date(startsAt).toLocaleDateString("sv-SE", {
        timeZone: "America/New_York",
      });
      const fixture = (n, away, home) => ({
        id: String(n).repeat(32),
        date,
        startsAt,
        away,
        home,
        offers: [],
      });
      const games = [fixture(1, "CHI", "BUF")];
      if (!same) games.push(fixture(2, "SEA", "PHI"));
      const players = games.length === 1 ? ["BUF", "CHI"] : ["BUF", "SEA"];
      const roster = players.map((team, i) => ({
        name: "Fixture " + i,
        id: "fixture" + i,
        last_recorded_team: team,
        confirmed: true,
        week: 1,
      }));
      const add = (e, i) => {
        const marketId = "42." + i,
          selectionId = String(i + 10);
        e.offers.push({
          event: e.id,
          player: roster[i].id,
          playerName: roster[i].name,
          team: players[i],
          book: "FanDuel",
          bookId: "fanduel",
          market: "passing_yards",
          side: i ? "Under" : "Over",
          price: -110,
          line: 210 + i,
          alternate: !!i,
          updatedAt: stamp(-5000),
          expiresAt: stamp(300000),
          links: {
            selectionId,
            marketId,
            selection:
              "https://sportsbook.fanduel.com/addToBetslip?marketId=" +
              marketId +
              "&selectionId=" +
              selectionId,
          },
        });
      };
      add(games[0], 0);
      add(games.at(-1), 1);
      await page.setViewportSize({ width: 320, height: 660 });
      await page.route("**/data/nba-lines.html", (r) =>
        r.fulfill({ body: "" }),
      );
      await page.route("**/data/nfl-lines.html", (r) =>
        r.fulfill({
          contentType: "text/html",
          body: games.map(renderCard).join(""),
        }),
      );
      await page.route("**/data/nfl/context.json", (r) =>
        r.fulfill({
          json: {
            fixtures: games.map((e) => [date, e.away, e.home]),
          },
        }),
      );
      await page.route("**/data/nfl/roster.json", (r) =>
        r.fulfill({ json: { week: 1, players: roster } }),
      );
      await page.goto("/");
      await page.evaluate(() => {
        Object.defineProperty(navigator, "clipboard", {
          value: { writeText: async (text) => (window.copied = text) },
        });
        Object.defineProperty(navigator, "share", {
          value: async (data) => (window.shared = data.url),
        });
      });
      await page.locator(".slip").click();
      const lab = page.locator("#builderLab");
      for (let i = 0; i < 2; i++) {
        if (!i || !same) {
          if (i) await page.getByRole("button", {name:/Back to games/}).click();
          await page.locator(".slateGame").filter({hasText:"Props"}).filter({hasText: games[same ? 0 : i].away}).click();
        }
        if (!i || !same) await page.locator(".byPlayer").click();
        await lab.getByLabel("Select player").selectOption("fixture"+i);
        await lab.getByLabel("Select stat").selectOption("passing_yards");
        await lab.locator(".tapOffer").click();
      }
      await page.locator("#reviewPicks").click();
      if (!same) {
        await page.locator("#copyPicks").click();
        await expect(page.locator("#copyStatus")).toHaveText(
          "FanDuel link copied",
        );
        expect(await page.evaluate(() => window.copied)).toBe(
          await page.locator("#openFD").getAttribute("href"),
        );
        await page.evaluate(() => {
          window.copied = null;
          renderLegs();
        });
      }
      await page.locator("#makeParlay").click();
      const expected =
        "https://sportsbook.fanduel.com/addToBetslip?marketId%5B0%5D=42.0&selectionId%5B0%5D=10&marketId%5B1%5D=42.1&selectionId%5B1%5D=11";
      await expect(page.locator("#openFD")).toHaveAttribute("href", expected);
      await page.locator("#copyFD").click();
      await page.locator("#shareFD").click();
      expect(await page.evaluate(() => [window.copied, window.shared])).toEqual(
        [expected, expected],
      );
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
      ).toBeLessThanOrEqual(320);
      expect(
        await page.evaluate(() => localStorage.getItem("prop-edge.draft")),
      ).not.toContain("https:");
      expect(
        await page.evaluate(() => {
          const blocked = [
            legs.slice(0, 1),
            [legs[0], legs[0]],
            ...[
              { bookId: "other" },
              { market: "rushing_yards" },
              { line: 1 },
              { price: 190 },
              { event: "missing" },
              { side: "Over" },
              { expiresAt: new Date(0).toISOString() },
            ].map((change) => [legs[0], { ...legs[1], ...change }]),
          ].every((list) => !fanDuelParlay(list, liveBooks()));
          const q = liveBooks()[1],
            old = q.destination;
          q.destination = liveBooks()[0].destination;
          const duplicate = !currentHandoff();
          q.destination = null;
          const missing = !currentHandoff();
          q.destination = old;
          return blocked && duplicate && missing;
        }),
      ).toBe(true);
      await page.evaluate(() => {
        window.shared = null;
        liveBooks()[0].expiresAt = new Date(0).toISOString();
      });
      await page.locator("#shareFD").click();
      expect(await page.evaluate(() => window.shared)).toBeNull();
      await expect(page.locator("#openFD")).not.toHaveAttribute(
        "href",
        expected,
      );
      await page.evaluate(() => loadBooks(true));
      games[0].offers[0].price = 140;
      await page.locator("#makeParlay").click();
      await expect(page.locator("#legs")).toContainText("Price changed");
      await expect(page.locator("#fdActions")).toBeHidden();
      const accept = page.locator("#legs .acceptPrice");
      await expect(accept).toContainText("→ +140");
      await accept.click();
      await expect(page.locator("#legs")).not.toContainText("Price changed");
      expect(await page.evaluate(() => legs[0].price)).toBe(140);
    },
  );

test("NBA three-leg slip keeps the exact tapped ID when main and alternate overlap", async ({
  page,
}) => {
  const { renderCard } = await import("../scripts/prop-pilot.mjs");
  const now = Date.now(),
    stamp = (ms) => new Date(now + ms).toISOString();
  const date = new Date(now + 3600000).toLocaleDateString("sv-SE", {
    timeZone: "America/New_York",
  });
  const event = {
    id: "a".repeat(32),
    league: "NBA",
    date,
    away: "Bucks",
    home: "Rockets",
    startsAt: stamp(3600000),
    offers: [],
  };
  const players = [0, 1, 2].map((i) => ({
    name: "Fixture " + i,
    id: String(i + 10),
    last_recorded_team: "Bucks",
    records: 1,
    last_date: "2026-12-10",
  }));
  const links = (i) => ({
    marketId: "42." + i,
    selectionId: String(i + 20),
    selection:
      "https://sportsbook.fanduel.com/addToBetslip?marketId=42." +
      i +
      "&selectionId=" +
      (i + 20),
  });
  players.forEach((p, i) =>
    event.offers.push({
      player: p.id,
      playerName: p.name,
      team: "Bucks",
      book: "FanDuel",
      bookId: "fanduel",
      market: "assists",
      side: "Over",
      line: 2.5,
      price: -144,
      alternate: i === 2,
      updatedAt: stamp(-1000),
      expiresAt: stamp(600000),
      links: links(i),
    }),
  );
  event.offers.push({ ...event.offers[1], alternate: true, links: links(4) });
  await page.route("**/data/nba/index.json", (r) =>
    r.fulfill({
      json: {
        players,
        season: 2026,
        asof: "2026-12-10",
        fixtures: [[date, "Bucks", "Rockets"]],
      },
    }),
  );
  await page.route("**/data/nfl-lines.html", (r) => r.fulfill({ body: "" }));
  await page.route("**/data/nba-lines.html", (r) =>
    r.fulfill({ body: renderCard(event) }),
  );
  await page.goto("/");
  await page.locator("#nbaLoad").click();
  await page.locator(".slip").click();
  const overlap = await page.evaluate(async () => {
    await loadBooks();
    const offers = liveBooks();
    const choices = offers.filter(q => q.player === "11");
    for (const q of offers.filter(q => q.player !== "11" || !q.alternate)) toggleBookPick(q);
    return choices.map(q => [q.alternate, selectionKey(q), q.requiresSelection]);
  });
  expect(overlap).toEqual([[false, "42.1:21", true], [true, "42.4:24", true]]);
  await page.locator("#reviewPicks").click();
  await page.evaluate(() => {
    Object.defineProperty(navigator, "clipboard", {
      value: {
        write: async ([item]) => {
          window.copied = await (await item.getType("text/plain")).text();
        },
      },
    });
  });
  await page.locator("#copyPicks").click();
  await expect(page.locator("#copyStatus")).toHaveText("FanDuel link copied");
  const url = new URL(await page.locator("#openFD").getAttribute("href"));
  expect(await page.evaluate(() => window.copied)).toEqual(url.href);
  expect([...url.searchParams]).toEqual(
    [0, 1, 2].flatMap((i) => [
      ["marketId[" + i + "]", "42." + i],
      ["selectionId[" + i + "]", String(i + 20)],
    ]),
  );
  await page.evaluate(() => {
    navigator.clipboard.write = async () => {
      throw new Error("Denied");
    };
    renderLegs();
  });
  await page.locator("#copyPicks").click();
  await expect(page.locator("#fdText")).toHaveValue(url.href);
  await expect(page.locator("#fdText")).toBeVisible();
  const alternateLink = await page.evaluate(() => {
    const choices = liveBooks().filter(q => q.player === "11");
    toggleBookPick(choices.find(q => q.alternate));
    const link = currentHandoff();
    toggleBookPick(choices.find(q => !q.alternate));
    return link;
  });
  const alternate = new URL(alternateLink);
  expect(alternate.searchParams.get("marketId[1]")).toBe("42.4");
  expect(alternate.searchParams.get("selectionId[1]")).toBe("24");
  await page.evaluate(() => {
    delete legs[1].selectionKey;
    renderLegs();
  });
  await expect(page.locator("#parlayHint")).toContainText("Pick 2 · Fixture 1");
  await expect(page.locator("#makeParlay")).toBeHidden();
  await page.evaluate(() => {
    legs[1] = bookedLeg(liveBooks().find(q => q.player === "11" && !q.alternate));
    renderLegs();
  });
  event.offers[1].links = links(7);
  await page.locator("#makeParlay").click({ timeout: 5000 });
  await expect(page.locator("#parlayHint")).toContainText("Selection changed");
  await expect(page.locator("#openFD")).not.toHaveAttribute("href", /.+/);
});

test("FanDuel uses the source kickoff and copies only the unchanged whole slip", async ({page})=>{
  await page.goto("/");
  await page.click(".slip");
  let rows;
  const url="https://sportsbook.fanduel.com/addToBetslip?marketId[]=42.1&selectionId[]=11&marketId[]=42.2&selectionId[]=12";
  await page.route("**/v1/slip",route=>{
    rows=route.request().postDataJSON();
    return route.fulfill({headers:{"Access-Control-Allow-Origin":"*"},json:{link:url}});
  });
  const stamp=await page.evaluate(async()=>{
    await loadBooks();
    Object.defineProperty(navigator,"clipboard",{value:{writeText:async text=>window.copied=text},configurable:true});
    const start=new Date(Math.ceil(Date.now()/1000)*1000+3600000);
    const providerStart=start.toISOString();
    const event={id:"fixture",league:"NFL",date:start.toLocaleDateString("sv-SE",{timeZone:"America/New_York"}),home:"BUF",away:"CHI",startsAt:providerStart.replace(".000Z","Z")};
    event.offers=["passing_yards","rushing_yards"].map((market,i)=>({
      league:"NFL",player:"00-0034857",playerName:"Josh Allen",event:event.id,team:"BUF",
      market,bookId:"fanduel",book:"FanDuel",canLink:true,source:"PropLine",
      side:"Over",line:i?21.5:210.5,price:-110,providerStart,
      updatedAt:new Date().toISOString(),expiresAt:new Date(Date.now()+600000).toISOString()
    }));
    bookEvent=event;
    legs=event.offers.map(bookedLeg);
    renderLegs();
    return providerStart;
  });
  await page.click("#transferBook");
  const modal=page.locator(".sharedDialog");
  await expect(modal.locator("a")).toHaveAttribute("href",url);
  expect(rows.map(r=>r[3])).toEqual([stamp,stamp]);
  await modal.getByText("Copy FanDuel link").click();
  expect(await page.evaluate(()=>window.copied)).toBe(url);
  await page.evaluate(()=>legs.push({...legs[0]}));
  await modal.locator("a").click();
  await expect(modal).toContainText("expired");
  await modal.getByText("Close").click();
  await page.evaluate(()=>{
    legs.pop();
    for(const q of bookEvent.offers)q.updatedAt=new Date(Date.now()-320000).toISOString();
    renderLegs();
  });
  await expect(page.locator("#transferBook")).toContainText("Refresh FanDuel");
  // Keep the synthetic event on explicit refresh instead of replacing it with the local Pages snapshot.
  await page.evaluate(()=>{ loadBooks=async()=>bookEvent; });
  await page.click("#transferBook");
  await expect(modal).toContainText("Waiting for fresh");
  await expect(modal.locator("a")).toHaveCount(0);
  await page.evaluate(()=>{for(const q of bookEvent.offers)q.updatedAt=new Date().toISOString()});
  await modal.getByText("Recheck FanDuel lines").click();
  await expect(modal.locator("a")).toHaveAttribute("href",url);
  await page.evaluate(()=>bookEvent.offers[0].updatedAt=new Date(Date.now()-1000).toISOString());
  await modal.getByText("Copy FanDuel link").click();
  await expect(modal.locator("a")).toHaveCount(0);
  await page.evaluate(()=>bookEvent.offers[0].price++);
  await modal.getByText("Recheck FanDuel lines").click();
  await expect(modal).toContainText("unavailable");
  await expect(modal.locator("a")).toHaveCount(0);
  await modal.getByRole("button",{name:"Review current lines"}).click();
  await expect(page.locator("#legs .editPick")).toHaveAttribute("open","");
  await expect(page.locator("#legs .acceptPrice")).toContainText("-109");
  expect(await page.evaluate(()=>legs[0].price)).toBe(-110);
});

for (const [id,book] of [["draftkings","DraftKings"],["fanduel","FanDuel"]])
  test(book+" shares only an unchanged multi-game provider URL",async({page})=>{
    await page.goto("/");
    await page.click(".slip");
    const url="https://sportsbook."+id+".com/example?opaque=fixture%2B1";
    let requests=[], rejectSlip=false;
    await page.route("**/v1/slip",r=>{
      requests.push(r.request().postDataJSON());
      return r.fulfill({headers:{"Access-Control-Allow-Origin":"*"},status:rejectSlip?409:200,
        json:rejectSlip?{error:"unavailable"}:{link:url}});
    });
    await page.evaluate(async ({id,book})=>{
      await loadBooks();
      Object.defineProperty(navigator,"clipboard",{value:{writeText:async text=>window.copied=text},configurable:true});
      Object.defineProperty(navigator,"share",{value:async data=>window.shared=data,configurable:true});
      const games=[["Lakers","Celtics"],["Bulls","Heat"]].map(([away,home],i)=>{
        const startsAt=new Date(Date.now()+3600000*(i+1)).toISOString();
        const event="fixture-"+i;
        return {id:event,league:"NBA",away,home,startsAt,date:startsAt.slice(0,10),
          offers:[{league:"NBA",team:home,playerName:"Fixture "+i,player:String(999010+i),event,
            book,bookId:id,source:"PropLine",canLink:true,market:"points",providerStart:startsAt,
            price:-110,side:i?"Under":"Over",line:23.5+i,alternate:!!i,
            updatedAt:new Date().toISOString(),expiresAt:new Date(Date.now()+600000).toISOString()}]};
      });
      bookEvent={...games[0],additional:[games[1]]};
      legs=games.map(g=>bookedLeg(g.offers[0]));
      renderLegs();
    },{id,book});
    const button=page.locator("#transferBook");
    await expect(button).toContainText("Get "+book+" link");
    await page.evaluate(() => {
      const expired = new Date(Date.now()-1).toISOString();
      legs[0].expiresAt = bookEvent.offers[0].expiresAt = expired;
      renderLegs();
    });
    await expect(button).toBeHidden();
    await page.evaluate(() => {
      const q = bookEvent.offers[0];
      q.updatedAt = new Date().toISOString();
      q.expiresAt = new Date(Date.now()+600000).toISOString();
      renderLegs();
    });
    await expect(button).toContainText("Get "+book+" link");
    await button.click();
    const modal=page.locator(".sharedDialog");
    await expect(modal.locator("a")).toHaveAttribute("href",url);
    expect(requests).toHaveLength(1);
    expect(requests[0].map(row=>[row[1],row[2].split(" · ")[0],...row.slice(4,9)])).toEqual([
      ["999010","Lakers @ Celtics","points",id,"Over",23.5,-110],
      ["999011","Bulls @ Heat","points",id,"Under",24.5,-110],
    ]);
    await modal.getByText("Verify 2 picks at "+book).click();
    await expect(modal.locator("details")).toContainText("Lakers @ Celtics");
    await expect(modal.locator("details")).toContainText("Under 24.5");
    await modal.getByText("Copy "+book+" link").click();
    expect(await page.evaluate(()=>window.copied)).toBe(url);
    await modal.getByText("Share "+book+" link").click();
    expect(await page.evaluate(()=>window.shared)).toEqual({title:book+" slip",url});
    await page.evaluate(()=>{window.copied=null;bookEvent.additional[0].offers[0].line++});
    await modal.getByText("Copy "+book+" link").click();
    await expect(modal).toContainText("expired");
    expect(await page.evaluate(()=>window.copied)).toBeNull();
    await modal.getByText("Close").click();
    await page.evaluate(()=>renderLegs());
    await expect(button).toBeHidden();
    await expect(page.locator("#parlayHint")).toContainText(book);
    expect(requests).toHaveLength(1);
    rejectSlip=true;
    await page.evaluate(()=>{
      bookEvent.additional[0].offers[0].line=24.5;
      renderLegs();
      loadBooks=async()=>{
        bookEvent.offers[0]={...bookEvent.offers[0],line:21.5,updatedAt:new Date().toISOString()};
        return bookEvent;
      };
    });
    await button.click();
    await expect(modal).toContainText("Couldn’t create a "+book+" link.");
    await expect(modal.getByRole("button",{name:"Copy picks as text"})).toBeVisible();
    await modal.getByRole("button",{name:"Recheck "+book+" lines"}).click();
    await expect(page.locator("#legs .editPick summary")).toHaveText("Choose "+book+" line");
    await expect(page.locator("#legs .editPick")).toHaveAttribute("open","");
    expect(await page.evaluate(()=>legs[0].line)).toBe(23.5);
    expect(requests).toHaveLength(2);
    const editor = page.locator("#legs .editPick");
    await editor.locator("select").selectOption({label:"Over 21.5 · -110"});
    await editor.getByRole("button",{name:"Replace pick"}).click();
    await button.click();
    await modal.getByRole("button",{name:"Recheck "+book+" lines"}).click();
    await expect(modal).toContainText("Couldn’t create a "+book+" link.");
    await expect(modal.getByRole("button",{name:"Recheck "+book+" lines"})).toHaveCount(0);
    await modal.getByRole("button",{name:"Copy picks as text"}).click();
    await expect(page.locator("#copyStatus")).toContainText("Picks copied");
    expect(await page.evaluate(()=>window.copied)).toContain("Over 21.5");
    expect(requests).toHaveLength(4);
  });

test("DraftKings identifies missing identifiers and rejects a homepage response", async ({page}) => {
  await page.goto("/");
  await page.locator(".slip").click();
  await page.evaluate(async () => {
    await loadBooks();
    const startsAt = new Date(Date.now() + 3600000).toISOString();
    bookEvent = {
      id: "fixture", league: "NFL", away: "CHI", home: "BUF",
      date: startsAt.slice(0, 10), startsAt,
      offers: [{
        event: "fixture", league: "NFL", player: "00-0034857", playerName: "Josh Allen",
        market: "passing_yards", bookId: "draftkings", book: "DraftKings",
        source: "PropLine", providerStart: startsAt, side: "Over", line: 212.5,
        price: -110, alternate: true, canLink: false,
        updatedAt: new Date().toISOString(), expiresAt: startsAt,
      }],
    };
    legs = bookEvent.offers.map(bookedLeg);
    renderLegs();
  });
  await page.locator("#reviewPicks").click();
  await expect(page.locator("#parlayHint")).toContainText("Missing sportsbook selection identifier");
  await expect(page.locator("#transferBook")).toBeHidden();

  await page.route("**/v1/slip", route => route.fulfill({
    headers: {"Access-Control-Allow-Origin": "*"},
    json: {link: "https://sportsbook.draftkings.com/"},
  }));
  await page.evaluate(() => {
    bookEvent.offers[0].canLink = true;
    renderLegs();
  });
  await page.locator("#transferBook").click();
  const modal = page.getByRole("dialog", {name: "Sportsbook transfer"});
  await expect(modal).toContainText("Transfer unavailable");
  await expect(modal.getByRole("link")).toHaveCount(0);
});
