const { test, expect } = require("@playwright/test");

test.use({ serviceWorkers: "block", reducedMotion: "reduce" });
test.beforeEach(async ({ page }) => {
  await page.route("**/*", route => new URL(route.request().url()).hostname === "127.0.0.1"
    ? route.continue() : route.abort());
  await page.clock.setFixedTime(new Date("2027-01-02T16:00:00Z"));
  await page.route("**/data/nfl/board.json", route => route.fulfill({
    json: [["2027-01-02", "WAS", "JAX", null, null, "16:30"]],
  }));
});

test("Matchday and player profiles show the exact NFL matchup designation", async ({ page, hasTouch }) => {
  const press = locator => hasTouch ? locator.tap() : locator.click();
  let report = {
    league: "NFL", week: 17, published: "2027-01-02T07:01:10Z",
    reports: [
      { id: "00-0034675", name: "Jessie Bates", team: "JAX", away: "WAS",
        home: "JAX", date: "2027-01-02", status: "Questionable" },
      { id: "00-0000001", name: "Other matchup", team: "KC", away: "KC",
        home: "LAC", date: "2027-01-02", status: "Out" },
    ],
  };
  await page.route("**/data/nfl/injuries.json", route => route.fulfill({ json: report }));
  await page.goto("/");
  await press(page.locator(".previewGame").first());
  const matchup = page.locator("#matchdayGame");
  const panel = matchup.locator(".matchupReports");
  await expect(panel.locator("summary")).toContainText("1 reported");
  await press(panel.locator("summary"));
  await expect(panel.locator(".reportRows > div")).toHaveCount(1);
  await expect(panel).toContainText("nflverse");
  await matchup.getByRole("searchbox").fill("Jessie Bates");
  await expect(matchup.locator(".injuryTag")).toHaveText("Questionable");
  await press(matchup.getByRole("button", { name: /Jessie Bates/ }));
  await expect(page.locator("#profileHero .injuryTag")).toHaveText("Questionable");
  await expect(page.locator("#profileReports summary")).toContainText("Questionable");
  report = {...report, reports: []};
  await page.evaluate(() => checkReports(true));
  await expect(page.locator("#profileHero .injuryTag")).toHaveCount(0);
  await expect(page.locator("#profileReports summary")).toContainText("Status unverified");
});

test("NBA stays unverified and an old NFL release reports its stale timestamp", async ({page, hasTouch}) => {
  const press = locator => hasTouch ? locator.tap() : locator.click();
  await page.route("**/data/nfl/injuries.json", route => route.fulfill({
    json: { league:"NFL", week:17, published:"2026-12-31T07:00:00Z", reports:[] },
  }));
  await page.route("**/data/nba/board.json", route => route.fulfill({
    json: [["2027-01-02", "Celtics", "Lakers", null, null, "19:30"]],
  }));
  await page.goto("/");
  await press(page.locator(".previewGame").first());
  const report = page.locator("#matchdayGame .matchupReports");
  await expect(report.locator("summary")).toContainText("Report stale");
  await expect(report.locator("time")).toHaveAttribute("datetime", "2026-12-31T07:00:00.000Z");
  await press(page.locator("#nbaLoad"));
  await press(page.locator(".previewGame").filter({hasText:"Lakers"}));
  await expect(report.locator("summary")).toContainText("Status unverified");
  await expect(report.getByText("NBA injury report")).toHaveAttribute("href",
    "https://www.nba.com/players/injury-report");
  await expect(report.locator(".reportRows")).toHaveCount(0);
});

test("a failed injury download shows feed unavailable and keeps matchup research", async ({page, hasTouch}) => {
  const press = locator => hasTouch ? locator.tap() : locator.click();
  await page.route("**/data/nfl/injuries.json", route => route.fulfill({ status: 503 }));
  await page.goto("/");
  await press(page.locator(".previewGame").first());
  const matchup = page.locator("#matchdayGame");
  await expect(matchup.locator(".matchupReports summary")).toContainText("Feed unavailable");
  await expect(matchup.locator(".matchdayPlayer").first()).toBeVisible();
});
