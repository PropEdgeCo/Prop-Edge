const { test, expect } = require("@playwright/test");
const fs = require("node:fs");
test.use({ serviceWorkers: "block" });
for (const league of ["NBA", "NFL"])
  for (const entry of ["matchup","player","spread","recheck","draftkings","replace",...(league === "NBA" ? ["pipeline"] : [])]) test(
    league + (entry==="replace" ? " recheck offers only same-book replacements for a withdrawn line" : entry==="pipeline" ? " pilot keeps the board, research and slip on a consistent price snapshot" : entry==="draftkings" ? " DraftKings rechecks exact alternates" : entry==="recheck" ? " FanDuel rechecks expired exact picks without dropping closed games" : entry==="spread" ? " pregame spread across Home, Games and Parlay" : entry==="matchup" ? " matchup loads Worker prices and adds directly without player search" : " PropLine player to slip, comparison, baseline and outage"),
    async ({ page }) => {
      const pilot = entry === "pipeline";
      const recheck = ["recheck","draftkings"].includes(entry);
      const replace = entry === "replace";
      const book = entry==="recheck" || (replace && league==="NBA") ? "FanDuel" : "DraftKings";
      const spread = entry === "spread";
      if (spread) await page.clock.install();
      const nba = league === "NBA";
      const index = require(
        nba ? "../data/nba/index.json" : "../data/nfl/roster.json",
      );
      const player = index.players.find(
        (p) =>
          p.name === (nba ? "Luka Doncic" : "Josh Allen") &&
          p.last_recorded_team === (nba ? "Lakers" : "BUF"),
      );
      const context = nba ? index : require("../data/nfl/context.json");
      const startsAt = new Date(Date.now() + 3600000).toISOString();
      const date = new Date(startsAt).toLocaleDateString("sv-SE", {
        timeZone: "America/New_York",
      });
      const fixture = [
        date,
        nba ? "Celtics" : "CHI",
        player.last_recorded_team,
      ];
      const game = {
        league,
        date,
        away: fixture[1],
        home: fixture[2],
        startsAt,
      };
      const market = nba ? "points" : "passing_yards";
      await page.setViewportSize({ width: 320, height: 670 });
      await page.route("**/propline.js*", (r) =>
        r.fulfill({
          contentType: "application/javascript",
          body: fs
            .readFileSync("propline.js", "utf8")
            .replace(
              'location.origin === "https://propedgeco.github.io"',
              "true",
            )
            .replace(
              /const propLineHost = ".*?";/,
              'const propLineHost = "https://propedge-api-sky-f722.fixture.workers.dev";',
            ),
        }),
      );
      await page.route("**/data/*-lines.html", (r) => r.fulfill({ body: "" }));
      await page.route(
        "**/data/" + (nba ? "nba/index" : "nfl/context") + ".json",
        (r) =>
          r.fulfill({
            json: { ...context, fixtures: [...context.fixtures, fixture] },
          }),
      );
      await page.route("**/data/" + league.toLowerCase() + "/board.json", (r) =>
        r.fulfill({ json: [[...fixture, null, null]] }),
      );
      const firstSnapshot = Date.now() - 8000;
      const sourceTime = new Date(firstSnapshot - 500).toISOString();
      let catalogAt = firstSnapshot, detailAt = firstSnapshot;
      let detailRequests = 0;
      let failed = false,
        expanded = false;
      const quote = { book:"fanduel", homePoint:nba ? -3.5 : 2, at:Date.now()-310000 };
      await page.route(
        "https://propedge-api-sky-f722.fixture.workers.dev/**",
        (r) => {
          const path = new URL(r.request().url()).pathname;
          if (path === "/v1/" + league + "/" + player.id) detailRequests++;
          const headers = { "Access-Control-Allow-Origin": "*" };
          if (failed) return r.fulfill({ status: 503, headers });
          const detail = {
            ...game,
            player: player.id,
            offers: [false, true].map((alternate, i) => ({
              book,
              bookId:book.toLowerCase(),
              canLink:recheck || pilot || replace,
              side: "Over",
              price: -110,
              market,
              line: 20.5 + i,
              alternate,
              updatedAt: pilot ? sourceTime : new Date(Date.now() - 3000).toISOString(),
            })),
          };
          if (replace)
            detail.offers.push({
              ...detail.offers[0],
              book: book === "FanDuel" ? "DraftKings" : "FanDuel",
              bookId: book === "FanDuel" ? "draftkings" : "fanduel",
              line: 30.5,
            });
          if (expanded)
            detail.offers.push(
              {
                ...detail.offers[0],
                market: nba ? "double_double" : "anytime_td",
                side: "Yes",
                format: "binary",
                line: null,
              },
              {
                ...detail.offers[0],
                market: market + "_q1",
                side: "Yes",
                format: "milestone",
                alternate: true,
                line: 5,
              },
            );
          return r.fulfill({
            headers,
            json: {
              at: pilot ? (path === "/v1/NBA" ? catalogAt : detailAt) : Date.now() - 100,
              ...(pilot ? { verifiedAt: (path === "/v1/NBA" ? catalogAt : detailAt) + 200 } : {}),
              status: "current",
              games:
                path === "/v1/" + league
                  ? [{ ...game, ids: spread ? [] : [player.id], ...(spread ? {spread:quote} : {}) }]
                  : path === "/v1/" + league + "/" + player.id
                    ? [detail]
                    : [],
            },
          });
        },
      );
      await page.goto(pilot ? "/?nbaPipeline=1" : "/");
      if (nba) await page.locator("#nbaLoad").click();
      if (pilot) {
        await page.click(".slip");
        await page.locator(".slateGame").filter({hasText:"Props"}).first().click();
        const price = page.locator(".boardPick").first();
        await expect(price).toContainText("20.5");
        const stamp = page.locator(".lineCoverage small");
        await expect(stamp).toHaveAttribute("title", /Source .*Snapshot .*Verified .*Received /);
        const getTiming = () => page.evaluate(() => liveBooks().find(q => q.line === 20.5).timing);
        const timing = await getTiming();
        expect(timing).toMatchObject({snapshotAt:firstSnapshot,verifiedAt:firstSnapshot+200});
        expect(timing.receivedAt).toBeGreaterThanOrEqual(timing.verifiedAt);
        await page.locator(".boardName").click();
        await expect(page.locator("#profile.active .bars button").first()).toBeVisible();
        expect((await getTiming()).snapshotAt).toBe(timing.snapshotAt);
        await page.locator(".chartPick").click();
        await page.locator(".returnToBuilder").click();
        const original = await page.evaluate(() => legs[0]);
        expect(original).toMatchObject({line:20.5,price:-110,bookId:"draftkings",playerId:"NBA-"+player.id});
        catalogAt += 5000;
        await page.evaluate(() => loadBooks(true));
        await expect(page.locator(".boardPick")).toHaveCount(0);
        await expect(stamp).toHaveText("Prices syncing");
        expect(await page.evaluate(() => legs)).toEqual([original]);
        detailAt = catalogAt;
        await page.evaluate(() => loadBooks(true));
        await expect(price).toHaveAttribute("aria-pressed","true");
        expect((await getTiming()).snapshotAt).toBe(catalogAt);
        let transferred;
        await page.route("**/v1/slip", r=>{
          transferred = r.request().postDataJSON();
          return r.fulfill({
            headers:{"Access-Control-Allow-Origin":"*"},
            json:{link:"https://sportsbook.draftkings.com/example?outcomes=test"},
          });
        });
        await page.click("#reviewPicks");
        await page.click("#transferBook");
        await expect(page.locator(".sharedDialog a")).toHaveText(/Open DraftKings/);
        expect(transferred).toEqual([[
          "NBA",player.id,original.matchup,startsAt,market,"draftkings","Over",20.5,-110,"",sourceTime,
        ]]);
        return;
      }
      if (replace) {
        await page.click(".slip");
        await page.evaluate(async ([path,book]) => {
          await loadBooks(true,false,[path]);
          const q = liveBooks().find(q => q.book===book && !q.alternate);
          legs = [{...bookedLeg(q),event:"old-comparison-id",line:27.5,price:135,
            expiresAt:new Date(Date.now()-1000).toISOString()}];
          renderLegs();
        },[league+"/"+player.id,book]);
        await page.click("#reviewPicks");
        await expect(page.locator("#copyPicks")).toBeHidden();
        await page.click("#refreshFD");
        await expect(page.locator("#copyStatus")).toContainText("Choose current lines for 1 pick");
        const editor = page.locator("#legs .editPick");
        await expect(editor).toHaveAttribute("open","");
        await expect(editor.locator("summary")).toHaveText("Choose "+book+" line");
        const prices = editor.locator("select");
        expect(await prices.locator("option").allTextContents()).toEqual([
          "Choose posted line","Over 20.5 · -110","Over 21.5 · -110",
        ]);
        expect(await page.evaluate(()=>legs.map(p=>[p.line,p.price,p.event]))).toEqual([
          [27.5,135,"old-comparison-id"],
        ]);
        await prices.selectOption({label:"Over 21.5 · -110"});
        await editor.getByRole("button",{name:"Replace pick"}).click();
        expect(await page.evaluate(()=>legs.map(p=>[p.line,p.price,p.book,p.alternate]))).toEqual([
          [21.5,-110,book,true],
        ]);
        await expect(page.locator("#transferBook")).toHaveText("Get "+book+" link · 1");
        return;
      }
      if (recheck) {
        let posts = 0;
        await page.route("**/v1/slip", r => {
          posts++;
          return r.fulfill({headers:{"Access-Control-Allow-Origin":"*"},json:{link:"https://sportsbook."+book.toLowerCase()+".com/example"}});
        });
        await page.click(".slip");
        await page.evaluate(async ([path,id])=>{
          await loadBooks(true,false,[path]);
          const q = liveBooks().find(q=>q.alternate && q.bookId===id);
          const pick = bookedLeg(q);
          pick.event = "old-comparison-id";
          pick.expiresAt = new Date(Date.now()-1000).toISOString();
          const closed = {...pick, event:"previous",providerStart:new Date(Date.now()-60000).toISOString()};
          legs=[pick,closed];
          renderLegs();
        },[league+"/"+player.id,book.toLowerCase()]);
        if (entry === "draftkings") {
          const quotes = await page.evaluate(async (path) => {
            const event = bookEvents().find((e) => e.offers.some((q) => q.canLink));
            const quote = event.offers.find((q) => !q.alternate);
            const updatedAt = new Date().toISOString();
            const overlap = {
              ...quote, source: "The Odds API", canLink: undefined,
              providerStart: undefined, updatedAt,
            };
            const marketOverlap = { ...overlap, format: "milestone" };
            const pricedDifferently = { ...overlap, price: -105 };
            const sync = async (offers) => (await propLine.sync(
              [{ ...event, offers }], true, [path],
            ))[0].offers.filter((q) => !q.alternate)
              .map((q) => [q.source, q.format ?? null, q.line, q.price, !!q.canLink]);
            return {
              same: await sync([overlap, marketOverlap]),
              changed: await sync([pricedDifferently]),
            };
          }, league + "/" + player.id);
          expect(quotes.same).toEqual([
            ["PropLine", null, 20.5, -110, true],
            ["The Odds API", "milestone", 20.5, -110, false],
          ]);
          expect(quotes.changed).toEqual([
            ["The Odds API", null, 20.5, -105, false],
          ]);
        }
        await page.click("#reviewPicks");
        await expect(page.locator("#parlayHint")).toContainText("Pregame closed");
        await page.click("#refreshFD");
        await expect(page.locator("#copyStatus")).toContainText("1 of 2");
        await expect(page.locator("#transferBook")).toBeHidden();
        expect(await page.evaluate(()=>legs.map(p=>[p.line,p.price,p.alternate,!!legStatus(p)]))).toEqual([
          [21.5,-110,true,false],[21.5,-110,true,true]
        ]);
        expect(posts).toBe(0);
        expect(await page.evaluate(()=>legs[0].event)).not.toBe("old-comparison-id");
        await page.evaluate(()=>{
          legs.pop();
          legs[0].expiresAt=new Date(Date.now()-1000).toISOString();
          legs[0].price=-120;
          renderLegs();
        });
        await page.click("#refreshFD");
        await expect(page.locator("#copyStatus")).toContainText("0 of 1");
        expect(await page.evaluate(()=>legs[0].price)).toBe(-120);
        await page.click(".acceptPrice");
        await page.click("#transferBook");
        await expect(page.locator(".sharedDialog a")).toContainText("Open "+book);
        expect(posts).toBe(1);
        return;
      }
      if (spread) {
        const expected = "Spread · " + (nba ? "LAL −3.5" : "CHI −2") + " · FanDuel · Delayed";
        const home = page.locator("#gamePreview .matchSpread").first();
        await expect(home).toHaveText(expected);
        await expect(home).toBeVisible();
        for (const width of [320,390,430,768,1280]) {
          await page.setViewportSize({width,height:820});
          expect(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth)).toBe(true);
        }
        await home.click();
        await expect(page.locator("#matchdayGame .matchSpread")).toHaveText(expected);
        await page.locator(".quick [data-page=games]").click();
        await expect(page.locator(".matchState .matchSpread").first()).toHaveText(expected);
        await page.click(".slip");
        const card = page.locator(".slateGame").first();
        await expect(card.locator(".matchSpread")).toHaveText(expected);
        await expect(card).not.toContainText("Props");
        await card.click();
        const bar = page.locator(".boardGame .matchSpread");
        await expect(bar).toHaveText(expected);
        expect(detailRequests).toBe(0);
        await page.clock.fastForward(300000);
        await expect(bar).toBeHidden();
        return;
      }
      if (entry==="matchup") {
        await page.click(".slip");
        const card=page.locator(".slateGame").filter({hasText:"Props"}).first();
        await expect(card).toBeVisible();
        expect(detailRequests).toBe(0);
        await card.click();
        const row=page.locator(".boardPlayer").first();
        await expect(row).toContainText(player.name);
        await expect(page.locator('.boardMarkets [aria-pressed=true]')).toHaveAttribute("data-stat",market);
        const pick=row.locator(".boardPick:visible").first();
        await expect(pick).toHaveAccessibleName(/Add .*Over 20.5.*-110.*DraftKings/);
        await pick.click();
        expect(detailRequests).toBe(1);
        expect(await page.evaluate(()=>legs)).toMatchObject([{
          playerId:league+"-"+player.id, market, line:20.5, side:"Over", price:-110, book:"DraftKings"
        }]);
        await expect(pick).toHaveAttribute("aria-pressed","true");
        await expect(page.getByRole("button", {name:"Refresh published lines"})).toBeVisible();
        failed=true;
        await page.evaluate(()=>loadBooks(true));
        await expect(page.locator(".boardPick")).toHaveCount(0);
        await expect(page.locator("#slipSize")).toHaveText("1");
        return;
      }
      await page.locator("#homeSearch").fill(player.name);
      await page
        .locator("#homeMatches button")
        .filter({ hasText: player.name })
        .first()
        .click();
      const lines = page.locator("#profile .tapLines").first();
      await expect(lines).toContainText("PropLine");
      expect(await page.evaluate((l) => propLine.coverage(l),league)).toMatchObject({state:"current",fixtures:1,listings:1});
      const priorRequests = detailRequests;
      expect(priorRequests).toBeGreaterThan(0);
      await page.evaluate(() => loadBooks(true, true));
      expect(detailRequests).toBe(priorRequests);
      await page.evaluate(() => loadBooks(true));
      expect(detailRequests).toBeGreaterThan(priorRequests);
      await lines.locator(".tapOffer").first().click();
      await expect(page.locator("#slipSize")).toHaveText("1");
      expect(await page.evaluate(() => legs[0].line)).toBe(20.5);
      await page.evaluate(() => switchTab("projections"));
      await expect(page.locator("#labResearch")).toContainText(
        "Historical mean",
      );
      await page.locator("#labQuotes select").selectOption("0");
      await expect(page.locator("#line")).toHaveValue("20.5");
      await expect(page.locator("#result")).toBeEmpty();
      await page.locator(".slip").click();
      await page
        .locator(".slateGame")
        .filter({ hasText: "Props" })
        .first()
        .click();
      await page.locator(".byPlayer").click();
      await page
        .locator('#builderLab [aria-label="Select player"]')
        .selectOption(player.id);
      await expect(page.locator("#builderLab .tapOffer").first()).toBeVisible();
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
      ).toBeLessThanOrEqual(320);
      const primary = await page.evaluate(() => {
        const e = bookEvents().find((g) =>
          g.offers.some((q) => q.source === "PropLine"),
        );
        const q = e.offers.find((q) => !q.alternate);
        const id = "e".repeat(32);
        return {
          ...e,
          id,
          offers: [
            {
              ...q,
              event: id,
              source: "The Odds API",
              price: -105,
              updatedAt: new Date().toISOString(),
            },
          ],
        };
      });
      // The other feed can publish an earlier tip or omit the milliseconds.
      primary.startsAt = new Date(Date.parse(startsAt)-60000).toISOString().replace(/\.\d{3}Z$/, "Z");
      const merged = await page.evaluate((e) => propLine.sync([e]), primary);
      expect(merged[0].offers.find(q=>q.source==="PropLine").providerStart).toBe(startsAt);
      expect(merged).toHaveLength(1);
      expect(merged[0].offers.map((q) => [q.line, q.price, q.event])).toEqual([
        [20.5, -105, primary.id],
        [21.5, -110, primary.id],
      ]);
      expanded = true;
      await page.evaluate(() => loadBooks(true));
      const builder = page.locator("#builderLab");
      await expect(builder.locator(".guidedStat")).toHaveCount(3);
      await builder
        .locator(".guidedStat")
        .filter({ hasText: nba ? "Double-double" : "Anytime TD" })
        .click();
      const add = builder.locator(".tapOffer").first();
      await expect(add).toContainText("Yes");
      await add.click();
      await expect(page.locator("#slipSize")).toHaveText("2");
      await add.click();
      await builder.locator(".guidedStat").filter({ hasText: "Q1" }).click();
      await expect(add).toContainText("5+");
      await add.click();
      await expect(page.locator("#miniLegs")).toContainText("5+");
      await add.click();
      failed = true;
      expect(await page.evaluate((e) => propLine.sync([e]), primary)).toEqual([
        primary,
      ]);
      await page.evaluate(() => loadBooks(true));
      expect(await page.evaluate(() => liveBooks().length)).toBe(0);
      expect(await page.evaluate((l) => propLine.coverage(l),league)).toMatchObject({state:"unavailable",fixtures:0,listings:0});
      await expect(page.locator("#slipSize")).toHaveText("1");
    },
  );

test("licensed box-score combinations do not treat missing values as zero", async ({
  page,
}) => {
  await page.goto("/");
  const value = await page.evaluate(() => {
    const keys = [
      "points",
      "rebounds",
      "assists",
      "steals",
      "blocks",
      "field_goals",
      "threes",
    ];
    const prefix = ["test", "team", "opponent", "home"];
    return nbaGameLogs({ keys }, [
      [...prefix, 10, 11, 9, 2, 0, 4, 2],
      [...prefix, 12, null, 10, 1, 0, null, 2],
    ]).map((g) => g.stats);
  });
  expect(value[0]).toMatchObject({
    double_double: 1,
    triple_double: 0,
    points_rebounds: 21,
    twos_made: 2,
  });
  expect(value[1].double_double).toBeUndefined();
  expect(value[1].twos_made).toBeUndefined();
  expect(value[1].points_rebounds).toBeNull();
});

// Local display fixtures only. Simulate a busy slate without using provider quota.
test("switching games reuses verified prices and recovers after throttling or a failed secondary feed",async ({page})=>{
  test.setTimeout(75000);
  await page.clock.install();
  const now=Date.now(), startsAt=new Date(now+3600000).toISOString();
  const date=new Date(startsAt).toLocaleDateString("sv-SE",{timeZone:"America/New_York"});
  const nba=require("../data/nba/index.json");
  const pairs=[["Lakers","Celtics"],["Heat","Bulls"],["Warriors","Mavericks"],["Knicks","Nets"],["Raptors","Wizards"]];
  const players=[];
  const games=pairs.map(([away,home],i)=>{
    const ids=Array.from({length:10},(_,j)=>{
      const id=String(999000+i*10+j);
      players.push({id,name:"Fixture "+id,last_recorded_team:j%2?home:away,
        records:10,position:j>=8?"C":"PG",last_date:nba.asof});
      return id;
    });
    return {league:"NBA",away,home,date,startsAt,ids};
  });
  const fixtures=pairs.map(pair=>[date,...pair]);
  await page.route("**/propline.js*",r=>r.fulfill({
    contentType:"application/javascript",
    body:fs.readFileSync("propline.js","utf8")
      .replace('location.origin === "https://propedgeco.github.io"',"true")
      .replace(/const propLineHost = ".*?";/,'const propLineHost = "https://propedge-api-sky-f722.fixture.workers.dev";')
  }));
  await page.route("**/data/nba/board.json",r=>r.fulfill({json:fixtures.map(f=>[...f,null,null])}));
  await page.route("**/data/nba/index.json",r=>r.fulfill({json:{...nba,fixtures,players}}));
  await page.route("**/data/nfl/context.json",r=>r.fulfill({status:503}));
  await page.route("**/data/*-lines.html",r=>r.fulfill({body:""}));
  await page.route("**/data/lines-version.json",r=>r.fulfill({status:503}));
  let reads=0, throttle=false;
  await page.route("https://propedge-api-sky-f722.fixture.workers.dev/**",r=>{
    const headers={"Access-Control-Allow-Origin":"*"};
    const path=new URL(r.request().url()).pathname;
    const player=path.split("/")[3];
    const game=games.find(g=>g.ids.includes(player));
    if (game) reads++;
    if (game && throttle) return r.fulfill({status:429,headers});
    const offers=[{book:"FanDuel",bookId:"fanduel",side:"Over",price:-110,
      market:"points",line:20.5,alternate:false,updatedAt:new Date(now-2000).toISOString()}];
    return r.fulfill({headers,json:{status:"current",at:now-500,
      games:game?[{...game,player,offers}]:path==="/v1/NBA"?games:[{}]}});
  });
  await page.goto("/");
  await page.click("#nbaLoad");
  await page.click(".slip");
  const rows=page.locator(".boardPlayer");
  const back=page.locator(".boardGame button");
  const open=async i=>page.locator(".slateGame").nth(i).click();
  await expect(page.locator(".slateGame").filter({hasText:"Props"})).toHaveCount(5);
  await expect(page.locator(".lineCoverage")).not.toContainText("No current lines");
  for(const i of [0,1,2,0]){
    await open(i);
    await expect(rows).toHaveCount(8);
    await expect(rows.first()).toContainText("Fixture 9990"+i);
    await back.click();
  }
  expect(reads).toBe(24);
  await open(3);
  await expect(page.locator(".boardRows")).toContainText("automatic retry");
  await expect(page.locator(".boardRows")).not.toContainText("No current");
  expect(reads).toBe(30);
  await page.clock.fastForward(62000);
  await expect(rows).toHaveCount(8);
  await page.locator(".boardFilters summary").click();
  await page.locator(".boardFilters select").last().selectOption("Center");
  await expect(rows).toHaveCount(2);
  await expect(rows.first()).toContainText("Fixture 999038");
  await back.click();
  throttle=true;
  await open(4);
  await expect(page.locator(".boardRows")).toContainText("automatic retry");
  throttle=false;
  await page.clock.fastForward(62000);
  await expect(rows).toHaveCount(8);
  const count=reads;
  await page.evaluate(async()=>{nextFetch=0;await checkLineRevision()});
  await expect.poll(()=>reads).toBeGreaterThan(count);
});
