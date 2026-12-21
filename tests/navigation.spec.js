const { test, expect } = require("@playwright/test");
test("team browser and lineup coverage across both leagues", async ({
  page,
}) => {
  await page.goto("/");
  await page.locator("[data-page=research]").click();
  for (const league of ["NFL", "NBA"]) {
    if (league === "NBA") await page.locator("#nbaLoad").click();
    const expected = league === "NFL" ? 32 : 30;
    await expect(page.locator("#teamGrid button")).toHaveCount(expected);
    const summary = await page.evaluate(() => {
      const results = [];
      for (const option of [...teamFilter.options].slice(1)) {
        teamFilter.value = option.value;
        chooseTeam();
        results.push([
          group,
          unit,
          document.querySelectorAll("#nflResults button").length,
        ]);
      }
      return results;
    });
    for (const [group, unit, n] of summary) {
      expect(group).toBe("first");
      if (league === "NFL") {
        expect(unit).toBe("Offense");
        expect(n).toBeGreaterThan(0);
        expect(n).toBeLessThan(20);
      } else expect(n).toBe(5);
    }
  }
});
test("games, team filters, roster return and empty state", async ({ page }) => {
  await page.goto("/");
  await page.locator("[data-page=games]").click();
  const day = page.getByLabel("Game date");
  const board = require("../data/nfl/board.json");
  const game = board.find((g) => g.slice(1, 3).includes("SF"));
  await day.selectOption(game[0]);
  const result = game[1] === "SF" ? game[3] ?? "AWAY" : game[4] ?? "HOME";
  await page.getByRole("button", { name: "SF 49ers " + result + " › SF players", exact: true }).click();
  await expect(page.locator("#playerTitle")).toHaveText("49ers");
  await page.locator("#roleTabs").getByText("Active").click();
  await page.locator("#positionFilter").selectOption("QB");
  const rows = page.locator("#nflResults button");
  await expect(rows.first()).toContainText("QB");
  await rows.first().click();
  await page.locator("#profileBack").click();
  await expect(page.locator("#positionFilter")).toHaveValue("QB");
  await page.locator("#unitTabs").getByText("Defense").click();
  await expect(page.locator("#positionFilter")).toHaveValue("");
  await page.locator("#playerSearch").fill("not a matching player");
  await expect(page.locator("#noPlayers")).toBeVisible();
  await page.locator("#widen").click();
  await expect(rows.first()).toBeVisible();
  await page.locator("#nbaLoad").click();
  await expect(page.locator("#teamGrid button")).toHaveCount(30);
});
