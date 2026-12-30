const { test, expect } = require("@playwright/test");
async function open(page, name = "Josh Allen", key = "passing_yards") {
  await page.goto("/");
  await page.locator("#homeSearch").fill(name);
  await page.locator("#homeMatches .playerLink").first().click();
  await page.locator('[data-market="' + key + '"]').click();
}
test("workload uses independent denominators and exact fixture injuries", async ({
  page,
}) => {
  for (const [name, key, metric] of [
    ["Josh Allen", "passing_yards", "attempts"],
    ["Luka Doncic", "points", "field_goal_attempts"],
  ]) {
    await open(page, name, key);
    const panel = page.locator(".workload");
    await panel.locator("summary").click();
    const expected = await page.evaluate((metric) => {
      const games = selectedProfile.nflData.games
        .filter((g) => g.season_type === "REG")
        .slice(0, 5);
      const values = games.map((g) => g.stats[metric]).filter(Number.isFinite);
      return (
        (values.reduce((s, x) => s + x, 0) / values.length).toFixed(1) +
        " · " +
        values.length +
        "/" +
        games.length
      );
    }, metric);
    await expect(panel.locator("table").first()).toContainText(expected);
    expect(
      await page.evaluate(() =>
        researchSample([{ stats: { a: 0 } }, { stats: {} }], "a"),
      ),
    ).toBe("0.0 · 1/2");
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await panel.locator("button").click();
    await expect(page.locator("#profileReports")).toHaveAttribute("open", "");
  }
});
test("mode preference preserves window, line and manual disclosures", async ({
  page,
}) => {
  await open(page);
  await page.locator(".ranges").getByText("L10").click();
  const mode = page.getByLabel("Research mode");
  await expect(mode).toHaveValue("Simple");
  const columns = page.locator(".groupLabel").filter({visible:true}).first();
  await expect(columns.getByText("L5",{exact:true})).toBeVisible();
  await expect(columns.getByText("L15",{exact:true})).toBeHidden();
  await mode.selectOption("Advanced");
  await expect(columns.getByText("L15",{exact:true})).toBeVisible();
  await expect(page.locator(".workload")).toHaveAttribute("open", "");
  await expect(page.locator(".workload")).toContainText("Previous");
  await expect(page.locator(".ranges [aria-pressed=true]")).toHaveText("L10");
  await open(page);
  await expect(mode).toHaveValue("Advanced");
  await expect(page.locator(".edgeBreakdown")).toHaveAttribute("open", "");
  await mode.selectOption("Simple");
  await expect(page.locator(".edgeBreakdown")).not.toHaveAttribute("open", "");
});
test("forward review checks timing, duplicate targets and signed errors", () => {
  const { summarizeForward } = require("../scripts/forward");
  const f = {
    after: "2026-11-01",
    issuedDay: "2026-11-02",
    date: "2026-11-03",
    actual: 4,
    estimate: 5,
    previous: 2,
  };
  const ledger = { "targets/p": { excluded: 1, completed: [f] } };
  const summary = () => summarizeForward(ledger, "2026-11-10").targets;
  expect(summary()).toMatchObject({
    league: "NFL",
    n: 1,
    players: 1,
    signed: 1,
    closer: 1,
    benchmark: 2,
    error: 1,
  });
  ledger["targets/p"].completed.push(f);
  expect(summary).toThrow();
  ledger["targets/p"].completed = [{ ...f, date: f.issuedDay }];
  expect(summary).toThrow();
});
test("market guide distinguishes historical hits, alternate and opening lines", async ({
  page,
}) => {
  await open(page);
  await page.locator(".guide3 summary").click();
  await expect(page.locator(".guide3")).toContainText("Gross yards");
  await expect(page.locator(".guide3")).toContainText(
    "Opening prices are unavailable",
  );
  await expect(page.locator(".guide3")).toContainText("does not predict");
});
test("freshness never upgrades missing quotes and switches leagues", async ({
  page,
}) => {
  await page.goto("/");
  await page.locator(".quick [data-page=games]").click();
  await page.locator("#coverage summary").click();
  const grid = page.locator("#sourceGrid");
  await expect(grid).toContainText("NFL · PropLine");
  await expect(grid).toContainText("Retrieved");
  await page.locator("#nbaLoad").click();
  await expect(grid).toContainText("NBA · PropLine");
  await expect(grid).toContainText("Official link only");
  await expect(grid).not.toContainText("NFL · PropLine");
  expect(
    await page.evaluate(() => [
      sourceAge(undefined),
      sourceAge(100, 90),
      sourceAge(0, 600000),
    ]),
  ).toEqual(["unknown time", "unknown time", "10 min ago"]);
  await page.locator("#seeResults").click();
  await expect(page.locator("#forwardResults")).toContainText("MAE");
});
test("narrow advanced controls fit and coverage reuses loaded history", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 650 });
  await open(page);
  await page.getByLabel("Research mode").selectOption("Advanced");
  await page.locator(".guide3 summary").click();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.locator(".quick [data-page=games]").click();
  let repeats = 0;
  page.on("request", (r) => {
    if (r.url().endsWith("/nfl/profiles/index.json")) repeats++;
  });
  await page.locator("#coverage summary").click();
  await expect(page.locator("#sourceGrid")).toContainText("Retrieved");
  expect(repeats).toBe(0);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
});
