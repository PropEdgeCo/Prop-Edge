const { test, expect } = require("@playwright/test");
test.use({ serviceWorkers: "block" });
const { backtest } = require("../scripts/legacy-control");
const { summarize } = require("../research");
test("rolling predictions use only older observations", () => {
  const v = Array.from({ length: 15 }, (_, i) => i);
  expect(backtest(v)).toEqual({ count: 10, mae: 3, benchmark: 1, estimate: 2 });
  v[0] = null;
  expect(backtest(v)).toBeNull();
  expect(summarize(v.map((x) => ({ stats: { x } }))).x).toEqual({});
});
test("published history, defense, props and parlay", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Explore players" }).click();
  await page.locator("#nflLoad").click();
  await page.locator("#playerSearch").fill("Josh Allen");
  await page
    .locator("#nflResults button")
    .filter({ hasText: "BUF" })
    .first()
    .click();
  await page.locator("#profileTabs").getByText("More").click();
  await page.locator("#profileTabs").getByText("Overview").click();
  await expect(page.locator("#profileBody")).toContainText("/32");
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth + 1,
    ),
  ).toBeTruthy();
  await page.locator("#profileTabs").getByText("Props").click();
  await require("./offers")(page, [{ line: 210, side: "Under" }]);
  await page.locator("[data-market=passing_yards]").click();
  await expect(page.locator("#profileBody")).toContainText("Last 20");
  await expect(page.locator("#profileBody")).toContainText("Walk-forward test");
  await page.getByText("Add Under 210").click();
  await expect(page.locator("#legs")).toContainText("Under 210");
});

test("NBA directory, schedule, full windows and official gamebook", async ({
  page,
}) => {
  // https://statsdmz.nba.com/pdfs/20251021/20251021_GSWLAL_book.pdf
  // Exercise the history-only state independently of automatic line publication.
  await page.route("**/data/nba-lines.html", (r) => r.fulfill({ body: "" }));
  const luka = require("../data/nba/1629029.json");
  expect(luka.find((r) => r[0] === "2025-10-21")).toEqual([
    "2025-10-21",
    "Lakers",
    "Warriors",
    "home",
    43,
    12,
    9,
    2,
    2,
    1,
    3,
    0,
    12,
    17,
    27,
    10,
    7,
    10,
    1,
    -8,
  ]);
  await page.goto("/");
  await page.locator('[data-sport="NBA"]').click();
  await expect(page.locator("#seasonBoard")).toContainText("Kaggle");
  await page.getByRole("button", { name: "Explore players" }).click();
  await page.locator("#browsePlayers").click();
  await page.locator("#morePlayers").click();
  await expect(page.locator("#nflResults button")).toHaveCount(120);
  await page.locator("#historyTeam").selectOption("Lakers");
  await page.locator("#playerSearch").fill("Dončić");
  await page.locator("#nflResults button").filter({ hasText: "Luka" }).click();
  await page.locator("#profileTabs").getByText("More").click();
  await page.locator("#profileTabs").getByText("Overview").click();
  await expect(page.locator("#profileBody")).toContainText("/30");
  await page.locator("#profileTabs").getByText("Props").click();
  await page.locator("[data-market=points_rebounds_assists]").click();
  await page
    .getByText("L15", { exact: true })
    .filter({ visible: true })
    .and(page.locator(".ranges button"))
    .click();
  await expect(page.locator(".bars button")).toHaveCount(15);
  await expect(page.locator(".marketDetail")).toContainText(
    "No sportsbook line",
  );
  const pra = luka.slice(0, 20).map((g) => g[4] + g[5] + g[6]);
  expect(
    await page.evaluate(
      () =>
        grades(
          selectedProfile.nflData.games.slice(0, 20),
          "points_rebounds_assists",
          40.5,
        ).Over,
    ),
  ).toBe(pra.filter((v) => v > 40.5).length);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth + 1,
    ),
  ).toBeTruthy();
});
