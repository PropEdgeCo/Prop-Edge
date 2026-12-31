const { test, expect } = require("@playwright/test");
const offers = require("./offers");
async function findPlayer(page) {
  await page.goto("/");
  await page.locator("#homeSearch").fill("Josh Allen");
  await page
    .locator("#homeMatches button")
    .filter({ hasText: "BUF" })
    .first()
    .click();
  await expect(
    page.locator("#profile.active #profileTabs button").first(),
  ).toHaveText("Props");
  await expect(page.locator("#profileTabs button").first()).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(
    page.locator("#profile img, #bioPanel"),
  ).toHaveCount(0);
}
async function fits(page) {
  expect(
    await page.evaluate(() =>
      [
        document.documentElement,
        ...document.querySelectorAll(
          "#profile,.marketDetail,.propColumns,.bars,.barScroll,.ranges,.featureLinks,.quick",
        ),
      ]
        .filter((e) => e.scrollWidth > e.clientWidth + 1)
        .map((e) => e.id || e.className),
    ),
  ).toEqual([]);
}
test.describe("empty line snapshot", () => {
test.use({ serviceWorkers: "block" }); // Keep the mocked response visible to WebKit.
for (const width of [320, 390, 1280]) {
  test("search to main and alternate lines at " + width, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 320 ? 568 : 844 });
    // Published NFL snapshots change independently of the no-offers fixture.
    await page.route("**/data/nfl-lines.html",r=>r.fulfill({contentType:"text/html",body:""}));
    await findPlayer(page);
    await expect(page.locator(".marketTitle")).toContainText("no book lines");
    await expect(page.locator(".researchStage .history")).toBeVisible();
    await expect(page.locator(".researchStage .researchCounts")).toHaveCount(0);
    await fits(page);
    const logs = await page.evaluate(() =>
      selectedProfile.nflData.games
        .filter((g) => g.season_type === "REG")
        .map((g) => g.stats.passing_yards),
    );
    const threshold = logs[0],
      alt = threshold + 0.5;
    await offers(page, [
      { line: threshold },
      { line: threshold, price: -105 },
      { line: alt, alternate: true, book: "Fixture 0" },
      { line: alt, market: "new_test_stat" },
    ]);
    const row = page.locator('[data-market="passing_yards"]');
    await expect(row).toHaveCount(1);
    await expect(page.locator('[data-market="new_test_stat"]')).toHaveCount(1);
    await expect(row.locator("strong")).toHaveText(
      [5, 10, 15].map((n) => {
        const a = logs.slice(0, n).filter(Number.isFinite);
        return a.filter((v) => v > threshold).length + "/" + a.length;
      }),
    );
    await row.click();
    const chart = page.locator(".marketDetail");
    await expect(chart.locator(".bars button")).toHaveCount(5);
    await chart.locator(".bars button").last().click();
    await expect(chart.locator(".history small")).toContainText("Push");
    await chart.locator("summary").first().click();
    const second = page.getByLabel("Compare with");
    await expect(
      second.locator("optgroup[label='Alternate lines'] option"),
    ).toHaveCount(1);
    await second.selectOption("1");
    await expect(chart.locator(".changeNote")).toContainText("Same line");
    await expect(chart.locator(".changed")).toHaveCount(0);
    await second.selectOption("2");
    await expect(chart.locator(".changeNote")).toContainText("Different line");
    await expect(chart.locator(".changed").last()).toHaveAttribute(
      "aria-label",
      /Push → Under/,
    );
    await fits(page);
    for (const n of [10, 15]) {
      await chart
        .locator(".ranges")
        .getByText("L" + n, { exact: true })
        .click();
      await expect(chart.locator(".bars button")).toHaveCount(n);
      await expect(chart.locator(".changed")).toHaveCount(
        logs.slice(0, n).filter((v) => v === threshold).length,
      );
      await expect(chart.locator(".gradeLine").first()).toContainText("/ " + n);
    }
    await page.getByLabel("Reference line").selectOption("2");
    await expect(row.locator("span").nth(1)).toHaveText(String(alt));
    await expect(chart.locator(".Push")).toHaveCount(0);
    await chart.locator(".ranges").getByText("Season", { exact: true }).click();
    await fits(page);
    await page.locator("[data-market=rushing_yards]").click();
    await expect(page.locator(".history")).toHaveCount(1);
    await expect(page.locator(".marketDetail")).toContainText(
      "No sportsbook line",
    );
  });
}
});
test("exclude expired, missing and unrelated quotes", async ({ page }) => {
  await findPlayer(page);
  await offers(page, [
    { line: 220, expiresAt: "2000-01-01T00:00:00Z" },
    { line: null },
    { line: 210, event: "other" },
    { line: 215, player: "other" },
    { line: 225, price: null },
  ]);
  await page.locator("[data-market=passing_yards]").click();
  await expect(page.locator(".marketDetail")).toContainText(
    "No sportsbook line",
  );
  await expect(page.locator(".marketDetail select,.pickButtons")).toHaveCount(
    0,
  );
});
test("Back returns to the same long roster and scroll offset", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 680 });
  await page.goto("/");
  await page.locator(".quick [data-page=research]").click();
  await page.selectOption("#historyTeam", "SF");
  await page.locator("#roleTabs").getByText("Active").click();
  await page.selectOption("#rosterSort", "number");
  const row = page.locator("#nflResults button").nth(23);
  await row.evaluate((e) => e.scrollIntoView({ block: "center" }));
  const offset = await page.evaluate(() => scrollY);
  expect(offset).toBeGreaterThan(200);
  await row.click();
  await page.locator("#profileBack").click();
  await expect(page.locator("#rosterSort")).toHaveValue("number");
  await expect(page.locator("#historyTeam")).toHaveValue("SF");
  await expect(page.locator("#roleTabs [aria-pressed=true]")).toHaveText(
    "Active",
  );
  await expect.poll(() => page.evaluate(() => scrollY)).toBe(offset);
});
