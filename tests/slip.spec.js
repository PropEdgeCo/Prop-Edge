const { test, expect } = require("@playwright/test");
test.use({ serviceWorkers: "block" });
const destination = require("../book-links");
// Provider documentation example, parsed locally. No requests to any sportsbook.
const selection =
  "https://sportsbook.fanduel.com/addToBetslip?marketId=42.448600011&selectionId=29165";
const ids = { selection, selectionId: "29165" };
test("accept only supplied FanDuel destinations for the corresponding selection", () => {
  expect(destination("fanduel", ids)).toEqual({
    kind: "selection",
    url: selection,
  });
  expect(destination("another", ids)).toBeNull();
  for (const invalid of [
    { ...ids, selectionId: "2" },
    { ...ids, marketId: "4.2" },
    { selection },
    { ...ids, selection: selection + "&selectionId=29165" },
    { ...ids, selection: selection.replace("https:", "http:") },
    { ...ids, selection: selection.replace(".com/", ".com.invalid/") },
    { ...ids, selection: selection + "#fragment" },
  ])
    expect(destination("fanduel", invalid)).toBeNull();
});
test("review two picks, edit an alternate and block stale or changed destinations", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 610 });
  await page.goto("/");
  await page.locator(".slip").click();
  await page.evaluate(async (ids) => {
    await loadBooks();
    const event = "fixture",
      date = new Date(Date.now() + 3600000).toISOString();
    const quote = {
      player: "fixture",
      playerName: "Test player",
      market: "passing_yards",
      team: "BUF",
      event,
      book: "FanDuel",
      bookId: "fanduel",
      side: "Over",
      line: 210,
      price: -110,
      expiresAt: new Date(Date.now() + 120000).toISOString(),
      updatedAt: new Date().toISOString(),
      destination: fanDuelDestination("fanduel", ids),
    };
    bookEvent = {
      id: event,
      away: "CHI",
      home: "BUF",
      date: date.slice(0, 10),
      startsAt: date,
      offers: [
        quote,
        { ...quote, line: 220, price: 130, alternate: true, destination: null },
        { ...quote, market: "rushing_yards", line: 25, destination: null },
      ],
    };
    refreshBooks();
  }, ids);
  const lab = page.locator("#builderLab");
  await page.evaluate(() =>
    selectMatch(
      { league: "NFL", away: "CHI", home: "BUF", date: bookEvent.date },
      bookEvent.date,
    ),
  );
  await page.locator(".byPlayer").click();
  await lab.getByLabel("Select stat").selectOption("passing_yards");
  await lab.locator(".tapOffer").first().click();
  await lab.getByLabel("Select stat").selectOption("rushing_yards");
  await lab.locator(".tapOffer").first().click();
  await page.locator("#reviewPicks").click();
  const slip = page.locator("#legs");
  await expect(page.locator("#parlayGames")).toBeHidden();
  await expect(lab).toBeHidden();
  await expect(slip.locator(".leg")).toHaveCount(2);
  await page.getByRole("button", { name: /Continue building/ }).click();
  await expect(lab).toBeVisible();
  await expect(lab.getByLabel("Select player")).toHaveValue("fixture");
  await expect(lab.getByLabel("Select stat")).toHaveValue("rushing_yards");
  await expect(slip.locator(".leg")).toHaveCount(2);
  await page.locator("#reviewPicks").click();
  await expect(lab).toBeHidden();
  await expect(slip).toContainText("Same game");
  await expect(slip.locator(".leg")).toHaveCount(2);
  await expect(slip.locator("a")).toHaveCount(1);
  await expect(slip.locator("a")).toHaveAttribute("href", selection);
  await expect(slip.locator("a")).toContainText("one pick");
  await expect(page.locator("#slipTools")).toContainText(
    "full-slip link unavailable",
  );
  expect(
    await page.evaluate(() => localStorage.getItem("prop-edge.draft")),
  ).not.toContain("https:");
  await page.evaluate(() => {
    bookEvent.offers[0].price = -120;
    refreshBooks();
  });
  await expect(slip.locator("a")).toHaveCount(0);
  await expect(slip).toContainText("Price changed · review");
  await page.evaluate(() => {
    bookEvent.offers[0].line = 215;
    refreshBooks();
  });
  await expect(slip).toContainText("Line unavailable · review alternatives");
  await expect(slip.locator("a")).toHaveCount(0);
  await expect(slip.locator(".leg")).toHaveCount(2);
  const edit = slip.locator(".editPick").first();
  await edit.locator("summary").click();
  await edit.locator("select").selectOption("1");
  await expect(slip.locator(".leg").first()).toContainText("Over 210");
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(320);
  await edit.getByText("Replace pick").click();
  await expect(slip.locator(".leg").first()).toContainText("Over 220");
  await expect(slip.locator(".leg").last()).toContainText("Over 25");
  await page.evaluate(() => {
    legs[0].expiresAt = new Date(0).toISOString();
    legs.push({ ...legs[1] });
    renderLegs();
  });
  await expect(slip).toContainText("Duplicate picks");
  await expect(slip).toContainText("Stale");
  await page.evaluate(() => {
    legs[2].event = "another";
    legs[2].matchup = "Other game";
    legs.splice(0, 1);
    renderLegs();
  });
  await expect(slip).not.toContainText("Duplicate picks");
  await expect(slip).not.toContainText("Same game");
  await expect(slip).toContainText("Offer unavailable");
  expect((await page.evaluate(() => pickText())).split("\n")).toHaveLength(2);
});

test("one destination cannot represent two lines in the rendered NFL card", async ({
  page,
}) => {
  const { normalizeEvent, renderCard } =
    await import("../scripts/prop-pilot.mjs");
  const now = Date.now();
  const stamp = (ms) => new Date(now + ms).toISOString();
  const date = new Date(now + 3600000).toLocaleDateString("sv-SE", {
    timeZone: "America/New_York",
  });
  const event = {
    id: "f".repeat(32),
    sport_key: "americanfootball_nfl",
    commence_time: stamp(3600000),
    away_team: "Chicago Bears",
    home_team: "Buffalo Bills",
  };
  const p = {
    id: "fixture",
    name: "Test player",
    week: 1,
    confirmed: true,
    last_recorded_team: "BUF",
  };
  const roster = { week: 1, players: [p] },
    fixtures = [[date, "CHI", "BUF"]];
  const outcome = {
    name: "Over",
    point: 225.5,
    price: -110,
    description: p.name,
    link: selection,
    sid: ids.selectionId,
  };
  const market = {
    key: "player_pass_yds",
    last_update: stamp(-1000),
    outcomes: [outcome],
  };
  const payload = {
    ...event,
    bookmakers: [{ title: "FanDuel", key: "fanduel", markets: [market] }],
  };
  const render = () =>
    renderCard(normalizeEvent(event, payload, fixtures, roster, now));
  const html = render();
  expect(html).toContain("data-links");
  market.outcomes.push({ ...outcome, point: 230.5 });
  expect(render()).not.toContain("data-links");
  // Install the entire fixture before startup. A pending homepage roster
  // request is shared with readBooks, so replacing fetch afterward is racy.
  await page.route("**/data/nfl-lines.html", (route) =>
    route.fulfill({ contentType: "text/html", body: html }),
  );
  await page.route("**/data/nfl/roster.json", (route) =>
    route.fulfill({ json: roster }),
  );
  await page.route("**/data/nfl/context.json", (route) =>
    route.fulfill({ json: { fixtures } }),
  );
  await page.goto("/");
  const result = await page.evaluate(
    async () => (await readBooks()).offers[0].destination,
  );
  expect(result).toEqual({ kind: "selection", url: selection });
});

test("restores an unpriced research pick and keeps only the latest repeated market", async ({page}) => {
  await page.addInitScript(() => {
    const pick = {
      name: "Josh Allen · Passing yards", mean: null, playerId: "NFL-00-0034857",
      market: "passing_yards", event: "fixture", side: "Over", book: null, price: null,
    };
    localStorage.setItem("prop-edge.draft", JSON.stringify([
      {...pick, line: 210.5}, {...pick, line: 220.5},
    ]));
  });
  await page.goto("/");
  await page.locator(".slip").click();
  await page.locator("#reviewPicks").click();
  await expect(page.locator("#legs .leg")).toHaveCount(1);
  await expect(page.locator("#legs")).toContainText("220.5");
  await expect(page.locator("#legs")).toContainText("No verified sportsbook offer");
});
