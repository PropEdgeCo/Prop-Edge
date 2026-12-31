const { test, expect } = require("@playwright/test");
test.use({ serviceWorkers: "block" });
const { advance } = require("../scripts/forward");
test("frozen estimates ignore late data and score exactly once", () => {
  const e = {
    pending: {
      issuedDay: "2026-12-16",
      after: "2026-12-14",
      estimate: 5,
      previous: 4,
    },
    completed: [],
    excluded: 0,
  };
  const late = structuredClone(e);
  advance(late, [["2026-12-16", 8]], "2026-12-17", "2026-10-01");
  expect(late.excluded).toBe(1);
  expect(late.completed).toHaveLength(0);
  for (let i = 0; i < 2; i++)
    advance(
      e,
      [
        ["2026-12-18", 9],
        ["2026-12-17", 7],
      ],
      "2026-12-19",
      "2026-10-01",
    );
  expect(e.completed).toHaveLength(1);
  expect(e.completed[0]).toMatchObject({ actual: 7, estimate: 5 });
});
test("manual snapshots isolate keys, show missing scores and clear stale results", async ({
  page,
}) => {
  await page.route("https://api.balldontlie.io/**", (r) =>
    r.fulfill({
      headers: {
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Headers": "Authorization",
      },
      json: {
        data: [
          {
            visitor_team: { full_name: "Away" },
            home_team: { full_name: "Home" },
            status_state: "scheduled",
            home_team_score: 0,
            visitor_team_score: 0,
          },
        ],
      },
    }),
  );
  await page.route("https://api.the-odds-api.com/**", (r) =>
    r.fulfill({
      headers: {
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Headers": "Authorization",
      },
      json: [
        {
          away_team: "Away",
          home_team: "Home",
          bookmakers: [
            {
              title: "Test",
              last_update: "2026-12-12T12:00:00Z",
              markets: [
                {
                  key: "h2h",
                  outcomes: [
                    { name: "Away", price: 130 },
                    { name: "Home", price: -140 },
                  ],
                },
              ],
            },
          ],
        },
      ],
    }),
  );
  await page.goto("/");
  await page.locator('[data-page="games"]').click();
  await page.locator("#snapshots summary").click();
  await page.locator("#providerKey").fill("fixture-only");
  await page.locator("#snapshotLoad").click();
  await expect(page.locator("#snapshotOutput")).toContainText(
    "Score unavailable",
  );
  await expect(page.locator("#providerKey")).toHaveValue("");
  await page.locator("#provider").selectOption("odds");
  await page.locator("#providerKey").fill("fixture-only");
  await page.locator("#snapshotLoad").click();
  await expect(page.locator("#snapshotOutput")).toContainText("Away +130");
  await page.locator('[data-sport="NBA"]').click();
  await expect(page.locator("#snapshotOutput")).toBeEmpty();
  await page.locator('[data-page="projections"]').click();
  await page.locator("#validation summary").click();
  await expect(page.locator("#forwardResults")).toContainText("pending");
});
test("compact mobile directory and roster filter", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto("/");
  await page.locator(".quick [data-page=research]").click();
  await page.locator("#browsePlayers").click();
  await page.locator("#recentOnly").check();
  await expect(page.locator("#nflStatus")).toContainText("matches");
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(321);
});
