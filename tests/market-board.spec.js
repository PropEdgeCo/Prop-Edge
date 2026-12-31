const { test, expect } = require("@playwright/test");

test.use({ serviceWorkers: "block" });
test.beforeEach(async ({ page, baseURL }) => {
  await page.route("**/*", (route) =>
    new URL(route.request().url()).origin === new URL(baseURL).origin
      ? route.continue()
      : route.abort(),
  );
});

async function openBoard(page, league) {
  await page.goto("/");
  if (league === "NBA") await page.click("#nbaLoad");
  await page.click(".slip");
  return page.evaluate(async (league) => {
    await loadBooks();
    const nba = league === "NBA";
    const now = Date.now();
    const start = new Date(now + 86400000);
    const game = {
      league,
      id: "fixture",
      date: start.toLocaleDateString("sv-SE", { timeZone: "America/New_York" }),
      startsAt: start.toISOString(),
      away: nba ? "Bulls" : "CHI",
      home: nba ? "Lakers" : "BUF",
    };
    // Pin roles independently of the latest published depth chart.
    const starter = {
      last_recorded_team: game.home,
      confirmed: true,
      ...(nba
        ? {
            id: "1629029",
            name: "Luka Doncic",
            position: "guard",
            started: true,
            last_date: "2026-12-18",
          }
        : {
            id: "00-0034857",
            name: "Josh Allen",
            position: "QB",
            depth: [["Offense", "QB", 1]],
          }),
    };
    builderRoster.remember(league, { players: [starter] });
    const main = {
      league,
      event: game.id,
      player: starter.id,
      playerName: starter.name,
      team: game.home,
      book: "Fixture",
      bookId: "fixture",
      market: nba ? "points" : "passing_yards",
      line: nba ? 20.5 : 245.5,
      price: -110,
      side: "Over",
      alternate: false,
      updatedAt: new Date(now - 120000).toISOString(),
      expiresAt: new Date(now + 300000).toISOString(),
    };
    // Neither feed order nor alphabetical order should put the starter first.
    game.offers = [
      { ...main, market: nba ? "rebounds" : "rushing_yards", line: 7.5 },
      { ...main, player: "unknown", playerName: "Aaron Unknown" },
      {
        ...main,
        player: "expired",
        playerName: "Expired Player",
        expiresAt: new Date(now - 60000).toISOString(),
      },
      { ...main, alternate: true, line: main.line + 1, price: 125 },
      main,
      { ...main, side: "Under", price: -105 },
    ];
    bookEvent = game;
    loadBooks = async () => game;
    selectMatch(game);
    return main;
  }, league);
}

async function checkWidths(page) {
  for (const width of [1440, 820, 430, 390, 320]) {
    await page.setViewportSize({ width, height: 860 });
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth - innerWidth),
      `page overflow at ${width}px`,
    ).toBeLessThanOrEqual(0);
  }
}

for (const league of ["NBA", "NFL"]) {
  test(league + " game opens on current lines with starters first", async ({ page }) => {
    const main = await openBoard(page, league);
    const board = page.locator(".marketBoard");
    const rows = board.locator(".boardPlayer[data-player]");
    await expect(rows).toHaveCount(2);
    await expect(rows.first()).toContainText(main.playerName);
    await expect(rows.last()).toContainText("Aaron Unknown");
    await expect(board).not.toContainText("Expired Player");
    const starter = rows.first();
    const over = starter.locator('.boardPick[data-side="Over"]:visible');
    await expect(over).toHaveCount(1);
    await expect(over).toContainText(String(main.line));
    await checkWidths(page);
    const sportsbook = board.getByLabel("Filter sportsbook");
    await expect(sportsbook).toBeVisible();
    await sportsbook.selectOption("DraftKings");
    await expect(over).toHaveCount(0);
    await page.getByRole("button",{name:"Back to games"}).click();
    await expect(page.locator(".slateGame").first()).toBeVisible();
    await page.locator(".slateGame").filter({hasText:league==="NBA"?"Lakers":"Bills"})
      .filter({hasText:league==="NBA"?"Bulls":"Bears"}).first().click();
    await expect(sportsbook).toHaveValue("DraftKings");
    await sportsbook.selectOption("All books");
    await over.click();
    const expected = {
      playerId: league + "-" + main.player,
      event: "fixture",
      market: league === "NBA" ? "points" : "passing_yards",
      book: "Fixture",
      bookId: "fixture",
      side: "Over",
      line: main.line,
      price: -110,
    };
    expect(await page.evaluate(() => legs)).toMatchObject([expected]);
    await starter.locator(".boardAlts summary").click();
    const alt = starter.locator(".boardAlts .boardPick");
    await expect(alt).toContainText(String(main.line + 1));
    await checkWidths(page);
    await alt.click();
    expect(await page.evaluate(() => legs)).toMatchObject([
      { ...expected, line: main.line + 1, price: 125 },
    ]);
  });
}

test("research the selected market, add the exact quote and review the slip", async ({ page }) => {
  await openBoard(page, "NBA");
  const board = page.locator(".marketBoard");
  await board.locator('.boardMarkets button[data-stat="rebounds"]').click();
  const player = board.locator(".boardPlayer[data-player]");
  await expect(player).toHaveCount(1);
  await expect(player.locator(".boardPick")).toContainText("7.5");
  await player.locator(".boardName").press("Enter");
  await expect(page.locator("#profile.active #profileHero")).toContainText("LUKA DONCIC");
  expect(await page.evaluate(() => legs)).toEqual([]);
  const chart = page.locator("#profile .marketDetail");
  await expect(page.locator('#profile .marketRow[aria-expanded="true"]')).toHaveAttribute("data-market", "rebounds");
  await expect(chart.locator(".bars")).toBeVisible();
  // Research comes before the full set of quote controls in the builder journey.
  expect(await chart.evaluate((el) => Boolean(
    el.compareDocumentPosition(document.querySelector("#profile .tapLines")) & Node.DOCUMENT_POSITION_FOLLOWING,
  ))).toBe(true);
  const add = chart.locator(".chartPick");
  await expect(add).toHaveText("Add Over 7.5 · Fixture -110");
  await add.click();
  await expect(add).toHaveText("Remove Over 7.5 · Fixture -110");
  expect(await page.evaluate(() => legs)).toMatchObject([
    {event:"fixture",playerId:"NBA-1629029",market:"rebounds",bookId:"fixture",side:"Over",line:7.5,price:-110},
  ]);
  await chart.locator(".returnToBuilder").click();
  await expect(player.locator(".boardName")).toBeFocused();
  await expect(player.locator(".boardPick")).toHaveAttribute("aria-pressed", "true");
  await page.locator("#reviewPicks").click();
  await expect(page.locator("#legs .leg")).toHaveCount(1);
  await expect(page.locator("#legs")).toContainText("Over 7.5");
});

test("a withdrawn quote opens the requested chart with the slip unchanged", async ({page}) => {
  await openBoard(page, "NBA");
  const player = page.locator('.boardPlayer[data-player="1629029"]');
  await player.locator('.boardPick[data-side="Over"]').click();
  const pick = await page.evaluate(() => legs[0]);
  await page.evaluate(() => {
    // Simulate withdrawal during the profile's normal pre-render price check.
    loadBooks = async () => {
      bookEvent.offers = bookEvent.offers.filter(q => q.market !== "points");
      return bookEvent;
    };
  });
  await player.locator(".boardName").click();
  const chart = page.locator("#profile.active .marketDetail");
  await expect(page.locator('#profile .marketRow[aria-expanded="true"]')).toHaveAttribute("data-market", "points");
  await expect(chart.getByRole("status")).toContainText("original quote changed or expired");
  await expect(chart.locator(".bars")).toBeVisible();
  await expect(chart.locator(".chartPick")).toBeHidden();
  expect(await page.evaluate(() => legs)).toEqual([pick]);
  await chart.locator(".returnToBuilder").click();
  await expect(page.locator("#slipSize")).toHaveText("1");
});

test("market filters, keyboard, accessible names and return from research", async ({ page }) => {
  await openBoard(page, "NBA");
  await page.locator(".boardFilters summary").press("Enter");
  const position=page.locator(".boardFilters").getByLabel("Player position");
  await position.selectOption("Guard");
  const player=page.locator(".boardPlayer");
  await expect(player).toHaveCount(1);
  await expect(player.locator(".boardName")).toHaveAccessibleName(/Research Luka Doncic/);
  await player.locator(".boardAlts summary").press("Enter");
  const alt=player.locator(".boardAlts .boardPick");
  await alt.press("Enter");
  await expect(alt).toHaveAttribute("aria-pressed","true");
  await page.addScriptTag({path:require.resolve("axe-core/axe.min.js")});
  const issues=await page.evaluate(async()=>{
    const report=await axe.run("#marketBoard",{runOnly:{type:"tag",values:["wcag2a","wcag2aa","wcag21a","wcag21aa","wcag22aa"]}});
    return report.violations.map(rule=>[rule.id,rule.nodes.map(n=>n.target)]);
  });
  expect(issues).toEqual([]);
  await page.locator("#previewSlip").click();
  await expect(page.locator("#miniLegs")).toContainText("21.5");
  await page.keyboard.press("Escape");
  await player.locator(".boardName").click();
  await page.locator("#profileBack").click();
  await expect(position).toHaveValue("Guard");
  await expect(alt).toHaveAttribute("aria-pressed","true");
  await expect(page.locator("#slipSize")).toHaveText("1");
});

test("alternate book and threshold survive a refresh without changing the slip",async({page})=>{
  const main=await openBoard(page,"NBA");
  await page.evaluate(main=>{
    for (const line of [12.5,15.5])
      bookEvent.offers.push({...main,book:"DraftKings",bookId:"draftkings",alternate:true,line});
    drawBooks($("builderLab"),liveBooks());
  },main);
  const extra=page.locator('.boardPlayer[data-player="1629029"] .boardAlts');
  await extra.locator("summary").click();
  const menu=extra.getByLabel(/More sportsbooks/);
  await menu.selectOption("DraftKings");
  await extra.getByLabel(/Alternate line for/).selectOption("1");
  const selected=extra.locator(".boardPick");
  await expect(selected).toContainText("15.5");
  await selected.click();
  await page.evaluate(()=>refreshBooks());
  await expect(menu).toHaveValue("DraftKings");
  await expect(selected).toContainText("15.5");
  await expect(selected).toHaveAttribute("aria-pressed","true");
  await page.evaluate(()=>{
    bookEvent.offers=bookEvent.offers.filter(q=>q.line!==15.5);
    refreshBooks();
  });
  await expect(selected).not.toHaveAttribute("aria-pressed","true");
  expect(await page.evaluate(()=>[legs[0].line,!!legStatus(legs[0])])).toEqual([15.5,true]);
});

test("one synchronous slip scan cannot keep an expired price active",async({page})=>{
  await openBoard(page,"NBA");
  const evidence=await page.evaluate(()=>{
    const current=liveBooks();
    legs=[bookedLeg(current[0]),bookedLeg(current[1])];
    const check=unavailableOffer;
    let calls=0;
    try {
      unavailableOffer=(...args)=>{ calls++; return check(...args); };
      renderLegs();
    } finally { unavailableOffer=check; }
    const before=current.length;
    current[0].expiresAt=new Date(Date.now()-1).toISOString();
    return {calls,before,after:liveBooks().length};
  });
  expect(evidence.calls).toBe(evidence.before);
  expect(evidence.after).toBe(evidence.before-1);
});

test("fresh main line leads while delayed prices remain labeled and accessible",async({page})=>{
  const main=await openBoard(page,"NBA");
  await page.evaluate(()=>{
    const game=bookEvent;
    const picks=game.offers.filter(q=>q.player!=="unknown" && q.player!=="expired" && !q.alternate && q.market==="points");
    for(const q of picks){
      Object.assign(q,{book:"FanDuel",bookId:"fanduel",source:"PropLine",updatedAt:new Date(Date.now()-310000).toISOString()});
      game.offers.push({...q,book:"DraftKings",bookId:"draftkings",updatedAt:new Date().toISOString()});
    }
    game.offers=game.offers.filter(q=>!q.alternate);
    refreshBooks();
  });
  const row=page.locator(".boardPlayer").filter({hasText:main.playerName}).first();
  await expect(row.locator(".boardName")).toContainText("DraftKings");
  await row.locator(".boardAlts summary").click();
  await expect(row.locator(".boardAlts .boardPick").first()).toHaveAccessibleName(/Delayed/);
  await expect(row.locator(".boardAlts .boardPick").first()).toBeVisible();
});

test("no-link offers stay selectable for research without displacing a transferable pair",async({page})=>{
  const main=await openBoard(page,"NBA");
  await page.evaluate(()=>{
    const game=bookEvent;
    const picks=game.offers.filter(q=>q.player!=="unknown" && q.player!=="expired" && !q.alternate && q.market==="points");
    for(const q of picks){
      Object.assign(q,{book:"FanDuel",bookId:"fanduel",source:"PropLine",canLink:false});
      game.offers.push({...q,book:"DraftKings",bookId:"draftkings",canLink:true});
    }
    game.offers=game.offers.filter(q=>!q.alternate);
    refreshBooks();
  });
  const row=page.locator(".boardPlayer").filter({hasText:main.playerName}).first();
  await expect(row.locator(".boardName")).toContainText("DraftKings");
  await row.locator(".boardAlts summary").click();
  const over=row.locator('.boardAlts .boardPick[data-side="Over"]');
  await expect(over).toHaveAccessibleName(/No link.*FanDuel/);
  await over.click();
  await expect(page.locator("#transferBook")).toBeHidden();
  expect(await page.evaluate(()=>legs.map(p=>p.bookId))).toEqual(["fanduel"]);
  await checkWidths(page);
});

test("same threshold variants stay distinct and future-dated prices cannot be picked", async ({page}) => {
  const main = await openBoard(page, "NBA");
  const result = await page.evaluate(main => {
    const standard = bookEvent.offers.find(q => q === main || (
      q.player === main.player && q.market === main.market && q.line === main.line && q.side === main.side
    ));
    const alternate = {...standard, alternate:true};
    const milestone = {...alternate, format:"milestone"};
    const ahead = {...standard, line:99.5, updatedAt:new Date(Date.now()+60000).toISOString()};
    bookEvent.offers = [standard, alternate, milestone, ahead];
    const prices = currentOffers({propEvent:bookEvent,id:main.player});
    const exact = bookedLeg(alternate);
    return {
      variants: prices.map(q=>[!!q.alternate,q.format||"standard"]),
      live: liveBooks().length,
      alternateMatches: prices.map(q=>samePick(exact,q)),
      oldSlipMatches: samePick({...exact,alternate:undefined},standard),
    };
  }, main);
  expect(result).toEqual({
    variants:[[false,"standard"],[true,"standard"],[true,"milestone"]],
    live:3,
    alternateMatches:[false,true,false],
    oldSlipMatches:true,
  });
});
