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
  await page.getByRole("dialog",{name:"EHR research"}).getByRole("button",{name:"Accuracy"}).click();
  const dialog = page.getByRole("dialog", { name: "Accuracy" });
  await expect(dialog).toContainText("No validated forecasts");
  await expect(dialog.getByLabel("Projection market")).toBeVisible();
  await dialog.getByText(/Archived v1/).click();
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
 await page.locator(".slipShare summary").click()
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
 await recipient.goto(link)
 await expect(recipient.locator(".sharedDialog")).toContainText("Luka Doncic")
 await expect(recipient.locator(".sharedDialog")).toHaveCount(1)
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
 await page.locator(".slipShare summary").click()
 await expect(page.locator("#copyResearch")).toBeVisible()
})

test("only a current exact EHR forecast survives version, player, date and market checks",async({page})=>{
 await page.goto("/")
 const report=await page.evaluate(async()=>{
   const data=await lineModel.load("NFL")
   const row=structuredClone(data.rows[0])
   const logs=Array.from({length:20},(_,i)=>({team:row.team,date:"2026-01-"+String(20-i).padStart(2,"0"),stats:{[row.market]:i%2?6:4}}))
   Object.assign(row,{date:"2027-01-01",through:logs[0].date,issued:new Date().toISOString(),start:new Date(Date.now()+3600000).toISOString()})
   delete row.actual
   data.rows=[row]
   const ref={playerId:"NFL-"+row.id,matchup:eventLabel(row)}
   const run=(override={})=>lineModel.project(logs,row.market,"2026-01-01",null,{...ref,...override})
   const good=run(),gap=lineModel.difference(good.estimate,good.estimate+.7)
   const rejected=[run({playerId:"NFL-other"}),run({matchup:"other"})]
   for(const [field,value] of Object.entries({start:new Date(0).toISOString(),version:"pe1",through:"2026-01-10"})){
      const old=row[field];row[field]=value;rejected.push(run());row[field]=old
   }
   data.markets[row.market].released=false;rejected.push(run());data.markets[row.market].released=true
   logs[2].stats[row.market]=null
   const missing=run()
   const stats={rushing_yards:-3,receiving_yards:7}
   nflCombinations(stats)
   return {good,gap,missing,stats,rejected,row}
 })
 expect(report.good.estimate).toBe(report.row.estimate)
 expect(report.good.count).toBeGreaterThanOrEqual(100)
 expect(report.good.low).toBeLessThanOrEqual(report.good.median)
 expect(report.good.high).toBeGreaterThanOrEqual(report.good.median)
 for(const result of report.rejected)expect(result.estimate).toBeUndefined()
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
 await dialog.getByRole("button",{name:"Accuracy"}).click()
 await expect(dialog.locator(".ehrMetrics")).toBeHidden()
 await expect(dialog).toContainText("Actual hits")
 await dialog.getByText(/Archived v1/).click()
 await dialog.getByText("Advanced model scores").click()
 await expect(dialog.locator(".ehrMetrics")).toBeVisible()
})

test("a released pregame distribution stays fixed across alternate thresholds", async ({page}) => {
  const source=require("../data/ehr-v2/nfl.json");
  const r=source.rows.find(x=>x.market==="attempts"&&x.version==="pe2.0");
  const record={...r};
  delete record.actual;
  await page.clock.setFixedTime(new Date(record.issued));
  await page.route("**/data/ehr-v2/nfl.json",route=>route.fulfill({json:{...source,rows:[record]}}));
  await page.setViewportSize({width:320,height:760});
  await page.goto("/");
  const result=await page.evaluate(async r=>{
    await lineModel.load("NFL");
    const profile=await localJSON("nfl/profiles/"+r.id);
    await expandNFL(profile);
    const games=profile.games.filter(g=>g.season_type==="REG"&&g.date<=r.through).sort((a,b)=>b.date.localeCompare(a.date));
    const pick={playerId:"NFL-"+r.id,matchup:eventLabel(r),market:r.market,book:"Fixture",side:"Over"};
    const model=lineModel.project(games,r.market,"2026-09-01",null,pick);
    const plot=lineModel.distribution(model);
    plot.open=true;
    document.body.replaceChildren(plot);
    const gaps=[],labels=[];
    for(const line of [model.estimate-1,model.estimate+1]){
      const el=lineModel.card(model,{...pick,line,expiresAt:line<model.estimate?r.start:r.issued});
      labels.push(el.querySelector(".linePair > div:nth-child(2) span").textContent);
      document.body.append(el);
      gaps.push(el.querySelector(".lineGap").textContent);
    }
    return {gaps,labels,bars:plot.querySelectorAll("meter").length,mean:model.estimate,width:document.documentElement.scrollWidth}
  },record);
  expect(result.mean).toBe(r.estimate);
  expect(result.gaps).toEqual(["1 above the line","1 below the line"]);
  expect(result.labels).toEqual(["Fixture","Fixture · Last verified"]);
  expect(result.bars).toBe(record.bins.length);
  expect(result.width).toBeLessThanOrEqual(320);
});

test("player-first research, filters, NFL projection, NBA withholding and return",async({page})=>{
  const sample=require("../data/ehr-v2/nfl.json").rows.find(r=>r.id==="00-0033873"&&r.market==="attempts"&&r.date==="2026-12-21");
  // Replay the ungraded slate even after the automatic scorer runs.
  await page.route("**/data/ehr-v2/nfl.json*",route=>{
    const json=structuredClone(require("../data/ehr-v2/nfl.json"));
    for(const r of json.rows) if(r.date===sample.date) delete r.actual;
    return route.fulfill({json});
  });
  for(const league of ["nfl","nba"]) await page.route("**/data/"+league+"/board.json*",route=>{
    const json=structuredClone(require("../data/"+league+"/board.json"));
    for(const g of json) if(g[0]>=sample.date) g[3]=g[4]=null;
    return route.fulfill({json});
  });
  const nba=structuredClone(require("../data/ehr-v2/nba.json"));
  const archive=require("path").join(__dirname,"../data/ehr-v2/archive/nba-"+sample.date+".json");
  if(require("fs").existsSync(archive)) nba.rows.push(...require(archive));
  const luka=nba.rows.find(r=>r.id==="1629029"&&r.date===sample.date&&r.market==="points");
  for(const r of nba.rows) if(r.date===sample.date) delete r.actual;
  await page.route("**/data/ehr-v2/nba.json*",route=>route.fulfill({json:nba}));
  await page.clock.setFixedTime(new Date(Date.parse(luka.issued)+1000));
  await page.setViewportSize({width:320,height:750});
  await page.goto("/");
  await page.click("#ehrHome");
  const d=page.locator("#ehrDialog"),card=d.locator(".peCard").filter({hasText:sample.name});
  await expect(card.getByText("PE Projection",{exact:true})).toBeVisible();
  await expect(card.locator(".peValues b").first()).toHaveText(String(sample.estimate));
  await expect(card.locator(".peValues b").last()).toHaveText("—");
  await expect(card.locator("img")).toHaveCount(1);
  await expect(d.locator(".ehrMetrics")).toHaveCount(0);
  await d.locator(".peSearch summary").click();
  await d.getByLabel("Team",{exact:true}).selectOption(sample.team);
  await d.getByLabel("Position",{exact:true}).selectOption("QB");
  await d.getByLabel("Statistical category").selectOption("completions");
  await d.getByLabel("Find a player").fill("Mahomes");
  await expect(d.locator(".peCard")).toHaveCount(1);
  await expect(d.getByRole("status")).toContainText("1–1 of 1");
  await expect(card.locator(".peMarket")).toContainText(/completions/i);
  await card.getByText("Player chart").click();
  await expect(page.locator("#profileBack")).toHaveText(/EHR/);
  await page.click("#profileBack");
  await expect(d.getByLabel("Statistical category")).toHaveValue("completions");
  await expect(card.locator(".peMarket")).toContainText(/completions/i);
  await d.getByRole("button",{name:"NBA",exact:true}).click();
  const matchup=d.locator("select").first();
  const options=await matchup.locator("option").allTextContents();
  await matchup.selectOption({index:options.findIndex(o=>o.includes(luka.home)&&o.includes(luka.away)&&o.includes("12/21"))});
  await d.getByLabel("Find a player").fill("Doncic");
  const player=d.locator(".peCard").filter({hasText:"Luka"});
  await expect(player.locator(".peValues b").first()).toHaveText(String(luka.estimate));
  await expect(player.locator(".peValues b").last()).toHaveText("—");
  await d.locator(".peSearch summary").click();
  await d.getByLabel("Statistical category").selectOption("threes");
  await expect(d.locator(".peCard").first()).toContainText("model checks did not pass");
  await expect(d.locator(".peCard").first()).toContainText("Season avg");
  await expect(d.locator(".peCard").first().locator(".peValues b").first()).toHaveText("—");
  expect(await d.evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(1)
});
test("PE EHR grades the same mass at alternate lines without leaking a percentage",async({page})=>{
  await page.goto("/");
  const result=await page.evaluate(()=>[1.5,2,2.5,3].map(line=>lineModel.rates([[1,20],[2,100],[3,80]],line)));
  expect(result).toEqual([{Over:.9,Under:.1,Push:0},{Over:.4,Under:.1,Push:.5},{Over:.4,Under:.6,Push:0},{Over:0,Under:.6,Push:.4}]);
});

test("matchup projections follow the exact game, current Out report and kickoff", async ({page}) => {
  await page.clock.install();
  await page.goto("/");
  await page.click(".quick [data-page=games]");
  const panel=page.locator("#seasonBoard article .formSheet").first();
  await expect(panel).toBeVisible();
  const game=await page.evaluate(async()=>{
    await checkReports();
    const data=await lineModel.load("NFL");
    const date=document.querySelector('[aria-label="Game date"]').value;
    const [,away,home]=slates.get("NFL").find(g=>g[0]===date);
    const now=Date.now();
    const row={id:"00-0000100",name:"Fixture One",version:lineModel.version,
      date,through:"2020-01-01",league:"nfl",away,home,team:home,opp:away,
      issued:new Date(now-60000).toISOString(),start:new Date(now+120000).toISOString(),
      market:"receptions",estimate:4.5,low:1,high:7,median:4,variance:3};
    data.markets.receptions={through:"2021-01-01",released:true};
    data.rows=[row,{...row,id:"00-0000101",name:"Fixture Two"},
      {...row,id:"00-0000102",name:"Different game",away:"OTHER",opp:"OTHER"},
      {...row,id:"00-0000103",name:"Started",start:new Date(now-1000).toISOString()},
      {...row,id:"00-0000104",name:"Invalid opponent",opp:home},
      {...row,id:"00-0000105",name:"Same team fixture",away:home,opp:home}];
    availability=null;
    return {date,away,home,team:home,id:row.id,name:row.name,status:"Out"};
  });
  await panel.locator(":scope > summary").click();
  const projections=panel.locator(".matchProjections");
  await expect(projections.locator("summary")).toHaveText("PE Projections (2)");
  await expect(projections.locator("p")).toHaveCount(0);
  await projections.locator("summary").click();
  await expect(projections.locator("p")).toHaveCount(2);
  await expect(projections).toContainText("Fixture One");
  await page.evaluate(r=>{
    availability={published:new Date().toISOString(),reports:[{...r,date:"2020-01-01"}]};
    updateReports();
  },game);
  await expect(projections.locator("p")).toHaveCount(2);
  await page.evaluate(r=>{
    availability.reports=[r];
    updateReports();
  },game);
  await expect(projections.locator("p")).toHaveCount(1);
  await expect(projections).toContainText("Fixture Two");
  await expect(projections).not.toContainText("Fixture One");
  await panel.locator(":scope > summary").click();
  await panel.locator(":scope > summary").click();
  await expect(panel.locator(".matchProjections")).toHaveCount(1);
  // Cross the fixture kickoff within the published snapshot cache window.
  await page.clock.fastForward(120001);
  await expect(projections).toHaveCount(0);
});

test("NBA summaries require the latest played game and ignore DNP listings", async ({page}) => {
  await page.goto("/");
  const matches = await page.evaluate(() => {
    const now = Date.now();
    const row = {id:"fixture",version:lineModel.version,league:"nba",team:"A",away:"A",home:"B",
      opp:"B",date:"2026-12-27",through:"2026-12-20",market:"points",estimate:19,median:19,
      low:10,high:28,variance:20,issued:new Date(now-1000),start:new Date(now+3600000)};
    const data = {markets:{points:{released:true,through:"2025-05-01"}}};
    const p = {id:row.id,records:20,last_recorded_team:"A",last_date:"2026-12-26",playedLastListing:false};
    return [[p],[{...p,playedLastListing:true}],[{...p,lastPlayedDate:"2026-12-25"}],
      [{...p,lastPlayedDate:row.through}],[{...p,last_recorded_team:"B"}],[p,p]]
      .map(players=>lineModel.eligible(row,"NBA",data,lineModel.historyIndex({players})));
  });
  expect(matches).toEqual([true,false,false,true,false,false]);
});
