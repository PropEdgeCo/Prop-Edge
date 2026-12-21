const { test, expect } = require("@playwright/test");
test.use({ serviceWorkers: "block" });
async function board(page, league) {
  await page.goto("/");
  if (league === "NBA") await page.click("#nbaLoad");
  await page.click(".slip");
  await page.evaluate(async (league) => {
    await loadBooks();
    const nba = league === "NBA";
    const now = Date.now(),
      start = new Date(now + 86400000);
    const game = {
      league,
      id: "fixture",
      date: start.toLocaleDateString("sv-SE", { timeZone: "America/New_York" }),
      startsAt: start.toISOString(),
      away: nba ? "Bulls" : "CHI",
      home: nba ? "Lakers" : "BUF",
    };
    const roster = await localJSON(nba ? "nba/index" : "nfl/roster");
    builderRoster.remember(league, roster);
    const player = roster.players.find(
      (p) => p.id === (nba ? "1629029" : "00-0034857"),
    );
    const offer = {
      league,
      event: game.id,
      player: player.id,
      team: game.home,
      playerName: player.name,
      book: "Fixture",
      bookId: "fixture",
      price: -110,
      line: 20.5,
      side: "Over",
      alternate: false,
      updatedAt: new Date(now - 120000).toISOString(),
      expiresAt: new Date(now + 300000).toISOString(),
    };
    const keys = nba
      ? [
          "points",
          "rebounds",
          "assists",
          "steals",
          "points_assists",
          "double_double",
          "points_q1",
        ]
      : [
          "passing_yards",
          "rushing_yards",
          "anytime_td",
          "passing_rushing_yards",
        ];
    game.offers = keys.map((market) => ({ ...offer, market }));
    game.offers.push(
      { ...game.offers[0], alternate: true, line: 21.5 },
      { ...game.offers[0], player: "other", playerName: "Unknown role" },
      {
        ...game.offers[0],
        player: "old",
        playerName: "Expired player",
        expiresAt: new Date(now - 60000).toISOString(),
      },
      {
        ...game.offers[0],
        team: game.away,
        player: "away",
        playerName: "Away player",
      },
    );
    bookEvent = game;
    // Keep the test event available when the profile refreshes its lines.
    loadBooks = async () => game;
    selectMatch(game);
  }, league);
  await page.locator(".byPlayer").click();
}

test("verified position and provider category mappings", async ({ page }) => {
  const { markets } = await import("../worker/catalog.mjs");
  await page.goto("/");
  const result = await page.evaluate((markets) => {
    const failures = [];
    for (const league of Object.keys(markets)) {
      for (const market of Object.values(markets[league])) {
        const name = builderRoster.category(market, league);
        if (name === "Other" || name === "Team defense") failures.push(market);
        for (const period of ["q1", "q2", "q3", "q4", "h1", "h2"])
          if (builderRoster.category(market + "_" + period, league) !== name)
            failures.push(market + period);
      }
    }
    const cases = {
      QB: "QB",
      RB: "RB FB",
      WR: "WR",
      TE: "TE",
      OL: "OL C LG LT RG RT",
      DL: "DL DT LDT RDT NT DE",
      EDGE: "EDGE LDE RDE",
      LB: "LB SLB WLB LILB RILB MLB",
      CB: "CB RCB LCB NB",
      S: "S FS SS",
      DB: "DB",
      K: "K PK",
      P: "P",
      KR: "KR",
      PR: "PR",
      LS: "LS",
      H: "H",
      Other: "unknown",
    };
    for (const [position, raw] of Object.entries(cases))
      for (const value of raw.split(" "))
        if (!builderRoster.group({ position: value }, "NFL", { position }))
          failures.push(value);
    if (builderRoster.category("team_defense", "NFL") !== "Team defense")
      failures.push("D/ST");
    if (
      !builderRoster.group(
        { position: "WR", depth: [["Special", "KR", 1]] },
        "NFL",
        { unit: "Special Teams", position: "KR" },
      )
    )
      failures.push("secondary");
    if (
      !builderRoster.group({ position: "guard / forward" }, "NBA", {
        position: "Forward",
      })
    )
      failures.push("dual");
    return failures;
  }, markets);
  expect(result).toEqual([]);
});
for (const league of ["NFL", "NBA"])
  test(
    league + " team, position, availability, alternate and return",
    async ({ page }) => {
      await board(page, league);
      const lab = page.locator("#builderLab"),
        teams = page.locator(".slateTeams button"),
        cards = lab.locator(".guidedPlayer");
      const nba = league === "NBA";
      const check = async () =>
        expect(
          await page.evaluate(
            () => document.documentElement.scrollWidth - innerWidth,
          ),
        ).toBeLessThanOrEqual(0);
      await expect(cards).toHaveCount(4);
      await teams.first().click();
      await expect(cards).toHaveText(/Away player/);
      await teams.last().click();
      await expect(cards).toHaveCount(3);
      await lab.getByLabel("Current props only").check();
      await expect(cards).toHaveCount(2);
      const position = lab.getByLabel("Player position");
      await position.selectOption("Other");
      await expect(cards).toHaveText(/Unknown role/);
      if (!nba) await lab.getByLabel("Player unit").selectOption("Offense");
      await position.selectOption(nba ? "Guard" : "QB");
      await expect(cards).toHaveCount(1);
      await lab
        .getByLabel("Search matchup players")
        .fill(nba ? "luka" : "allen");
      for (const width of [320, 390, 430, 820, 1440]) {
        await page.setViewportSize({ width, height: 860 });
        await check();
      }
      await cards.press("Enter");
      const category = lab.getByLabel("Market category");
      for (const name of nba
        ? [
            "Scoring",
            "Rebounds",
            "Assists",
            "Defense",
            "Combinations",
            "Milestones",
          ]
        : ["Passing", "Rushing", "Touchdowns", "Combinations"]) {
        await category.selectOption(name);
        await expect(lab.locator(".guidedStat").first()).toBeVisible();
      }
      await category.selectOption("Alternate lines");
      await expect(lab.locator(".tapOffer")).toContainText("21.5");
      for (const width of [1440, 820, 430, 390, 320]) {
        await page.setViewportSize({ width, height: 860 });
        await check();
      }
      await lab.locator(".tapOffer").click();
      await lab
        .getByRole("button", { name: /View player profile for/ })
        .click();
      await page.locator(".returnToBuilder").first().click();
      await expect(category).toHaveValue("Alternate lines");
      await lab.getByText("‹ All players").click();
      await expect(position).toHaveValue(nba ? "Guard" : "QB");
      await expect(lab.getByLabel("Search matchup players")).toHaveValue(
        nba ? "luka" : "allen",
      );
      await expect(cards).toHaveCount(1);
      await expect(teams.last()).toHaveAttribute("aria-pressed", "true");
      await expect(page.locator("#slipSize")).toHaveText("1");
    },
  );

for (const league of ["NFL", "NBA"]) {
  test(
    league + " book shortcuts preserve the displayed threshold and slip",
    async ({ page }) => {
      await page.setViewportSize({ width: 320, height: 760 });
      await board(page, league);
      await page.evaluate(() => {
        const base = bookEvent.offers[0];
        for (const book of [
          "FanDuel",
          "DraftKings",
          "theScore Bet",
          "Archived",
        ]) {
          const q = {
            ...base,
            book,
            bookId: book.toLowerCase().replaceAll(" ", ""),
            line: 19.5,
          };
          if (book === "Archived")
            q.expiresAt = new Date(Date.now() - 1000).toISOString();
          bookEvent.offers.push(q, { ...q, line: 21.5, alternate: true });
        }
        refreshBooks();
      });
      const lab = page.locator("#builderLab");
      await lab
        .locator(".guidedPlayer")
        .filter({ hasText: /Allen|Luka/ })
        .click();
      await lab
        .getByLabel("Select stat")
        .selectOption(league === "NFL" ? "passing_yards" : "points");
      const fan = lab.locator(".fdFilter");
      await expect(fan).toHaveText("FanDuel · 1 market");
      await fan.click();
      await expect(lab.locator(".tapOffer").first()).toHaveAccessibleName(
        /FanDuel/,
      );
      await expect(
        lab.getByLabel("Select stat").locator("optgroup option"),
      ).toHaveCount(1);
      await fan.click();
      await lab
        .getByLabel("Select stat")
        .selectOption(league === "NFL" ? "passing_yards" : "points");
      await expect(lab.locator(".bookSummary")).toContainText(
        "4 current books · 1 expired",
      );
      await expect(lab.locator(".switchBook")).toHaveText([
        "FanDuel",
        "DraftKings",
        "theScore Bet",
      ]);
      const menu = lab.getByLabel(/Sportsbook for/);
      await expect(menu.locator("option")).toHaveCount(5);
      await menu.selectOption("Fixture");
      await lab.getByLabel(/Line for/).selectOption("21.5");
      await lab
        .getByRole("button", { name: "DraftKings", exact: true })
        .click();
      await expect(menu).toHaveValue("DraftKings");
      await expect(lab.locator(".tapOffer")).toContainText("21.5");
      await expect(page.locator("#slipSize")).toHaveText("0");
      await lab.locator(".tapOffer").click();
      await lab.getByRole("button", { name: "FanDuel", exact: true }).click();
      expect(
        await page.evaluate(() => legs.map((l) => [l.book, l.line])),
      ).toEqual([["DraftKings", 21.5]]);
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
      ).toBeLessThanOrEqual(320);
      await lab
        .getByRole("button", { name: /View player profile for/ })
        .click();
      await expect(
        page.locator(".marketDetail .gradeLine").first(),
      ).toContainText("FanDuel · Over 21.5");
    },
  );
}

test("EHR follows the selected threshold from builder to profile without adding a leg", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 770 });
  // Exercise the withheld state even after the points model qualifies.
  await page.route("**/data/ehr-v2/nba.json*",route=>{
    const json=structuredClone(require("../data/ehr-v2/nba.json"));
    json.markets.points.released=false;
    return route.fulfill({json});
  });
  await board(page, "NBA");
  const lab = page.locator("#builderLab");
  await lab.locator(".guidedPlayer").filter({ hasText: "Luka" }).click();
  await lab.getByLabel("Select stat").selectOption("points");
  const games = require("../data/nba/1629029.json");
  const dialog = page.locator("#ehrDialog");
  for (const cut of [20.5, 21.5]) {
    await lab.getByLabel("Line for Points").selectOption(String(cut));
    const trigger = lab.locator(".ehrPick");
    await expect(trigger).toHaveAccessibleName(new RegExp("Over " + cut));
    await trigger.click();
    await expect(dialog).toContainText("EHR — Unavailable");
    await expect(dialog).toContainText("Historical hits · Over " + cut);
    await expect(dialog.locator(".linePair").first().locator("b")).toHaveText(["—",String(cut)]);
    await expect(dialog.locator(".lineGap")).toHaveCount(0);
    await expect(dialog).toContainText("model checks did not pass");
    await expect(dialog.locator("dt")).toHaveText(["L5", "L10", "L15"]);
    for (const [i, n] of [5, 10, 15].entries()) {
      const values = games
        .slice(0, n)
        .map((g) => g[4])
        .filter(Number.isFinite);
      await expect(dialog.locator("dd").nth(i)).toHaveText(
        values.filter((x) => x > cut).length + "/" + values.length,
      );
    }
    await expect(dialog).toContainText("Season ·");
    expect(
      await dialog.evaluate((d) => d.scrollWidth - d.clientWidth),
    ).toBeLessThanOrEqual(1);
    await dialog.getByRole("button", { name: "Close" }).click();
  }
  await expect(page.locator("#slipSize")).toHaveText("0");
  await lab.getByRole("button", { name: /View player profile for/ }).click();
  await expect(
    page
      .locator("#profile .tapLines .ehrPick")
      .filter({ hasText: "EHR" })
      .first(),
  ).toBeVisible();
  await expect(
    page.locator("#profile .tapLines details[open] .ehrPick").first(),
  ).toHaveAccessibleName(/Over 21.5/);
  await page.locator(".marketDetail .ehrPick").first().click();
  await expect(dialog).toContainText("Historical hits · Over 21.5");
  await dialog.locator(".ehrLink").click();
  await expect(dialog.getByLabel("EHR sport and market")).toHaveValue(
    "nba/points",
  );
});

for (const league of ["NFL", "NBA"])
  test(
    league + " every catalog market exposes its exact line and EHR control",
    async ({ page }) => {
      const { markets, binary } = await import("../worker/catalog.mjs");
      const keys = [...new Set(Object.values(markets[league]))];
      await page.setViewportSize({ width: 320, height: 700 });
      await board(page, league);
      const totals = await page.evaluate(
        ({ keys, binary }) => {
          const template = bookEvent.offers[0];
          const quotes = [];
          for (const market of keys) {
            const options = binary.includes(market)
              ? [{ format: "binary", line: 0.5 }]
              : [{ line: 10.5 }, { alternate: true, line: 11.5 }];
            for (const side of ["Over", "Under"])
              for (const option of options)
                quotes.push({ ...template, market, side, ...option });
          }
          quotes.push({
            ...template,
            market: keys[0] + "_q1",
            format: "milestone",
            line: 4.5,
            alternate: true,
          });
          bookEvent.offers = quotes;
          const root = document.querySelector("#builderLab");
          builderRoster.switchTeam(chosenGame, template.team);
          root.querySelector(".guidedPlayer").click();
          const select = (el, value) => {
            el.value = value;
            el.dispatchEvent(new Event("change"));
          };
          const seen = new Set();
          for (const market of new Set(quotes.map((q) => q.market))) {
            select(root.querySelector('[aria-label="Select stat"]'), market);
            for (const line of new Set(
              quotes.filter((q) => q.market === market).map((q) => q.line),
            )) {
              select(root.querySelector(".tapLines .search"), String(line));
              for (const button of root.querySelectorAll(".tapOffer")) {
                const q = button.quote,
                  link = button.parentElement.querySelector(".ehrPick");
                if (
                  !link?.offsetWidth ||
                  !button.offsetWidth ||
                  q.line !== line ||
                  q.market !== market ||
                  !link.getAttribute("aria-label").includes(pickLabel(q)) ||
                  !button.innerText.includes(pickLabel(q))
                )
                  throw Error(market);
                seen.add(q);
              }
              if (document.documentElement.scrollWidth > 320)
                throw Error("overflow " + market);
            }
          }
          return [seen.size, quotes.length];
        },
        { keys, binary: [...binary] },
      );
      expect(totals[0]).toBe(totals[1]);
    },
  );

for (const league of ["NFL", "NBA"]) {
  test(league + " common props stay first across shuffled feeds and alternate research", async ({ page }) => {
    const nba = league === "NBA";
    const priority = nba
      ? ["points", "rebounds", "assists", "points_rebounds_assists", "threes"]
      : ["passing_yards", "rushing_yards", "passing_tds", "completions", "attempts"];
    const secondary = nba ? "points_q1" : "passing_yards_q1";
    await board(page, league);
    await page.evaluate(({ priority, secondary }) => {
      const base = bookEvent.offers[0];
      for (const market of [...priority, secondary])
        if (!bookEvent.offers.some(q => q.market === market))
          bookEvent.offers.push({ ...base, market });
      bookEvent.offers.reverse();
      drawBooks(document.querySelector("#builderLab"), liveBooks());
    }, { priority, secondary });

    const lab = page.locator("#builderLab");
    await lab.locator(".guidedPlayer").filter({ hasText: /Allen|Luka/ }).click();
    const stat = lab.getByLabel("Select stat");
    const line = lab.getByLabel(/^Line for /);
    await expect(stat).toHaveValue(priority[0]);
    const chips = lab.locator(".guidedStats .guidedStat");
    expect(await chips.evaluateAll(buttons => buttons.slice(0, 5).map(b => b.dataset.builderMarket))).toEqual(priority);
    await line.selectOption("21.5");
    await lab.getByRole("button", {name:"All props", exact:true}).click();
    const search = lab.getByLabel("Search available props");
    await search.fill("Q1");
    await lab.locator('.marketMatches [data-builder-market="' + secondary + '"]').click();
    await expect(stat).toHaveValue(secondary);
    await chips.first().click();
    await expect(line).toHaveValue("21.5");
    await expect(page.locator("#slipSize")).toHaveText("0");
    await lab.locator(".tapOffer").click();
    await page.evaluate(() => {
      bookEvent.offers.reverse();
      refreshBooks();
    });
    await expect(stat).toHaveValue(priority[0]);
    await expect(line).toHaveValue("21.5");
    await expect(lab.locator(".tapOffer")).toHaveAttribute("aria-pressed", "true");
    expect(await page.evaluate(() => legs.map(p => [p.market,p.side,p.line]))).toEqual([[priority[0], "Over", 21.5]]);
  });
}
