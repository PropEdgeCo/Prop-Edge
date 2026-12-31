const { test, expect } = require("@playwright/test");
test("favorite players and teams persist and respect sport", async ({
  page,
}) => {
  await page.goto("/");
  await page.locator(".quick [data-page=research]").click();
  await page.locator("#historyTeam").selectOption("BUF");
  await page.locator("#starTeam").click();
  await page.locator("#playerSearch").fill("Josh Allen");
  await page.locator('#nflResults [data-id="00-0034857"]').click();
  await page.locator("#starPlayer").click();
  await page.reload();
  await expect(page.locator(".watchCard")).toHaveCount(2);
  await page.locator("#nbaLoad").click();
  await expect(page.locator("#myBoard")).toBeHidden();
  await page.locator("#nflLoad").click();
  await page.locator("#menuToggle").click();
  await expect(page.locator("#drawer #myBoard")).toBeVisible();
  await page.locator(".watchCard").filter({ hasText: "Josh Allen" }).click();
  await expect(page.locator("#starPlayer")).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await page.locator("#starPlayer").click();
  await page.locator(".brand").click();
  await page.locator("#menuToggle").click();
  await page.getByText("Clear recent").click();
  await expect(page.locator(".watchCard")).toHaveCount(1);
  await page.locator(".watchCard").click();
  await expect(page.locator("#historyTeam")).toHaveValue("BUF");
});
test("adjust line, replace a pick and save a manual result", async ({
  page,
}) => {
  await page.goto("/");
  await page.locator(".pulseCard").filter({ hasText: "Josh Allen" }).click();
  await expect(page.locator("#profile.active")).toBeVisible();
  const points = await page.evaluate(() =>
    selectedProfile.nflData.games
      .filter((g) => g.season_type === "REG")
      .slice(0, 10)
      .map((g) => g.stats.passing_yards),
  );
  await require("./offers")(page, [
    { line: points[0] },
    { line: points[0] + 0.5, alternate: true },
    { line: points[0] + 0.5, alternate: true, side: "Under" },
  ]);
  await page.locator("[data-market=passing_yards]").click();
  await page.getByRole("button", { name: "L10", exact: true }).click();
  await expect(page.locator(".bars button")).toHaveCount(10);
  await expect(page.locator(".bars .Push")).toHaveCount(
    points.filter((x) => x === points[0]).length,
  );
  await page.getByText(/Compare books/).click();
  await page.getByLabel("Reference line").selectOption("1");
  await expect(page.locator(".pickButtons .Over")).toContainText(
    points.filter((x) => x > points[0] + 0.5).length + "/10",
  );
  await page.locator(".pickButtons .Over").click();
  await page.getByLabel("Reference line").selectOption("2");
  await page.locator(".pickButtons .Under").click();
  await expect(page.locator("#slipSize")).toHaveText("1");
  await page.locator("#toggleSlip").click();
  await expect(page.locator("#miniLegs")).toContainText("Under");
  await page.locator("#miniSlip .btn").click();
  await page.locator("#saveSlip").click();
  await page.locator("#savedList summary").click();
  await page.getByLabel("Manual parlay result").selectOption("Won");
  await page.reload();
  await expect(page.locator("#slipSize")).toHaveText("1");
  await page.locator(".slip").click();
  await expect(page.locator("#savedList")).toContainText("Won");
  await page.locator("#legs .remove").click();
  await expect(page.locator("#slipSize")).toHaveText("0");
  await page.locator("#savedList summary").click();
  await page.getByText("Load picks").click();
  await expect(page.locator("#slipSize")).toHaveText("1");
});
test("season and opponent samples use recorded games only", async ({
  page,
}) => {
  await page.goto("/");
  await page.locator("#nbaLoad").click();
  await page.locator(".pulseCard").filter({ hasText: "Luka" }).click();
  const games = require("../data/nba/1629029.json");
  const start = require("../data/nba/index.json").fixtures[0][0];
  await page.locator("#profileTabs").getByText("Props").click();
  await page.locator("[data-market=points]").click();
  await page.getByRole("button", { name: "Season", exact: true }).click();
  await expect(page.locator(".bars button")).toHaveCount(
    games.filter((g) => g[0] >= start).length,
  );
  await page.locator("#profileTabs").getByText("More").click();
  await page.locator("#profileTabs").getByText("Splits").click();
  await page.getByText("By opponent").click();
  const group = games.filter((g) => g[2] === games[0][2]);
  await expect(
    page
      .getByRole("table", { name: "Opponent averages" })
      .locator("tbody tr")
      .first()
      .locator("td"),
  ).toHaveText([
    games[0][2],
    group.length + "/" + group.length,
    (group.reduce((a, g) => a + g[4], 0) / group.length).toFixed(2),
  ]);
  await page.getByText("Between appearances").click();
  await expect(page.getByRole("table", { name: "Player rest" })).toBeVisible();
});
