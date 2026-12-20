const { test, expect } = require("@playwright/test");
test.use({ serviceWorkers: "block" });

async function openLegs(page, league) {
  await page.goto("/");
  if (league === "NBA") await page.click("#nbaLoad");
  await page.click(".slip");
  await page.evaluate(async (league) => {
    await loadBooks();
    const nba = league === "NBA";
    const date = new Date(Date.now() + 86400000).toLocaleDateString("sv-SE", {
      timeZone: "America/New_York",
    });
    const event = {
      league,
      id: "fixture-event",
      home: nba ? "Lakers" : "BUF",
      away: nba ? "Bulls" : "CHI",
      date,
      startsAt: new Date(Date.now() + 86400000).toISOString(),
    };
    const id = nba ? "1629029" : "00-0034857";
    event.offers = (
      nba ? ["points", "assists"] : ["passing_yards", "rushing_yards"]
    ).map((market, i) => ({
      league,
      event: event.id,
      market,
      player: id,
      team: event.home,
      playerName: nba ? "Luka Doncic" : "Josh Allen",
      book: "Fixture",
      bookId: "fixture",
      price: -110,
      line: i ? 5.5 : nba ? 25.5 : 220,
      side: i ? "Under" : "Over",
      alternate: true,
      updatedAt: new Date().toISOString(),
      expiresAt: new Date(Date.now() + 300000).toISOString(),
    }));
    bookEvent = event;
    legs = event.offers.map(bookedLeg);
    renderLegs();
  }, league);
  await page.click("#reviewPicks");
}

test("recorded counts exclude pushes, missing and ungraded games", async ({
  page,
}) => {
  await page.goto("/");
  expect(
    await page.evaluate(() => {
      const logs = [0, 1, 2, null, undefined].map((points) => ({
        stats: { points },
      }));
      const pick = { market: "points", side: "Under", line: 1 };
      return [
        slipResearch.count(logs, pick),
        slipResearch.count(logs, { ...pick, side: "Over", line: 0.5 }),
        slipResearch.implied(150),
        slipResearch.interval(0, 0),
      ];
    }),
  ).toEqual([
    { hits: 1, decisions: 2, pushes: 1, missing: 2 },
    { hits: 2, decisions: 3, pushes: 0, missing: 2 },
    0.4,
    "—",
  ]);
});

for (const league of ["NFL", "NBA"])
  test(
    league + " exact selection research, keyboard and saved slip",
    async ({ page }) => {
      await page.setViewportSize({ width: 320, height: 680 });
      await openLegs(page, league);
      const panel = page.locator("#legs .leg .legResearch").first();
      const summary = panel.locator("summary");
      await expect(summary).toHaveAccessibleName(/Stat breakdown for .*Over/);
      await summary.focus();
      await page.keyboard.press("Enter");
      await expect(panel.locator("dd")).toHaveCount(3);
      await expect(panel).toContainText("(EHR) withheld");
      await expect(panel).toContainText("Book implied at -110");
      const rows =
        league === "NBA"
          ? require("../data/nba/1629029.json").map((r) => r[4])
          : require("../data/nfl/profiles/00-0034857.json")
              .games.filter((g) => g.season_type === "REG")
              .map((g) => g.stats.passing_yards);
      const cut = league === "NBA" ? 25.5 : 220;
      const decided = rows
        .slice(0, 5)
        .filter((x) => Number.isFinite(x) && x !== cut);
      await expect(panel.locator("dd").first()).toHaveText(
        decided.filter((x) => x > cut).length + "/" + decided.length,
      );
      await page.evaluate(() => renderLegs());
      await expect(panel).toHaveAttribute("open", "");
      await expect(panel.locator("dd")).toHaveCount(3);
      await expect(panel.locator(".bars")).toHaveCount(0);
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true);
      await page.click("#saveSlip");
      await page.reload();
      await page.click(".slip");
      await expect(page.locator("#legs .leg")).toHaveCount(2);
      await expect(page.locator("#legs .leg").first()).toContainText(
        "Over " + cut,
      );
      await page.locator("#legs .leg .legResearch summary").first().click();
      await expect(panel).toContainText("(EHR) withheld");
      await expect(panel).not.toContainText("Book implied");
      await page.locator("#savedList summary").first().click();
      await page.locator("#savedList .ehrPick").first().click();
      await expect(page.locator("#ehrDialog")).toContainText("Over " + cut);
      await expect(page.locator("#ehrDialog")).toContainText(
        "EHR — Unavailable",
      );
      await expect(page.locator("#ehrDialog")).not.toContainText(
        "Book implied",
      );
    },
  );

test("shared games require identical dates and teams, excluding pushes and missing", async ({
  page,
}) => {
  await page.goto("/");
  expect(
    await page.evaluate(() => {
      const game = (date, team, opponent, points) => ({
        date,
        team,
        opponent,
        stats: { points },
      });
      return slipResearch.joint(
        [
          { market: "points", side: "Over", line: 10 },
          { market: "points", side: "Under", line: 8 },
        ],
        [
          [1, 2, 3, 4, 5].map((i) => game(i, "A", "B", 11)),
          [
            game(1, "B", "A", 6),
            game(2, "B", "C", 4),
            game(3, "A", "B", 8),
            game(4, "A", "B", null),
            game(5, "A", "B", 9),
          ],
        ],
      );
    }),
  ).toEqual({ shared: 4, decided: 2, all: 1 });
});

test("same player shared history never becomes a combined forecast", async ({
  page,
}) => {
  await openLegs(page, "NBA");
  const joint = page.locator("#legs > .legResearch");
  await joint.locator("summary").click();
  await expect(joint).toContainText("shared games cleared every pick");
  await expect(joint).toContainText("No combined probability");
  await page.evaluate(() => {
    legs[1] = { ...legs[1], event: "other" };
    renderLegs();
  });
  await joint.locator("summary").click();
  await expect(joint).toContainText("Different or unverified events");
});

test("public research shows only held-out aggregates and supports keyboard navigation", async ({
  page,
}) => {
  const data = require("../data/ehr-validation.json");
  expect(Object.keys(data)).toHaveLength(12);
  let total = 0;
  for (const r of Object.values(data)) {
    const size = r.bins.reduce((sum, b) => sum + b[1], 0);
    expect(size).toBe(r.n);
    const gap =
      r.bins.reduce((sum, [, n, p, y]) => sum + n * Math.abs(p - y), 0) / size;
    expect(gap).toBeCloseTo(r.gap, 10);
    expect(r.delta[0]).toBeLessThanOrEqual(r.delta[1]);
    total += r.pending;
  }
  expect(total).toBe(3283);
  await page.goto("/");
  const home = page.locator("#ehrHome");
  await home.press("Enter");
  const dialog = page.getByRole("dialog", { name: "EHR research" });
  await expect(dialog).toContainText("No validated forecasts");
  const menu = dialog.getByLabel("EHR sport and market");
  await expect(menu.locator("option")).toHaveCount(12);
  for (const key of ["nfl/passing_yards", "nba/points"]) {
    await menu.selectOption(key);
    await expect(dialog.locator(".ehrMetrics dd").first()).toHaveText(
      data[key].brier.toFixed(4),
    );
    await expect(dialog.locator("tbody tr")).toHaveCount(data[key].bins.length);
    await expect(dialog).toContainText(data[key].pending + " pending");
  }
  for (const width of [320, 390, 430, 820, 1440]) {
    await page.setViewportSize({ width, height: 830 });
    expect(
      await dialog.evaluate((d) => d.scrollWidth - d.clientWidth),
    ).toBeLessThanOrEqual(1);
  }
  await page.keyboard.press("Escape");
  await expect(home).toBeFocused();
  await page.locator(".quick [data-page=games]").click();
  await expect(page.locator("#seasonBoard > .ehrLink")).toBeVisible();
  for (const scope of [
    "#seasonBoard > .formSheet",
    "#seasonBoard article .formSheet",
  ]) {
    const sheet = page.locator(scope).first();
    await sheet.locator("summary").click();
    await sheet.locator(".ehrLink").click();
    await expect(dialog).toBeVisible();
    await dialog.getByRole("button", { name: "Close" }).click();
  }
});

test("native share, copy fallback and read-only recipient reject substitutions",async({page,browser})=>{
 await openLegs(page,"NBA")
 await page.evaluate(()=>{
 Object.defineProperty(navigator,"share",{configurable:true,value:async d=>window.sent=d.url})
 Object.defineProperty(navigator,"clipboard",{value:{writeText:async t=>window.clip=t}})
 legs[0].secret="private-test"
 })
 await page.click("#shareResearch")
 await page.click("#copyResearch")
 const link=await page.evaluate(()=>window.sent===window.clip&&window.sent)
 expect(link).toContain("#research1=")
 expect(Buffer.from(link.split("=")[1],"base64url").toString()).not.toContain("private-test")
 await page.evaluate(()=>bookEvent.offers[0].price=-130)
 await page.goto(link)
 const d=page.locator(".sharedDialog")
 await expect(d).toContainText("Latest -130 · Price changed")
 await expect(d).toContainText("Original -110")
 await expect(page.locator("#legCount")).toContainText("2")
 const recipient=await browser.newPage({baseURL:"http://127.0.0.1:8197",serviceWorkers:"block"})
 await recipient.goto(link)
 await expect(recipient.locator(".sharedDialog")).toContainText("Luka Doncic")
 await expect(recipient.locator(".sharedDialog")).toContainText("Exact offer unavailable")
 expect(await recipient.evaluate(()=>legs.length)).toBe(0)
 await recipient.keyboard.press("Escape")
 await recipient.goto("/#research1=broken")
 await expect(recipient.locator(".sharedDialog")).toContainText("Invalid")
 await recipient.close()
})
test("provider link review prevents changed picks and mixed books",async({page})=>{
 await openLegs(page,"NFL")
 await page.route("**/v1/slip",r=>r.fulfill({headers:{"Access-Control-Allow-Origin":"*"},json:{link:"https://sportsbook.fanduel.com/example"}}))
 await page.evaluate(()=>{
 for(const q of bookEvent.offers) Object.assign(q,{canLink:true,source:"PropLine",book:"FanDuel",bookId:"fanduel"})
 legs=bookEvent.offers.map(bookedLeg);renderLegs()
 })
 await page.click("#transferBook")
 const d=page.locator(".sharedDialog")
 await expect(d.locator("a")).toHaveAttribute("href","https://sportsbook.fanduel.com/example")
 await page.evaluate(()=>bookEvent.offers[1].line++)
 await d.locator("a").click()
 await expect(d).toContainText("expired")
 await d.getByText("Close").click()
 await page.evaluate(()=>{legs[1].bookId="draftkings";renderLegs()})
 await expect(page.locator("#transferBook")).toBeHidden()
 await expect(page.locator("#copyResearch")).toBeVisible()
})

test("projected line, error replay, missing games and exact stat combinations",async({page})=>{
 await page.goto("/")
 const report=await page.evaluate(()=>{
   const logs=Array.from({length:20},(_,i)=>({date:"2026-01-"+String(20-i).padStart(2,"0"),stats:{points:i%2?6:4}}))
   const run=()=>lineModel.project(logs,"points","2026-01-01")
   const good=run(),gap=lineModel.difference(good.estimate,5.5)
   logs[2].stats.points=null
   const missing=run()
   const stats={rushing_yards:-3,receiving_yards:7}
   nflCombinations(stats)
   return {good,gap,missing,stats}
 })
 expect(report.good.estimate).toBeCloseTo(4.8)
 expect(report.good.count).toBe(15)
 expect(report.good.mae).toBeCloseTo(1.2)
 expect(report.good.low).toBeCloseTo(3.6)
 expect(report.good.high).toBeCloseTo(6)
 expect(report.gap).toBe("0.7 below the line")
 expect(report.missing.estimate).toBeUndefined()
 expect(report.stats.rushing_receiving_yards).toBe(4)
 expect(report.stats.passing_rushing_yards).toBeUndefined()
})

test("paired odds require the same book, time, line, player and market",async({page})=>{
 await openLegs(page,"NBA")
 const result=await page.evaluate(()=>{
   const q=bookEvent.offers[0], other={...q,side:"Under"}
   bookEvent.offers.push(other)
   const rate=()=>slipResearch.bookRate(legs[0],bookEvent)
   const same=rate()
   const bad=["bookId","event","market","player","updatedAt","line","format"].map(key=>{
    const old=other[key]
    other[key]=key==="line"?old+1:"different"
    const value=rate()?.fair
    other[key]=old
    return value
   })
   q.price=-120
   return {same,bad,changed:rate()}
 })
 expect(result.same.rate).toBeCloseTo(110/210)
 expect(result.same.fair).toBe(.5)
 expect(result.bad).toEqual(Array(7).fill(null))
 expect(result.changed).toBeUndefined()
})
test("technical scores are collapsed and player comparisons show the recorded evidence",async({page})=>{
 await openLegs(page,"NBA")
 await page.locator("#legs .leg .legResearch summary").first().click()
 const panel=page.locator("#legs .lineMatch").first()
 await expect(panel).toContainText("PropEdge")
 await expect(panel).toContainText("25.5")
 await expect(panel).toContainText("52.4%")
 await expect(panel).toContainText("Past hit rate")
 await page.goto("/")
 await page.click("#ehrHome")
 const dialog=page.locator("#ehrDialog")
 await expect(dialog.locator(".ehrMetrics")).toBeHidden()
 await expect(dialog).toContainText("Actual hits")
 await dialog.getByText("Advanced model scores").click()
 await expect(dialog.locator(".ehrMetrics")).toBeVisible()
})
