const { test, expect } = require("@playwright/test");

test.use({ serviceWorkers: "block", reducedMotion: "reduce" });
test.beforeEach(async ({ page }) => {
  await page.route("**/*", route => new URL(route.request().url()).hostname === "127.0.0.1"
    ? route.continue() : route.abort());
});

test("native history restores the Matchday market and player chart", async ({ page, hasTouch }) => {
  const press = locator => hasTouch ? locator.tap() : locator.click();
  const date = new Date().toLocaleDateString("sv-SE", { timeZone: "America/New_York" });
  await page.route("**/data/nfl/board.json", route => route.fulfill({
    json: [[date, "CHI", "BUF", null, null, "20:15"]],
  }));
  await page.goto("/");
  const active = page.locator(".content.active");
  const matchday = page.locator("#matchdayGame");
  await press(page.locator(".previewGame").first());
  const market = matchday.getByRole("button", { name: /Passing yards|Points/i }).first();
  await press(market);
  const input = matchday.getByRole("searchbox");
  const player = matchday.getByRole("button", { name: /Josh Allen/ });
  await expect(player).toBeVisible();
  const query = (await player.locator("span").innerText()).trim();
  await input.fill(query);
  await press(player);
  await expect(active).toHaveId("profile");
  const chart = page.locator("#profileBody");
  const range = chart.getByRole("button", { name: "L10", exact: true }).first();
  await press(range);
  await page.goBack();
  await expect(active).toHaveId("home");
  await expect(matchday).toBeVisible();
  await expect(input).toHaveValue(query);
  await expect(market).toHaveAttribute("aria-pressed", "true");
  await page.goForward();
  await expect(active).toHaveId("profile");
  await expect(range).toHaveAttribute("aria-pressed", "true");
});

test("sport and tab changes participate in native browser history", async ({ page, hasTouch }) => {
  const press = locator => hasTouch ? locator.tap() : locator.click();
  await page.goto("/");
  const tab = name => page.locator(`[data-page=${name}]`).filter({ visible: true }).first();
  const nba = page.locator(".tab[data-sport=NBA]");
  const active = page.locator(".content.active");
  await press(tab("games"));
  await press(nba);
  await expect(nba).toHaveAttribute("aria-pressed", "true");
  await press(tab("projections"));
  await page.goBack();
  await expect(active).toHaveId("games");
  await expect(nba).toHaveAttribute("aria-pressed", "true");
  await page.goBack();
  await expect(active).toHaveId("games");
  await expect(nba).toHaveAttribute("aria-pressed", "false");
  await page.goForward();
  await expect(nba).toHaveAttribute("aria-pressed", "true");
  await page.goForward();
  await expect(active).toHaveId("projections");
});
