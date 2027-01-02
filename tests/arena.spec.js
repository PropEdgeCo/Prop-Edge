const { test, expect } = require("@playwright/test");
test("Real photographs and pulse cards open the matching historical charts", async ({
  page,
}) => {
  await page.goto("/");
  for (const [league, name, market] of [
    ["NFL", "Josh Allen", "passing_yards"],
    ["NBA", "Luka Doncic", "points"],
  ]) {
    await page.locator('[data-sport="' + league + '"]').click();
    await expect(page.locator("#home .arenaPhoto, #home .byline")).toHaveCount(0);
    await expect(page.locator("#home h1")).toContainText(league);
    await expect(page.locator("#home .matchdayHeading")).toBeInViewport();
    const card = page.locator(".pulseCard").filter({ hasText: name });
    await expect(card).toBeVisible();
    await expect
      .poll(() => card.locator("img").evaluate((img) => img.naturalWidth))
      .toBeGreaterThan(0);
    await card.click();
    await expect(page.locator("#profileHero h1")).toHaveText(
      name.toUpperCase(),
    );
    await expect(page.locator("#profileTabs [aria-pressed=true]")).toHaveText(
      "Props",
    );
    await expect(page.locator('[data-market="' + market + '"]')).toBeVisible();
    await page.getByRole("button", { name: "More", exact: true }).click();
    await page.locator("#profileTabs").getByText("Overview").click();
    await expect(page.getByLabel("Player metric")).toHaveValue(market);
    await expect(page.locator(".bars button")).toHaveCount(20);
    await page.locator(".bars button").last().click();
    const latest = await page.evaluate(() =>
      selectedProfile.nflData.games.find(game => game.season_type === "REG"));
    const venue = latest.venue_side === "away" ? "at" : "vs";
    await expect(page.locator(".history small")).toContainText(
      latest.date + " · " + venue + " " + latest.opponent,
    );
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth + 1,
      ),
    ).toBeTruthy();
  }
});
