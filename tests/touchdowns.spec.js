const { test, expect } = require("@playwright/test");
test.use({ serviceWorkers: "block" });
const day = "2026-12-20";
const now = day + "T17:00:00Z";
const players = Array.from({ length: 20 }, (_, i) => ({
  id: "00-" + (3000000 + i),
  team: "BUF",
  away: "BUF",
  home: "CHI",
  opp: "CHI",
  name: "Fixture " + i,
  position: "RB",
  time: i === 0 ? "12:00" : "13:00",
  recent: [20, 1, 3, 0],
  season: [60, 3, 9, 0],
  hits: 3,
  n: 10,
  last: 1,
  games: 10,
  allowed: [103, 6, 104, 5],
  redGames: 0,
  red: null,
}));
async function start(page) {
  await page.clock.setFixedTime(new Date(now));
  await page.route("**/data/nfl/touchdowns.json", (r) =>
    r.fulfill({ json: { at: now, prior: 5, slates: { [day]: players } } }),
  );
  await page.route("**/data/nfl/injuries.json", (r) =>
    r.fulfill({
      json: {
        league: "NFL",
        week: 15,
        published: now,
        reports: ["Out", "Doubtful", "Questionable"].map((status, i) => ({
          ...players[i + 1],
          date: day,
          status,
        })),
      },
    }),
  );
  await page.goto("/");
  const button = page.locator("#tdDaily>summary");
  await button.focus();
  await button.press("Enter");
}
test("NFL ranking removes kickoffs, out and doubtful, caps 15, supports keyboard and phones", async ({
  page,
}) => {
  await start(page);
  const picks = page.locator("#tdBody li");
  await expect(picks).toHaveCount(15);
  await expect(picks.first()).toContainText("Fixture 3");
  await expect(picks.first()).toContainText("Questionable");
  await picks.first().locator("summary").press("Enter");
  await expect(picks.first()).toContainText("Red-zone usage unavailable");
  for (const width of [320, 390, 430, 820, 1440]) {
    await page.setViewportSize({ width, height: 800 });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth - innerWidth,
      ),
    ).toBeLessThanOrEqual(1);
  }
  await page.click("#nbaLoad");
  await expect(page.locator("#tdDaily")).toBeHidden();
});
test("next kickoff and stale snapshot clear the list", async ({ page }) => {
  await start(page);
  await expect(page.locator("#tdBody li")).toHaveCount(15);
  for (const [time, msg] of [
    ["2026-12-20T18:00Z", "No eligible"],
    ["2026-12-23T18:00Z", "unavailable"],
  ]) {
    await page.clock.setFixedTime(new Date(time));
    await page.evaluate(() =>
      document.dispatchEvent(new Event("visibilitychange")),
    );
    await expect(page.locator("#tdBody")).toContainText(msg);
    await expect(page.locator("#tdBody li")).toHaveCount(0);
  }
});
