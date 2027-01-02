const { test, expect } = require("@playwright/test");

test.use({serviceWorkers:"block", reducedMotion:"reduce"});
test("Matchday filters by position and exact current offers without dropping the historical roster", async ({page, hasTouch}) => {
  const press = locator => hasTouch ? locator.tap() : locator.click();
  await page.route("**/*", route => new URL(route.request().url()).hostname === "127.0.0.1"
    ? route.continue() : route.abort());
  const date = new Date().toLocaleDateString("sv-SE", {timeZone:"America/New_York"});
  await page.route("**/data/nfl/board.json", route => route.fulfill({json:[[date,"CHI","BUF",null,null,"20:15"]]}));
  await page.route("**/data/*-lines.html", route => route.fulfill({body:""}));
  await page.goto("/");
  await press(page.locator(".previewGame").first());
  const matchup = page.locator("#matchdayGame");
  const player = matchup.getByRole("button",{name:/Josh Allen/});
  await expect(player).toBeVisible();
  await press(matchup.getByText("Player filters",{exact:true}));
  const position = matchup.getByLabel("Matchup position");
  await position.selectOption("QB");
  await expect(player).toBeVisible();
  await page.evaluate(date => {
    const now = Date.now();
    bookEvent = {id:"fixture", league:"NFL", date, away:"CHI", home:"BUF",
      startsAt:new Date(now+60*60000).toISOString(), offers:[
        {player:"00-0034857", team:"BUF", event:"fixture", market:"passing_yards",
          updatedAt:new Date(now-1000).toISOString(), expiresAt:new Date(now+60000).toISOString()},
      ],
    };
  }, date);
  const lines = matchup.getByLabel("With current lines", {exact:true});
  await lines.check();
  await expect(matchup.locator(".matchdayPlayer")).toHaveCount(1);
  await expect(player).toBeVisible();
  await page.evaluate(() => {
    bookEvent.offers[0].expiresAt = new Date(Date.now()-1).toISOString();
    matchday.refreshLines();
  });
  await expect(matchup.getByText("No current lines in this view")).toBeVisible();
  await lines.uncheck();
  await expect(player).toBeVisible();
  await press(player);
  await expect(page.locator("#profile .barScroll")).toBeVisible();
  await expect(page.locator("#profile .barScroll button").first()).toHaveAttribute("aria-label", /pass attempts/);
  await page.goBack();
  await expect(position).toHaveValue("QB");
  await expect(player).toBeVisible();
});
